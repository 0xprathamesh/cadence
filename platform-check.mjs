// Run only against the isolated integration database and simulated AI server.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { postgres, password } from "./server/platform/db.js";
import { endpoint } from "./src/endpoints.js";
import { chromium } from "playwright";
const origin = "http://127.0.0.1:4178";
const db = postgres({ ...process.env, DB_NAME: "cadence_ui_test" });
const secret = () => randomBytes(24).toString("hex");
function client() {
  let cookie = "";
  return async (action, data = {}, status = 200) => {
    const { method, url, payload } = endpoint(action, data);
    const res = await fetch(origin + url, {
      method,
      headers: { cookie, origin, "content-type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(payload),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    assert.equal(res.status, status, action + " " + res.status);
    if (action === "speech") return res.arrayBuffer();
    return res.json();
  };
}
const org = client(),
  other = client(),
  candidate = client(),
  admin = client();
const temp = secret(),
  replacement = secret();
let browser;
try {
  const fixture = await db.one("select id from users where role='admin'");
  await db.run("update users set hash=$1,rotate=true where id=$2", [
    await password(temp),
    fixture.id,
  ]);
  const user = (role) => ({
    name: "Test " + role,
    email: secret() + "@example.com",
    password: secret(),
    role,
  });
  await Promise.all([
    org("register", user("organization"), 201),
    other("register", user("organization"), 201),
    candidate("register", user("candidate"), 201),
  ]);
  const { user: team } = await org("state");
  const controls = {
    id: team.id,
    llm: "gpt-5.4-mini",
    reviewer: "gpt-5.4",
    voice: "eleven_flash_v2_5",
    version: 0,
  };
  await other("models", controls, 403);
  await other("usage", { team: team.id }, 403);
  await candidate("usage", {}, 403);
  await org("models", controls);
  await org("models", controls, 409);
  const j = await org(
    "publish",
    {
      title: "Engineer",
      location: "Remote",
      level: "Mid-level",
      jd: "Build React forms and test checkout.",
      skills: "React",
      questions: ["What did you ship?"],
      criteria: [{ name: "React", weight: 100 }],
      profile: "Aria",
      minutes: 15,
      threshold: 70,
    },
    201,
  );
  for (const read of [client(), candidate, org]) {
    const { jobs } = await read("state");
    const listing = jobs.find((job) => job.id === j.id);
    assert(listing);
    assert.equal("criteria" in listing, read === org);
    assert.equal("threshold" in listing, read === org);
  }
  await candidate("profile", {
    name: "Test user",
    headline: "",
    skills: "React",
    resume: "My private resume with React testing work.",
  });
  const form = { id: j.id, answers: ["A React checkout"], consent: true };
  const a = await candidate("apply", form, 201);
  await candidate("apply", form, 409);
  assert.equal((await other("state", { detail: a.id })).apps.length, 0);
  const session = { id: a.id, kind: "Interview" };
  for (let i = 0; i < 20; i++) {
    if ((await org("state")).apps[0]?.state === "Reviewed") break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const query = { id: a.id, question: "What React work did they do?" };
  await other("evidence", query, 403);
  await candidate("evidence", query, 403);
  const result = await org("evidence", query);
  assert.equal(result.model, "gpt-5.4");
  assert(result.findings[0].quote.includes("React"));
  const detail = (await org("state", { detail: a.id })).apps[0];
  assert.equal(detail.result.details[0].model, "gpt-5.4");
  assert(detail.result.details[0].quote.includes("React"));
  assert.equal(
    (await org("pipeline", { stage: "screened", q: "React" })).counts.matches,
    1,
  );
  assert.equal((await other("pipeline", { job: j.id })).counts.matches, 0);
  await other("schedule", session, 403);
  await org("schedule", session, 201);
  assert.equal(
    (await org("pipeline", { stage: "interview", sort: "scheduled" })).counts
      .matches,
    1,
  );
  const { id } = (await candidate("state")).apps[0].rounds[0];
  await other("start", { id }, 403);
  const room = await candidate("start", { id });
  await org("models", {
    ...controls,
    llm: "claude-haiku-5-5",
    reviewer: "claude-haiku-5-5",
    voice: "bulbul:v3",
    version: 1,
  });
  await candidate("speech", { id, text: "Not in the interview" }, 403);
  await candidate("speech", { id, text: room.work.lines[0].text });
  await candidate("answer", { id, revision: 0, text: "I would test React." });
  await candidate("answer", { id, revision: 0, text: "Duplicate" }, 409);
  await candidate("finish", { id, revision: 1 });
  assert.equal(
    (await db.one("select reviewer from rounds where id=$1", [id])).reviewer,
    "gpt-5.4",
  );
  const report = await org("usage", { days: 1 });
  assert(
    report.rows.every((r) => r.team === team.id && r.usd > 0 && r.credits > 0),
  );
  assert(report.rows.some((r) => r.provider === "ElevenLabs"));
  assert(report.rows.some((r) => r.provider === "OpenAI"));
  assert(!report.rows.some((r) => r.provider === "Claude"));
  assert(
    !(
      await db.one("select resume from profiles where uid=$1", [
        (await candidate("state")).user.id,
      ])
    ).resume
      .toString()
      .includes("private resume"),
  );
  const email = "admin@cadence.com";
  await admin("login", { email, password: temp });
  await admin("usage", {}, 403);
  await admin("rotate", { password: replacement });
  await admin("login", { email, password: temp }, 401);
  await admin("login", { email, password: replacement });
  assert((await admin("usage", { days: 30 })).teams.length >= 2);
  await admin("schedule", session, 403);
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH ||
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  });
  const p = await browser.newPage({
    viewport: { width: 1360, height: 850 },
    deviceScaleFactor: 0.7,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.goto(origin + "/admin");
  await p.getByLabel("Email address").fill(email);
  await p.getByLabel("Password").fill(replacement);
  await p.getByRole("button", { name: /Sign in/ }).click();
  await p.getByLabel("Team", { exact: true }).selectOption(String(team.id));
  await p.getByText("Team models").waitFor();
  await p.screenshot({ path: "/tmp/cadence-usage.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    "Isolation, password rotation, consent, model pinning, usage totals, duplicate protection and admin UI passed.",
  );
} finally {
  await browser?.close();
  await db.close();
}
