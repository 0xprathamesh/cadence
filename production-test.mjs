import { demoAccount } from "./tests/practice-login.mjs";
import assert from "node:assert/strict";
import { defaultPlan } from "./src/plan.js";
const origin = process.env.BASE_URL || "http://127.0.0.1:4173";
const auth = await fetch(origin + "/api/v1/sessions", {
  method: "POST",
  headers: { origin, "content-type": "application/json" },
  body: JSON.stringify(demoAccount(origin)),
  redirect: "error",
});
assert(auth.ok);
const cookie = auth.headers.get("set-cookie").split(";")[0];
async function post(endpoint, data) {
  const response = await fetch(origin + "/api/" + endpoint, {
    method: "POST",
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  assert.equal(response.status, 200, endpoint);
  return response.json();
}
for (const path of ["/.env.local", "/vite.config.js", "/server/api.js"]) {
  assert.equal((await fetch(origin + path)).status, 404);
}
const jd =
  "Senior Python developer. Own the design and performance of a PostgreSQL data service. Mentor junior developers. Implement new API endpoints in Python and write pytest integration tests.";
const plan = await post("plan", { jd });
assert.equal(
  plan.weights.reduce((sum, x) => sum + x, 0),
  100,
);
assert.match(plan.skills, /python/i);
console.log("JD plan", plan);
const review = await post("review", {
  ...defaultPlan,
  ...plan,
  lines: [
    {
      who: "Aria",
      section: "Technical",
      text: "How did you investigate a slow endpoint?",
    },
    {
      who: "You",
      section: "Technical",
      text: "I checked the PostgreSQL query plan, found a sequential scan and added an index. I compared p95 latency before and after.",
    },
  ],
});
assert.equal(review.rounds[0]?.section, "Technical");
assert.ok(review.exercise);
console.log("Review returned a focused exercise.");
