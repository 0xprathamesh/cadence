import { practiceFetch } from "./practiceStore.js";
import { exercise } from "./exercises.js";
import { agenda } from "./plan.js";
import { profileFor } from "./profiles.js";
export async function ask(
  s,
  config,
  signal = s.abort.signal,
  ahead = false,
  evaluate = false,
) {
  const res = await practiceFetch("/api/interview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...config,
      exerciseSeed: s.exerciseSeed,
      ahead,
      evaluate,
      lines: s.lines.map(
        ({ who, text, section, clarify, probe, fragment }) => ({
          who,
          text: text.slice(0, 3000),
          section,
          clarify,
          probe,
          fragment,
        }),
      ),
    }),
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Interview unavailable.");
  if (data.complete) return data;
  if (data.fallback && evaluate)
    return {
      probe: true,
      fallback: true,
      text:
        s.profile.lang === "hi"
          ? "उस स्थिति में आपका पहला कदम क्या होगा?"
          : "What would you do first in that situation?",
    };
  if (data.fallback) {
    const answers = s.lines.filter(
      (line) =>
        line.who === "You" && !line.clarify && !line.probe && !line.fragment,
    );
    return {
      text: question(config, answers.length + Number(ahead), s.exerciseSeed),
      fallback: true,
    };
  }
  if (!data.text?.trim()) throw Error("No interview question was returned.");
  return data;
}
export async function microphone(s, started, answer, error) {
  const signal = s.abort.signal;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  if (signal.aborted) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  s.stream = stream;
  stream.getAudioTracks()[0].enabled = !s.muted;
  const ctx = (s.ctx = new AudioContext({ sampleRate: 16000 }));
  await ctx.resume();
  if (signal.aborted) return;
  const endpoint = new URL("/api/listen", location.href);
  endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  endpoint.searchParams.set("lang", s.profile.lang);
  if (s.roundId) endpoint.searchParams.set("round", s.roundId);
  const socket = (s.socket = new WebSocket(endpoint));
  socket.onclose = () => {
    if (!signal.aborted && s.socket === socket) error();
  };
  socket.onmessage = ({ data }) => {
    if (signal.aborted || s.muted || s.opening || s.failed) return;
    const event = JSON.parse(data);
    if (event.type === "start") started();
    if (event.type === "final" && event.text) answer(event.text);
  };
  await ctx.audioWorklet.addModule("/capture.js");
  if (signal.aborted) return;
  const capture = new AudioWorkletNode(ctx, "capture");
  ctx.createMediaStreamSource(stream).connect(capture).connect(ctx.destination);
  capture.port.onmessage = ({ data }) => {
    if (socket.readyState !== 1 || signal.aborted) return;
    if (s.muted || s.opening) new Uint8Array(data).fill(0);
    else {
      const pcm = new Int16Array(data);
      let power = 0;
      for (const value of pcm) power += value * value;
      const rms = Math.sqrt(power / pcm.length);
      s.floor = (s.floor ?? 80) * 0.97 + Math.min(rms, 1800) * 0.03;
      if (rms > Math.max(240, 2.2 * s.floor)) s.pause?.activity();
    }
    socket.send(data);
  };
}
export function stop(s) {
  clearTimeout(s?.listenTimer);
  s?.pause?.cancel();
  s?.abort?.abort();
  s?.stream?.getTracks().forEach((track) => track.stop());
  s?.socket?.close();
  s?.ctx?.close();
  s?.voice?.close();
  s?.recognition?.abort();
  window.speechSynthesis?.cancel();
}
export function question(config, i, exerciseSeed = config.exerciseSeed) {
  const { profile } = config;
  const slot = agenda(config)[i];
  if (!slot) throw Error("No questions remain.");
  const hi = profileFor(profile).lang === "hi";
  const skill = slot.skill;
  const bank = {
    Skills: [
      [
        "How have you used " + skill + " in your work?",
        "What common mistake have you seen with " + skill + "?",
        "When would you avoid " + skill + "?",
      ],
      ["आपने " + skill + " का इस्तेमाल कैसे किया है?", "इसमें कौन सी गलती आम है?"],
    ],
    Projects: [
      [
        "Tell me about a project where you made a difficult decision.",
        "Which decision did you personally make, and why?",
        "How did you measure the impact?",
      ],
      [
        "अपने हाल के प्रोजेक्ट की सबसे बड़ी चुनौती बताइए।",
        "इसमें आपका अपना योगदान क्या था?",
      ],
    ],
    Technical: [
      [
        "How would you diagnose a production issue involving " + skill + "?",
        "Which tradeoff would you test first?",
        "What would you monitor after shipping?",
      ],
      [
        "आप " + skill + " से जुड़ी समस्या का कारण कैसे खोजेंगे?",
        "बदलाव के बाद आप क्या जाँचेंगे?",
      ],
    ],
    Coding: [
      [
        "Write a function that removes duplicate IDs in input order. For 3, 1, 3 return 3, 1. Handle empty input.",
        "Return the first unique character in a string or null. For apple return a.",
        "Merge overlapping time intervals. Handle unsorted input.",
      ],
      [
        "एक फ़ंक्शन लिखिए जो सूची से डुप्लिकेट हटाए और क्रम बनाए रखे।",
        "स्ट्रिंग में पहला अनोखा अक्षर खोजने वाला फ़ंक्शन लिखिए।",
      ],
    ],
  };
  const questions = bank[slot.section][hi ? 1 : 0];
  return (
    (i ? "" : hi ? "नमस्ते। " : "Hi, I’m " + profile + ". ") +
    (exercise({ ...config, exerciseSeed }, slot, hi ? "hi" : "en") ??
      questions[slot.index % questions.length])
  );
}
