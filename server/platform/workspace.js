import { jobSQL, jobDTO, readWork, snapshot, score } from "./records.js";
// Public and candidate queries never load the private rubric or cutoff.
const listingSQL = `select j.id,j.created,j.open,j.title,j.location,j.jd,j.skills,j.level,j.profile,j.minutes,u.name company,
 array(select prompt from questions where job=j.id order by position) questions
 from jobs j join users u on u.id=j.org`;
export async function workspace({ db, redis, prefix }, u, detail, view) {
  const org = u?.role === "organization";
  const user = u
    ? { id: u.id, name: u.name, email: u.email, role: u.role, rotate: u.rotate }
    : null;
  if (u?.role === "admin") return { user, jobs: [], apps: [] };
  let jobs;
  if (!u) {
    const cached = await redis.get(prefix + "listings:v2");
    if (cached) return { jobs: JSON.parse(cached) };
    jobs = (await db.rows(listingSQL + " where j.open order by j.id desc")).map(
      jobDTO,
    );
    await redis.set(prefix + "listings:v2", JSON.stringify(jobs), { EX: 30 });
    return { jobs };
  }
  if (org && view === "brief" && !detail) {
    const [postings, totals] = await Promise.all([
      db.rows(jobSQL + " where j.org=$1 order by j.id desc", [u.id]),
      db.rows(
        "select a.job,count(distinct a.id)::int n,count(r.id)::int upcoming from applications a join jobs j on j.id=a.job left join rounds r on r.app=a.id and r.state in ('Scheduled','Active') where j.org=$1 group by a.job",
        [u.id],
      ),
    ]);
    const counts = new Map(totals.map((t) => [t.job, t.n]));
    return {
      user,
      jobs: postings.map((j) => ({
        ...jobDTO(j),
        applicants: counts.get(j.id) || 0,
      })),
      apps: [],
      summary: {
        total: totals.reduce((n, t) => n + t.n, 0),
        upcoming: totals.reduce((n, t) => n + t.upcoming, 0),
      },
    };
  }
  const scope = org
    ? detail
      ? "j.org=$1 and a.id=$2"
      : "j.org=$1"
    : "a.candidate=$1";
  const [profile, postings, apps, rounds] = await Promise.all([
    org
      ? null
      : db.one("select headline,skills,resume from profiles where uid=$1", [
          u.id,
        ]),
    db.rows(
      (org ? jobSQL : listingSQL) +
        " where " +
        (org
          ? "j.org=$1"
          : "j.open or exists(select from applications where job=j.id and candidate=$1)") +
        " order by j.id desc",
      [u.id],
    ),
    db.rows(
      `select a.id,a.job,a.created,a.state,a.total,c.name,case when a.id=$2 then c.email end email from applications a join jobs j on j.id=a.job join users c on c.id=a.candidate where ${scope} order by a.id desc`,
      [u.id, org ? detail : null],
    ),
    db.rows(
      `select r.id,r.app,r.kind,r.scheduled,r.minutes,r.state,r.started,r.deadline,r.total,case when r.app=$2 then r.task end task from rounds r join applications a on a.id=r.app join jobs j on j.id=a.job where ${scope} order by r.id desc`,
      [u.id, org ? detail : null],
    ),
  ]);
  if (profile)
    Object.assign(user, profile, {
      resume: db.read(profile.resume, "profile:" + u.id),
    });
  const byId = new Map();
  for (const a of apps) {
    const selected = org && a.id === detail;
    a.created = +a.created;
    a.rounds = [];
    a.result = await score(db, a, false, selected);
    if (selected) a.data = await snapshot(db, a.id);
    byId.set(a.id, a);
  }
  for (const r of rounds) {
    if (!byId.has(r.app)) continue;
    const selected = org && detail === r.app;
    for (const key of ["scheduled", "started", "deadline"])
      if (r[key]) r[key] = +r[key];
    r.result = await score(db, r, true, selected);
    if (selected) {
      r.events = await db.rows(
        "select event,time::float8 from proctor_events where round=$1 order by id",
        [r.id],
      );
      if (!["Scheduled", "Active"].includes(r.state))
        r.work = await readWork(
          db,
          await db.one("select id,kind,code from rounds where id=$1", [r.id]),
        );
    }
    byId.get(r.app).rounds.push(r);
  }
  return { user, jobs: postings.map(jobDTO), apps };
}

// Only fetch one page of candidates. No resume text or transcript is read here.
export async function pipelinePage(
  db,
  uid,
  { job, offset = 0, sort = "new", stage = "all", q = "" },
) {
  // Classify once from the most recent non-cancelled round. Terminal decisions win.
  const base = `with entries as (
    select a.id,a.job,a.created,a.state,a.total,c.name,j.title,j.threshold,
    coalesce(a.total>=j.threshold,false) qualified,
    r.scheduled,r.kind,r.state round_state,
    case when a.state in ('Hired','Declined') then lower(a.state)
         when r.state in ('Scheduled','Active','Pending') then lower(r.kind)
         when r.state='Needs review' or (r.id is null and a.state='Needs review') then 'review'
         when r.state='Reviewed' then 'decision'
         when a.state='Pending' then 'screening'
         else 'screened' end bucket
    from applications a join jobs j on j.id=a.job join users c on c.id=a.candidate
    left join lateral (select id,scheduled,kind,state from rounds where app=a.id and state<>'Cancelled' order by id desc limit 1) r on true
    where j.org=$1 and ($2::int is null or j.id=$2)
    and strpos(lower(concat_ws(' ',c.name,j.title,a.skills)),lower($3))>0
  )`;
  const match =
    stage === "all"
      ? "true"
      : stage === "qualified"
        ? "qualified"
        : stage === "underway"
          ? "bucket in ('interview','coding')"
          : "bucket=$4";
  const order = {
    new: "created desc,id desc",
    old: "created,id",
    score: "total desc nulls last,id desc",
    scheduled:
      "case when round_state in ('Scheduled','Active') then scheduled end nulls last,id desc",
  }[sort];
  const args = [uid, job, q];
  if (match.includes("$4")) args.push(stage);
  const [counts, rows] = await Promise.all([
    db.one(
      base +
        ` select count(*)::int total,count(*) filter(where qualified)::int qualified,
      count(*) filter(where bucket in ('interview','coding'))::int underway,
      count(*) filter(where bucket='review')::int review,
      count(*) filter(where bucket='screening')::int screening,
      count(*) filter(where bucket='screened')::int screened,
      count(*) filter(where bucket='interview')::int interview,
      count(*) filter(where bucket='coding')::int coding,
      count(*) filter(where bucket='decision')::int decision,
      count(*) filter(where bucket='hired')::int hired,
      count(*) filter(where bucket='declined')::int declined,
      count(*) filter(where ${match})::int matches from entries`,
      args,
    ),
    db.rows(
      base +
        ` select * from entries where ${match} order by ${order} limit 25 offset $${args.length + 1}`,
      [...args, offset],
    ),
  ]);
  const rounds = await db.rows(
    "select app,kind,state,total from rounds where app=any($1::int[]) order by id desc",
    [rows.map((r) => r.id)],
  );
  return {
    counts,
    entries: rows.map((a) => ({
      ...a,
      created: +a.created,
      job: { id: a.job, title: a.title, threshold: a.threshold },
      result: a.total == null ? null : { total: a.total },
      rounds: rounds
        .filter((r) => r.app === a.id)
        .map((r) => ({
          ...r,
          result: r.total == null ? null : { total: r.total },
        })),
    })),
  };
}
