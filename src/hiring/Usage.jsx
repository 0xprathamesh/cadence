import React, { useState, useEffect, useRef } from "react";
import {
  LoaderCircle,
  RefreshCw,
  Settings2,
  Server,
  LogOut,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { Brand } from "./Workspace";
import { request } from "./client";
const digits = (v, d = 2) =>
  Number(v).toLocaleString("en-US", {
    maximumFractionDigits: d,
    minimumFractionDigits: d,
  });
const money = (v) => "$" + digits(v, v && v < 0.01 ? 6 : 4);
const amount = (rows, key) => rows.reduce((a, b) => a + b[key], 0);
function group(rows, key) {
  const groups = new Map();
  for (const r of rows) {
    const k = key(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups];
}
function Breakdown({ rows, title, by }) {
  const values = group(rows, by);
  return (
    <div className="list">
      <h3>{title}</h3>
      <div className="usageRow labels">
        <span>Activity</span>
        <span>Requests¹</span>
        <span>Credits</span>
        <span>Est. USD</span>
      </div>
      {values.map(([key, items]) => (
        <details key={key}>
          <summary className="usageRow">
            <b>{key}</b>
            <span>{amount(items, "calls")}</span>
            <span>{digits(amount(items, "credits"), 4)}</span>
            <b>{money(amount(items, "usd"))}</b>
          </summary>
          {items.map((r, i) => (
            <div className="usageLine" key={i}>
              <div>
                <b>
                  {r.provider} · {r.model}
                </b>
                <p>
                  {r.day} · {r.purpose}
                  {r.round ? " · Round " + r.round : ""}
                </p>
              </div>
              <div>
                {r.unit === "tokens"
                  ? r.inputs + " in / " + r.outputs + " out"
                  : r.unit === "milliseconds"
                    ? digits(r.inputs / 60000) + " min"
                    : r.inputs + " characters"}
                <p>
                  {r.calls} requests · {r.failures} failed
                </p>
              </div>
              <b>
                {r.currency} {digits(r.native, 6)}
              </b>
            </div>
          ))}
        </details>
      ))}
      {!values.length && (
        <p className="blank">No recorded usage for this period.</p>
      )}
    </div>
  );
}
function Settings({ team, models, save, busy }) {
  const [llm, choose] = useState(team.llm),
    [reviewer, setReviewer] = useState(team.reviewer || team.llm),
    [voice, speak] = useState(team.voice);
  function select(label, unit, value, change) {
    const chosen = models.find((m) => m.id === value);
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => change(e.target.value)}>
          {models
            .filter((m) => m.unit === unit)
            .map((m) => (
              <option key={m.id} value={m.id} disabled={!m.enabled}>
                {m.provider} · {m.id}
                {m.enabled ? "" : " (key missing)"}
              </option>
            ))}
        </select>
        <small>
          {chosen?.currency} {chosen?.input}
          {unit === "tokens"
            ? " input / " + chosen?.output + " output per million tokens"
            : " per 1,000 characters"}
        </small>
      </label>
    );
  }
  return (
    <aside className="card stack sticky">
      <h2>
        <Settings2 /> Team models
      </h2>
      <b>{team.name}</b>
      {select("Live interviews and drafting", "tokens", llm, choose)}
      {select("Screening and evidence review", "tokens", reviewer, setReviewer)}
      {select("Speech synthesis", "characters", voice, speak)}
      <div>
        <b>Transcription</b>
        <p>Sarvam · saaras:v3</p>
        <small>INR 0.49 per minute</small>
      </div>
      <p>
        New requests use these providers. Started rounds keep their original
        models through assessment.
      </p>
      <button
        className="primary"
        disabled={
          busy ||
          (llm === team.llm &&
            reviewer === (team.reviewer || team.llm) &&
            voice === team.voice)
        }
        onClick={() =>
          save({ id: team.id, version: team.version, llm, reviewer, voice })
        }
      >
        Save models
      </button>
    </aside>
  );
}
export function Usage({ user }) {
  const admin = user.role === "admin";
  const [days, range] = useState(7),
    [id, select] = useState(admin ? 0 : user.id),
    [data, set] = useState(null),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [notice, tell] = useState("");
  const token = useRef(0);
  async function refresh(show = true) {
    const seq = ++token.current;
    if (show) wait(true);
    try {
      const next = await request("usage", { days, team: id || undefined });
      if (seq === token.current) {
        set(next);
        warn("");
      }
    } catch (e) {
      if (seq === token.current) warn(e.message);
    } finally {
      if (seq === token.current) wait(false);
    }
  }
  useEffect(() => {
    set(null);
    tell("");
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh(false);
    }, 30000);
    return () => {
      clearInterval(timer);
      token.current++;
    };
  }, [id, days]);
  const teams = data?.teams || [],
    team = teams.find((t) => t.id === id),
    rows = data?.rows || [];
  const name = (tid) => teams.find((t) => t.id === tid)?.name || "Team " + tid;
  const rounds = rows.filter((r) => r.round);
  const stats = [
    ["Estimated spend", money(amount(rows, "usd"))],
    ["Cadence credits", digits(amount(rows, "credits"), 4)],
    ["Round cost", money(amount(rounds, "usd"))],
    ["Metered rounds", new Set(rounds.map((r) => r.round)).size],
  ];
  async function save(payload) {
    wait(true);
    tell("");
    try {
      await request("models", payload);
      tell("Team models saved.");
      await refresh();
    } catch (e) {
      warn(e.message);
      wait(false);
    }
  }
  return (
    <div className="stack usage">
      <div className="heading">
        <h1>{admin ? "Team usage" : "Usage & models"}</h1>
        {admin && (
          <select
            aria-label="Team"
            value={id}
            onChange={(e) => select(+e.target.value)}
          >
            <option value={0}>All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · #{t.id}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Date range"
          value={days}
          onChange={(e) => range(+e.target.value)}
        >
          {[1, 7, 30, 90].map((d) => (
            <option key={d} value={d}>
              {d === 1 ? "Today" : "Last " + d + " days"}
            </option>
          ))}
        </select>
        <button
          aria-label="Refresh usage"
          disabled={busy}
          onClick={() => refresh()}
        >
          <RefreshCw />
        </button>
      </div>
      {error && (
        <div role="alert" className="bad card">
          {error}
        </div>
      )}
      {notice && <div className="callout">{notice}</div>}
      {!data && busy && <LoaderCircle className="spin" />}
      {data && (
        <>
          <section className="stats">
            {stats.map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </section>
          <div className={team ? "split" : ""}>
            <section className="stack">
              {!team && admin && (
                <div className="list">
                  <h3>Organizations</h3>
                  {teams.map((t) => {
                    const used = rows.filter((r) => r.team === t.id);
                    return (
                      <button
                        className="item"
                        key={t.id}
                        onClick={() => select(t.id)}
                      >
                        <div className="grow">
                          <b>
                            {t.name} · #{t.id}
                          </b>
                          <p>
                            {t.llm} · {t.reviewer || t.llm} · {t.voice}
                          </p>
                        </div>
                        <span>
                          {digits(amount(used, "credits"), 4)} credits
                        </span>
                        <b>{money(amount(used, "usd"))}</b>
                        <ArrowRight />
                      </button>
                    );
                  })}
                  {!teams.length && (
                    <p className="blank">
                      Registered organizations will appear here.
                    </p>
                  )}
                </div>
              )}
              <Breakdown
                rows={rows}
                title="Daily consumption · IST"
                by={(r) => r.day}
              />
              <Breakdown
                rows={rows}
                title="By provider"
                by={(r) => r.provider}
              />
              <Breakdown
                rows={rounds}
                title="Interview and coding rounds"
                by={(r) => name(r.team) + " · #" + r.round}
              />
              <small>
                ¹ Transcription is counted in audio segments. Estimates use
                recorded token counts, submitted text and streamed audio. One
                Cadence credit equals US$0.01. INR estimates use ₹{data.fx} per
                US dollar. These are internal estimates, excluding provider
                discounts and tax. Signed-in employer practice uses Claude and
                Sarvam. Personal practice is excluded.
              </small>
            </section>
            {team && (
              <Settings
                key={team.id + "-" + team.version}
                team={team}
                models={data.models}
                save={save}
                busy={busy}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
export function Admin({ user, logout, run, load, busy, error }) {
  return (
    <>
      <header>
        <div className="wrap bar">
          <Brand home="admin" />
          <b>
            <ShieldCheck /> Administration
          </b>
          <button className="account" onClick={logout}>
            <LogOut />
            Log out
          </button>
        </div>
      </header>
      <main className="wrap">
        {error && (
          <div role="alert" className="bad card">
            {error}
          </div>
        )}
        {user.rotate ? (
          <form
            className="card stack changePassword"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                if (f.get("password") !== f.get("again"))
                  throw Error("Passwords must match.");
                await request("rotate", { password: f.get("password") });
                await load();
              });
            }}
          >
            <h2>Secure your admin account</h2>
            <p>
              Replace the one-time password before viewing organization usage.
            </p>
            <label>
              New password
              <input
                name="password"
                type="password"
                required
                autoComplete="new-password"
                minLength={14}
                maxLength={128}
                placeholder="At least 14 characters"
              />
            </label>
            <label>
              Repeat password
              <input
                name="again"
                required
                type="password"
                autoComplete="new-password"
              />
            </label>
            <button className="primary" disabled={busy}>
              Update password
            </button>
          </form>
        ) : (
          <Usage user={user} />
        )}
      </main>
    </>
  );
}
