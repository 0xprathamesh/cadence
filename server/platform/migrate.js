import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { postgres, password } from "./db.js";
import {
  putProfile,
  addJob,
  addAnswers,
  saveLines,
  saveScores,
} from "./records.js";
const env = process.env;
const db = postgres(env, true);
const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
async function transfer(d, src) {
  const list = (t) => src.prepare("select * from " + t).all();
  for (const u of list("users")) {
    await d.run(
      "insert into users(id,email,name,role,hash) values($1,$2,$3,$4,$5)",
      [u.id, u.email, u.name, u.role, u.hash],
    );
    if (u.role === "organization")
      await d.run("insert into teams(id) values($1)", [u.id]);
    else await putProfile(d, u.id, JSON.parse(u.profile));
  }
  for (const s of list("sessions"))
    if (s.expires > Date.now())
      await d.run("insert into sessions values($1,$2,$3)", [
        s.token,
        s.user,
        s.expires,
      ]);
  for (const j of list("jobs")) await addJob(d, j.org, JSON.parse(j.spec), j);
  for (const a of list("applications")) {
    const x = JSON.parse(a.data),
      result = JSON.parse(a.result);
    await d.run(
      "insert into applications(id,job,candidate,created,state,headline,skills,resume,consented,total) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [
        a.id,
        a.job,
        a.candidate,
        a.created,
        a.state,
        x.headline,
        x.skills,
        d.seal(x.resume, "app:" + a.id),
        x.consented,
        result?.total,
      ],
    );
    await addAnswers(d, a.id, x.answers);
    await saveScores(d, a.id, null, result);
  }
  for (const r of list("rounds")) {
    const work = JSON.parse(r.work),
      result = JSON.parse(r.result);
    await d.run(
      "insert into rounds(id,app,kind,scheduled,minutes,task,state,started,deadline,code,total,revision,llm,voice) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)",
      [
        r.id,
        r.app,
        r.kind,
        r.scheduled,
        r.minutes,
        r.task,
        r.state,
        r.started,
        r.deadline,
        d.seal(work.code, "code:" + r.id),
        result?.total,
        r.revision,
        r.started ? "claude-haiku-5-5" : null,
        r.started ? "bulbul:v3" : null,
      ],
    );
    await saveLines(d, r.id, work.lines || []);
    for (const e of JSON.parse(r.events))
      await d.run(
        "insert into proctor_events(round,event,time) values($1,$2,$3)",
        [r.id, e.event, e.time],
      );
    await saveScores(d, r.app, r.id, result);
  }
  for (const q of list("queue"))
    await d.run(
      "insert into queue(app,round,attempt,available) values($1,$2,$3,0)",
      [q.app, q.round, q.attempt],
    );
  for (const name of ["users", "jobs", "applications", "rounds"]) {
    const { n } = await d.one("select count(*)::int n from " + name);
    if (n !== list(name).length) throw Error("Record count mismatch");
    await d.one(
      "select setval(pg_get_serial_sequence($1,'id'),coalesce(max(id),0)+1,false) from " +
        name,
      [name],
    );
    console.log("Imported", n, name);
  }
}
try {
  await db.tx(async (d) => {
    await d.one("select pg_advisory_xact_lock(481732)");
    if (!/^[0-9a-f]{64}$/.test(env.APP_SECRET))
      throw Error("Invalid service configuration");
    if (!(await d.one("select 1 from pg_roles where rolname='cadence_app'")))
      await d.run(
        "create role cadence_app login password '" + env.APP_SECRET + "'",
      );
    await d.run(schema);
    if (!(await d.one("select 1 from migrations where name='legacy-v1'"))) {
      const path = ".cadence/hiring.db";
      if (existsSync(path) && !env.DB_NAME) {
        const src = new DatabaseSync(path, { readOnly: true });
        try {
          src.exec("BEGIN");
          await transfer(d, src);
        } finally {
          src.close();
        }
      }
      await d.run("insert into migrations(name) values('legacy-v1')");
    }
    if (!(await d.one("select 1 from users where role='admin'"))) {
      const secret = env.BOOTSTRAP_HASH;
      if (!/^[a-f0-9]{64}\.[a-f0-9]{128}$/.test(secret))
        throw Error("Set BOOTSTRAP_HASH locally before initial migration");
      await d.run(
        "insert into users(email,name,role,hash,rotate) values('admin@cadence.com','Cadence','admin',$1,true)",
        [secret],
      );
    }
    await d.run(`grant usage on schema public to cadence_app;
 grant select,insert,update on users,teams,profiles,jobs,applications,rounds to cadence_app;
 grant select,insert,delete on sessions to cadence_app;
 grant select,insert on questions,criteria,answers,turns,scores,proctor_events,usage_events,model_changes to cadence_app;
 grant select,insert,update,delete on queue to cadence_app;
 grant usage,select on all sequences in schema public to cadence_app;`);
  });
  console.log("PostgreSQL schema ready");
} finally {
  await db.close();
}
