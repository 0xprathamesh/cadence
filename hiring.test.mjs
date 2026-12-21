import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import { openStore } from "./tests/legacy/store.js";
import { hiring } from "./tests/legacy/hiring.js";
import { calculate } from "./server/assessment.js";
const job = {
  title: "Frontend developer",
  jd: "Build checkout and test input validation.",
  skills: "React",
  location: "Remote",
  questions: ["Describe a form you built"],
  criteria: [
    { name: "React", weight: 70 },
    { name: "Testing", weight: 30 },
  ],
  minutes: 15,
  threshold: 70,
  level: "Mid-level",
  profile: "Aria",
};
function client(handler) {
  let cookie = "";
  return async (action, body = {}, status = 200) => {
    const req = Object.assign(
      Readable.from([Buffer.from(JSON.stringify(body))]),
      {
        headers: {
          cookie,
          host: "localhost",
          origin: "http://localhost",
          "content-type": "application/json",
        },
        method: "POST",
        url: "/hire/" + action,
        socket: { remoteAddress: "127.0.0.1" },
      },
    );
    let data;
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      setHeader(k, v) {
        if (k === "Set-Cookie") cookie = v.split(";")[0];
      },
      end(json) {
        data = JSON.parse(json);
      },
    });
    await handler(req, res);
    assert.equal(res.statusCode, status, action + " " + JSON.stringify(data));
    return data;
  };
}
const auth = (name, role = "organization") => ({
  email: name + "@example.com",
  password: "private-test-only",
  role,
  name,
});
test("server computes criterion weights and rejects invented scores", () => {
  const rows = [
    { points: 80, evidence: "test" },
    { points: 30, evidence: "test" },
  ];
  assert.equal(calculate(job.criteria, rows).total, 65);
  assert.throws(() => calculate(job.criteria, []));
  assert.throws(() =>
    calculate(job.criteria, [
      ...rows.slice(0, 1),
      { points: 150, evidence: "x" },
    ]),
  );
});
test("tenant isolation, screening, scheduling, stale responses and coding deadlines", async (t) => {
  const store = openStore({ CADENCE_DIR: ":memory:" }, async () => ({
    total: 77,
    details: [],
  }));
  t.after(() => store.close());
  const api = hiring({}, store, async (env, spec, lines, text) => ({
    lines: [
      ...lines,
      { who: "Aria", text: text ? "Next question" : "Tell me about your form" },
    ],
  }));
  const [o, x, c, guest] = Array.from({ length: 4 }, () => client(api));
  await o("register", auth("team"));
  await x("register", auth("other"));
  await c("register", auth("applicant", "candidate"));
  await o(
    "publish",
    { ...job, criteria: [{ name: "Testing", weight: 99 }] },
    400,
  );
  await c("publish", job, 403);
  await guest("publish", job, 401);
  const j = await o("publish", job);
  assert.equal((await guest("state")).jobs.length, 1);
  await x("toggle", j, 403);
  await c("profile", {
    name: "Alex",
    resume: "A private React resume with some experience.",
    skills: "React",
    headline: "Frontend",
  });
  const application = { ...j, consent: true, answers: ["My example"] };
  const app = await c("apply", application);
  await c("apply", application, 409);
  assert.equal((await x("state", { detail: app.id })).apps.length, 0);
  assert.equal((await o("state")).apps[0].data, undefined);
  assert.match(
    (await o("state", { detail: app.id })).apps[0].data.resume,
    /private/,
  );
  await store.tick();
  assert.equal((await o("state")).apps[0].result.total, 77);
  const invite = { ...app, kind: "Interview" };
  await x("schedule", invite, 403);
  await c("schedule", invite, 403);
  await o("schedule", { ...invite, time: Date.now() + 90000 });
  const scheduled = (await c("state")).apps[0].rounds[0];
  await c("start", { id: scheduled.id }, 409);
  await o("cancel", { id: scheduled.id });
  await o("schedule", invite);
  await o("schedule", invite, 409);
  const { id } = (await c("state")).apps[0].rounds[0];
  await c("start", { id });
  await c("answer", { id, revision: 0, text: "First response" });
  await c("answer", { id, revision: 0, text: "Duplicate" }, 409);
  await c("finish", { id, revision: 1 });
  await store.tick();
  await o("schedule", {
    ...app,
    kind: "Coding",
    minutes: 20,
    task: "Build a form with validation",
  });
  const round = (await c("state")).apps[0].rounds[0];
  assert.ok(!round.task);
  const payload = { id: round.id, revision: 0, code: "return true" };
  await c("start", payload, 400);
  await c("start", { ...payload, sharing: true });
  await c("save", payload, 409);
  await c("frame", { ...payload, image: "data:image/jpeg;base64,AAAA" });
  await x("monitor", payload, 403);
  await c("save", payload);
  await c("event", { ...payload, event: "Focus lost" });
  assert.deepEqual(await o("monitor", payload), {});
  store.run("UPDATE rounds SET deadline=0 WHERE id=?", round.id);
  await c("finish", { ...payload, revision: 1 }, 409);
  await store.tick();
  assert.equal(
    (await o("state", { detail: app.id })).apps[0].rounds[0].work.code,
    "return true",
  );
  await o("decision", { ...app, decision: "Hired" });
  await o("schedule", invite, 409);
  await c("logout");
  assert.equal((await c("state")).user, undefined);
  await c("login", { ...auth("applicant"), password: "wrong-password" }, 401);
  await c("login", auth("applicant"));
  assert.equal((await c("state")).apps[0].state, "Hired");
});
