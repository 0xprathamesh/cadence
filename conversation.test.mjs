import test from "node:test";
import assert from "node:assert/strict";
import { spokenTurn } from "./src/turn.js";
import { defaultPlan, target } from "./src/plan.js";
import { lineFor, nextReply } from "./src/session.js";
test("dropdown answer survives both hesitations as a single turn", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let latest,
    requests = 0;
  const releases = [];
  const turn = spokenTurn({
    now: Date.now,
    delay: 0,
    update: (text) => (latest = text),
    thinking() {},
    prepare: async () => {
      requests++;
      return latest;
    },
    release: (r) => releases.push(r),
    fail: assert.fail,
  });
  turn.transcript("Okay. So, it will be accessible, uh...", true);
  t.mock.timers.tick(4300);
  turn.transcript("With mouse only, but...", true);
  t.mock.timers.tick(6000);
  assert.equal(requests, 0);
  turn.transcript("I would add keyboard navigation and test focus.", true);
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(requests, 1);
  assert.deepEqual(releases, [
    "Okay. So, it will be accessible, uh... With mouse only, but... I would add keyboard navigation and test focus.",
  ]);
});
test("after a long hesitation the interviewer waits on the same question", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let hold;
  const turn = spokenTurn({
    now: Date.now,
    update() {},
    thinking: assert.fail,
    prepare: assert.fail,
    release: (r) => (hold = r.hold),
    fail: assert.fail,
  });
  turn.transcript("With mouse only, but...", true);
  t.mock.timers.tick(8000);
  assert.equal(hold, true);
  const c = { ...defaultPlan, minutes: 10 };
  assert.equal(target(c, [{ who: "You", fragment: true }]).count, 0);
});
test("brief answer bypasses prefetched round and stays on current question for a probe", async (t) => {
  const c = { ...defaultPlan, mode: "Fast", minutes: 10 };
  const session = {
    live: true,
    lines: [],
    draft: {
      next: 1,
      promise: Promise.resolve({ text: "Unrelated project question" }),
    },
  };
  const add = (who, text) => session.lines.push(lineFor(session, c, who, text));
  add("Aria", "Where should a React component's state live, and why?");
  add("You", "It states you to leave in local storage.");
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(JSON.parse(init.body).evaluate, true);
    return Response.json({
      probe: true,
      text: "Which component owns the value during rendering?",
    });
  });
  const reply = await nextReply(session, c, new AbortController().signal);
  assert.equal(reply.probe, true);
  session.lines.at(-1).probe = reply.probe;
  add("Aria", reply.text);
  assert.equal(session.lines.at(-1).number, 1);
  assert.equal(session.lines.at(-1).section, "Skills");
  add("You", "The parent owns it because two children need it.");
  assert.equal(target(c, session.lines).count, 1);
});
test("Sarvam speech start keeps adjacent finalized phrases together", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  let latest;
  const replies = [];
  const turn = spokenTurn({
    now: Date.now,
    delay: 0,
    update: (text) => (latest = text),
    thinking() {},
    prepare: async () => latest,
    release: (r) => replies.push(r),
    fail: assert.fail,
  });
  turn.transcript("We improved the app.", true);
  t.mock.timers.tick(120);
  turn.speechStart();
  t.mock.timers.tick(1700);
  assert.deepEqual(replies, []);
  turn.transcript("We added caching.", true);
  t.mock.timers.tick(500);
  await Promise.resolve();
  assert.deepEqual(replies, ["We improved the app. We added caching."]);
});
import { recognitionAction } from "./src/recognition.js";
test("short mic fragments do not advance the question after a probe", () => {
  for (const phrase of ["Okay", "Hello", "Not at all", "okay, okay", "हेलो"])
    assert.equal(recognitionAction(phrase), "ignore");
  for (const phrase of ["React.memo", "Use keys", "SQL"])
    assert.equal(recognitionAction(phrase), "answer");
  for (const phrase of [
    "Skip",
    "Please repeat",
    "I would use the React profiler.",
  ])
    assert.equal(recognitionAction(phrase), "answer");
  assert.equal(recognitionAction("Yes", true), "answer");
});
