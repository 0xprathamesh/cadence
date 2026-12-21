import { practiceFetch } from "./practiceStore.js";
function voiceRequest(text, signal, profile, roundId) {
  return (roundId ? fetch : practiceFetch)(
    roundId ? "/api/v1/rounds/" + roundId + "/speech" : "/api/voice",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, profile }),
      signal,
    },
  );
}
// Sarvam streams signed 16-bit little-endian mono PCM. Schedule each
// chunk on a shared audio clock so network chunk boundaries stay inaudible.
export function createVoice(started, ended, failed, profile, roundId) {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  ctx.resume().catch(() => {});
  const sources = new Set();
  let current, cache;
  const rate = 24000;
  function preload(text, signal) {
    const entry = (cache = { text });
    entry.ready = voiceRequest(text, signal, profile, roundId)
      .then(async (r) => (r.ok ? await r.arrayBuffer() : null))
      .catch(() => null);
  }
  function cancel() {
    current?.abort();
    current = null;
    for (const source of sources) source.stop();
    sources.clear();
    ended();
  }
  async function play(text) {
    cancel();
    const request = (current = new AbortController());
    try {
      const entry = cache?.text === text ? cache : null;
      if (entry) cache = null;
      const pcm = entry && (await entry.ready);
      if (current !== request) return;
      const response = pcm
        ? new Response(pcm)
        : await voiceRequest(text, request.signal, profile, roundId);
      if (current !== request) {
        response.body?.cancel();
        return;
      }
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({}));
        if (current === request) {
          cancel();
          failed(error);
        }
        return;
      }
      if (ctx.state !== "running") throw Error();
      let next = 0,
        odd = null,
        complete = false;
      for await (let chunk of response.body) {
        if (current !== request) return;
        if (odd !== null) {
          const joined = new Uint8Array(chunk.length + 1);
          joined[0] = odd;
          joined.set(chunk, 1);
          chunk = joined;
        }
        odd = chunk.length % 2 ? chunk.at(-1) : null;
        const count = Math.floor(chunk.length / 2);
        if (!count) continue;
        const data = new DataView(chunk.buffer, chunk.byteOffset);
        const buf = ctx.createBuffer(1, count, rate);
        const samples = buf.getChannelData(0);
        for (let i = 0; i < count; i++)
          samples[i] = data.getInt16(i * 2, true) / 32768;
        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.connect(gain);
        sources.add(source);
        source.onended = () => {
          sources.delete(source);
          if (current === request && complete && !sources.size) {
            current = null;
            ended();
          }
        };
        if (!next) started();
        next = Math.max(next, ctx.currentTime + 0.012);
        source.start(next);
        next += buf.duration;
      }
      complete = true;
      if (!next) throw Error();
      if (current === request && !sources.size) {
        current = null;
        ended();
      }
    } catch {
      if (current === request) {
        cancel();
        failed();
      }
    }
  }
  return {
    busy: () => !!current,
    preload,
    play,
    cancel,
    mute(value) {
      gain.gain.value = value ? 0 : 1;
    },
    close() {
      cancel();
      ctx.close();
    },
  };
}
