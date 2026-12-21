import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
mkdirSync(".cadence", { recursive: true, mode: 0o700 });
const file = ".cadence/services.env";
if (!existsSync(file))
  writeFileSync(
    file,
    ["PG_SECRET", "CACHE_SECRET", "FIELD_KEY", "APP_SECRET"]
      .map((k) => k + "=" + randomBytes(32).toString("hex"))
      .join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
