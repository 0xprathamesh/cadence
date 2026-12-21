import { jobSQL, readWork, snapshot, saveScores } from "./records.js";
import { tracking } from "./usage.js";
import { assess, ReviewRequired } from "../assessment.js";

export async function submit(d, id, app) {
  await d.run(
    "update rounds set state='Pending',revision=revision+1 where id=$1",
    [id],
  );
  await d.run("insert into queue(app,round) values($1,$2)", [app, id]);
}
export function worker(env, infra) {
  const { db, emit } = infra;
  let inflight = 0;
  async function tick() {
    if (inflight >= 3) return;
    inflight++;
    try {
      await db.tx(async (d) => {
        const expired = await d.rows(
          "select id,app from rounds where state='Active' and deadline<=$1 limit 50 for update skip locked",
          [Date.now()],
        );
        for (const r of expired) await submit(d, r.id, r.app);
      });
      const task = await db.one(
        "update queue set available=$1 where id=(select id from queue where available<=$2 order by id limit 1 for update skip locked) returning *",
        [Date.now() + 90000, Date.now()],
      );
      if (!task) return;
      const a = await db.one(
        "select a.job,a.candidate,j.org,t.llm,t.reviewer,t.voice from applications a join jobs j on j.id=a.job join teams t on t.id=j.org where a.id=$1",
        [task.app],
      );
      const [j, r] = await Promise.all([
        db.one(jobSQL + " where j.id=$1", [a.job]),
        task.round
          ? db.one("select * from rounds where id=$1", [task.round])
          : null,
      ]);
      const data = r ? await readWork(db, r) : await snapshot(db, task.app);
      const work = r
        ? { task: r.task, ...data }
        : {
            resume: data.resume,
            skills: data.skills,
            answers: j.questions.map((q, i) => [q, data.answers[i]]),
          };
      let result;
      try {
        const config = tracking(
          env,
          infra,
          { id: a.org, llm: r?.reviewer || r?.llm || a.reviewer || a.llm },
          r ? "assessment" : "screening",
          task.round,
        );
        result = await assess(config, j, r?.kind || "Screening", work);
      } catch (err) {
        if (!(err instanceof ReviewRequired) && task.attempt < 2) {
          await db.run(
            "update queue set attempt=attempt+1,available=$1 where id=$2 and available=$3",
            [Date.now() + 5000 * (task.attempt + 1), task.id, task.available],
          );
          return;
        }
      }
      await db.tx(async (d) => {
        if (
          !(await d.run("delete from queue where id=$1 and available=$2", [
            task.id,
            task.available,
          ]))
        )
          return;
        await saveScores(d, task.app, task.round, result);
        await d.run(
          "update " +
            (r ? "rounds" : "applications") +
            " set state=$1,total=$2 where id=$3",
          [
            result ? "Reviewed" : "Needs review",
            result?.total,
            r?.id || task.app,
          ],
        );
      });
      await emit("reviews", a.org, a.candidate);
    } finally {
      inflight--;
    }
  }
  const timer = setInterval(
    () => tick().catch((e) => console.error("Worker", e.code || e.name)),
    750,
  );
  timer.unref();
  return () => clearInterval(timer);
}
