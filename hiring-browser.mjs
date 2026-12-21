import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = "http://127.0.0.1:4178/";
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  args: ["--disable-gpu"],
});
const tag = Date.now().toString();
const org = await browser.newPage({ viewport: { width: 1360, height: 900 } }),
  person = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
async function join(p, kind) {
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", async (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  await p.goto(url);
  await p.getByText("Get started").waitFor();
  await p.screenshot({ path: "/tmp/cadence-" + kind + ".png" });
  await p.getByRole("button", { name: "Next turn" }).click();
  await p.getByText("Candidate", { exact: true }).waitFor();
  await p.getByRole("button", { name: "Next turn" }).click();
  await p.getByRole("button", { name: "Restart example" }).click();
  await p.getByText("Explore jobs", { exact: true }).click();
  await p.getByLabel("Search jobs").waitFor();
  await p.screenshot({ path: "/tmp/cadence-board-" + kind + ".png" });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.getByRole("link", { name: "Cadence", exact: true }).click();
  await p.getByText("Explore jobs", { exact: true }).waitFor();
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p
    .getByText(kind === "org" ? "I’m hiring" : "Get started", { exact: true })
    .click();
  await p
    .getByLabel(kind === "org" ? "Organization name" : "Full name")
    .fill(kind === "org" ? "Atlas " + tag : "Tester " + tag);
  await p.getByLabel("Email address").fill(kind + tag + "@example.com");
  await p.getByLabel("Password").fill("test-only-" + tag);
  await p.getByText("Create account", { exact: true }).click();
}
const click = (page, text) =>
  page.getByText(text, { exact: true }).first().click();
