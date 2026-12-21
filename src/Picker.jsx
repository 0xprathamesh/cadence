import React, { useState, useRef, useEffect } from "react";
import { Volume2, Check, Square } from "lucide-react";
import { profiles, sample } from "./profiles";
import { createVoice } from "./speech";
export default function Picker({ current, select, live }) {
  const options = profiles;
  const [choice, set] = useState(current),
    [playing, play] = useState(false),
    [error, warn] = useState(false);
  const preview = useRef();
  function stop() {
    preview.current?.close();
    preview.current = null;
    play(false);
  }
  useEffect(
    () => () => {
      preview.current?.close();
    },
    [],
  );
  function choose(p) {
    stop();
    warn(false);
    set(p);
  }
  function test() {
    if (playing) return stop();
    stop();
    warn(false);
    const voice = (preview.current = createVoice(
      () => play(true),
      () => play(false),
      () => warn(true),
      choice.name,
    ));
    voice.play(sample(choice));
    play(true);
  }
  return (
    <div className="picker">
      <p>Choose the language and voice for your interview.</p>
      <div className="segments">
        {[...new Set(options.map((p) => p.locale))].map((locale) => (
          <button
            key={locale}
            className={choice.locale === locale ? "selected" : ""}
            onClick={() =>
              choose(
                options.find(
                  (p) => p.locale === locale && p.gender === choice.gender,
                ) || options.find((p) => p.locale === locale),
              )
            }
          >
            {locale}
          </button>
        ))}
      </div>
      {options
        .filter((p) => p.locale === choice.locale)
        .map((p) => (
          <button
            key={p.name}
            aria-pressed={p === choice}
            className="person"
            onClick={() => choose(p)}
          >
            <span>{p.name[0]}</span>
            <div>
              {p.name}
              <small>
                {p.gender} · {live ? p.source : "Browser speech"}
              </small>
            </div>
            {p === choice && <Check />}
          </button>
        ))}
      {live ? (
        <button className="preview" onClick={test}>
          {playing ? <Square /> : <Volume2 />}
          {playing ? "Stop preview" : "Preview voice"}
        </button>
      ) : (
        <p>
          Offline practice uses the browser’s default voice for this language.
        </p>
      )}
      {error && <p role="alert">Preview unavailable. Try another voice.</p>}
      <button className="primary" onClick={() => select(choice)}>
        Interview with {choice.name}
      </button>
    </div>
  );
}
