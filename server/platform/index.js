import { createHmac } from "node:crypto";
import { infrastructure } from "./db.js";
import { worker } from "./worker.js";
import { hiring } from "./http.js";
import { attachSpeech } from "../sarvam.js";
import { liveSpeech } from "./rounds.js";
import { sessionUser } from "./validation.js";
import { tracking } from "./usage.js";
import { createApi } from "../api.js";
export async function platform(env, server) {
  const infra = await infrastructure(env);
  const stop = worker(env, infra);
  const practice = (u) => {
    // The separate practice studio offers fixed Claude and Sarvam profiles.
    if (u?.role !== "organization") return env;
    return tracking(
      env,
      infra,
      { id: u.id, llm: "claude-haiku-5-5", voice: "bulbul:v3" },
      "practice",
    );
  };
  if (server) {
    attachSpeech(server, env, async (req, id) => {
      if (id) return liveSpeech(env, infra, req, id);
      const user = await sessionUser(infra.db, req);
      if (!eligible(user)) throw Error("Sign in required");
      const config = practice(user);
      return {
        deadline: Date.now() + 48 * 60000,
        meter: async (ms) => config.record?.("saaras:v3", ms),
        valid: async () => (await sessionUser(infra.db, req))?.id === user.id,
      };
    });
    server.once("close", () => {
      stop();
      infra.close();
    });
  }
  function eligible(user) {
    return (
      user && !user.rotate && ["candidate", "organization"].includes(user.role)
    );
  }
  const hire = hiring(env, infra);
  const studio = createApi(env);
  return async (req, res) => {
    if (req.url.startsWith("/v1/")) return hire(req, res);
    function reply(code, data) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    try {
      const host = req.headers.host;
      if (
        !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
        req.headers["sec-fetch-site"] === "cross-site" ||
        (req.headers.origin && req.headers.origin !== "http://" + host)
      )
        return reply(403, { error: "Origin rejected." });
      const user = await sessionUser(infra.db, req);
      if (!eligible(user))
        return reply(user ? 403 : 401, {
          error: "Sign in to a candidate or hiring account to practise.",
        });
      if (req.url === "/practice-key" && req.method === "GET") {
        const key = createHmac("sha256", Buffer.from(env.FIELD_KEY, "hex"))
          .update("cadence/practice/v1/" + user.id)
          .digest("base64");
        return reply(200, { userId: user.id, key });
      }
      return await studio(req, res, practice(user));
    } catch {
      if (res.headersSent) return res.destroy();
      return reply(503, { error: "Practice is temporarily unavailable." });
    }
  };
}
