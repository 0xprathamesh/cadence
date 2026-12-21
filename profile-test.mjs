import { practiceLogin } from "./tests/practice-login.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  args: ["--mute-audio"],
});
try {
  const p = await b.newPage({ viewport: { width: 390, height: 840 } });
  p.setDefaultTimeout(15000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto("http://127.0.0.1:5174/#practice");
  await practiceLogin(p);
  await p.getByText(/Claude \+ Sarvam/).waitFor();
  await p.getByTitle("Choose interviewer").click();
  for (const [locale, name] of [
    ["Indian English", "Tara"],
    ["Indian English", "Rishi"],
    ["English", "Evan"],
    ["Hindi", "Asha"],
    ["Hindi", "Kabir"],
  ]) {
    await click(locale);
    await p.locator(".person").filter({ hasText: name }).click();
    const req = p.waitForResponse((r) => r.url().endsWith("/api/voice"));
    await click("Preview voice");
    const r = await req;
    console.log(name, r.status(), (await r.body()).length);
    assert.equal(r.status(), 200);
    await click("Stop preview");
  }
  await click("Interview with Kabir");
  await p.getByTitle("Mute microphone").click();
  await click("Start interview");
  await p.getByRole("button", { name: "I’m ready" }).click();
  await p.getByText("Live transcript").waitFor();
  const opening = await p.locator(".scroll p").first().innerText();
  assert.match(opening, /क|ह|न/);
  console.log("Hindi opening verified");
  await p.locator(".scroll p").nth(1).waitFor({ timeout: 40000 });
  console.log("Hindi check-in verified");
  await click("End interview");
  await click("End and review");
} finally {
  await b.close();
}
