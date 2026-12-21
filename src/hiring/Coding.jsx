import React, { useEffect, useRef, useState } from "react";
import { Monitor, Maximize2, Lock } from "lucide-react";
import { request } from "./client";

export function Coding({ round, state, change, warn }) {
  const [mode, setMode] = useState("intro"),
    [busy, wait] = useState(false),
    [code, type] = useState(""),
    [saved, report] = useState("");
  const media = useRef(null),
    current = useRef(null),
    active = useRef(false),
    draft = useRef(""),
    sending = useRef(null),
    frameBusy = useRef(false);
  const id = round.id;
  function release() {
    const capture = media.current;
    media.current = null;
    capture?.stream.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  function log(event) {
    if (current.current)
      request("event", { id, event }, { keepalive: true }).catch(() => {});
  }
  function lock(event) {
    if (!active.current) return;
    active.current = false;
    log(event);
    release();
    setMode("locked");
    warn(
      event + ". Complete the screen checks to resume. The timer continues.",
    );
  }
  function verify() {
    if (screen.isExtended !== false) return "Display changed";
    if (!document.fullscreenElement) return "Left fullscreen";
    if (document.hidden || !document.hasFocus()) return "Focus lost";
    const track = media.current?.stream.getVideoTracks()[0];
    if (!track || track.readyState !== "live" || track.muted)
      return "Sharing stopped";
  }
  async function frame() {
    if (frameBusy.current) return;
    const problem = verify();
    if (problem) return lock(problem);
    frameBusy.current = true;
    try {
      const { canvas, video } = media.current;
      canvas
        .getContext("2d")
        .drawImage(video, 0, 0, canvas.width, canvas.height);
      await request(
        "frame",
        { id, image: canvas.toDataURL("image/jpeg", 0.55) },
        { signal: AbortSignal.timeout(4500) },
      );
    } catch {
      lock("Sharing stopped");
    } finally {
      frameBusy.current = false;
    }
  }
  useEffect(() => {
    const blur = () => lock("Focus lost"),
      full = () => {
        if (!document.fullscreenElement) lock("Left fullscreen");
      },
      hidden = () => {
        if (document.hidden) blur();
      },
      display = () => {
        if (screen.isExtended !== false) lock("Display changed");
      };
    const leave = () => lock("Page left");
    const block = (e) => {
      if (active.current) {
        e.preventDefault();
        log("Clipboard blocked");
      }
    };
    const clean = [];
    function on(target, event, fn) {
      target.addEventListener(event, fn);
      clean.push(() => target.removeEventListener(event, fn));
    }
    on(window, "blur", blur);
    on(window, "pagehide", leave);
    on(document, "visibilitychange", hidden);
    on(document, "fullscreenchange", full);
    on(screen, "change", display);
    for (const name of [
      "copy",
      "cut",
      "paste",
      "drop",
      "contextmenu",
      "dragstart",
      "selectstart",
    ])
      on(document, name, block);
    const timer = setInterval(() => {
      if (active.current) {
        frame();
        save(false);
      }
    }, 2000);
    return () => {
      if (active.current) log("Page left");
      active.current = false;
      release();
      clean.forEach((f) => f());
      clearInterval(timer);
    };
  }, []);
  async function share() {
    warn("");
    wait(true);
    let stream;
    try {
      if (
        screen.isExtended !== false ||
        !navigator.mediaDevices?.getDisplayMedia ||
        !document.fullscreenEnabled
      )
        throw Error(
          "Use a supported desktop Chromium browser with only one display connected.",
        );
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor" },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      if (track.getSettings().displaySurface !== "monitor")
        throw Error("Select Entire screen, not a window or browser tab.");
      const video = document.createElement("video");
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = Math.round((800 * video.videoHeight) / video.videoWidth);
      media.current = { video, stream, canvas };
      track.onended = () => {
        if (active.current) lock("Sharing stopped");
        else if (media.current?.stream === stream) {
          release();
          setMode("intro");
        }
      };
      setMode("ready");
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  async function start() {
    wait(true);
    warn("");
    try {
      await document.documentElement.requestFullscreen();
      if (verify())
        throw Error("Keep one screen shared, focused and fullscreen.");
      const data = await request("start", { id, sharing: true });
      if (!current.current) {
        draft.current = data.work.code || "";
        type(draft.current);
      }
      current.current = data;
      change(data);
      active.current = true;
      setMode("live");
      await frame();
    } catch (e) {
      release();
      setMode("intro");
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  async function save(finish) {
    if (!active.current || !current.current) return;
    if (sending.current) {
      if (!finish) return;
      await sending.current;
      if (!active.current) return;
    }
    const problem = verify();
    if (problem) return lock(problem);
    const last = current.current;
    if (!finish && last.work.code === draft.current) return;
    if (finish) wait(true);
    const task = request(finish ? "finish" : "save", {
      id,
      revision: last.revision,
      code: draft.current,
    });
    sending.current = task;
    try {
      const data = await task;
      current.current = data;
      report("Saved");
      if (finish) {
        active.current = false;
        release();
        change(data);
      }
    } catch (e) {
      report("Unsaved");
      warn(e.message);
    } finally {
      sending.current = null;
      wait(false);
    }
  }
  if (mode !== "live")
    return (
      <div className="card stack">
        <h2>{mode === "locked" ? "Round paused" : "Proctored coding round"}</h2>
        <p>
          Use a single display and stay in fullscreen. Switching windows,
          leaving fullscreen or stopping sharing locks the editor. Clipboard
          actions and text selection are restricted. Events are reported to the
          employer for review.
        </p>
        <p>
          Close private windows and silence notifications. While active, your
          entire screen is shared with the employer as a live preview every two
          seconds. Cadence keeps the latest preview in memory temporarily. Your
          code and event log are saved. The timer continues during
          interruptions.
        </p>
        <p>
          By continuing you agree to these checks. Contact the hiring team
          before starting if you need a different setup.
        </p>
        {mode === "ready" ? (
          <button className="primary" disabled={busy} onClick={start}>
            <Maximize2 />
            Enter fullscreen & begin
          </button>
        ) : (
          <button className="primary" disabled={busy} onClick={share}>
            <Monitor />
            Share entire screen
          </button>
        )}
      </div>
    );
  return (
    <div className="card stack secured">
      <div className="between">
        <span className="tag">
          <Lock />
          Screen shared
        </span>
        <small>{saved}</small>
      </div>
      <p className="pre">{state?.task}</p>
      <textarea
        className="code"
        aria-label="Solution"
        disabled={busy}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        maxLength={30000}
        value={code}
        onChange={(e) => {
          draft.current = e.target.value;
          type(draft.current);
          report("Saving…");
        }}
        onSelect={(e) => {
          const el = e.target;
          if (el.selectionStart !== el.selectionEnd)
            el.setSelectionRange(el.selectionEnd, el.selectionEnd);
        }}
      />
      <div className="between">
        <small>Reviewed by inspection. Code is never executed.</small>
        <button className="primary" disabled={busy} onClick={() => save(true)}>
          Submit solution
        </button>
      </div>
    </div>
  );
}
