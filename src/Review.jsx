import { practiceFetch } from "./practiceStore.js";
import React, { useState, useRef, useEffect } from "react";
import { sections } from "./plan";
export default function Review({ report, save, history }) {
  const pending = useRef();
  useEffect(() => () => pending.current?.abort(), []);
  const [status, set] = useState("");
  const answers = report.lines.filter(
    (l) =>
      l.who === "You" && !l.clarify && !l.skipped && !l.probe && !l.fragment,
  );
  const notes = report.feedback;
  async function request() {
    set("Preparing feedback…");
    try {
      const {
        lines,
        role,
        profile,
        level,
        difficulty,
        weights,
        minutes,
        style,
        skills,
      } = report;
      pending.current = new AbortController();
      const r = await practiceFetch("/api/review", {
        signal: pending.current.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          profile,
          level,
          difficulty,
          weights,
          minutes,
          style,
          skills: skills || role,
          jd: "",
          lines: lines
            .filter((l) => !l.skipped && !l.clarify)
            .map(({ text, who, section }) => ({
              text: text.slice(0, 3500),
              who,
              section,
            })),
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      if (!pending.current.signal.aborted) save(data);
      set("");
    } catch (e) {
      set(e.message);
    }
  }
  return (
    <section className="card notes">
      <h2>Practice notes</h2>
      <p>
        {answers.length} answers · {Math.floor(report.duration / 60)}m{" "}
        {report.duration % 60}s · {report.profile}
      </p>
      {report.weights &&
        sections.map(
          (section, i) =>
            report.weights[i] > 0 && (
              <div className="stat" key={section}>
                {section} · {report.weights[i]}%
                <b>
                  {answers.filter((a) => a.section === section).length} /{" "}
                  {report.counts[i]} answered
                </b>
              </div>
            ),
        )}
      {notes ? (
        <>
          <p>{notes.summary}</p>
          {notes.rounds.map((r, i) => (
            <div key={i}>
              <b>{r.section}</b>
              <p>{r.evidence}</p>
              <p>{r.next}</p>
            </div>
          ))}
          <b>Try next</b>
          <p>{notes.exercise}</p>
        </>
      ) : answers.length ? (
        <>
          <p>
            Review your shortest answer. Explain the constraint, the choice you
            made and how you checked the result.
          </p>
          {report.live && report.weights && (
            <>
              <button
                className="primary"
                disabled={status === "Preparing feedback…"}
                onClick={request}
              >
                Get feedback
              </button>
              <small>
                Sends your transcript and any code to Claude for coaching. Code
                is reviewed without execution.
              </small>
              <p role="status">{status}</p>
            </>
          )}
        </>
      ) : (
        <p>
          No completed answers yet. You can start another session at any time.
        </p>
      )}
      <button className="secondary" onClick={history}>
        View history
      </button>
    </section>
  );
}
