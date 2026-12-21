import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { profiles } from "../src/profiles.js";
import { defaultPlan, problem, styles, sections, target } from "../src/plan.js";
import { synthesize } from "./sarvam.js";
import { opening, prompt, planPrompt } from "./prompts.js";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function check(ok, message = "Invalid request") {
  if (!ok) throw new ApiError(400, message);
}
const string = (value, max) => typeof value === "string" && value.length <= max;
function validate(data) {
  check(
    data &&
      string(data.role, 100) &&
      string(data.jd, 6000) &&
      string(data.skills, 360) &&
      Array.isArray(data.weights) &&
      Object.hasOwn(styles, data.style) &&
      profiles.some((p) => p.name === data.profile),
  );
  const invalid = problem(data);
  check(!invalid, invalid);
  check(Array.isArray(data.lines) && data.lines.length <= 100);
  const lines = data.lines.map((l) => {
    check(
      l &&
        string(l.text, 6000) &&
        l.text.trim() &&
        [data.profile, "You"].includes(l.who),
    );
    return {
      who: l.who,
      text: l.text,
      section: sections.includes(l.section) ? l.section : undefined,
      clarify: l.clarify === true,
      probe: l.probe === true,
      fragment: l.fragment === true,
    };
  });
  return { ...data, lines };
}
function decodeReview(text) {
  const value = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ""));
  check(
    value &&
      string(value.summary, 1500) &&
      string(value.exercise, 1500) &&
      Array.isArray(value.rounds) &&
      value.rounds.length <= 4 &&
      value.rounds.every(
        (r) =>
          sections.includes(r.section) &&
          string(r.evidence, 1200) &&
          string(r.next, 1200),
      ),
  );
  return value;
}
export async function claude(env, config, review, signal, plan = false) {
  let text,
    truncated = false;
  if (env.generate) {
    text = (
      await env.generate(
        plan ? planPrompt(config.jd) : prompt(config, review),
        review ? 1800 : 512,
        AbortSignal.any([signal, AbortSignal.timeout(review ? 25000 : 15000)]),
      )
    )?.trim();
  } else {
    const model = env.ANTHROPIC_MODEL || "claude-haiku-5-5";
    const result = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: review ? 1800 : 512,
        ...(model.startsWith("claude-haiku-5-5")
          ? { thinking: { type: "disabled" }, output_config: { effort: "low" } }
          : {}),
        ...(plan ? planPrompt(config.jd) : prompt(config, review)),
      }),
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(review ? 25000 : 10000),
      ]),
    });
    if (!result.ok)
      throw new ApiError(
        result.status === 429 ? 429 : 503,
        "Claude unavailable (" +
          result.status +
          "). Check model access or credits.",
      );
    const data = await result.json();
    text = data.content
      ?.filter((b) => b.type === "text")
      .map((b) => b.text.trim())
      .join(" ");
    truncated = data.stop_reason === "max_tokens";
  }
  if (plan) {
    try {
      const { role, level, skills, weights } = JSON.parse(
        text.replace(/^\s*```(?:json)?|```\s*$/g, ""),
      );
      validate({ ...defaultPlan, role, level, skills, weights, lines: [] });
      return { role, level, skills, weights };
    } catch {
      throw new ApiError(
        503,
        "Could not interpret the description. Edit your plan manually.",
      );
    }
  }
  if (review) {
    try {
      return decodeReview(text);
    } catch {
      throw new ApiError(
        503,
        "Feedback was incomplete. Retry from your review.",
      );
    }
  }
  if (!text || text.length > 1500 || truncated) return { fallback: true };
  return parseReply(text, config);
}
export function parseReply(text, config) {
  if (config.evaluate && !config.ahead) {
    const prefix = text.match(/^(PROBE|NEXT|DONE)\b[.:|\s–—-]*/i);
    if (!prefix) return { fallback: true };
    const action = prefix[1].toUpperCase();
    const body = text.slice(prefix[0].length).trim();
    if (action === "DONE")
      return target(config, config.lines).slot
        ? { fallback: true }
        : { complete: true };
    if (!body) return { fallback: true };
    return { text: body, probe: action === "PROBE" };
  }
  const clean = text.replace(/^\.\s+/, "").trim();
  return clean ? { text: clean } : { fallback: true };
}
async function speak(env, data, res, signal) {
  check(
    string(data.text, 1500) &&
      data.text.trim() &&
      profiles.some((p) => p.name === (data.profile ?? "Aria")),
  );
  const voice = env.speech
    ? await env.speech({ ...data, profile: data.profile || "Aria" }, signal)
    : await synthesize(env, data, signal);
  if (!voice.ok) {
    await voice.body?.cancel();
    const reason = {
      401: "Check the Sarvam key.",
      403: "Check Sarvam access.",
      402: "Check Sarvam credits.",
      429: "Sarvam rate limit reached.",
    };
    throw new ApiError(
      voice.status === 429 ? 429 : 503,
      reason[voice.status] || "Sarvam speech failed (" + voice.status + ").",
    );
  }
  res.setHeader("Content-Type", "application/octet-stream");
  await pipeline(Readable.fromWeb(voice.body), res);
}
export function createApi(base) {
  let reset = 0,
    requests = 0,
    running = 0;
  const live = Boolean(base.ANTHROPIC_API_KEY && base.SARVAM_API_KEY);
  return async (req, res, env = base) => {
    const send = (code, obj) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(obj));
    };
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/status" && req.method === "GET")
      return send(200, { live, voiceProvider: "Sarvam" });
    if (!["/voice", "/interview", "/review", "/plan"].includes(req.url))
      return send(404, { error: "Unknown endpoint" });
    if (!live)
      return send(503, { error: "Voice services are not configured." });
    const host = req.headers.host;
    if (
      req.method !== "POST" ||
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, { error: "Request origin or format rejected." });
    if (Date.now() > reset) {
      requests = 0;
      reset = Date.now() + 60000;
    }
    if (++requests > 90 || running >= 6)
      return send(429, { error: "Too many requests. Wait before retrying." });
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const { signal } = controller;
    running++;
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > 160000) throw new ApiError(413, "Request too large.");
        chunks.push(Buffer.from(chunk));
      }
      let data;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        throw new ApiError(400, "Expected JSON.");
      }
      check(data && typeof data === "object");
      if (req.url === "/plan") {
        check(string(data.jd, 6000) && data.jd.trim().length >= 30);
        return send(200, await claude(env, data, false, signal, true));
      }
      if (req.url === "/voice") return await speak(env, data, res, signal);
      const config = validate(data);
      const review = req.url === "/review";
      const first = !review && opening(config);
      if (first) return send(200, { text: first });
      return send(200, await claude(env, config, review, signal));
    } catch (e) {
      if (res.destroyed || res.headersSent) return res.destroy();
      if (e instanceof ApiError) return send(e.status, { error: e.message });
      if (e instanceof RangeError)
        return send(400, { error: "Interview complete." });
      if (e.name === "TimeoutError")
        return send(504, { error: "Response timed out. Try again." });
      console.error(req.url, e.name, e.cause?.code);
      send(502, { error: "Provider unavailable. Try again." });
    } finally {
      running--;
    }
  };
}
