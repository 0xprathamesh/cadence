export const jobSQL = `select j.*, u.name company,
 array(select prompt from questions where job=j.id order by position) questions,
 array(select row_to_json(c) from (select name,weight from criteria where job=j.id order by position) c) criteria
 from jobs j join users u on u.id=j.org`;
export const jobDTO = (j) => ({
  ...j,
  created: +j.created,
  open: Number(j.open),
});
export async function addJob(db, org, spec, source) {
  const {
    title,
    location,
    jd,
    skills,
    level,
    profile,
    minutes,
    threshold,
    questions,
    criteria,
  } = spec;
  const { id } = await db.one(
    "insert into jobs(org,created,open,title,location,jd,skills,level,profile,minutes,threshold" +
      (source ? ",id" : "") +
      ") values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11" +
      (source ? ",$12" : "") +
      ") returning id",
    [
      org,
      source?.created ?? Date.now(),
      source ? !!source.open : true,
      title,
      location,
      jd,
      skills,
      level,
      profile,
      minutes,
      threshold,
      ...(source ? [source.id] : []),
    ],
  );
  for (const [i, q] of questions.entries())
    await db.run("insert into questions values($1,$2,$3)", [id, i, q]);
  for (const [i, c] of criteria.entries())
    await db.run("insert into criteria values($1,$2,$3,$4)", [
      id,
      i,
      c.name,
      c.weight,
    ]);
  return { id };
}
export async function putProfile(db, id, p) {
  await db.run(
    "insert into profiles values($1,$2,$3,$4) on conflict(uid) do update set headline=excluded.headline,skills=excluded.skills,resume=excluded.resume",
    [
      id,
      p.headline || "",
      p.skills || "",
      db.seal(p.resume || "", "profile:" + id),
    ],
  );
}
export async function addAnswers(db, id, answers) {
  for (const [i, text] of answers.entries())
    await db.run("insert into answers values($1,$2,$3)", [
      id,
      i,
      db.seal(text, "answer:" + id + ":" + i),
    ]);
}
export async function snapshot(db, id) {
  const a = await db.one(
    "select headline,skills,resume from applications where id=$1",
    [id],
  );
  const rows = await db.rows(
    "select * from answers where app=$1 order by position",
    [id],
  );
  return {
    ...a,
    resume: db.read(a.resume, "app:" + id),
    answers: rows.map((r) =>
      db.read(r.answer, "answer:" + id + ":" + r.position),
    ),
  };
}
export async function saveLines(db, id, lines, offset = 0) {
  for (let i = offset; i < lines.length; i++) {
    const l = lines[i];
    await db.run("insert into turns values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [
      id,
      i,
      l.who,
      db.seal(l.text, "turn:" + id + ":" + i),
      l.section,
      l.number,
      !!l.probe,
      !!l.clarify,
      !!l.skipped,
      !!l.fragment,
    ]);
  }
}
export async function readWork(db, r) {
  if (r.kind === "Coding") return { code: db.read(r.code, "code:" + r.id) };
  return {
    lines: (
      await db.rows("select * from turns where round=$1 order by position", [
        r.id,
      ])
    ).map(({ body, round, position, ...l }) => ({
      ...l,
      text: db.read(body, "turn:" + round + ":" + position),
    })),
  };
}
export async function saveScores(db, app, round, result) {
  if (!result) return;
  const key = round ? "r" + round : "a" + app;
  for (const d of result.details)
    await db.run(
      "insert into scores(app,round,name,weight,points,evidence,source_label,excerpt,follow_up,model,prompt_version) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [
        round ? null : app,
        round || null,
        d.name,
        d.weight,
        d.points,
        db.seal(d.evidence, "score:" + key),
        d.source || null,
        db.seal(d.quote || null, "quote:" + key),
        db.seal(d.followUp, "probe:" + key),
        d.model,
        d.version,
      ],
    );
}
export async function score(db, a, round, detail) {
  if (a.total == null) return null;
  if (!detail) return { total: a.total };
  const rows = await db.rows(
    "select name,weight,points,evidence,source_label as source,excerpt,follow_up,model,prompt_version as version from scores where " +
      (round ? "round" : "app") +
      "=$1 order by id",
    [a.id],
  );
  return {
    total: a.total,
    details: rows.map(({ excerpt, follow_up, ...d }) => ({
      quote: db.read(excerpt, "quote:" + (round ? "r" : "a") + a.id),
      followUp: db.read(follow_up, "probe:" + (round ? "r" : "a") + a.id),
      ...d,
      evidence: db.read(d.evidence, "score:" + (round ? "r" : "a") + a.id),
    })),
  };
}