try {
  await Promise.all([join(org, "org"), join(person, "person")]);
  await click(org, "Post a job");
  await org.getByLabel("Job title").fill("React Engineer " + tag);
  await org.getByLabel("Location", { exact: true }).fill("Pune");
  await org.getByLabel("Skills", { exact: true }).fill("React, testing");
  await org
    .getByLabel("Job description")
    .fill(
      "Build accessible web checkout forms in React and write component tests for the customer journey.",
    );
  await org
    .getByLabel("question 1", { exact: true })
    .fill("How did you test your checkout form?");
  await org
    .getByLabel("criterion 1", { exact: true })
    .fill("React UI implementation");
  await org.getByLabel("criterion 2", { exact: true }).fill("Testing");
  await org.screenshot({ path: "/tmp/cadence-create.png" });
  await click(org, "Review job");
  await org.screenshot({ path: "/tmp/cadence-preview.png" });
  assert(
    !/Screening criteria|React UI implementation/.test(
      await org.locator("dialog").innerText(),
    ),
  );
  await click(org, "Publish job");
  await click(org, "View applicants");
  const source = await browser.newPage();
  await source.setContent(
    "<p>Developed React checkout forms with accessible labels and component tests for keyboard navigation.</p>",
  );
  const buffer = await source.pdf();
  await source.close();
  await person
    .locator("input[type=file]")
    .setInputFiles({ buffer, mimeType: "application/pdf", name: "resume.pdf" });
  await person.waitForFunction(() =>
    document.querySelector("textarea")?.value.includes("React checkout"),
  );
  await click(person, "Save profile");
  await person.getByText(/Profile saved/).waitFor();
  await person.reload();
  await person.getByRole("button", { name: "Menu", exact: true }).click();
  await click(person, "All jobs");
  await click(person, "React Engineer " + tag);
  assert.equal(await person.getByText("Screening criteria").count(), 0);
  await person
    .getByLabel("How did you test your checkout form?")
    .fill(
      "I wrote React Testing Library tests to check form validation with keyboard-only navigation.",
    );
  await person.screenshot({ path: "/tmp/cadence-role.png" });
  await person.getByRole("checkbox").check();
  await click(person, "Submit application");
  await person
    .getByText(/Screening|Screened|Needs review/)
    .first()
    .waitFor();
  await org.reload();
  await org.getByText("Tester " + tag, { exact: true }).waitFor();
  await org.screenshot({ path: "/tmp/cad-pipeline.png" });
  await click(org, "Tester " + tag);
  await org
    .getByText("Approve & schedule", { exact: true })
    .waitFor({ timeout: 100000 });
  await org.getByLabel("Evidence question").fill("Which React experience?");
  await click(org, "Ask");
  await org.getByText("A submitted example.").waitFor();
  await org.screenshot({ path: "/tmp/cadence-application.png" });
  console.log("Screening:", await org.getByText("AI assessment").count());
  await click(org, "Approve & schedule");
  await org.getByText("Cancel invitation").waitFor();
  await person.reload();
  await person.locator(".nextMeet").click();
  await click(person, "View invitation");
  await person.route("**/api/v1/rounds/*/speech", (r) =>
    r.fulfill({ body: Buffer.alloc(12000) }),
  );
  await person.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () =>
      new AudioContext().createMediaStreamDestination().stream;
    window.WebSocket = class {
      constructor() {
        window.mic = this;
      }
      close() {}
      send() {}
    };
  });
  await click(person, "Join with voice");
  await person.getByText("Listening…").waitFor({ timeout: 14000 });
  await person.evaluate(() =>
    window.mic.onmessage({
      data: JSON.stringify({ type: "final", text: "React DevTools" }),
    }),
  );
  await person.locator(".dialogue>div").nth(2).waitFor({ timeout: 13000 });
  await click(person, "End & submit");
  await person.getByText("Round ended").waitFor();
  await person.reload();
  await click(person, "Back to applications");
  await person.getByRole("heading", { name: "Applied jobs" }).waitFor();
  await org.reload();
  await org
    .getByText("Approve & schedule", { exact: true })
    .waitFor({ timeout: 100000 });
  await click(org, "Coding");
  await org
    .getByLabel("Proctored challenge")
    .fill("Write a function that removes duplicate words from a list.");
  await click(org, "Approve & schedule");
  await org.getByText("Cancel invitation").waitFor();
  await person.reload();
  await click(person, "View invitation");
  await person.getByText("Share entire screen").waitFor();
  await person.evaluate(() => {
    // Supply synthetic frames. Do not access the desktop during tests.
    Object.defineProperty(screen, "isExtended", {
      get: () => window.extended ?? false,
    });
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const stream = canvas.captureStream(1);
      const track = stream.getVideoTracks()[0];
      track.getSettings = () => ({ displaySurface: "monitor" });
      canvas.getContext("2d").fillRect(100, 100, 20, 20);
      return stream;
    };
    window.extended = true;
  });
  await click(person, "Share entire screen");
  await person.getByText(/only one display/).waitFor();
  await person.evaluate(() => (window.extended = false));
  async function begin() {
    await click(person, "Share entire screen");
    await click(person, "Enter fullscreen & begin");
    await person.getByLabel("Solution").waitFor();
  }
  await begin();
  await person
    .getByLabel("Solution")
    .fill("function unique(items) { return [...new Set(items)] }");
  await person.getByText("Saved", { exact: true }).waitFor();
  await org.reload();
  await org.getByAltText("Live shared display").waitFor();
  await person.evaluate(() => window.dispatchEvent(new Event("blur")));
  await person.getByText("Round paused").waitFor();
  await begin();
  assert.match(await person.getByLabel("Solution").inputValue(), /new Set/);
  await click(person, "Submit solution");
  await person.getByText("Round ended").waitFor();
  await org.reload();
  await org.getByText(/proctoring events/).waitFor();
  await org.getByText("AI assessment").nth(2).waitFor({ timeout: 45000 });
  assert.deepEqual(errors, []);
  console.log(
    "Hiring flow, automatic voice turn, PDF import and coding submission passed",
  );
} catch (e) {
  console.log(errors);
  for (const p of [org, person])
    console.log(p.url(), (await p.locator("body").innerText()).slice(-550));
  throw e;
} finally {
  await browser.close();
}
