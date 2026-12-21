import { askEvidence, draftJob } from "../assessment.js";
import { passages } from "../retrieval.js";
import {
  snapshot,
  readWork,
  jobSQL,
  addJob,
  putProfile,
  addAnswers,
} from "./records.js";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { password, digest } from "./db.js";
import {
  sessionToken,
  check,
  owns,
  conflict,
  str,
  validId,
  jobFields,
} from "./validation.js";
import { workspace, pipelinePage } from "./workspace.js";
import { report, models, tracking } from "./usage.js";
import { roundAction } from "./rounds.js";

function cookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    "cadence=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      (token ? 604800 : 0),
  );
}
async function signIn(ctx) {
  const { infra, action, req, res, b } = ctx;
  const { db, allow } = infra;
  const email = str(b.email, 254).toLowerCase();
  check(z.email().safeParse(email).success, "Enter a valid email address.");
  check(
    (await allow("login:" + req.socket.remoteAddress, 30)) &&
      (await allow("email:" + digest(email), 8)),
    "Please wait before trying again.",
    429,
  );
  check(
    typeof b.password === "string" &&
      b.password.length >= 10 &&
      b.password.length <= 128,
    "Use 10 to 128 characters.",
  );
  const register = action === "register";
  const existing = await db.one("select id,hash from users where email=$1", [
    email,
  ]);
  const hash = await password(
    b.password,
    register ? undefined : existing?.hash,
  );
  if (register) {
    check(["organization", "candidate"].includes(b.role));
    conflict(
      !existing && email !== "admin@cadence.com",
      "Account already exists. Sign in instead.",
    );
  } else check(existing && hash === true, "Incorrect email or password.", 401);
  const token = randomBytes(32).toString("hex");
  await db.tx(async (d) => {
    let id = existing?.id;
    if (register) {
      const row = await d.one(
        "insert into users(email,name,role,hash) values($1,$2,$3,$4) returning id",
        [email, str(b.name, 90), b.role, hash],
      );
      id = row.id;
      if (b.role === "organization")
        await d.run("insert into teams(id) values($1)", [id]);
    }
    await d.run("delete from sessions where token=$1 or expires<$2", [
      sessionToken(req),
      Date.now(),
    ]);
    await d.run("insert into sessions values($1,$2,$3)", [
      digest(token),
      id,
      Date.now() + 604800000,
    ]);
  });
  cookie(res, token);
  return {};
}
export async function dispatch(ctx) {
  const { u, action, b, res, req, infra, env, signal } = ctx;
  const { db, emit, allow } = infra;
  if (action === "state") return workspace(infra, u, b.detail, b.view);
  if (action === "logout") {
    await db.run("delete from sessions where token=$1", [sessionToken(req)]);
    cookie(res, "");
    return {};
  }
  if (["login", "register"].includes(action)) return signIn(ctx);
  check(u, "Please sign in again.", 401);
  check(
    await allow("user:" + u.id, 240),
    "Too many requests. Please wait.",
    429,
  );
  const admin = u.role === "admin",
    org = u.role === "organization";
  if (action === "rotate") {
    owns(admin && u.rotate);
    const next = str(b.password, 128, 14);
    const old = await db.one("select hash from users where id=$1", [u.id]);
    check(!(await password(next, old.hash)), "Use a new password.");
    const hash = await password(next);
    await db.tx(async (d) => {
      conflict(
        await d.run(
          "update users set hash=$1,rotate=false where id=$2 and rotate",
          [hash, u.id],
        ),
      );
      await d.run("delete from sessions where uid=$1 and token<>$2", [
        u.id,
        sessionToken(req),
      ]);
    });
    return {};
  }
  check(!u.rotate, "Change the temporary password first.", 403);
  if (action === "events") {
    infra.watch(u.id, res);
    return;
  }
  if (action === "pipeline") {
    owns(org);
    return pipelinePage(db, u.id, b);
  }
  if (action === "usage") {
    owns(org || admin);
    check(
      !b.team || admin || b.team === u.id,
      "This team is unavailable.",
      403,
    );
    check([1, 7, 30, 90].includes(b.days || 30));
    return report(db, env, u, b.days || 30, b.team);
  }
  if (action === "models") {
    owns(admin || (org && u.id === b.id));
    const available = models(env);
    const reviewer = b.reviewer ?? b.llm;
    for (const [field, unit] of [
      ["llm", "tokens"],
      ["reviewer", "tokens"],
      ["voice", "characters"],
    ])
      check(
        available.some(
          (m) =>
            m.enabled &&
            m.unit === unit &&
            m.id === (field === "reviewer" ? reviewer : b[field]),
        ),
        "Model unavailable.",
      );
    check(Number.isInteger(b.version));
    await db.tx(async (d) => {
      conflict(
        await d.run(
          "update teams set llm=$1,voice=$2,reviewer=$5,version=version+1 where id=$3 and version=$4",
          [b.llm, b.voice, b.id, b.version, reviewer],
        ),
        "Settings changed. Reload this page.",
      );
      await d.run(
        "insert into model_changes(team,actor,llm,voice,reviewer) values($1,$2,$3,$4,$5)",
        [b.id, u.id, b.llm, b.voice, reviewer],
      );
    });
    await emit("models", b.id);
    return {};
  }
  owns(!admin);
  if (action === "profile") {
    owns(!org);
    const name = str(b.name, 90),
      p = {
        headline: str(b.headline, 160, 0),
        skills: str(b.skills, 500, 0),
        resume: str(b.resume, 18000, 0),
      };
    await db.tx(async (d) => {
      await d.run("update users set name=$1 where id=$2", [name, u.id]);
      await putProfile(d, u.id, p);
    });
    return {};
  }
  if (action === "evidence") {
    owns(org);
    const question = str(b.question, 360, 3);
    const job = await db.one(
      jobSQL + " join applications a on a.job=j.id where a.id=$1 and j.org=$2",
      [b.id, u.id],
    );
    owns(job);
    check(
      await allow("evidence:" + u.id, 12),
      "Please wait before asking another question.",
      429,
    );
    const [team, submission, rounds] = await Promise.all([
      db.one("select id,coalesce(reviewer,llm) llm from teams where id=$1", [
        u.id,
      ]),
      snapshot(db, b.id),
      db.rows(
        "select id,kind,code from rounds where app=$1 and state='Reviewed' order by id desc limit 6",
        [b.id],
      ),
    ]);
    const docs = passages({
      ...submission,
      answers: submission.answers.map((a, i) => [job.questions[i], a]),
    });
    for (const r of rounds)
      docs.push(
        ...passages(await readWork(db, r), r.kind + " " + r.id + " · "),
      );
    try {
      return await askEvidence(
        tracking(env, infra, team, "evidence"),
        job,
        docs,
        question,
        signal,
      );
    } catch (err) {
      console.warn("Evidence request failed", err.name);
      check(
        false,
        "Unable to verify a response. Review the application or try a narrower question.",
        503,
      );
    }
  }
  if (action === "draft") {
    owns(org);
    check(
      await allow("draft:" + u.id, 8),
      "Please wait before drafting again.",
      429,
    );
    const team = await db.one("select * from teams where id=$1", [u.id]);
    const brief = str(b.brief, 5000, 8);
    check(JSON.stringify(b.current || {}).length < 18000);
    const spec = await draftJob(
      tracking(env, infra, team, "draft"),
      brief,
      b.current,
    );
    return jobFields({ ...spec, profile: "Aria", minutes: 20, threshold: 65 });
  }
  if (action === "publish") {
    owns(org);
    const created = await db.tx((d) => addJob(d, u.id, jobFields(b)));
    await emit("jobs", u.id);
    return created;
  }
  check(validId(b.id));
  if (action === "toggle") {
    check(typeof b.open === "boolean");
    owns(
      org &&
        (await db.run("update jobs set open=$1 where id=$2 and org=$3", [
          b.open,
          b.id,
          u.id,
        ])),
    );
    await emit("jobs", u.id);
    return {};
  }
  if (action === "apply") {
    owns(!org);
    check(b.consent === true, "Review the application notice.");
    const result = await db.tx(async (d) => {
      const job = await d.one(
        "select org,(select count(*)::int from questions where job=$1) n from jobs where id=$1 and open for share",
        [b.id],
      );
      conflict(job, "This posting is closed.");
      const p = await d.one("select * from profiles where uid=$1", [u.id]);
      const resume = d.read(p?.resume, "profile:" + u.id);
      check(resume.length >= 30, "Add a resume before applying.");
      check(Array.isArray(b.answers) && b.answers.length === job.n);
      const answers = b.answers.map((a) => str(a, 2500));
      const { id } = await d.one(
        "insert into applications(job,candidate,created,headline,skills,consented) values($1,$2,$3,$4,$5,$3) returning id",
        [b.id, u.id, Date.now(), p.headline, p.skills],
      );
      await d.run("update applications set resume=$1 where id=$2", [
        d.seal(resume, "app:" + id),
        id,
      ]);
      await addAnswers(d, id, answers);
      await d.run("insert into queue(app) values($1)", [id]);
      return { id, org: job.org };
    });
    await emit("application", u.id, result.org);
    return { id: result.id };
  }
  if (["schedule", "decision", "retry"].includes(action)) {
    owns(org);
    const candidate = await db.tx(async (d) => {
      const a = await d.one(
        "select a.*,j.minutes from applications a join jobs j on a.job=j.id where a.id=$1 and j.org=$2 for update of a",
        [b.id, u.id],
      );
      owns(a);
      conflict(
        ["Reviewed", "Needs review"].includes(a.state),
        "Application not ready for this action.",
      );
      conflict(
        !(await d.one(
          "select id from rounds where app=$1 and state in ('Scheduled','Active','Pending')",
          [a.id],
        )),
        "Finish or cancel the current round first.",
      );
      if (action === "retry") {
        if (b.round != null) {
          check(validId(b.round));
          conflict(
            await d.run(
              "update rounds set state='Pending' where id=$1 and app=$2 and state='Needs review'",
              [b.round, a.id],
            ),
          );
        } else
          conflict(
            await d.run(
              "update applications set state='Pending' where id=$1 and state='Needs review'",
              [a.id],
            ),
          );
        await d.run("insert into queue(app,round) values($1,$2)", [
          a.id,
          b.round,
        ]);
      } else if (action === "decision") {
        check(["Declined", "Hired"].includes(b.decision));
        await d.run("update applications set state=$1 where id=$2", [
          b.decision,
          a.id,
        ]);
      } else {
        const coding = b.kind === "Coding";
        check(coding || b.kind === "Interview");
        const time = b.time ?? Date.now(),
          minutes = coding ? b.minutes : a.minutes;
        check(
          [10, 15, 20, 30, 45, 60, 90].includes(minutes) &&
            validId(time) &&
            time >= Date.now() - 60000 &&
            time < Date.now() + 31536000000,
          "Choose a valid start time and duration.",
        );
        await d.run(
          "insert into rounds(app,kind,scheduled,minutes,task) values($1,$2,$3,$4,$5)",
          [a.id, b.kind, time, minutes, coding ? str(b.task, 4500, 20) : ""],
        );
      }
      return a.candidate;
    });
    await emit("application", u.id, candidate);
    return {};
  }
  return roundAction(ctx);
}
