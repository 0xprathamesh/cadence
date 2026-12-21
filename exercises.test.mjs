import test from "node:test";
import assert from "node:assert/strict";
import { defaultPlan, agenda } from "./src/plan.js";
import { question } from "./src/voice.js";
import { prompt } from "./server/prompts.js";
import { parseReply } from "./server/api.js";

const plan = { ...defaultPlan, exerciseSeed: 1 };
const payload = (opts) =>
  JSON.parse(prompt({ ...plan, lines: [], ...opts }).messages[0].content);
test("practice and live sessions use the same case across a turn", () => {
  const first = payload({}).slot.sampleTask;
  assert.match(first, /delivery note/);
  assert.ok(question(plan, 0).includes(first));
  assert.notEqual(question(plan, 0), question(plan, 0, 0));
  assert.match(question({ ...plan, profile: "Asha" }, 0), /मिट/);
  assert.equal(
    payload({ role: "Data Analyst", skills: "SQL" }).slot.sampleTask,
    undefined,
  );
  assert.equal(
    payload({ lines: [{ who: "You", clarify: true }] }).slot.sampleTask,
    undefined,
  );
});
test("adaptive and fast paths agree on the next exercise across rounds", () => {
  const lines = [];
  for (const [i, slot] of agenda(plan).entries()) {
    const current = payload({ lines }).slot;
    assert.equal(current.section, slot.section);
    assert.ok(current.sampleTask);
    if (i) {
      assert.deepEqual(payload({ lines, evaluate: true }).nextSlot, current);
      assert.deepEqual(
        payload({ lines: lines.slice(0, -1), ahead: true }).slot,
        current,
      );
    }
    lines.push({ who: "You", text: "Test answer" });
  }
});
test("control punctuation stays out of speech and the transcript", () => {
  for (const tag of ["PROBE. ", "PROBE: ", "PROBE — "])
    assert.deepEqual(
      parseReply(tag + "Where would you look?", { evaluate: true }),
      { probe: true, text: "Where would you look?" },
    );
  assert.deepEqual(parseReply("NEXT. ", { evaluate: true }), {
    fallback: true,
  });
  assert.equal(parseReply(". Which row?", {}).text, "Which row?");
  assert.equal(parseReply(".map returns what?", {}).text, ".map returns what?");
});
import { opening } from "./server/prompts.js";
test("standard frontend starts with a visible bug, custom sessions keep their own brief", () => {
  const c = { ...plan, lines: [] };
  assert.match(opening(c), /shipping speed erases the delivery note/);
  for (const patch of [
    { jd: "Build React dashboards" },
    { difficulty: "Stretch" },
    { level: "Lead" },
    { lines: [{ who: "Aria" }] },
    { ahead: true },
  ])
    assert.equal(opening({ ...c, ...patch }), undefined);
});
