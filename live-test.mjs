import { practiceLogin } from "./tests/practice-login.mjs";
import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--mute-audio",
  ],
});
try {
  const p = await b.newPage();
  let calls = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/interview")) {
      calls++;
      console.log(
        "Request",
        calls,
        "turn length",
        r.postDataJSON().lines.at(-1)?.text.length,
        Date.now(),
      );
    }
  });
  p.on("response", (r) => {
    if (r.url().includes("/api/"))
      console.log(r.url().split("/").pop(), r.status());
  });
  p.on("pageerror", (e) => console.log(e.name));
  const spoken = process.argv.includes("--spoken");
  if (spoken)
    await p.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext({ sampleRate: 16000 });
        await ctx.resume();
        const dest = ctx.createMediaStreamDestination();
        const response = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "I built a dashboard using React to display live sales data. We had slow queries at first. I added a cache and reduced the load time by half.",
          }),
        });
        const samples = new Int16Array(await response.arrayBuffer());
        const buf = ctx.createBuffer(1, samples.length, 24000);
        buf.copyToChannel(
          Float32Array.from(samples, (x) => x / 32768),
          0,
        );
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(dest);
        window.audioEnd = performance.now() + 2000 + buf.duration * 1000;
        src.onended = () => {
          window.finishedAt = performance.now();
        };
        src.start(ctx.currentTime + 2);
        const schedule = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.replyAt ??=
            performance.now() +
            Math.max(0, args[0] - this.context.currentTime) * 1000;
          return schedule.apply(this, args);
        };
        return dest.stream;
      };
    });
  p.on("websocket", (ws) => {
    if (ws.url().includes("/api/listen"))
      ws.on("framereceived", ({ payload }) => {
        const m = JSON.parse(payload);
        console.log(m.type, m.text?.length, Date.now());
      });
  });
  await p.goto(
    new URL("/#practice", process.env.BASE_URL || "http://127.0.0.1:5174").href,
  );
  await practiceLogin(p);
  await p.getByText(/Claude \+ Sarvam/).waitFor({ timeout: 4000 });
  if (process.argv.includes("--practice")) {
    await p.getByTitle("Settings", { exact: true }).click();
    await p.getByRole("checkbox").check();
    await p.getByTitle("Close").click();
    await p.getByText("Start interview").click();
    await p.getByText(/Speaking…/).waitFor({ timeout: 12000 });
    console.log("Sarvam playback started");
  } else {
    if (process.argv.includes("--fast")) {
      await p.getByTitle("Settings", { exact: true }).click();
      await p.getByLabel("Response mode").selectOption("Fast");
      await p.getByTitle("Close").click();
    }
    await p.getByTitle("Mute microphone").click();
    await p.getByText("Start interview").click();
    await p.getByRole("button", { name: "I’m ready" }).click();
    try {
      await p
        .getByText(/Speaking…/)
        .or(p.locator(".error"))
        .waitFor({ timeout: 25000 });
      if (await p.locator(".error").count()) throw Error();
      console.log("Opening audio started");
      await p
        .getByText(/Speaking…/)
        .waitFor({ state: "hidden", timeout: 22000 });
      if (spoken) await p.getByTitle("Unmute microphone").click();
      else {
        await p.fill("form input", "I built a dashboard using React.");
        await p.getByTitle("Send").click();
      }
      await p.getByText(/Turn detected/).waitFor({ timeout: 35000 });
      console.log(await p.getByText(/Turn detected/).innerText());
      if (spoken) {
        const ms = await p.evaluate(() =>
          Math.round(window.replyAt - window.finishedAt),
        );
        console.log("Synthetic audio end to playback scheduled (ms)", ms);
        if (!Number.isFinite(ms) || ms < 0)
          throw Error("Playback overlapped the candidate");
        await p.getByText(/half/i).first().waitFor({ timeout: 1500 });
      }
      console.log("Interview requests including opening", calls);
      if (calls < 2 || calls > 3 || (await p.locator(".error").count()))
        throw Error("Unexpected requests or fallback");
      await p.getByText("End interview", { exact: true }).click();
      await p.getByText("End and review").click({ timeout: 3000 });
    } catch {
      console.log(
        "Live test incomplete",
        (
          await p
            .locator(".error")
            .textContent({ timeout: 500 })
            .catch(() => "")
        )?.replace(/sk-\S+/g, "[hidden]"),
      );
      process.exitCode = 1;
    }
  }
} finally {
  await b.close();
}
