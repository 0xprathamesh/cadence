import { practiceLogin } from "./tests/practice-login.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  args: ["--disable-gpu"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 880 } });
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/status", (r) => r.fulfill({ json: { live: false } }));
  await p.goto(
    new URL("/#practice", process.env.BASE_URL || "http://127.0.0.1:5174/")
      .href,
  );
  await p.getByText("Sign in to start a private practice interview.").waitFor();
  assert.equal(await p.locator("canvas").count(), 0);
  await practiceLogin(p);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.waitForSelector("canvas");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "/tmp/cadence-main.png" });
  await p.getByLabel("Job title").fill("Product Manager");
  await p.getByLabel("Skills percentage").fill("50");
  assert(await p.getByText("Start interview").isDisabled());
  await p.getByLabel("Mix preset").selectOption("Balanced");
  await click("10");
  await click("Toggle voice");
  await click("Start interview");
  await p.fill("form input", "Our team launched a product.");
  await click("Send");
  for (const answer of ["I chose the rollback.", "We measured errors."]) {
    await p.fill("form input", answer);
    await click("Send");
  }
  await p.getByLabel("Code editor").fill("return [...new Set(ids)]");
  await p.screenshot({ path: "/tmp/cadence-code.png", fullPage: true });
  await click("Submit solution");
  await p.getByText("Practice notes").waitFor();
  await p.reload();
  await click("History");
  await p.getByText("Product Manager", { exact: true }).waitFor();
  assert(
    !(await p.evaluate(() =>
      Object.entries(localStorage)
        .filter(([k]) => k.startsWith("cadence-practice:"))
        .some(([, v]) => v.includes("Product Manager")),
    )),
  );
  const base = new URL(p.url()).origin;
  await click("Log out");
  await p.getByRole("link", { name: "Sign in", exact: true }).waitFor();
  await p.goto(base + "/practice");
  await practiceLogin(p, 0);
  await click("History");
  await p
    .getByText(
      "Complete an interview to see your transcript and feedback here.",
    )
    .waitFor();
  await click("Log out");
  await p.getByRole("link", { name: "Sign in", exact: true }).waitFor();
  await p.goto(base + "/jobs");
  const opening = p.locator(".positions a").first();
  const title = await opening.locator("h3").innerText();
  await opening.click();
  await p.getByText("Practise for this role").click();
  await practiceLogin(p);
  assert.equal(await p.getByLabel("Job title").inputValue(), title);
  await click("History");
  await click("Delete session");
  await click("Delete");
  await p.goto(base + "/practice");
  await p.waitForSelector("canvas");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "/tmp/cadence-mobile.png", fullPage: true });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log("Practice and history passed.");
  await p.unroute("**/api/status");
  await p.route("**/api/status", (r) => r.fulfill({ json: { live: true } }));
  await p.route("**/api/interview", (r) =>
    r.fulfill({
      json: {
        text: r.request().postDataJSON().lines.length
          ? "How?"
          : "Tell me about your work.",
      },
    }),
  );
  await p.route("**/api/voice", (r) =>
    r.fulfill({ body: Buffer.alloc(16000) }),
  );
  await p.route("**/api/plan", (r) =>
    r.fulfill({
      json: {
        role: "Database Developer",
        level: "Senior",
        skills: "SQL, Analytics",
        weights: [25, 25, 25, 25],
      },
    }),
  );
  await p.route("**/api/review", (r) =>
    r.fulfill({
      json: {
        summary: "Focus on SQL.",
        rounds: [
          {
            section: "Skills",
            evidence: "A dashboard example",
            next: "Add a performance metric.",
          },
        ],
        exercise: "Explain the query plan.",
      },
    }),
  );
  await p.reload();
  await p.getByText(/Claude/).waitFor();
  await click("Use example");
  await click("Suggest plan with Claude");
  await p.getByText(/Suggested role/).waitFor();
  assert.equal(
    await p.getByLabel("Job title").inputValue(),
    "Database Developer",
  );
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));

  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () =>
      new AudioContext().createMediaStreamDestination().stream;
    window.WebSocket = class {
      constructor() {
        window.micSocket = this;
      }
      close() {}
      send() {}
    };
  });
  let interviewCalls = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/interview")) interviewCalls++;
  });
  await click("Start interview");
  assert.equal(interviewCalls, 0);
  assert.equal(
    await p.getByLabel("Pause after you speak").inputValue(),
    "3000",
  );

  await p.getByRole("button", { name: "I’m ready" }).click();
  await p.waitForFunction(() => window.micSocket?.onmessage !== undefined);
  await p.getByText("Speaking…").waitFor({ state: "hidden" });
  await p.waitForTimeout(600);
  for (const text of ["Not at all", "Okay", "Hello"]) {
    await p.evaluate((text) => {
      for (const event of [{ type: "start" }, { type: "final", text }])
        window.micSocket.onmessage({ data: JSON.stringify(event) });
    }, text);
  }
  await p.waitForTimeout(3200);
  assert.equal(interviewCalls, 1);
  assert.equal(await p.locator(".scroll p").count(), 1);
  await p.getByText(/Question 1 of/).waitFor();
  console.log("Readiness, 3 second pause and false-start transcript passed.");
  await p.fill("form input", "I built an app.");
  await click("Send");
  await p.getByText(/Turn detected/).waitFor();
  await p.getByText(/I built an app/).waitFor();
  await p.getByText(/How[?]/).waitFor();
  await p.screenshot({ path: "/tmp/cadence-active.png", fullPage: true });
  await click("End interview");
  await click("End and review");
  await p.getByText("Practice notes").waitFor();
  await click("Get feedback");
  await p.getByText("Explain the query plan.").waitFor();
  await p.reload();
  await click("History");
  await p.getByText("Database Developer", { exact: true }).click();
  await p.getByText("Explain the query plan.").waitFor();
  assert.deepEqual(errors, []);
  console.log("Simulated plan, live turns and persisted feedback passed.");
} finally {
  await browser.close();
}
