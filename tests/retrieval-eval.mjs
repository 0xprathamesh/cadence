// Offline regression set. Source text only, no provider requests or database access.
import { indexPassages, passages } from "../server/retrieval.js";
import assert from "node:assert/strict";

const docs = passages({
  resume: "I developed React dashboards for a hospital.",
  skills: "Go, gRPC",
  answers: [
    [
      "How did you improve the product?",
      "Measured mobile latency and removed redundant requests.",
    ],
    ["Discuss a migration.", "Migrated PostgreSQL replicas across regions."],
    [
      "How was the feature released?",
      "Deployed canaries with Kubernetes and checked alerts.",
    ],
    [
      "What did you change?",
      "Added accessibility tests for keyboard navigation.",
    ],
    ["What did you own?", "I led a TypeScript migration spanning 12 modules."],
    [
      "What did you debug?",
      "I debugged a Node.js memory leak using heap snapshots.",
    ],
    ["How did you verify this?", "मैंने भुगतान सेवा की जाँच की।"],
    ["Which system?", "I built a C++ renderer for low-end devices."],
    ["Describe the result.", "I designed new workflows for dispatch leads."],
    ["What did you learn?", "I investigated 504 responses at the API gateway."],
  ],
});
const labels = [
  ["React dashboard", "Résumé"],
  ["Postgres replication", "Answer 2"],
  ["Which metrics did they use for performance?", "Answer 1"],
  ["K8s deployments", "Answer 3"],
  ["a11y testing", "Answer 4"],
  ["TS ownership", "Answer 5"],
  ["NodeJS debugging", "Answer 6"],
  ["भुगतान", "Answer 7"],
  ["C++", "Answer 8"],
  ["design workflows", "Answer 9"],
  ["API 504", "Answer 10"],
  ["gRPC", "Listed skills"],
];
const search = indexPassages(docs);
const ranks = labels.map(
  ([q, label]) => search(q, 3).findIndex((d) => d.source === label) + 1,
);
const metrics = {
  queries: ranks.length,
  top1: ranks.filter((r) => r === 1).length,
  top3: ranks.filter(Boolean).length,
  MRR: ranks.reduce((n, r) => n + (r ? 1 / r : 0), 0) / ranks.length,
};
console.table(metrics);
assert(metrics.top1 >= 11 && metrics.top3 === labels.length);
for (const q of ["COBOL", "GraphQL", "Elixir"])
  assert.equal(search(q).length, 0);
