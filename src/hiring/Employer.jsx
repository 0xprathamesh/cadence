import { Voiceprint } from "./Voiceprint";
import { pathFor, navigate } from "../routes";
import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Search,
  ChevronRight,
  Plus,
  Trash2,
  Send,
  ArrowUpRight,
  BookOpenText,
  ListChecks,
  CalendarClock,
  Users,
  CheckCircle2,
} from "lucide-react";
import { JobIntro, RoleDescription, ApplicationGuide } from "./Role";
import { Avatar, Badge, Brand } from "./Workspace";
import { levels } from "../plan";
import { profiles } from "../profiles";
import { request, status, localTime } from "./client";
const template = {
  title: "",
  location: "",
  level: "Mid-level",
  skills: "",
  jd: "",
  profile: "Aria",
  minutes: 20,
  criteria: [
    { name: "", weight: 60 },
    { name: "", weight: 40 },
  ],
  questions: [""],
  threshold: 65,
};
export function Builder({ run, nav, busy, user, tell }) {
  const preview = React.useRef(null);
  const [reviewing, review] = useState(false);

  const [draft, edit] = useState(template),
    [brief, type] = useState(""),
    [chat, append] = useState([]);
  const listing = { ...draft, company: user.name };
  function patch(key, value) {
    edit({ ...draft, [key]: value });
  }
  function field(key, label, opts) {
    const props = {
      value: draft[key],
      onChange: (e) =>
        patch(
          key,
          typeof draft[key] === "number"
            ? Number(e.target.value)
            : e.target.value,
        ),
      required: true,
    };
    return (
      <label>
        {label}
        {Array.isArray(opts) ? (
          <select {...props}>
            {opts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : key === "jd" ? (
          <textarea
            placeholder={
              "Describe the team and what this person will own.\n\nResponsibilities\n- Add a responsibility\n\nRequirements\n- Add a requirement"
            }
            rows={9}
            minLength={30}
            maxLength={5400}
            {...props}
          />
        ) : (
          <input {...props} {...opts} />
        )}
      </label>
    );
  }
  function rows(key, label) {
    const items = draft[key],
      criteria = key === "criteria";
    return (
      <>
        {items.map((v, i) => {
          const update = (value) =>
            patch(
              key,
              items.map((old, n) => (n === i ? value : old)),
            );
          return (
            <div className="row editor" key={i}>
              <input
                aria-label={label + " " + (i + 1)}
                placeholder={
                  criteria
                    ? "Skill or job requirement"
                    : "Ask about a relevant experience"
                }
                value={criteria ? v.name : v}
                onChange={(e) =>
                  update(
                    criteria ? { ...v, name: e.target.value } : e.target.value,
                  )
                }
                required
                maxLength={criteria ? 180 : 350}
              />
              {criteria && (
                <>
                  <input
                    aria-label={"Weight " + (i + 1)}
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={v.weight}
                    onChange={(e) =>
                      update({ ...v, weight: Number(e.target.value) })
                    }
                  />
                  %
                </>
              )}
              <button
                type="button"
                className="icon"
                disabled={criteria && items.length === 1}
                aria-label={"Remove " + label + " " + (i + 1)}
                onClick={() =>
                  patch(
                    key,
                    items.filter((_, n) => n !== i),
                  )
                }
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          disabled={items.length >= 10}
          onClick={() =>
            patch(key, [...items, criteria ? { name: "", weight: 1 } : ""])
          }
        >
          <Plus />
          Add {label}
        </button>
      </>
    );
  }
  const sum = draft.criteria.reduce((s, c) => s + c.weight, 0);
  return (
    <div className="stack">
      <a href={pathFor("jobs")} className="back">
        <ArrowLeft />
        Job postings
      </a>
      <div className="postingTitle">
        <Voiceprint />
        <h1>Post a job</h1>
        <p>
          Start with a brief or fill in the details. You’ll see the candidate
          view before publishing.
        </p>
      </div>
      <div className="split reverse composer">
        <form
          className="card stack sticky draftAssist"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const next = await request("draft", { brief, current: draft });
              edit({
                ...next,
                minutes: draft.minutes,
                profile: draft.profile,
                threshold: draft.threshold,
              });
              append([
                ...chat,
                {
                  brief,
                  note:
                    "Updated " +
                    next.title +
                    " with " +
                    next.questions.length +
                    " questions. Review the criteria or ask me to revise the draft.",
                },
              ]);
              type("");
            });
          }}
        >
          <div className="row">
            <Brand />
          </div>
          <h2>Draft a job post</h2>
          <p>
            Describe the role and the skills that matter. I’ll draft a posting,
            questions and screening criteria.
          </p>
          {chat.slice(-3).map((m, i) => (
            <React.Fragment key={i}>
              <div className="bubble">{m.brief}</div>
              <p>{m.note}</p>
            </React.Fragment>
          ))}
          <textarea
            aria-label="Recruiter brief"
            rows={5}
            value={brief}
            onChange={(e) => type(e.target.value)}
            required
            minLength={8}
            maxLength={5000}
            placeholder="We need a senior React engineer in Pune. Focus on accessible checkout experiences and performance."
          />
          <button className="dark">
            {busy ? "Working…" : chat.length ? "Update draft" : "Draft job"}
            <Send />
          </button>
          <small>Drafts stay private until you publish.</small>
        </form>
        <form
          id="posting"
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            review(true);
            preview.current.showModal();
          }}
        >
          <div className="card stack">
            <h2>
              <em>01</em> Job details
            </h2>
            <small>Visible on the job board</small>
            {field("title", "Job title", {
              maxLength: 100,
              placeholder: "e.g. Senior Frontend Engineer",
            })}
            <div className="pair">
              {field("location", "Location", {
                maxLength: 100,
                placeholder: "City or remote",
              })}
              {field("level", "Seniority", levels)}
            </div>
            {field("skills", "Skills", {
              maxLength: 360,
              placeholder: "React, TypeScript, accessibility",
            })}
            {field("jd", "Job description")}
            <small>
              Start bullet points with a dash.{" "}
              {draft.jd.length.toLocaleString()} / 5,400
            </small>
          </div>
          <div className="card stack">
            <h2>
              <em>02</em> Application questions
            </h2>
            <p>
              Applicants must answer each question. Remove all questions for a
              résumé-only application.
            </p>
            {rows("questions", "question")}
          </div>
          <div className="card stack">
            <div className="between">
              <h2>
                <em>03</em> Screening criteria
              </h2>
              <span className="tag">{sum} / 100%</span>
            </div>
            <p>
              Only your hiring team sees these settings. Weights apply to
              screening and interview scores. Only your team can advance or
              decline an applicant.
            </p>
            {rows("criteria", "criterion")}
            {field("threshold", "Highlight scores at or above", {
              type: "number",
              min: 0,
              max: 100,
            })}
          </div>
          <div className="card stack">
            <h2>
              <em>04</em> Interview setup
            </h2>
            <div className="pair">
              {field(
                "profile",
                "Interviewer",
                profiles.map((p) => p.name),
              )}
              {field("minutes", "Duration in minutes", [10, 15, 20, 30, 45])}
            </div>
            <small>
              {profiles.find((p) => p.name === draft.profile)?.locale} · Coding
              rounds can be added separately.
            </small>
          </div>
          {sum !== 100 && (
            <p role="alert">
              Adjust the weights to total 100%. Current total is {sum}%.
            </p>
          )}
          <button className="primary" disabled={sum !== 100}>
            Review job <ArrowRight />
          </button>
        </form>
      </div>
      <dialog
        className="jobPreview"
        ref={preview}
        onClose={() => review(false)}
        aria-label="Candidate preview"
      >
        {reviewing && (
          <>
            <div className="previewBar">
              <b>Candidate preview</b>
              <button type="button" onClick={() => preview.current.close()}>
                Back to editing
              </button>
            </div>
            <div className="previewScroll">
              <JobIntro job={listing} />
              <div className="split roleLayout">
                <div>
                  <RoleDescription job={listing} />
                  {draft.questions.length > 0 && (
                    <div className="roleCopy">
                      <h2>Application questions</h2>
                      <ol>
                        {draft.questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
                <ApplicationGuide job={listing} />
              </div>
            </div>
            <div className="previewBar">
              <small>Publishing makes this role public.</small>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  preview.current.close();
                  run(async () => {
                    const j = await request("publish", draft);
                    nav("job/" + j.id);
                    tell("Job published");
                  });
                }}
              >
                Publish job <ArrowRight />
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
export function Dashboard({ jobs, apps, filter, user }) {
  const saved = history.state?.pipeline;
  const initial = saved?.owner === user.id ? saved : {};
  const [stage, choose] = useState(initial.stage || "All"),
    [q, search] = useState(initial.q || "");
  const [order, sort] = useState(initial.order || "Newest first");
  const [offset, move] = useState(initial.offset || 0),
    [result, update] = useState(null),
    [issue, fail] = useState("");
  const [pending, wait] = useState(false);
  const stages = {
    All: "all",
    "Ready for decision": "decision",
    "In progress": "underway",
    "Needs review": "review",
  };
  const views = {
    ...stages,
    Screening: "screening",
    Screened: "screened",
    Interview: "interview",
    Coding: "coding",
    Hired: "hired",
    Declined: "declined",
    "Meets target": "qualified",
  };
  function changeStage(s) {
    move(0);
    choose(s);
  }
  useEffect(() => {
    history.replaceState(
      { pipeline: { owner: user.id, stage, q, order, offset } },
      "",
    );
  }, [stage, q, order, offset, user.id]);
  const counts = result?.counts || {};
  const visible = result?.entries || [];
  const qualified = (a) => a.qualified;
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        wait(true);
        try {
          const data = await request(
            "pipeline",
            {
              job: filter || undefined,
              offset,
              q: q.trim(),
              stage: views[stage],
              sort:
                order === "Newest first"
                  ? "new"
                  : order === "Oldest first"
                    ? "old"
                    : order === "Next scheduled"
                      ? "scheduled"
                      : "score",
            },
            {
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(18000),
              ]),
            },
          );
          if (active) {
            if (offset && data.counts.matches <= offset) {
              move(
                Math.max(0, Math.floor((data.counts.matches - 1) / 25) * 25),
              );
              return;
            }
            update(data);
            fail("");
          }
        } catch (e) {
          if (active) fail(e.message);
        } finally {
          if (active) wait(false);
        }
      },
      q ? 200 : 0,
    );
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [apps, offset, stage, q, order, filter]);
  return (
    <div className="stack">
      <div className="heading">
        <div>
          <h1>Hiring pipeline</h1>
          <p>Review evidence, manage interviews and record decisions.</p>
        </div>
        <a className="btn primary" href={pathFor("create")}>
          <Plus />
          Post a job
        </a>
      </div>
      <div className="stats">
        {Object.entries(stages).map(([s, v], i) => {
          const Icon = [Users, ListChecks, CalendarClock, BookOpenText][i];
          return (
            <button
              key={s}
              className={stage === s ? "selected" : ""}
              aria-pressed={stage === s}
              onClick={() => changeStage(s)}
            >
              <Icon />
              <span>{s}</span>
              <strong>{counts[v === "all" ? "total" : v] ?? "—"}</strong>
            </button>
          );
        })}
      </div>
      <div className="heading">
        <h2>
          {stage === "All" ? "Applications" : stage}{" "}
          <small>{counts.matches ?? ""}</small>
        </h2>
        <select
          aria-label="Filter by job"
          value={filter || 0}
          onChange={(e) => navigate("dashboard/" + e.target.value)}
        >
          <option value={0}>All postings</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <select
          value={order}
          onChange={(e) => {
            move(0);
            sort(e.target.value);
          }}
          aria-label="Sort applications"
        >
          <option>Newest first</option>
          <option>Oldest first</option>
          <option>Highest screening score</option>
          <option>Next scheduled</option>
        </select>
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Name, skill or role"
            aria-label="Find an applicant"
            value={q}
            maxLength={140}
            onChange={(e) => {
              move(0);
              search(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="stageList" role="group" aria-label="Application stages">
        {Object.entries(views)
          .filter(([key]) => key === "All" || !(key in stages))
          .map(([key, v]) => (
            <button
              key={key}
              aria-pressed={key === stage}
              onClick={() => changeStage(key)}
            >
              {key}
              <span>{counts[v === "all" ? "total" : v] ?? "–"}</span>
            </button>
          ))}
      </div>
      {issue && (
        <div className="bad card" role="alert">
          {issue}
        </div>
      )}
      <div className="list applicants" aria-busy={pending}>
        {!result && !issue && <p className="empty">Loading applications…</p>}
        {visible.length > 0 && (
          <div className="columns labels">
            <span>Candidate</span>
            <span>Position</span>
            <span>Stage</span>
            <span>Screening</span>
            <span>Interview</span>
            <span>Code</span>
            <span />
          </div>
        )}
        {visible.map((a) => (
          <a className="columns" key={a.id} href={pathFor("#app/" + a.id)}>
            <div className="row">
              <Avatar name={a.name} />
              <div className="grow">
                <b>{a.name}</b>
                <small>
                  {new Date(a.created).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </small>
              </div>
            </div>
            <span>{a.job.title}</span>
            <div className="stageCell">
              <Badge>
                {a.bucket === "decision"
                  ? "Ready for decision"
                  : a.bucket === "review"
                    ? "Needs review"
                    : status(a)}
              </Badge>
              {a.round_state === "Scheduled" && (
                <small>{localTime(+a.scheduled)}</small>
              )}
              {a.bucket === "screened" && <small>Review application</small>}
            </div>
            {["Screening", "Interview", "Coding"].map((k) => {
              const score =
                k === "Screening"
                  ? a.result
                  : a.rounds.find((r) => r.kind === k && r.result)?.result;
              return (
                <div
                  className={
                    k === "Screening" && qualified(a)
                      ? "points green"
                      : "points"
                  }
                  key={k}
                >
                  <small>{k}</small>
                  {score ? (
                    <>
                      <b>{score.total}</b>
                      <span>/100</span>
                    </>
                  ) : (
                    "—"
                  )}
                </div>
              );
            })}
            <ChevronRight />
          </a>
        ))}
        {result && !visible.length && (
          <div className="empty">
            <Users />
            <h3>
              {counts.total || q || stage !== "All"
                ? "No matching applications"
                : "Your applicants will appear here"}
            </h3>
            {(q || stage !== "All") && (
              <button
                onClick={() => {
                  search("");
                  changeStage("All");
                }}
              >
                Clear filters
              </button>
            )}
            <p>
              {jobs.length
                ? "Review applications, compare evidence and invite candidates."
                : "Post a job to start receiving applications."}
            </p>
          </div>
        )}
      </div>
      {(offset > 0 || counts.matches > 25) && (
        <div className="between">
          <button
            disabled={pending || offset === 0}
            onClick={() => move(offset - 25)}
          >
            Previous
          </button>
          <small>
            {counts.matches} applications · Page {offset / 25 + 1}
          </small>
          <button
            disabled={pending || offset + 25 >= counts.matches}
            onClick={() => move(offset + 25)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
function EvidenceSearch({ id, skills }) {
  const [question, type] = useState(""),
    [pending, wait] = useState(false),
    [result, show] = useState(null),
    [error, fail] = useState("");
  async function ask(value) {
    if (pending || value.trim().length < 3) return;
    type(value);
    wait(true);
    show(null);
    fail("");
    try {
      show(await request("evidence", { id, question: value }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card stack evidenceSearch">
      <h2>
        <BookOpenText /> Find evidence
      </h2>
      <p>
        Search this application and its six latest scored rounds. The team’s
        review model summarizes matching passages.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <input
          aria-label="Evidence question"
          placeholder="What did they personally build?"
          maxLength={360}
          value={question}
          disabled={pending}
          onChange={(e) => {
            type(e.target.value);
            show(null);
            fail("");
          }}
        />
        <button
          className="primary"
          disabled={pending || question.trim().length < 3}
        >
          {pending ? "Searching…" : "Ask"}
        </button>
      </form>
      <div className="row">
        {skills
          .split(",")
          .slice(0, 3)
          .map((s, i) => (
            <button
              key={i}
              disabled={pending}
              onClick={() =>
                ask("What evidence shows experience with " + s.trim() + "?")
              }
            >
              {s.trim()}
            </button>
          ))}
      </div>
      <div aria-live="polite">
        {error && <p role="alert">{error}</p>}
        {result &&
          (!result.findings.length ? (
            <p>
              No supporting passage found. Try a specific skill or check the
              original materials.
            </p>
          ) : (
            <>
              {result.findings.map((f, i) => (
                <div key={i}>
                  <p>{f.observation}</p>
                  <Excerpt row={f} />
                </div>
              ))}
              <small>
                {result.model} · Check the excerpts before relying on this
                summary.
              </small>
            </>
          ))}
      </div>
    </section>
  );
}
function Excerpt({ row }) {
  return (
    <blockquote className="excerpt">
      <b>{row.source}</b>
      <p>{row.quote}</p>
    </blockquote>
  );
}
function Score({ record, retry }) {
  if (!record.result)
    return record.state === "Needs review" ? (
      <>
        <p>
          Automatic scoring is unavailable. Review the evidence manually or
          retry.
        </p>
        <button onClick={retry}>Retry assessment</button>
      </>
    ) : record.state === "Pending" ? (
      <p>Assessing submitted evidence…</p>
    ) : null;
  return (
    <>
      <div className="between">
        <b>AI assessment</b>
        <h2>{record.result.total}/100</h2>
      </div>
      {record.result.details[0]?.version && (
        <small>
          {record.result.details[0].model} · {record.result.details[0].version}
        </small>
      )}
      {record.result.details.map((r, i) => (
        <div key={i}>
          <div className="between">
            <b>
              {r.name} · {r.weight}%
            </b>
            <b>{r.points}/100</b>
          </div>
          <meter value={r.points} max={100} aria-label={r.name} />
          <p>{r.evidence}</p>
          {r.quote && <Excerpt row={r} />}
          {r.followUp && (
            <p>
              <b>Suggested follow-up</b> {r.followUp}
            </p>
          )}
        </div>
      ))}
    </>
  );
}
function Monitor({ id }) {
  const [image, show] = useState();
  useEffect(() => {
    let active = true;
    const read = () =>
      request("monitor", { id })
        .then((f) => active && show(f.image))
        .catch(() => show(null));
    read();
    const t = setInterval(read, 2000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [id]);
  return image ? (
    <img src={image} alt="Live shared display" />
  ) : (
    <p>Waiting for a shared screen…</p>
  );
}
export function Applicant({ job, app: a, run, load, tell }) {
  const [kind, select] = useState("Interview"),
    [confirm, set] = useState("");
  const active = a.rounds.some((r) =>
    ["Scheduled", "Pending", "Active"].includes(r.state),
  );
  function act(action, payload = {}, notice = "Changes saved") {
    run(async () => {
      await request(action, { id: a.id, ...payload });
      await load();
      tell(notice);
      set("");
    });
  }
  return (
    <div className="stack">
      <a href={pathFor("#dashboard/" + job.id)} className="back">
        <ArrowLeft />
        Pipeline
      </a>
      <div className="row roleHead">
        <Avatar name={a.name} />
        <div className="grow">
          <h1>{a.name}</h1>
          <p>
            {job.title} · {a.email}
          </p>
        </div>
        <Badge>{status(a)}</Badge>
      </div>
      <div className="split">
        <div className="stack">
          <div className="card stack">
            <div className="between">
              <h2>Application</h2>
            </div>
            <p>
              {[a.data.headline, a.data.skills].filter(Boolean).join(" · ")}
            </p>
            <details>
              <summary>View resume</summary>
              <p className="pre">{a.data.resume}</p>
            </details>
            {a.data.answers.map((v, i) => (
              <div key={i}>
                <b>{job.questions[i]}</b>
                <p className="pre">{v}</p>
              </div>
            ))}
          </div>
          <div className="card stack">
            <h2>Screening</h2>
            <Score record={a} retry={() => act("retry")} />
            <small>
              Target {job.threshold}/100 · Check the source material before
              deciding.
            </small>
          </div>
          <EvidenceSearch key={a.id} id={a.id} skills={job.skills} />
          {a.rounds.map((r) => (
            <div className="card stack" key={r.id}>
              <h2>
                {r.kind} · {r.state}
              </h2>
              <p>
                {localTime(r.scheduled)} · {r.minutes} minutes
              </p>
              {r.state === "Scheduled" && (
                <button onClick={() => act("cancel", { id: r.id })}>
                  Cancel invitation
                </button>
              )}
              {r.kind === "Coding" && r.state === "Active" && (
                <Monitor id={r.id} />
              )}
              {r.task && <p className="pre">{r.task}</p>}
              {r.work?.code && <pre>{r.work.code}</pre>}
              {r.work?.lines && (
                <details>
                  <summary>Interview transcript</summary>
                  {r.work.lines.map((l, i) => (
                    <p key={i}>
                      <b>{l.who === "You" ? a.name : l.who}</b> {l.text}
                    </p>
                  ))}
                </details>
              )}
              {!!r.events.length && (
                <details>
                  <summary>Review {r.events.length} proctoring events</summary>
                  {r.events.map((e, i) => (
                    <p key={i}>
                      {localTime(e.time)} · {e.event}
                    </p>
                  ))}
                </details>
              )}
              <Score record={r} retry={() => act("retry", { round: r.id })} />
            </div>
          ))}
        </div>
        <aside className="card stack sticky">
          <h2>Next step</h2>
          {active ? (
            <p>
              A round is underway or scheduled. Further rounds become available
              after scoring or cancellation.
            </p>
          ) : ["Reviewed", "Needs review"].includes(a.state) ? (
            <>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  act(
                    "schedule",
                    {
                      kind,
                      time: f.get("time")
                        ? new Date(f.get("time")).getTime()
                        : null,
                      task: f.get("task"),
                      minutes: Number(f.get("minutes")),
                    },
                    "Invitation sent to Applied jobs.",
                  );
                }}
              >
                <div className="switch">
                  {["Interview", "Coding"].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={kind === v ? "on" : ""}
                      onClick={() => select(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {kind === "Coding" ? (
                  <>
                    <label>
                      Proctored challenge
                      <textarea
                        rows={6}
                        minLength={20}
                        maxLength={4500}
                        name="task"
                        required
                        placeholder="Describe the problem, examples, language and constraints."
                      />
                    </label>
                    <label>
                      Minutes
                      <select name="minutes" defaultValue="30">
                        {[15, 20, 30, 45, 60, 90].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <p>
                    {job.profile} · {job.minutes} minutes · Based on this job
                    description
                  </p>
                )}
                <label>
                  Start time ·{" "}
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  <input type="datetime-local" name="time" />
                </label>
                <p>
                  Leave blank to open immediately. The candidate receives an
                  invitation in Applied jobs.
                </p>
                <button className="primary">Approve & schedule</button>
              </form>
              <hr />
              {confirm ? (
                <>
                  <p>
                    Mark this application as {confirm.toLowerCase()}? The
                    candidate will see this decision.
                  </p>
                  <button
                    onClick={() => act("decision", { decision: confirm })}
                  >
                    Confirm decision
                  </button>
                  <button onClick={() => set("")}>Cancel</button>
                </>
              ) : (
                <div className="pair">
                  <button onClick={() => set("Declined")}>Decline</button>
                  <button onClick={() => set("Hired")}>Mark hired</button>
                </div>
              )}
            </>
          ) : (
            <p>
              {a.state === "Pending" ? "Screening is in progress." : a.state}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
