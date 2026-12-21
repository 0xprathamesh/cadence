import { levels } from "../../src/plan.js";
import { profiles } from "../../src/profiles.js";
import { digest } from "./db.js";
export const sessionToken = (req) =>
  digest(
    req.headers.cookie?.match(/(?:^|; *)cadence=([a-f0-9]{64})(?:;|$)/)?.[1] ||
      "",
  );
export async function sessionUser(db, req) {
  return db.one(
    "select u.id,u.email,u.name,u.role,u.rotate from users u join sessions s on s.uid=u.id where token=$1 and expires>$2",
    [sessionToken(req), Date.now()],
  );
}
export { check, owns, conflict, str, jobFields, validId };
function check(ok, message = "Check the form fields.", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function str(v, n, min = 1) {
  check(
    typeof v === "string" && v.trim().length >= min && v.length <= n,
    "Enter between " + min + " and " + n + " characters.",
  );
  return v.trim();
}
const validId = (x) => Number.isSafeInteger(x) && x > 0;
const owns = (v) => check(v, "This record is unavailable.", 403);
const conflict = (v, msg = "This record changed. Refresh and try again.") =>
  check(v, msg, 409);
function jobFields(b) {
  check(
    Array.isArray(b.questions) &&
      b.questions.length <= 10 &&
      Array.isArray(b.criteria) &&
      b.criteria.length > 0 &&
      b.criteria.length <= 10,
  );
  const criteria = b.criteria.map((c) => ({
    name: str(c?.name, 180),
    weight: c.weight,
  }));
  check(
    criteria.every((c) => validId(c.weight)) &&
      criteria.reduce((s, c) => s + c.weight, 0) === 100,
    "Criteria must total 100%.",
  );
  check(
    levels.includes(b.level) &&
      profiles.some((p) => p.name === b.profile) &&
      [10, 15, 20, 30, 45].includes(b.minutes),
  );
  check(
    Number.isInteger(b.threshold) && b.threshold >= 0 && b.threshold <= 100,
  );
  return {
    title: str(b.title, 100),
    location: str(b.location, 100),
    jd: str(b.jd, 5400, 30),
    skills: str(b.skills, 360),
    questions: b.questions.map((q) => str(q, 350)),
    criteria,
    level: b.level,
    profile: b.profile,
    minutes: b.minutes,
    threshold: b.threshold,
  };
}
