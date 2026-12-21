import { password } from "./db.js";
import { appendFileSync } from "node:fs";
let input = "";
for await (const chunk of process.stdin) input += chunk;
const secret = input.trim();
if (secret.length < 10) throw Error("Bootstrap password required");
appendFileSync(
  ".cadence/services.env",
  "BOOTSTRAP_HASH=" + (await password(secret)) + "\n",
  { mode: 0o600 },
);
