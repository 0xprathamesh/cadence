// Punctuation added by speech recognition does not mean the thought ended.
export function unfinished(text) {
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/[.,!?…।\s-]+$/gu, "");
  return (
    /(?:^|[\s,])(?:uh+|um+|erm+|hmm+|ah+|so|because|but|and|then|also|or|if|which|that is|it will be|let me think|one second|give me a moment|मतलब|लेकिन|और|क्योंकि|तो|एक मिनट)$/u.test(
      clean,
    ) || /[.…]{2,}$|…$|[—-]$/u.test(text.trim())
  );
}
export const defaultPause = 1500;
const words = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
// Interim transcripts replace the current phrase. Only changed words reset
// the deadline. Repeated packets and ambient volume cannot postpone it.
export function spokenTurn({
  prepare,
  release,
  fail,
  update,
  thinking,
  delay = defaultPause,
  now = () => performance.now(),
}) {
  let pending = false,
    timer,
    task,
    stable = "",
    partial = "",
    last = "",
    sentPartial = "",
    lastSound = -Infinity;
  function cancel() {
    clearTimeout(timer);
    task?.abort();
    task = null;
    pending = false;
  }
  function activity() {
    lastSound = now();
  }
  function reset() {
    stable = partial = last = "";
  }
  function transcript(text, final = false) {
    text = text?.trim() || "";
    if (!words(text)) return;
    if (sentPartial) {
      const previous = sentPartial;
      if (final) sentPartial = "";
      if (words(text) === previous) return;
      sentPartial = "";
    }
    if (final) {
      stable = [stable, text].filter(Boolean).join(" ");
      partial = "";
    } else partial = text;
    const answer = [stable, partial].filter(Boolean).join(" ");
    if (words(answer) === last && (!final || pending)) return;
    last = words(answer);
    cancel();
    const hold = unfinished(answer);
    update(answer, hold);
    const request = (task = new AbortController());
    const t = now();
    const end = t - lastSound < 2000 ? lastSound : t;
    // Wait for the entire pause before spending a model request. A new
    // phrase invalidates the timer as well as any outstanding request.
    timer = setTimeout(
      async function dispatch() {
        if (request.signal.aborted) return;
        // Sarvam can finalize a phrase while the next one is already
        // reaching the mic. Give its transcript time to catch up, with
        // a cap so steady ambient noise never holds the turn forever.
        if (
          final &&
          delay === 0 &&
          lastSound > t - 200 &&
          now() - lastSound < 500 &&
          now() - t < 1650
        ) {
          timer = setTimeout(dispatch, 100);
          return;
        }
        if (hold) {
          task = null;
          sentPartial = words(partial);
          reset();
          release({ hold: true }, end);
          return;
        }
        pending = true;
        thinking();
        try {
          const result = await prepare(request.signal);
          if (request.signal.aborted) return;
          task = null;
          sentPartial = words(partial);
          reset();
          release(result, end);
        } catch (e) {
          if (!request.signal.aborted) {
            cancel();
            sentPartial = words(partial);
            reset();
            fail(e);
          }
        }
      },
      // Interim results may stall mid-sentence. Only use them as a
      // recovery path when Sarvam has not finalized for four seconds.
      hold
        ? Math.max(8000, delay)
        : final
          ? Math.max(350, delay - 400, end + delay - t)
          : Math.max(4000, delay),
    );
  }
  function speechStart() {
    activity();
    if (!task) return;
    const previous = stable;
    cancel();
    timer = setTimeout(() => {
      if (stable && stable === previous) {
        stable = last = "";
        transcript(previous, true);
      }
    }, 8000);
  }
  return { activity, transcript, cancel, speechStart };
}
