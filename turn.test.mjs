import test from "node:test";
import assert from "node:assert/strict";
import { spokenTurn } from "./src/turn.js";
function setup(t, delay) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  const drafts = [],
    released = [],
    updates = [];
  const turn = spokenTurn({
    delay,
    now: Date.now,
    update: (text) => updates.push(text),
    thinking() {},
    prepare: async (signal) => {
      drafts.push(signal);
      return updates.at(-1);
    },
    release: (x) => released.push(x),
    fail: assert.fail,
  });
  const tick = async (n) => {
    t.mock.timers.tick(n);
    await Promise.resolve();
  };
  return { turn, tick, drafts, released, updates };
}
test("partial alone finishes despite noise and duplicate packets", async (t) => {
  const { turn, tick, released } = setup(t);
  turn.transcript("I used React");
  await tick(450);
  for (let i = 0; i < 10; i++) {
    turn.activity();
    turn.transcript("I used React");
    await tick(100);
  }
  assert.equal(released.length, 0);
  await tick(2550);
  assert.deepEqual(released, ["I used React"]);
  turn.transcript("I used React.", true);
  await tick(5000);
  assert.equal(released.length, 1);
});
test("new words merge phrases before making a single request", async (t) => {
  const { turn, tick, drafts, released } = setup(t, 8000);
  turn.transcript("I built it", true);
  await tick(4800);
  await tick(3100);
  turn.transcript("with React");
  assert.equal(drafts.length, 0);
  await tick(500);
  turn.transcript("with React.", true);
  await tick(4800);
  await tick(3199);
  assert.equal(released.length, 0);
  await tick(1);
  assert.deepEqual(released, ["I built it with React."]);
  turn.transcript("another answer", true);
  await tick(5000);
  turn.cancel();
  await tick(10000);
  assert.equal(released.length, 1);
});
test("many interim packets and final phrases generate one request", async (t) => {
  const { turn, tick, drafts, released } = setup(t);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 5; i++) {
      turn.activity();
      turn.transcript("phrase " + j + " " + "word ".repeat(i + 1));
      await tick(550);
    }
    turn.transcript("phrase " + j + " finished", true);
    await tick(600);
  }
  assert.equal(drafts.length, 0);
  await tick(1500);
  assert.equal(drafts.length, 1);
  assert.equal(released.length, 1);
});
test("late result for an interrupted turn never plays", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let resolve, signal;
  const turn = spokenTurn({
    now: Date.now,
    update() {},
    thinking() {},
    prepare: (s) => {
      signal = s;
      return new Promise((r) => (resolve = r));
    },
    release: assert.fail,
    fail: assert.fail,
  });
  turn.transcript("the first half", true);
  t.mock.timers.tick(1500);
  turn.transcript("the rest");
  assert.ok(signal.aborted);
  resolve("stale");
  await Promise.resolve();
  turn.cancel();
});
test("empty Claude output returns a labeled practice question without retrying", async (t) => {
  const { createApi } = await import("./server/api.js");
  const { ask } = await import("./src/voice.js");
  const { Readable } = await import("node:stream");
  const { EventEmitter } = await import("node:events");
  const handler = createApi({
    ANTHROPIC_API_KEY: "mock",
    SARVAM_API_KEY: "mock",
  });
  let upstreamCalls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/interview") {
      const req = Readable.from([init.body]);
      Object.assign(req, {
        method: "POST",
        url: "/interview",
        headers: {
          origin: "http://localhost",
          host: "localhost",
          "content-type": "application/json",
        },
      });
      let result;
      const res = Object.assign(new EventEmitter(), {
        setHeader() {},
        writeHead(code) {
          assert.equal(code, 200);
        },
        end(body) {
          result = new Response(body);
        },
      });
      await handler(req, res);
      return result;
    }
    upstreamCalls++;
    return Response.json({
      content: [{ type: "thinking" }],
      stop_reason: "max_tokens",
      usage: { output_tokens: 512 },
    });
  });
  const reply = await ask(
    { abort: new AbortController(), lines: [] },
    {
      ...(await import("./src/plan.js")).defaultPlan,
      jd: "Build React checkout experiences.",
    },
  );
  assert.equal(reply.fallback, true);
  assert.match(reply.text, /React/);
  assert.equal(upstreamCalls, 1);
});
test("a delayed transcript mid-sentence does not start a request", async (t) => {
  const { turn, tick, drafts, released } = setup(t);
  turn.transcript("I built a dashboard");
  await tick(2400);
  assert.equal(drafts.length, 0);
  turn.transcript("I built a dashboard using React");
  await tick(300);
  turn.transcript("I built a dashboard using React.", true);
  await tick(1500);
  assert.equal(drafts.length, 1);
  assert.deepEqual(released, ["I built a dashboard using React."]);
});
import { checkIns } from "./src/profiles.js";
test("silence check-ins give space, pause during activity and stop after three", () => {
  let time = 0;
  const idle = checkIns("en", () => time);
  idle.question();
  const advance = (ms, blocked = false) => {
    time += ms;
    return idle.tick(blocked);
  };
  assert.equal(advance(30000, true), undefined);
  advance(0);
  assert.equal(advance(13999), undefined);
  advance(0, true);
  advance(0);
  assert.equal(advance(13999), undefined);
  assert.match(advance(1), /rephrased/);
  advance(0);
  assert.match(advance(22000), /follow-up/);
  advance(0);
  assert.match(advance(32000), /still there/);
  assert.equal(advance(90000), undefined);
  idle.question();
  advance(0);
  assert.match(advance(14000), /another moment/);
});
