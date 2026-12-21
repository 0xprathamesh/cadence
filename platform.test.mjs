import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { pathFor, routeOf } from "./src/routes.js";
import { endpoint } from "./src/endpoints.js";
import { vault } from "./server/platform/db.js";
import { price } from "./server/platform/usage.js";
import { isCheckIn } from "./src/profiles.js";
test("old deep links preserve IDs and resolve to canonical pages", () => {
  for (const route of [
    "home",
    "jobs",
    "create",
    "app/1",
    "job/92",
    "dashboard/3",
    "room/15",
    "calendar",
    "profile/4",
    "admin",
    "usage",
    "employer",
    "register/7",
    "practice",
  ]) {
    assert.equal(routeOf(pathFor("#" + route)), route);
  }
  assert.equal(routeOf("/admin/5"), "missing");
  assert.equal(pathFor("#app/1"), "/hiring/applications/1");
  assert.equal(endpoint("answer", { id: 4 }).url, "/api/v1/rounds/4/answers");
});
test("encrypted fields authenticate both ciphertext and owning record", () => {
  const v = vault(randomBytes(32).toString("hex"));
  const encrypted = v.seal("sensitive", "app:1");
  assert.equal(v.read(encrypted, "app:1"), "sensitive");
  assert.throws(() => v.read(encrypted, "app:2"));
  encrypted[30] ^= 1;
  assert.throws(() => v.read(encrypted, "app:1"));
});
test("meter native rates, cached tokens, USD and credits independently", () => {
  assert.equal(price("claude-haiku-5-5", 10000, 1000).credits, 0.15);
  assert.equal(price("gpt-5.4-mini", 1000000, 0, 1000000).usd, 0.075);
  assert.equal(price("saaras:v3", 60000).native, 0.49);
  assert.equal(price("bulbul:v3", 3000, 0, 0, 90).credits, 10);
  assert.equal(price("eleven_flash_v2_5", 1000).usd, 0.04);
  assert.throws(() => price("bulbul:v3", -1));
});
test("speech accepts check-ins only from the assigned profile language", () => {
  assert.ok(
    isCheckIn("Aria", "Are you still there? I’ll wait until you’re ready."),
  );
  assert.equal(
    isCheckIn("Asha", "Are you still there? I’ll wait until you’re ready."),
    false,
  );
  assert.equal(isCheckIn("Evan", "Unrelated speech"), false);
});
