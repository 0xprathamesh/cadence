import { agenda, intent, target } from "./plan.js";
import { ask, question } from "./voice.js";

// Only opt-in Fast mode can prepare a question before hearing the answer.
export function prepareRound(s, c, audio) {
  const next = target(c, s.lines).count + 1;
  const slot = agenda(c)[next];
  if (!s.live || !slot || c.mode !== "Fast" || s.lines.at(-2)?.probe) return;
  const abort = new AbortController();
  const signal = AbortSignal.any([s.abort.signal, abort.signal]);
  const draft = { abort, next };
  s.draft = draft;
  draft.promise = ask(s, c, signal, true)
    .then((reply) => {
      if (audio && !signal.aborted) s.voice.preload(reply.text, signal);
      return reply;
    })
    .catch(() => null);
}
export async function nextReply(s, c, signal) {
  const { slot, count } = target(c, s.lines);
  const answer = s.lines.at(-1);
  const brief = answer.text.trim().split(/\s+/).length < 22;
  const probed = s.lines.some((l) => l.number === answer.number && l.probe);
  const assess =
    s.live &&
    answer.who === "You" &&
    answer.section !== "Coding" &&
    !answer.skipped &&
    !answer.clarify &&
    !probed &&
    !/^(i (do not|don.t) know|no idea|not sure|पता नहीं)[. !]*$/i.test(
      answer.text.trim(),
    );
  if (assess && (c.mode !== "Fast" || brief || !slot))
    return ask(s, c, signal, false, true);
  if (!slot) return { complete: true };
  if (!s.live) return { text: question(c, count, s.exerciseSeed) };
  if (s.draft?.next === count && !s.lines.at(-1)?.clarify) {
    const reply = await s.draft.promise;
    if (reply) return reply;
  }
  return ask(s, c, signal);
}
export function lineFor(s, c, who, text, id) {
  const { slot, count } = target(c, s.lines);
  const user = who === "You";
  const action = user ? intent(text) : null;
  return {
    who,
    text,
    id,
    section: slot?.section,
    number: count + 1,
    skipped: action === "skip",
    clarify:
      action === "clarify" ||
      (user && s.checking && /^(yes|sure|please|हाँ)[.! ]*$/i.test(text.trim())),
  };
}
