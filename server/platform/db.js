import pg from "pg";
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { createClient } from "redis";
const derive = promisify(scrypt);
export const digest = (text) => createHash("sha256").update(text).digest("hex");
export async function password(text, previous) {
  const salt = previous?.split(".")[0] || randomBytes(32).toString("hex");
  const raw = await derive(text, salt, 64);
  return previous
    ? timingSafeEqual(raw, Buffer.from(previous.split(".")[1], "hex"))
    : salt + "." + raw.toString("hex");
}
export function vault(hex) {
  if (!/^[a-f0-9]{64}$/.test(hex)) throw Error("Missing or invalid FIELD_KEY");
  const key = Buffer.from(hex, "hex");
  return {
    seal(text, context) {
      if (text == null) return null;
      const iv = randomBytes(12),
        c = createCipheriv("aes-256-gcm", key, iv);
      c.setAAD(Buffer.from(context));
      const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]);
    },
    read(bytes, context) {
      if (!bytes) return "";
      const d = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
      d.setAAD(Buffer.from(context));
      d.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([
        d.update(bytes.subarray(28)),
        d.final(),
      ]).toString();
    },
  };
}
export function postgres(env, owner = false) {
  const pool = new pg.Pool({
    host: "127.0.0.1",
    port: 55439,
    user: owner ? "cadence_owner" : "cadence_app",
    password: owner ? env.PG_SECRET : env.APP_SECRET,
    database: env.DB_NAME || "cadence",
    max: 16,
    connectionTimeoutMillis: 3500,
    statement_timeout: 12000,
    idle_in_transaction_session_timeout: 15000,
  });
  pool.on("error", (e) => console.error("Postgres", e.code));
  const fields = vault(env.FIELD_KEY);
  const methods = (client) => ({
    ...fields,
    async rows(sql, args = []) {
      return (await client.query(sql, args)).rows;
    },
    async one(sql, args = []) {
      return (await client.query(sql, args)).rows[0];
    },
    async run(sql, args = []) {
      return (await client.query(sql, args)).rowCount;
    },
  });
  return {
    ...methods(pool),
    close: () => pool.end(),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn(methods(client));
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
export async function infrastructure(env) {
  const db = postgres(env);
  const redis = createClient({
    socket: { host: "127.0.0.1", port: 56389 },
    password: env.CACHE_SECRET,
    disableOfflineQueue: true,
  });
  const sub = redis.duplicate();
  for (const c of [redis, sub])
    c.on("error", (e) => console.error("Redis", e.code));
  await Promise.all([
    redis.connect(),
    sub.connect(),
    db.one("select id from teams limit 1"),
  ]);
  const prefix = "cadence:" + (env.DB_NAME || "cadence") + ":";
  const streams = new Map();
  await sub.subscribe(prefix + "events", (message) => {
    const { ids, kind } = JSON.parse(message);
    for (const id of new Set(ids))
      for (const response of streams.get(id) || [])
        response.write("data: " + kind + "\n\n");
  });
  async function emit(kind, ...ids) {
    try {
      if (kind === "jobs") await redis.del(prefix + "listings:v2");
      await redis.publish(prefix + "events", JSON.stringify({ kind, ids }));
    } catch (e) {
      console.error("Invalidation", e.code);
    }
  }
  async function allow(key, n, seconds = 60) {
    const result = await redis.eval(
      "local v=redis.call('INCR',KEYS[1]); if v==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return v",
      { keys: [prefix + key], arguments: [String(seconds)] },
    );
    return result <= n;
  }
  function watch(uid, res) {
    if (!streams.has(uid)) streams.set(uid, new Set());
    streams.get(uid).add(res);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    });
    res.write(": connected\n\n");
    const t = setInterval(() => res.write(": ping\n\n"), 20000);
    const end = setTimeout(() => res.end(), 300000);
    res.on("close", () => {
      clearInterval(t);
      clearTimeout(end);
      streams.get(uid)?.delete(res);
      if (!streams.get(uid)?.size) streams.delete(uid);
    });
  }
  return {
    db,
    redis,
    prefix,
    emit,
    allow,
    watch,
    async close() {
      await Promise.all([redis.quit(), sub.quit(), db.close()]);
    },
  };
}
