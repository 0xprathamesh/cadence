import { recognitionAction } from "./recognition";
import Devices from "./Devices";
import { useTurnState } from "./useTurnState";
import { AnswerPanel, Transcript } from "./AnswerPanel";
import { Brief, Mix, Launch } from "./Setup";
import Review from "./Review";
import { defaultPlan, planReducer, allocation, target, intent } from "./plan";
import { prepareRound, nextReply, lineFor } from "./session";
import Picker from "./Picker";
import { profileFor, checkIns } from "./profiles";
import { spokenTurn } from "./turn";
import { createVoice } from "./speech";
import React, { useReducer, useState, useRef, useEffect } from "react";
import { practiceStore, practiceFetch } from "./practiceStore.js";
import { Voiceprint } from "./hiring/Voiceprint";
import {
  AudioLines,
  History,
  CircleHelp,
  ArrowRight,
  X,
  PhoneOff,
  Headphones,
  Trash2,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import "./studio.css";
import Stage from "./Stage";
import { ask, microphone, stop, question } from "./voice";
const clock = (n) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
export default function Practice({ user, jobs, jobId }) {
  const [store, ready] = useState(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    practiceStore(user.id, controller.signal)
      .then(ready)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [user.id]);
  if (failed)
    return (
      <div className="splash" role="alert">
        Couldn’t open your practice history.{" "}
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    );
  if (!store) return <div className="splash">Opening private practice…</div>;
  return <App store={store} jobs={jobs} jobId={jobId} />;
}
function fromPosting(job) {
  if (!job) return {};
  return {
    role: job.title,
    level: job.level,
    jd: job.jd,
    skills: job.skills,
    minutes: job.minutes,
    profile: job.profile,
    difficulty:
      job.level === "Entry-level"
        ? "Foundation"
        : job.level === "Mid-level"
          ? "Standard"
          : "Stretch",
  };
}
function App({ store, jobs, jobId }) {
  const initial = jobs.find((j) => j.id === jobId);
  const [selected, pick] = useState(initial?.id || "");
  const custom = useRef(defaultPlan);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const [pauseMs, setPauseMs] = useState(() =>
    Number(localStorage.getItem(store.name + "-gap") ?? 3000),
  );
  const [retryable, retry] = useState(false);
  const [planning, planBusy] = useState(false);
  const { talk, listening, thinking, speak, listen, think } = useTurnState();
  const [delay, setDelay] = useState(null);

  const [live, setLive] = useState(false),
    [practice, setPractice] = useState(false);
  const [config, dispatch] = useReducer(planReducer, defaultPlan, (c) => ({
    ...c,
    profile: profileFor(localStorage.getItem(store.name + "-profile")).name,
    ...fromPosting(initial),
  }));
  const [language, chooseLanguage] = useState("JavaScript");
  const [page, go] = useState("room"),
    [modal, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [full, expand] = useState(false);
  const [mute, muteMic] = useState(false),
    [sound, hear] = useState(true),
    [video, cam] = useState(null);
  const [lines, render] = useState([]),
    [input, type] = useState(""),
    [elapsed, time] = useState(0),
    [report, review] = useState(null);
  const [history, save] = useState(store.history);
  const session = useRef(),
    camera = useRef(),
    audioOn = useRef(true);
  useEffect(() => {
    const leave = () => {
      stop(session.current);
      video?.getTracks().forEach((t) => t.stop());
    };
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [video]);
  useEffect(
    () => () => {
      const current = session.current;
      session.current = null;
      stop(current);
    },
    [],
  );
  const profile = profileFor(config.profile);
  const active = page === "active",
    online = active ? !!session.current?.live : live && !practice;
  useEffect(() => {
    practiceFetch("/api/status")
      .then((r) => r.json())
      .then((v) => {
        setLive(v.live);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (camera.current) camera.current.srcObject = video;
    return () => video?.getTracks().forEach((t) => t.stop());
  }, [video]);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      const s = session.current;
      if (!s) return;
      const n = Math.floor((Date.now() - s.start) / 1000);
      time(n);
      if (n >= config.minutes * 60) finish("time");
    }, 500);
    return () => clearInterval(id);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      const s = session.current;
      if (!s) return;
      const blocked = Boolean(
        document.hidden ||
        modal ||
        input.trim() ||
        listening ||
        thinking ||
        talk ||
        s.coding ||
        s.answerId ||
        s.pending ||
        s.voice?.busy() ||
        s.lines.at(-1)?.who === "You",
      );
      const prompt = s.idle.tick(blocked);
      if (prompt) {
        s.checking = true;
        add(s, s.profile.name, prompt);
        if (audioOn.current) playText(s, prompt);
      }
    }, 250);
    return () => clearInterval(id);
  }, [active, modal, input, listening, thinking, talk]);
  function persist(items) {
    save(items);
    store
      .write(items)
      .catch(() => warn("Couldn’t save this review on this device."));
  }
  function finish(reason) {
    const s = session.current;
    session.current = null;
    retry(false);
    think(false);
    stop(s);
    cam(null);
    expand(false);
    show("");
    speak(false);
    listen(false);
    wait(false);
    type("");
    muteMic(false);
    if (!s?.start) {
      go("room");
      return;
    }
    const record = {
      ...config,
      jd: undefined,
      outcome:
        reason === "complete"
          ? "Completed"
          : reason === "time"
            ? "Time limit reached"
            : "Ended early",
      counts: allocation(config),
      lines: s.lines,
      date: s.start,
      duration: Math.round((Date.now() - s.start) / 1000),
      live: s.live,
    };
    persist([record, ...history].slice(0, 30));
    review(record);
    go("review");
  }
  function add(s, who, text, id) {
    if (session.current !== s) return;
    let item = id && s.lines.find((x) => x.id === id);
    if (item) {
      const { clarify, skipped } = lineFor(s, config, who, text, id);
      Object.assign(item, { text, clarify, skipped });
    } else s.lines.push(lineFor(s, config, who, text, id));
    render([...s.lines]);
  }
  function addReply(s, reply) {
    retry(false);
    s.failed = false;
    if (reply.probe) s.lines.at(-1).probe = true;
    if (reply.complete) {
      finish("complete");
      return;
    }
    if (s.draft && s.draft.next !== target(config, s.lines).count)
      s.draft.abort.abort();
    s.draft = null;
    s.coding = target(config, s.lines).slot?.section === "Coding";
    if (s.coding && s.stream) {
      s.muted = true;
      s.stream.getAudioTracks()[0].enabled = false;
      muteMic(true);
    }
    if (reply.fallback)
      warn(
        "Claude returned an incomplete reply. Using a practice question for this turn.",
      );
    s.checking = false;
    s.idle.question();
    add(s, s.profile.name, reply.text);
    prepareRound(s, config, audioOn.current);
  }
  function say(s, text) {
    s.checking = false;
    s.idle.question();
    s.coding = target(config, s.lines).slot?.section === "Coding";
    add(s, s.profile.name, text);
    playText(s, text);
  }
  function playText(s, text) {
    if (!audioOn.current) return;
    if (s.voice) return s.voice.play(text);
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang =
      s.profile.lang === "hi"
        ? "hi-IN"
        : s.profile.locale === "Indian English"
          ? "en-IN"
          : "en-US";
    u.onstart = () => speak(true);
    u.onend = u.onerror = () => speak(false);
    speechSynthesis.speak(u);
  }
  async function start() {
    if (planning) return;
    setDelay(null);
    warn("");
    wait(true);
    render([]);
    time(0);
    const s = (session.current = {
      abort: new AbortController(),
      live: online,
      exerciseSeed: crypto.getRandomValues(new Uint32Array(1))[0],
      profile,
      idle: checkIns(profile.lang),
      lines: [],
      index: 0,
    });
    function fail(msg) {
      if (session.current === s) {
        finish();
        warn(msg);
      }
    }
    try {
      if (live) {
        s.voice = createVoice(
          () => {
            if (session.current !== s) return;
            if (s.ended) {
              setDelay(Math.round(performance.now() - s.ended));
              s.ended = null;
            }
            speak(true);
          },
          () => {
            s.opening = false;
            speak(false);
          },
          (reason) =>
            warn(
              reason ||
                "Sarvam playback failed. Check your voice settings or continue with the transcript.",
            ),
          profile.name,
        );
        s.voice.mute(!audioOn.current);
      }
      if (online) {
        s.muted = mute;
        const opening = await ask(s, config);
        if (session.current !== s) return;
        addReply(s, opening);
        if (s.coding) {
          s.muted = true;
          muteMic(true);
        } else if (!mute) enableMic(s);
        if (audioOn.current) {
          s.voice.play(opening.text);
          s.opening = true;
        }
      } else {
        muteMic(true);
        say(s, question(config, 0, s.exerciseSeed));
      }
      s.start = Date.now();
      go("active");
      wait(false);
    } catch (err) {
      fail(err.message);
    }
  }
  function enableMic(s) {
    if (s.openingMic) return;
    s.openingMic = true;
    s.pause = spokenTurn({
      delay: pauseMs,
      update(text, hold) {
        s.voice.cancel();
        s.turn = (s.turn || 0) + 1;
        s.pending = false;
        think(false);
        listen(true);
        warn("");
        s.answerId ??= crypto.randomUUID();
        add(s, "You", text, s.answerId);
        s.lines.at(-1).fragment = hold;
      },
      thinking() {
        think(true);
        listen(false);
      },
      prepare(signal) {
        return nextReply(s, config, signal);
      },
      release(reply, lastSound) {
        if (session.current !== s) return;
        think(false);
        s.answerId = null;
        listen(false);
        if (reply.hold) {
          s.checking = true;
          const nudge =
            s.profile.lang === "hi"
              ? "आराम से सोचिए। जब तैयार हों, आगे बताइए।"
              : "Take your time. I’m listening.";
          add(s, s.profile.name, nudge);
          s.idle.tick(true);
          playText(s, nudge);
          return;
        }
        s.ended = lastSound;
        addReply(s, reply);
        if (!reply.complete && audioOn.current) s.voice.play(reply.text);
      },
      fail(e) {
        listen(false);
        think(false);
        s.answerId = null;
        s.failed = true;
        retry(true);
        warn(e.message);
      },
    });
    function unavailable() {
      s.pause.cancel();
      think(false);
      s.answerId = null;
      if (session.current !== s) return;
      s.stream?.getTracks().forEach((track) => track.stop());
      s.stream = null;
      s.socket?.close();
      s.ctx?.close();
      s.muted = true;
      muteMic(true);
      listen(false);
      warn(
        "Microphone transcription unavailable. Type an answer or retry the microphone.",
      );
    }
    microphone(
      s,
      () => {
        s.voice.cancel();
        s.pause.speechStart();
        listen(true);
        clearTimeout(s.listenTimer);
        s.listenTimer = setTimeout(() => {
          if (session.current === s && !s.answerId) listen(false);
        }, 12000);
      },
      (text) => {
        clearTimeout(s.listenTimer);
        const action = recognitionAction(text, s.checking);
        if (!s.answerId && action !== "answer") {
          listen(false);
          s.idle.tick(true);
          return;
        }
        s.pause.transcript(text, true);
      },
      unavailable,
    )
      .catch(unavailable)
      .finally(() => {
        s.openingMic = false;
      });
  }
  async function respond(s, text) {
    const turn = (s.turn = (s.turn || 0) + 1);
    s.voice.cancel();
    s.ended = performance.now();
    s.pending = true;
    warn("");
    if (text) add(s, "You", text);
    try {
      think(true);
      const reply = await nextReply(s, config, s.abort.signal);
      if (session.current !== s || turn !== s.turn) return;
      addReply(s, reply);
      if (!reply.complete && audioOn.current) s.voice.play(reply.text);
    } catch (e) {
      if (session.current === s && turn === s.turn) {
        s.failed = true;
        retry(true);
        warn(e.message);
      }
    } finally {
      if (s.turn === turn && session.current === s) {
        think(false);
        s.pending = false;
      }
    }
  }
  function editAnswer(value) {
    const s = session.current;
    if (s?.checking) {
      s.checking = false;
      s.voice?.cancel();
      window.speechSynthesis?.cancel();
      speak(false);
    }
    type(value);
  }
  function submit(e) {
    e.preventDefault();
    sendText(input.trim());
  }
  function sendText(text) {
    const s = session.current;
    if (!text || !s) return;
    if (retryable) {
      warn("Retry the previous response before moving on.");
      return;
    }
    if (s.pending || listening || s.answerId)
      return warn("Wait for the current turn to finish.");
    type("");
    if (s.coding && intent(text) === "answer") text = language + "\n" + text;
    if (s.live) return respond(s, text);
    warn("");
    add(s, "You", text);
    const next = target(config, s.lines);
    if (!next.slot) return finish("complete");
    say(s, question(config, next.count, s.exerciseSeed));
  }
  function mic() {
    const s = session.current;
    if (s?.coding)
      return warn(
        "Submit code or pseudocode in the editor. The microphone is paused for this round.",
      );
    if (s && !s.live) {
      if (listening) {
        s.recognition.stop();
        return;
      }
      const Recognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition)
        return warn(
          "Dictation is unavailable in this browser. Type your answer below.",
        );
      warn("");
      s.voice?.cancel();
      window.speechSynthesis?.cancel();
      speak(false);
      const rec = (s.recognition = new Recognition());
      rec.lang =
        profile.lang === "hi"
          ? "hi-IN"
          : profile.locale === "Indian English"
            ? "en-IN"
            : "en-US";
      rec.onresult = (e) =>
        type((old) => (old + " " + e.results[0][0].transcript).trim());
      rec.onerror = () => {
        if (session.current === s)
          warn(
            "Dictation unavailable. Check microphone access or type your answer.",
          );
      };
      rec.onend = () => {
        listen(false);
        muteMic(true);
      };
      rec.start();
      listen(true);
      muteMic(false);
      return;
    }
    if (s?.live) {
      s.muted = !mute;
      if (s.stream) s.stream.getAudioTracks()[0].enabled = mute;
      else if (mute) enableMic(s);
      if (!mute && !s.answerId) listen(false);
    }
    muteMic(!mute);
  }
  async function cameraToggle() {
    if (video) return cam(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      cam(stream);
      warn("");
    } catch {
      warn(
        "Camera unavailable. Check browser permissions. You can continue without video.",
      );
    }
  }
  function volume() {
    audioOn.current = !sound;
    hear(!sound);
    session.current?.voice?.mute(sound);
    if (sound) {
      window.speechSynthesis?.cancel();
      speak(false);
    }
  }
  function navigate(p) {
    cam(null);
    warn("");
    go(p);
    expand(false);
  }
  const current = lines.findLast((l) => l.who !== "You" && l.section);
  const coding = current?.section === "Coding";
  const total = allocation(config).reduce((a, b) => a + b, 0);
  return (
    <div className="practiceStudio">
      <div className="studioNav">
        <div className="tabs">
          {[
            ["room", AudioLines, "Interview"],
            ["history", History, "History"],
          ].map(([p, I, name]) => (
            <button
              key={p}
              disabled={busy || active || planning}
              className={
                (
                  p === "room"
                    ? active || page === "room"
                    : page === "history" || page === "review"
                )
                  ? "chosen"
                  : ""
              }
              onClick={() => navigate(p)}
            >
              <I />
              {name}
            </button>
          ))}
        </div>
        <div className="user">
          <button title="Help" onClick={() => show("Help")}>
            <CircleHelp />
          </button>
        </div>
      </div>
      <main>
        <div className={"heading " + (page === "room" ? "practiceIntro" : "")}>
          {page === "room" && <Voiceprint />}
          <div>
            <h1>
              {
                {
                  room: "Plan your interview",
                  active: config.role,
                  history: "Interview history",
                  review: "Interview review",
                }[page]
              }
            </h1>
            <div className="sub">
              {
                {
                  room: "Practise privately. Your answers and feedback stay separate from applications.",
                  active:
                    config.level +
                    " · " +
                    config.difficulty +
                    " · " +
                    config.minutes +
                    " min",
                  history:
                    "Your last 30 sessions are encrypted on this device for your account.",
                  review: [report?.role, report?.kind, report?.outcome]
                    .filter(Boolean)
                    .join(" · "),
                }[page]
              }
            </div>
          </div>
          {page === "room" ? (
            <button className="secondary" onClick={() => show("Device check")}>
              <Headphones />
              Test devices
            </button>
          ) : active ? (
            <button className="end" onClick={() => show("End interview?")}>
              <PhoneOff />
              End interview
            </button>
          ) : (
            <button className="primary small" onClick={() => navigate("room")}>
              New interview <ArrowRight />
            </button>
          )}
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
            {retryable && active && (
              <button
                disabled={thinking}
                onClick={() => respond(session.current, null)}
              >
                Retry question
              </button>
            )}
            <button onClick={() => warn("")}>
              <X />
            </button>
          </div>
        )}
        {(active || page === "room") && (
          <div className={active ? "grid sessionGrid" : "planner"}>
            {!active && (
              <div className="left">
                {jobs.length > 0 && (
                  <label className="postingSelect">
                    Practise with a job posting
                    <select
                      value={selected}
                      disabled={busy || planning}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        if (!selected) custom.current = config;
                        pick(id || "");
                        const job = jobs.find((j) => j.id === id);
                        dispatch({
                          type: "edit",
                          patch: job ? fromPosting(job) : custom.current,
                        });
                      }}
                    >
                      <option value="">Custom interview</option>
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title} · {j.company}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <Brief
                  c={config}
                  dispatch={dispatch}
                  busy={busy}
                  online={online}
                  planning={planning}
                  planBusy={planBusy}
                />
                <Mix c={config} dispatch={dispatch} busy={busy || planning} />
              </div>
            )}
            <div className="right">
              <Stage
                {...{
                  active,
                  full,
                  talk,
                  busy,
                  video,
                  camera,
                  profile,
                  show,
                  thinking,
                  listening,
                  online,
                  mute,
                  mic,
                  cameraToggle,
                  sound,
                  volume,
                  expand,
                }}
                remaining={clock(Math.max(0, config.minutes * 60 - elapsed))}
              />{" "}
              {!active && (
                <Launch
                  {...{ dispatch, busy, finish, online, planning }}
                  start={online ? () => show("Ready to begin?") : start}
                  c={config}
                  settings={() => show("Settings")}
                />
              )}
            </div>
            {active && (
              <AnswerPanel
                {...{
                  current,
                  total,
                  coding,
                  online,
                  pauseMs,
                  delay,
                  lines,
                  thinking,
                  listening,
                  input,
                  sendText,
                  language,
                  chooseLanguage,
                  submit,
                }}
                mode={config.mode}
                type={editAnswer}
              />
            )}
          </div>
        )}
        {page === "history" && (
          <section className="card">
            {!history.length && (
              <p>
                Complete an interview to see your transcript and feedback here.
              </p>
            )}
            {history.map((item) => (
              <div className="row" key={item.date}>
                <button
                  onClick={() => {
                    review(item);
                    go("review");
                  }}
                >
                  <b>{item.role}</b>
                  {item.kind} · {new Date(item.date).toLocaleString()} ·{" "}
                  {clock(item.duration)}
                  <ArrowRight />
                </button>
                <button
                  title="Delete session"
                  onClick={() => {
                    review(item);
                    show("Delete session?");
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </section>
        )}
        {page === "review" && (
          <div className="grid review">
            <section className="card transcript">
              <h2>Transcript</h2>
              <Transcript lines={report.lines} />
            </section>
            <Review
              key={report.date}
              report={report}
              history={() => navigate("history")}
              save={(feedback) => {
                const updated = { ...report, feedback };
                review(updated);
                persist(
                  history.map((r) => (r.date === updated.date ? updated : r)),
                );
              }}
            />
          </div>
        )}
      </main>
      {modal && (
        <div className="overlay">
          <section role="dialog" className="card dialog">
            <button className="close" title="Close" onClick={() => show("")}>
              <X />
            </button>
            <h2>{modal}</h2>
            {modal === "Ready to begin?" ? (
              <>
                <p>
                  {profile.name} will ask one question at a time. Take a moment
                  to settle in. Your first question and timer start when you’re
                  ready.
                </p>
                <label>
                  Pause after you speak
                  <select
                    value={pauseMs}
                    onChange={(e) => {
                      setPauseMs(Number(e.target.value));
                      localStorage.setItem(store.name + "-gap", e.target.value);
                    }}
                  >
                    <option value="0">Automatic · short pause</option>
                    <option value="1500">1.5 seconds</option>
                    <option value="3000">3 seconds</option>
                    <option value="8000">8 seconds</option>
                  </select>
                </label>
                <p>
                  {mute
                    ? "Your microphone is muted. You can type instead."
                    : "The microphone waits for the first question to finish. Your answers are sent automatically after a pause."}
                </p>
                <button
                  className="primary"
                  style={{ width: "100%" }}
                  onClick={() => {
                    show("");
                    start();
                  }}
                >
                  I’m ready
                </button>
              </>
            ) : modal === "Choose interviewer" ? (
              <Picker
                current={profile}

                live={live}
                select={(p) => {
                  localStorage.setItem(store.name + "-profile", p.name);
                  dispatch({ type: "edit", patch: { profile: p.name } });
                  show("");
                }}
              />
            ) : modal === "Device check" ? (
              <Devices />
            ) : modal === "Settings" ? (
              <>
                <p>
                  {live
                    ? "Sarvam transcribes speech and voices the questions. Claude receives the conversation text. English voices use Indian English pronunciation."
                    : "Realtime voice requires ANTHROPIC_API_KEY and SARVAM_API_KEY in the server .env.local file and a restart."}
                </p>
                <label>
                  Response mode
                  <select
                    value={config.mode}
                    disabled={active || busy}
                    onChange={(e) =>
                      dispatch({
                        type: "edit",
                        patch: { mode: e.target.value },
                      })
                    }
                  >
                    <option>Fast</option>
                    <option>Adaptive</option>
                  </select>
                </label>
                <p>
                  {config.mode === "Fast"
                    ? "Prepares the next question while you answer. Brief answers and clarification requests still get a live response."
                    : "Checks your answer before switching topics. A follow-up stays on the same question. This may take a little longer."}
                </p>
                <label>
                  Pause after speaking
                  <select
                    value={pauseMs}
                    disabled={active || busy}
                    onChange={(e) => {
                      setPauseMs(Number(e.target.value));
                      localStorage.setItem(store.name + "-gap", e.target.value);
                    }}
                  >
                    <option value="0">Automatic · short pause</option>
                    <option value="1500">1.5 seconds</option>
                    <option value="3000">3 seconds</option>
                    <option value="8000">8 seconds</option>
                  </select>
                </label>
                <p>
                  {active
                    ? "Change the pause before your next interview."
                    : "Continue speaking to restart the pause."}
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={!online}
                    disabled={!live || active || busy}
                    onChange={() => setPractice(!practice)}
                  />{" "}
                  Practice mode
                </label>
                <p>
                  Practice uses scripted prompts with{" "}
                  {live ? profile.source : "browser speech"}. Dictation may use
                  your browser’s speech service. Camera preview stays on this
                  device.
                </p>
              </>
            ) : modal === "Help" ? (
              <p>
                Paste a job description and select Suggest plan with Claude, or
                enter the job and skills yourself. Edit the four percentages
                until they total 100%. Click the interviewer’s name to preview
                voices. Start the interview, then speak in Realtime mode or type
                your answers. In practice mode, click the mic to dictate and
                send each response. End early at any time to review your
                transcript. Delete sessions from History.
              </p>
            ) : (
              <>
                <p>
                  {active
                    ? "Your transcript will be saved in this browser."
                    : "This removes the saved transcript and review from this browser."}
                </p>
                <button
                  className="end"
                  onClick={() => {
                    if (active) finish();
                    else {
                      persist(history.filter((x) => x.date !== report.date));
                      show("");
                    }
                  }}
                >
                  {active ? "End and review" : "Delete"}
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
