import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Mic,
  MicOff,
  Clock,
  Send,
} from "lucide-react";
import { request, localTime } from "./client";
import { microphone, stop } from "../voice";
import { createVoice } from "../speech";
import { spokenTurn } from "../turn";
import { profileFor, checkIns } from "../profiles";
import { recognitionAction } from "../recognition";
import { Brand } from "./Workspace";
import { Coding } from "./Coding";

export function Room({ round, job, leave }) {
  const [now, time] = useState(Date.now()),
    [state, change] = useState(null),
    [error, warn] = useState("");
  useEffect(() => {
    const timer = setInterval(() => time(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const remaining = Math.max(
    0,
    Math.ceil(((state?.deadline || round.deadline || 0) - now) / 1000),
  );
  const ended =
    !["Active", "Scheduled"].includes(round.state) ||
    state?.state === "Pending" ||
    ((state || round.started) && remaining === 0);
  return (
    <main className="wrap room stack">
      <div className="between">
        <Brand home="applied" />
        {state && !ended ? (
          <span className="tag">
            <Clock />
            {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </span>
        ) : (
          <button onClick={leave}>
            <ArrowLeft />
            Applied jobs
          </button>
        )}
      </div>
      <h1>{job.title}</h1>
      <p>
        {job.company} · {round.kind} · {round.minutes} minutes
      </p>
      {error && (
        <div className="bad card" role="alert">
          {error}
        </div>
      )}
      {ended ? (
        <div className="card stack">
          <h2>
            {round.state === "Cancelled"
              ? "Invitation cancelled"
              : "Round ended"}
          </h2>
          {round.state !== "Cancelled" && (
            <p>Your saved work has been submitted for assessment.</p>
          )}
          <button onClick={leave}>Back to applications</button>
        </div>
      ) : now < round.scheduled ? (
        <div className="card stack">
          <h2>Your invitation</h2>
          <p>
            This round opens {localTime(round.scheduled)} (
            {Intl.DateTimeFormat().resolvedOptions().timeZone}).
          </p>
        </div>
      ) : round.kind === "Coding" ? (
        <Coding {...{ round, state, change, warn }} />
      ) : (
        <Interview {...{ round, job, state, change, warn }} />
      )}
    </main>
  );
}
function Interview({ round, job, state, change, warn }) {
  const [busy, wait] = useState(false),
    [msg, set] = useState(""),
    [phase, show] = useState(""),
    [voice, enable] = useState(false);
  const session = useRef(),
    current = useRef(state),
    draft = useRef(""),
    pending = useRef(false),
    scroll = useRef();
  const lines = state ? state.work.lines : [];
  const profile = profileFor(job.profile);
  useEffect(
    () => () => {
      const s = session.current;
      session.current = null;
      stop(s);
    },
    [],
  );
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [state]);
  useEffect(() => {
    if (!voice || !state) return;
    const timer = setInterval(() => {
      const s = session.current;
      if (!s) return;
      const prompt = s.idle.tick(
        s.opening || pending.current || s.talking || !!draft.current,
      );
      if (prompt) {
        s.checking = true;
        speak(s, prompt);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [voice, state]);
  function disable() {
    const s = session.current;
    session.current = null;
    stop(s);
    enable(false);
    show("Text mode");
  }
  function setup() {
    const s = (session.current = {
      roundId: round.id,
      abort: new AbortController(),
      opening: true,
      idle: checkIns(profile.lang),
      profile,
    });
    s.idle.question();
    enable(true);
    function fail() {
      if (session.current !== s) return;
      disable();
      warn(
        "Voice unavailable. Continue by typing or reconnect your microphone.",
      );
    }
    s.voice = createVoice(
      () => show(profile.name + " is speaking"),
      () => {
        queueMicrotask(() => {
          if (s !== session.current || s.voice.busy() || pending.current)
            return;
          s.opening = false;
          show("Listening…");
        });
      },
      fail,
      job.profile,
      round.id,
    );
    s.pause = spokenTurn({
      delay: 2200,
      update(text) {
        s.talking = false;
        draft.current = text;
        set((s.prefix || "") + text);
        show("Listening…");
      },
      thinking() {
        show("Thinking…");
      },
      prepare: async () => draft.current,
      release(reply) {
        if (reply.hold) {
          show("Take your time. Continue speaking.");
          s.prefix = (s.prefix || "") + draft.current + " ";
          return;
        }
        const text = (s.prefix || "") + reply;
        s.prefix = "";
        send("answer", text);
      },
      fail,
    });
    microphone(
      s,
      () => {
        s.talking = true;
        clearTimeout(s.listenTimer);
        s.listenTimer = setTimeout(() => (s.talking = false), 10000);
        s.pause.speechStart();
      },
      (text) => {
        s.talking = false;
        if (recognitionAction(text, s.checking) === "answer") {
          if (s.checking && /^(yes|please|sure|हाँ)[.! ]*$/i.test(text.trim()))
            text =
              profile.lang === "hi"
                ? "फिर से समझाएँ"
                : "Please rephrase the question";
          s.checking = false;
          s.pause.transcript(text, true);
        }
      },
      fail,
    ).catch(fail);
    return s;
  }
  function speak(s, text) {
    s.opening = true;
    show("Preparing audio…");
    s.voice.play(text);
  }
  async function send(action, text) {
    if (pending.current) return;
    const s = session.current;
    if (s) {
      s.opening = true;
      s.pause.cancel();
      s.voice.cancel();
    }
    pending.current = true;
    wait(true);
    warn("");
    try {
      const data = await request(action, {
        id: round.id,
        text,
        revision: current.current?.revision,
      });
      current.current = data;
      change(data);
      draft.current = "";
      set("");
      if (s && s === session.current && data.state === "Active") {
        s.idle.question();
        s.checking = false;
        speak(s, data.work.lines.at(-1).text);
      }
    } catch (e) {
      warn(e.message);
      if (s) disable();
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  if (!state)
    return (
      <div className="card stack">
        <h2>Meet {job.profile}</h2>
        <p>
          The AI interviewer uses the job description and may ask about relevant
          examples from your résumé and application answers. Your transcript and
          assessment will be shared with {job.company}. The employer selects
          Claude or OpenAI for questions and evidence review, and Sarvam or
          ElevenLabs for speech. Sarvam transcribes your microphone. Your timer
          starts with the first question and continues if you leave.
        </p>
        <p>
          Speak naturally. After a pause, your answer is sent automatically. You
          can also type.
        </p>
        <div className="row">
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              setup();
              send("start");
            }}
          >
            <Mic />
            {busy ? "Connecting…" : "Join with voice"}
          </button>
          <button disabled={busy} onClick={() => send("start")}>
            Join with text <ArrowRight />
          </button>
        </div>
      </div>
    );
  return (
    <div className="card stack">
      <div className="between">
        <span className="tag">
          <AudioLines />
          {busy ? "Thinking…" : phase || "Text mode"}
        </span>
        <button disabled={busy} onClick={() => send("finish")}>
          End & submit
        </button>
      </div>
      <div ref={scroll} className="dialogue">
        {lines.map((l, i) => (
          <div key={i} className={l.who === "You" ? "bubble" : ""}>
            <b>{l.who}</b>
            <p>{l.text}</p>
          </div>
        ))}
      </div>
      <form
        className="row editor"
        onSubmit={(e) => {
          e.preventDefault();
          if (msg.trim()) send("answer", msg);
        }}
      >
        <button
          className="icon"
          type="button"
          title={voice ? "Switch to text" : "Enable voice"}
          disabled={busy}
          onClick={() => {
            if (voice) disable();
            else {
              const s = setup();
              s.opening = false;
              show("Listening…");
            }
          }}
        >
          {voice ? <Mic /> : <MicOff />}
        </button>
        <input
          aria-label="Answer"
          disabled={busy}
          value={msg}
          maxLength={3500}
          onChange={(e) => {
            if (voice) disable();
            set(e.target.value);
          }}
          placeholder={voice ? "Speak or type your answer" : "Type your answer"}
        />
        <button className="primary" disabled={!msg.trim() || busy}>
          <Send />
          Send
        </button>
      </form>
    </div>
  );
}
