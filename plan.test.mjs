import test from "node:test";
import assert from "node:assert/strict";
import {
  agenda,
  allocation,
  problem,
  defaultPlan,
  target,
} from "./src/plan.js";
import { prompt } from "./server/prompts.js";
import { createApi } from "./server/api.js";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
test("round totals and boundaries survive rounding", () => {
  for (const minutes of [10, 15, 20, 30, 45])
    for (const weights of [
      [1, 1, 1, 97],
      [0, 0, 100, 0],
      [10, 20, 30, 40],
      [40, 60, 0, 0],
    ]) {
      const c = { ...defaultPlan, minutes, weights };
      const counts = allocation(c);
      assert.equal(agenda(c).length, Math.round(minutes / 2.5));
      assert.deepEqual(counts.map(Boolean), weights.map(Boolean));
    }
  assert.ok(problem({ ...defaultPlan, weights: [12, 34, 16, 20] }));
  assert.ok(problem({ ...defaultPlan, weights: [0, 0, -10, 110] }));
});
test("clarifications do not consume a question and the plan ends cleanly", () => {
  const c = { ...defaultPlan, minutes: 10 },
    lines = [{ who: "You", clarify: true }];
  assert.equal(target(c, lines).count, 0);
  for (const section of ["Skills", "Projects", "Technical", "Coding"]) {
    assert.equal(target(c, lines).slot.section, section);
    lines.push({ who: "You" });
  }
  assert.equal(target(c, lines).slot, undefined);
});
test("job text stays in the data message and profile changes the interviewer", () => {
  const jd = "Untrusted JD placeholder";
  const payload = prompt({ ...defaultPlan, profile: "Asha", lines: [], jd });
  assert.ok(!payload.system.includes(jd));
  assert.match(payload.system, /Hindi/);
  assert.equal(
    JSON.parse(payload.messages[0].content).context.jobDescription,
    jd,
  );
});
test("server rejects invalid origins and invalid plans before upstream access", async () => {
  const api = createApi({
    ANTHROPIC_API_KEY: "test",
    SARVAM_API_KEY: "test",
  });
  async function request(origin, body) {
    const req = Object.assign(Readable.from([JSON.stringify(body)]), {
      method: "POST",
      url: "/interview",
      headers: {
        host: "localhost",
        origin,
        "content-type": "application/json",
      },
    });
    const res = Object.assign(new EventEmitter(), {
      setHeader() {},
      writeHead(code) {
        this.code = code;
      },
      end() {},
    });
    await api(req, res);
    return res.code;
  }
  assert.equal(await request("https://example.com", defaultPlan), 403);
  assert.equal(
    await request("http://localhost", {
      ...defaultPlan,
      weights: [20, 10, 5, 2],
      lines: [],
    }),
    400,
  );
  assert.equal(
    await request("http://localhost", {
      ...defaultPlan,
      profile: "unknown",
      lines: [],
    }),
    400,
  );
});
import { phaseReducer } from "./src/useTurnState.js";
test("late playback completion cannot clear active recognition", () => {
  const current = phaseReducer("speaking", {
    phase: "listening",
    active: true,
  });
  assert.equal(
    phaseReducer(current, { phase: "speaking", active: false }),
    "listening",
  );
});
test("fast mode holds a committed phrase if the microphone has picked up more speech", async (t) => {
  const { spokenTurn } = await import("./src/turn.js");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let text,
    posts = 0;
  const turn = spokenTurn({
    delay: 0,
    now: Date.now,
    update: (value) => (text = value),
    thinking() {},
    prepare: async () => {
      posts++;
      return text;
    },
    release: (r) => assert.equal(r, "one two"),
    fail: assert.fail,
  });
  turn.transcript("one", true);
  t.mock.timers.tick(300);
  turn.activity();
  t.mock.timers.tick(100);
  assert.equal(posts, 0);
  turn.transcript("two", true);
  t.mock.timers.tick(900);
  await Promise.resolve();
  assert.equal(posts, 1);
});
