import { randomUUID } from "node:crypto";
import { z } from "zod";
import { endpoints } from "../../src/endpoints.js";
import { check, sessionUser } from "./validation.js";
import { dispatch } from "./actions.js";
const routes = Object.entries(endpoints).map(([action, [method, path]]) => ({
  action,
  method,
  pattern: new RegExp("^/v1/" + path.replace(":id", "([1-9][0-9]{0,8})") + "$"),
}));
const query = z
  .object({
    view: z.enum(["brief", "calendar"]).optional(),
    q: z.string().max(140).optional(),
    stage: z
      .enum([
        "all",
        "qualified",
        "underway",
        "review",
        "screening",
        "screened",
        "decision",
        "hired",
        "declined",
        "interview",
        "coding",
      ])
      .optional(),
    sort: z.enum(["new", "old", "score", "scheduled"]).optional(),
    offset: z.coerce.number().int().min(0).max(10000000).optional(),
    job: z.coerce.number().int().positive().max(2147483647).optional(),
    detail: z.coerce.number().int().positive().max(2147483647).optional(),
    days: z.coerce.number().int().optional(),
    team: z.coerce.number().int().positive().max(2147483647).optional(),
  })
  .strict();
export function hiring(env, infra) {
  return async (req, res) => {
    const requestId = randomUUID();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("Content-Type", "application/json");
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    try {
      const host = req.headers.host;
      check(
        /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
          (!req.headers.origin || req.headers.origin === "http://" + host) &&
          req.headers["sec-fetch-site"] !== "cross-site",
        "Origin rejected",
        403,
      );
      const url = new URL(req.url, "http://" + host);
      const matches = routes.filter((r) => r.pattern.test(url.pathname));
      check(matches.length, "Unknown route.", 404);
      const route = matches.find((r) => r.method === req.method);
      check(route, "Method not allowed.", 405);
      const { action } = route;
      const id = route.pattern.exec(url.pathname)[1];
      let b = {};
      if (req.method === "GET") {
        const parsed = query.safeParse(Object.fromEntries(url.searchParams));
        check(parsed.success, "Invalid parameters.");
        b = parsed.data;
      } else {
        check(req.headers.origin === "http://" + host, "Origin rejected.", 403);
        check(
          req.headers["content-type"]?.split(";")[0] === "application/json",
          "Use JSON.",
          415,
        );
        const chunks = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          check(size <= 170000, "Request too large.", 413);
          chunks.push(part);
        }
        try {
          b = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          check(false, "Invalid JSON.");
        }
        check(b && typeof b === "object" && !Array.isArray(b));
      }
      if (id) b.id = Number(id);
      const u = await sessionUser(infra.db, req);
      const data = await dispatch({
        action,
        b,
        u,
        req,
        res,
        signal: controller.signal,
        env,
        infra,
      });
      if (data !== undefined) {
        if (["publish", "apply", "register", "schedule"].includes(action))
          res.statusCode = 201;
        res.end(JSON.stringify(data));
      }
    } catch (e) {
      if (res.headersSent || res.destroyed) {
        res.end();
        return;
      }
      if (!e.status) console.error("API", requestId, e.name, e.code);
      res.statusCode = e.status || (e.code === "23505" ? 409 : 503);
      res.end(
        JSON.stringify({
          error: e.status
            ? e.message
            : e.code === "23505"
              ? "This entry already exists."
              : "Service temporarily unavailable. Please retry.",
          requestId,
        }),
      );
    }
  };
}
