import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
export function demoAccount(origin, index = 7) {
  const url = new URL(origin);
  assert(
    [
      "http://127.0.0.1:4173",
      "http://127.0.0.1:5174",
      "http://127.0.0.1:4178",
    ].includes(url.origin),
  );
  const suffix = url.port === "4178" ? "-test" : "";
  const row = readFileSync(
    ".cadence/demo-pipeline-v1" + suffix + ".tsv",
    "utf8",
  ).split("\n")[index + 1];
  const [, , email, password] = row.split("\t");
  return { email, password };
}
export async function practiceLogin(p, index) {
  const { email, password } = demoAccount(p.url(), index);
  await p.getByLabel("Email address").fill(email);
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForSelector("canvas");
}
