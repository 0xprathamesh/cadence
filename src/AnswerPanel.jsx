import React, { useRef, useEffect } from "react";
import { Send } from "lucide-react";
export function Transcript({ lines }) {
  const end = useRef();
  useEffect(() => {
    const el = end.current;
    el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <div className="scroll" ref={end}>
      {lines.map(({ who, text }, i) => (
        <p key={i}>
          <b>{who}</b>
          {text}
        </p>
      ))}
    </div>
  );
}
export function AnswerPanel({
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
  type,
  mode,
}) {
  return (
    <section className={"card transcript " + (coding ? "codeRound" : "")}>
      <div className="roundTitle">
        {current?.section}{" "}
        <span>
          Question {current?.number} of {total}
        </span>
      </div>
      <progress max={total} value={current?.number || 1} />
      <h2>Live transcript</h2>
      {online && !coding && (
        <small>
          {pauseMs
            ? "Response pause · " + pauseMs / 1000 + " s"
            : mode + " · automatic turn detection"}
        </small>
      )}
      {delay !== null && (
        <small>Turn detected to audio start · {delay} ms</small>
      )}
      <Transcript lines={lines} />
      <div className="actions">
        {online && (
          <button
            disabled={thinking || listening || !!input}
            onClick={() => sendText("Please rephrase the question")}
          >
            Rephrase
          </button>
        )}
        <button
          disabled={thinking || listening || !!input}
          onClick={() => sendText("Skip")}
        >
          Skip question
        </button>
      </div>
      {!online && !coding && (
        <small>Practice mode · Type or dictate, then send.</small>
      )}
      {coding && (
        <div className="coding">
          <select
            aria-label="Code language"
            value={language}
            onChange={(e) => chooseLanguage(e.target.value)}
          >
            {[
              "JavaScript",
              "Python",
              "Java",
              "C++",
              "SQL",
              "Go",
              "TypeScript",
              "Pseudocode",
            ].map((lang) => (
              <option key={lang}>{lang}</option>
            ))}
          </select>
          <small>Mic paused · Code is reviewed, never executed</small>
        </div>
      )}
      {current?.number === total && (
        <small>Submitting this answer opens your review.</small>
      )}
      <form onSubmit={submit}>
        {coding ? (
          <textarea
            spellCheck="false"
            aria-label="Code editor"
            maxLength={2800}
            value={input}
            placeholder="Write your solution here…"
            onChange={(e) => type(e.target.value)}
          />
        ) : (
          <input
            maxLength={2800}
            placeholder="Type your answer…"
            value={input}
            onChange={(e) => type(e.target.value)}
          />
        )}
        <button title="Send" disabled={!input.trim() || thinking}>
          {coding && "Submit solution"}
          <Send />
        </button>
      </form>
    </section>
  );
}
