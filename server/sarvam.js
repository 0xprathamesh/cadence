import WebSocket, { WebSocketServer } from "ws";
import { profileFor } from "../src/profiles.js";

export function synthesize(env, { profile, text }, signal) {
  const p = profileFor(profile);
  return fetch("https://api.sarvam.ai/text-to-speech/stream", {
    method: "POST",
    headers: {
      "api-subscription-key": env.SARVAM_API_KEY,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      text,
      speaker: env["SARVAM_VOICE_" + p.name.toUpperCase()] || p.id,
      target_language_code: p.lang + "-IN",
      model: env.SARVAM_TTS_MODEL || "bulbul:v3",
      pace: 0.9,
      speech_sample_rate: 24000,
      output_audio_codec: "linear16",
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
}
export function attachSpeech(server, env, authorize) {
  const relay = new WebSocketServer({
    noServer: true,
    maxPayload: 6400,
    perMessageDeflate: false,
  });
  async function upgrade(req, socket, head) {
    if (!req.url.startsWith("/api/listen")) return;
    const host = req.headers.host;
    const match = /^\/api\/listen\?lang=(en|hi)(?:&round=(\d{1,9}))?$/.exec(
      req.url,
    );
    if (
      !match ||
      !env.SARVAM_API_KEY ||
      !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
      req.headers.origin !== "http://" + host ||
      relay.clients.size >= 60
    ) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    try {
      const session = await authorize(req, Number(match[2]) || null);
      relay.handleUpgrade(req, socket, head, (client) =>
        bridge(client, session?.lang || match[1], env, session),
      );
    } catch {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    }
  }
  server.on("upgrade", upgrade);
  server.once("close", () => {
    server.off("upgrade", upgrade);
    relay.close();
  });
}
function bridge(client, lang, env, session) {
  const params = new URLSearchParams({
    model: session ? "saaras:v3" : env.SARVAM_STT_MODEL || "saaras:v3",
    mode: "transcribe",
    language_code: lang + "-IN",
    sample_rate: "16000",
    input_audio_codec: "pcm_s16le",
    vad_signals: "true",
    high_vad_sensitivity: "true",
  });
  const upstream = new WebSocket(
    "wss://api.sarvam.ai/speech-to-text/ws?" + params,
    {
      headers: { "api-subscription-key": env.SARVAM_API_KEY },
      handshakeTimeout: 8500,
      maxPayload: 128000,
    },
  );
  const backlog = [];
  let frames = 0;
  const limit = setInterval(() => {
    frames = 0;
  }, 1000);
  let ms = 0;
  function count() {
    const total = ms;
    ms = 0;
    if (session && total) session.meter(total).catch(() => client.close(1011));
  }
  const audit = session
    ? setInterval(async () => {
        try {
          count();
          if (!(await session.valid())) client.close(1000);
        } catch {
          client.close(1011);
        }
      }, 15000)
    : null;
  const expiry = setTimeout(
    () => client.close(1000),
    session ? Math.max(0, session.deadline - Date.now()) : 48 * 60000,
  );
  function close() {
    clearInterval(audit);
    count();
    clearTimeout(expiry);
    clearInterval(limit);
    upstream.close();
  }
  function send(event) {
    if (client.readyState === 1) client.send(JSON.stringify(event));
  }
  function fail() {
    if (client.readyState === 1) client.close(1011, "Speech unavailable");
  }
  client.on("error", close);
  client.on("close", close);
  upstream.on("error", fail);
  upstream.on("close", fail);
  upstream.on("open", () => {
    ms += backlog.length * 100;
    for (const packet of backlog) upstream.send(packet);
    backlog.length = 0;
  });
  client.on("message", (bytes, binary) => {
    if (
      !binary ||
      bytes.length !== 3200 ||
      ++frames > 35 ||
      upstream.bufferedAmount > 256000
    )
      return client.close(1008);
    const packet = JSON.stringify({
      audio: {
        data: bytes.toString("base64"),
        sample_rate: 16000,
        encoding: "audio/wav",
      },
    });
    if (upstream.readyState === 1) {
      ms += 100;
      upstream.send(packet);
    } else if (upstream.readyState === 0 && backlog.length < 85)
      backlog.push(packet);
  });
  upstream.on("message", (raw) => {
    try {
      const { type, data } = JSON.parse(raw);
      if (type === "error") {
        console.error("Sarvam STT error", data?.code);
        fail();
      } else if (type === "events" && data?.signal_type === "START_SPEECH")
        send({ type: "start" });
      else if (type === "data" && data?.transcript?.trim())
        send({ type: "final", text: data.transcript.trim() });
    } catch {
      fail();
    }
  });
}
