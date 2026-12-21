import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { assess } from "../../server/assessment.js";

export function openStore(env, grader = assess) {
  const dir = env.CADENCE_DIR || ".cadence";
  if (dir !== ":memory:") mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dir === ":memory:" ? dir : dir + "/hiring.db");
  db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=3000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,hash TEXT,profile TEXT DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users,expires INTEGER);
 CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,org INTEGER REFERENCES users,created INTEGER,open INTEGER DEFAULT 1, spec TEXT);
 CREATE TABLE IF NOT EXISTS applications(id INTEGER PRIMARY KEY, job INTEGER REFERENCES jobs, candidate INTEGER REFERENCES users,created INTEGER, data TEXT, state TEXT DEFAULT 'Pending', result TEXT, UNIQUE(job,candidate));
 CREATE INDEX IF NOT EXISTS by_candidate ON applications(candidate);
 CREATE INDEX IF NOT EXISTS by_org ON jobs(org);
 CREATE TABLE IF NOT EXISTS rounds(id INTEGER PRIMARY KEY,app INTEGER REFERENCES applications,kind TEXT,scheduled INTEGER, minutes INTEGER,task TEXT, state TEXT DEFAULT 'Scheduled',started INTEGER,deadline INTEGER,work TEXT DEFAULT '{}', result TEXT,events TEXT DEFAULT '[]',revision INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS by_deadline ON rounds(state,deadline);
 CREATE INDEX IF NOT EXISTS by_app ON rounds(app);
 CREATE UNIQUE INDEX IF NOT EXISTS active_round ON rounds(app) WHERE state IN ('Scheduled','Active','Pending');
 CREATE TABLE IF NOT EXISTS queue(id INTEGER PRIMARY KEY, app INTEGER REFERENCES applications,round INTEGER REFERENCES rounds,attempt INTEGER DEFAULT 0, available INTEGER DEFAULT 0);
 `);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  function atomic(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      db.exec("COMMIT");
      return out;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function submit(id) {
    const row = one("SELECT * FROM rounds WHERE id=?", id);
    if (row?.state !== "Active") return;
    run("UPDATE rounds SET state='Pending',revision=revision+1 WHERE id=?", id);
    run("INSERT INTO queue(app,round) VALUES(?,?)", row.app, id);
  }
  let inflight = 0;
  async function tick() {
    if (inflight >= 3) return;
    inflight++;
    try {
      for (const r of all(
        "SELECT id FROM rounds WHERE state='Active' AND deadline<=?",
        Date.now(),
      ))
        atomic(() => submit(r.id));
      // A lease lets another process recover work after a crash.
      const item = one(
        "UPDATE queue SET available=? WHERE id=(SELECT id FROM queue WHERE available<=? ORDER BY id LIMIT 1) RETURNING *",
        Date.now() + 60000,
        Date.now(),
      );
      if (!item) return;
      const a = one(
        "SELECT a.data,j.spec FROM applications a JOIN jobs j ON j.id=a.job WHERE a.id=?",
        item.app,
      );
      const r = item.round
        ? one("SELECT * FROM rounds WHERE id=?", item.round)
        : null;
      const job = JSON.parse(a.spec);
      const data = JSON.parse(a.data);
      const work = r
        ? { task: r.task, ...JSON.parse(r.work) }
        : {
            resume: data.resume,
            skills: data.skills,
            answers: job.questions.map((q, i) => [q, data.answers[i]]),
          };
      const table = r ? "rounds" : "applications";
      const id = r ? r.id : item.app;
      let result;
      try {
        result = await grader(env, job, r?.kind || "Screening", work);
      } catch {
        if (item.attempt < 2) {
          run(
            "UPDATE queue SET attempt=attempt+1, available=? WHERE id=?",
            Date.now() + 5000 * (item.attempt + 1),
            item.id,
          );
          return;
        }
      }
      atomic(() => {
        if (
          !run(
            "DELETE FROM queue WHERE id=? AND available=?",
            item.id,
            item.available,
          ).changes
        )
          return;
        run(
          "UPDATE " + table + " SET state=?,result=? WHERE id=?",
          result ? "Reviewed" : "Needs review",
          result ? JSON.stringify(result) : null,
          id,
        );
      });
    } finally {
      inflight--;
    }
  }
  const timer = setInterval(
    () => tick().catch((e) => console.error("Assessment worker", e.name)),
    500,
  );
  timer.unref();
  return {
    run,
    one,
    all,
    atomic,
    submit,
    tick,
    close() {
      clearInterval(timer);
      db.close();
    },
  };
}
