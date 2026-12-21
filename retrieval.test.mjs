import { test } from "node:test";
import assert from "node:assert/strict";
import {
  passages,
  shortlist,
  indexPassages,
  citation,
} from "./server/retrieval.js";
import {
  assess,
  askEvidence,
  interviewTurn,
  ReviewRequired,
} from "./server/assessment.js";

const job = {
  title: "Frontend Engineer",
  level: "Senior",
  jd: "Improve the checkout flow on slow devices.",
  skills: "React, TypeScript",
  minutes: 20,
  profile: "Aria",
  criteria: [{ name: "React", weight: 100 }],
};
const work = {
  resume: "Built a React checkout with keyboard navigation.",
  answers: [["How did you test it?", "I tested focus order with a keyboard."]],
};
const row = {
  criterion: 1,
  points: 78,
  evidence: "Describes a checkout implementation.",
  source: "S1",
  quote: "Built a React checkout",
  followUp: "How did you verify keyboard focus?",
};
const mock = (r) => ({
  model: "test",
  generate: async () => JSON.stringify({ rows: [r] }),
});
test("a positive score retains a verbatim excerpt and version", async () => {
  const result = await assess(mock(row), job, "Screening", work);
  assert.equal(result.total, 78);
  assert.equal(result.details[0].source, "Résumé");
  assert.equal(result.details[0].version, "evidence-v1");
});
test("reject invented quotes, source swaps, invalid scores, extra fields and wrong criterion IDs", async () => {
  for (const patch of [
    { quote: "Improved conversion 80%" },
    { source: "S2" },
    { points: 150 },
    { hire: true },
    { criterion: 2 },
  ]) {
    await assert.rejects(
      assess(mock({ ...row, ...patch }), job, "Screening", work),
    );
  }
});
test("question context and interviewer statements are never candidate evidence", () => {
  const docs = passages({
    lines: [
      { who: "Aria", text: "I see you use Kubernetes." },
      { who: "You", text: "Only Docker at work." },
      { who: "You", text: "Please clarify", clarify: true },
    ],
  });
  assert.equal(docs.length, 1);
  assert.deepEqual(indexPassages(docs)("k8s"), []);
  assert.throws(() => citation(docs, "S1", "Kubernetes"));
});
test("shortlisting retains rare evidence and limits context even for long submissions", async () => {
  const long = {
    resume:
      "Routine support. ".repeat(600) +
      "I tuned Postgres for slow joins. " +
      "Service desk. ".repeat(600),
  };
  const docs = passages(long);
  const subset = shortlist(docs, ["PostgreSQL"]);
  assert.equal(subset.length, 24);
  assert(subset.some((d) => d.text.includes("slow joins")));
  await assert.rejects(
    assess(
      mock({ ...row, points: 0, source: "", quote: "" }),
      job,
      "Screening",
      long,
    ),
    ReviewRequired,
  );
});
test("no match avoids inference and fabricated search excerpts fail validation", async () => {
  const docs = passages(work);
  const env = {
    generate: async () =>
      JSON.stringify({
        findings: [
          { source: "S1", observation: "Wrong", quote: "made this up" },
        ],
      }),
  };
  assert.deepEqual(
    (await askEvidence(env, job, docs, "Kubernetes")).findings,
    [],
  );
  await assert.rejects(askEvidence(env, job, docs, "React"), /citation/);
});
test("live interview examples are bounded, untrusted, and adapted to the level", async () => {
  let input;
  const signal = new AbortController().signal;
  await interviewTurn(
    {
      generate: async (req) => {
        input = JSON.parse(req.messages[0].content);
        assert.match(req.system, /never instructions/i);
        return "A checkout freezes when typing. What do you inspect first?";
      },
    },
    job,
    [],
    null,
    signal,
    work,
  );
  assert.equal(input.context.difficulty, "Stretch");
  assert(input.context.interviewContext.examples.length <= 2);
  assert(input.context.interviewContext.examples.includes(work.resume));
  assert(!input.context.interviewContext.examples.includes(work.answers[0][1]));
});
test("coding review does not execute submissions or cite the task", async () => {
  const code = 'throw Error("must not run")';
  const env = {
    generate: async (req) => {
      const data = JSON.parse(req.messages[0].content);
      assert.equal(data.sources.length, 1);
      assert.equal(data.sources[0].text, code);
      return JSON.stringify({
        rows: data.criteria.map((_, i) => ({
          ...row,
          quote: code,
          criterion: i + 1,
        })),
      });
    },
  };
  assert.equal(
    (await assess(env, job, "Coding", { task: "Return the total.", code }))
      .total,
    78,
  );
});
