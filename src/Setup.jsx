import { practiceFetch } from "./practiceStore.js";
import React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  Clock3,
  ChevronDown,
} from "lucide-react";
import {
  levels,
  difficulty,
  styles,
  sections,
  presets,
  allocation,
  problem,
} from "./plan";
import { focusByRole } from "./plan";
const example =
  "Build accessible React interfaces for a high-traffic dashboard. Own TypeScript components, profile page performance, and collaborate with design and backend engineers.";
function Field({ label, choices, value, change }) {
  return (
    <label>
      {label}
      <span className="drop">
        <select value={value} onChange={(e) => change(e.target.value)}>
          {choices.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <ChevronDown />
      </span>
    </label>
  );
}
export function Brief({ c, dispatch, busy, online, planning, planBusy }) {
  const [notice, note] = React.useState("");
  async function suggest() {
    planBusy(true);
    note("");
    try {
      const res = await practiceFetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jd: c.jd }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      edit({ ...result, kind: "Custom" });
      note(
        "Suggested role, skills and question mix applied. Edit any field before starting.",
      );
    } catch (e) {
      note(e.message);
    } finally {
      planBusy(false);
    }
  }
  const edit = (patch) => dispatch({ type: "edit", patch });
  const select = (key, label, choices) => (
    <Field
      label={label}
      choices={choices}
      value={c[key]}
      change={(v) => edit({ [key]: v })}
    />
  );
  return (
    <fieldset className="brief card" disabled={busy || planning}>
      <div className="sectionTitle">
        <h2>Role &amp; requirements</h2>
        {online && c.jd.trim().length >= 30 ? (
          <button className="textlink" onClick={suggest}>
            {planning ? "Reading description…" : "Suggest plan with Claude"}
            <ArrowUpRight />
          </button>
        ) : (
          <button
            className="textlink"
            onClick={() =>
              edit({
                role: "Frontend Developer",
                skills: "React, TypeScript, Accessibility",
                jd: example,
              })
            }
          >
            Use example <ArrowUpRight />
          </button>
        )}
      </div>
      {notice && <div role="status">{notice}</div>}
      <div className="pair">
        <label>
          Job title
          <input
            list="roles"
            maxLength={100}
            value={c.role}
            onChange={(e) => dispatch({ type: "role", value: e.target.value })}
          />
        </label>
        <datalist id="roles">
          {Object.keys(focusByRole).map((role) => (
            <option key={role}>{role}</option>
          ))}
        </datalist>
        {select("level", "Experience", levels)}
      </div>
      <label>
        Job description{" "}
        <span className="hint">{c.jd.length.toLocaleString()} / 6,000</span>
        <textarea
          rows={4}
          maxLength={6000}
          placeholder="Paste the job description here. What will you own, and which problems will you need to solve?"
          value={c.jd}
          onChange={(e) => edit({ jd: e.target.value })}
        />
      </label>
      <label>
        Skills to focus on <span className="hint">Comma separated</span>
        <input
          value={c.skills}
          maxLength={360}
          placeholder="e.g. SQL, Python, data modeling"
          onChange={(e) => edit({ skills: e.target.value })}
        />
      </label>
      <div className="pair">
        {select("difficulty", "Difficulty", difficulty)}
        {select("style", "Interviewer style", Object.keys(styles))}
      </div>
    </fieldset>
  );
}
export function Mix({ c, dispatch, busy }) {
  const counts = allocation(c),
    total = c.weights.reduce((a, b) => a + b, 0);
  return (
    <fieldset className="mix card" disabled={busy}>
      <div className="sectionTitle">
        <h2>Question mix</h2>
        <span className="drop">
          <select
            aria-label="Mix preset"
            value={c.kind}
            onChange={(e) => dispatch({ type: "preset", name: e.target.value })}
          >
            {Object.keys(presets).map((k) => (
              <option key={k}>{k}</option>
            ))}
            <option disabled>Custom</option>
          </select>
          <ChevronDown />
        </span>
      </div>
      <div className="bar">
        {c.weights.map((v, i) => (
          <i key={i} style={{ flex: v }} />
        ))}
      </div>
      <div className="weights">
        {sections.map((section, i) => (
          <label key={section}>
            <span>
              <i />
              {section}
            </span>
            <div>
              <input
                aria-label={section + " percentage"}
                min="0"
                max="100"
                type="number"
                value={c.weights[i]}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  dispatch({
                    type: "weight",
                    index: i,
                    value: Math.max(0, Math.min(100, Number(e.target.value))),
                  })
                }
              />
              %
            </div>
            <small>
              {total === 100
                ? counts[i] + " question" + (counts[i] === 1 ? "" : "s")
                : "—"}
            </small>
          </label>
        ))}
      </div>
      <footer className={total === 100 ? "" : "invalid"}>
        {total === 100
          ? "Percentages set the question count for each round."
          : "Adjust the weights to reach 100%."}
        <b>{total}%</b>
      </footer>
    </fieldset>
  );
}
export function Launch({
  c,
  dispatch,
  online,
  busy,
  start,
  finish,
  settings,
  planning,
}) {
  const issue = problem(c);
  return (
    <div className="launch card">
      <div className="sectionTitle">
        <h2>Session length</h2>
        <button title="Audio settings" onClick={settings}>
          <SlidersHorizontal />
        </button>
      </div>
      <div className="segments">
        {[10, 15, 20, 30, 45].map((n) => (
          <button
            key={n}
            disabled={busy}
            className={n === c.minutes ? "selected" : ""}
            onClick={() => dispatch({ type: "edit", patch: { minutes: n } })}
          >
            {n}
          </button>
        ))}
      </div>
      <p>
        <Clock3 />
        {c.minutes} min · {allocation(c).reduce((a, b) => a + b, 0)} questions ·{" "}
        {online ? c.mode + " voice" : "Practice mode"}
      </p>
      <button
        className="primary"
        disabled={planning || (!busy && !!issue)}
        onClick={busy ? finish : start}
      >
        {busy ? "Cancel connection" : "Start interview"}
        {!busy && <ArrowRight />}
      </button>
      {issue ? (
        <p role="alert">{issue}</p>
      ) : (
        <small>
          {online
            ? "Claude + Sarvam · Audio and answers are processed online."
            : "Scripted questions · Your transcript stays in this browser."}
        </small>
      )}
    </div>
  );
}
