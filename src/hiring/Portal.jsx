import { pathFor, navigate } from "../routes";
import { routeOf } from "../routes";
import { Admin, Usage } from "./Usage";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Eye,
  EyeOff,
  Building2,
  UserRound,
  Mail,
  LockKeyhole,
  ArrowRight,
  ArrowLeft,
  Upload,
  FileText,
  Check,
  LoaderCircle,
} from "lucide-react";
import { request, resumeText, localTime, status } from "./client";
import { Brand, Avatar, Badge, Workspace, Calendar } from "./Workspace";
import { Jobs } from "./Discovery";
import { Builder, Dashboard, Applicant } from "./Employer";
import { Room } from "./Room";
import "@fontsource-variable/dm-sans";
import "./portal.css";
import { Landing } from "./Landing";
import { JobIntro, RoleDescription, ApplicationGuide } from "./Role";
import "./public.css";

const Practice = React.lazy(() => import("../main.jsx"));
function PublicHeader({ page, user }) {
  return (
    <header>
      <div className="bar wrap">
        <Brand home="home" />
        <nav>
          <a
            href={pathFor("jobs")}
            aria-current={["jobs", "job"].includes(page) ? "page" : undefined}
          >
            Find jobs
          </a>
          {!user && <a href={pathFor("employer")}>For employers</a>}
          <a href={pathFor("practice")}>Interview practice</a>
        </nav>
        <div className="account row">
          {user ? (
            <a
              className="btn primary"
              href={
                user.role === "organization"
                  ? "/hiring/pipeline"
                  : "/applications"
              }
            >
              Workspace <ArrowRight />
            </a>
          ) : (
            <>
              <a href={pathFor("login")}>Sign in</a>
              <a className="btn primary" href={pathFor("register")}>
                Get started <ArrowRight />
              </a>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
function Portal() {
  const [data, set] = useState(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [notice, tell] = useState("");
  const [route, go] = useState(routeOf(location.pathname));
  const seq = useRef(0);
  const user = data?.user,
    org = user?.role === "organization";
  const [page, key] = route.split("/");
  const id = Number(key);
  function nav(to) {
    navigate(to);
  }
  async function load() {
    const version = ++seq.current;
    const next = await request("state", {
      view: location.pathname === "/interviews" ? "calendar" : "brief",
      detail:
        Number(
          location.pathname.match(/^\/hiring\/applications\/(\d+)$/)?.[1],
        ) || undefined,
    });
    if (seq.current === version)
      set({ ...next, currentView: routeOf(location.pathname) });
    return next;
  }
  async function run(fn) {
    if (busy) return;
    wait(true);
    warn("");
    tell("");
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    function change() {
      if (location.hash) {
        navigate(location.hash, true);
        return;
      }
      const route = routeOf(location.pathname);

      go(route);
      warn("");
      tell("");
      window.scrollTo(0, 0);
      load().catch((e) => warn(e.message));
    }
    function click(e) {
      const link = e.target.closest("a");
      if (
        !link ||
        link.origin !== location.origin ||
        link.target ||
        e.button ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        e.defaultPrevented
      )
        return;
      e.preventDefault();
      history.pushState(null, "", link.pathname);
      change();
    }
    function refreshed(e) {
      if (e.type === "storage" && e.key !== "cadence-session-change") return;
      if (e.type === "pageshow" && !e.persisted) return;
      load().catch(() => set({ jobs: [] }));
    }
    function expired() {
      set({ jobs: [] });
      navigate("login", true);
    }
    const events = {
      click,
      popstate: change,
      hashchange: change,
      "session-ended": expired,
      storage: refreshed,
      pageshow: refreshed,
    };
    for (const [type, fn] of Object.entries(events))
      window.addEventListener(type, fn);
    load().catch((e) => warn(e.message));
    return () => {
      for (const [type, fn] of Object.entries(events))
        window.removeEventListener(type, fn);
    };
  }, []);
  useEffect(() => {
    if (!user || user.rotate || page === "room" || user.role === "admin")
      return;
    const stream = new EventSource("/api/v1/events");
    let timer;
    const sync = () => {
      if (!document.hidden)
        load().catch(() => {
          if (page === "practice") set({ jobs: [] });
        });
    };
    stream.onmessage = (e) => {
      if (e.data !== "usage") {
        clearTimeout(timer);
        timer = setTimeout(sync, 150);
      }
    };
    const fallback = setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stream.close();
      clearTimeout(timer);
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [user?.id, user?.rotate, page]);
  useEffect(() => {
    if (user?.role === "admin" && page !== "admin") navigate("admin", true);
    document.title =
      ({
        app: "Application",
        admin: "Administration",
        usage: "Usage & models",
        dashboard: "Hiring pipeline",
        room: "Interview room",
        home: "Hiring and interviews",
        practice: "Interview practice",
        jobs: "Jobs",
        profile: "Profile",
        create: "New job",
        applied: "Applied jobs",
        calendar: "Interviews",
      }[page] || "Hiring") + " · Cadence";
  }, [user?.id, page]);
  if (!data)
    return (
      <div className="splash">
        {error ? (
          <button onClick={() => location.reload()}>{error} · Retry</button>
        ) : (
          <>
            <LoaderCircle className="spin" />
            Opening Cadence…
          </>
        )}
      </div>
    );
  const { jobs, apps = [] } = data;
  const app = apps.find((a) => a.id === id),
    job = jobs.find((j) => j.id === id);
  const round = apps.flatMap((a) => a.rounds).find((r) => r.id === id);

  const props = { ...data, apps, run, nav, busy, load, tell };
  const logout = () =>
    run(async () => {
      await request("logout");
      await load();
      nav("jobs");
    });
  if (user?.role === "admin")
    return <Admin {...props} error={error} logout={logout} />;
  if (page === "home")
    return (
      <>
        <PublicHeader page={page} user={user} />
        <Landing user={user} jobs={jobs} />
      </>
    );
  if (page === "room" && round && !org)
    return (
      <Room
        key={round.id}
        round={round}
        job={jobs.find(
          (j) => j.id === apps.find((a) => a.id === round.app).job,
        )}
        leave={async () => {
          await load();
          nav("applied");
        }}
      />
    );
  let body;
  if (
    !user &&
    [
      "app",
      "admin",
      "dashboard",
      "applied",
      "calendar",
      "profile",
      "create",
      "usage",
      "room",
      "practice",
    ].includes(page)
  )
    body = <Auth {...props} page="login" returnTo={route} />;
  else if (page === "practice") {
    return (
      <Workspace {...props} page={page} logout={logout}>
        <React.Suspense
          fallback={<div className="splash">Opening practice…</div>}
        >
          <Practice
            key={user.id + "-" + route}
            user={user}
            jobs={jobs}
            jobId={id}
          />
        </React.Suspense>
      </Workspace>
    );
  } else if (org && page === "usage") body = <Usage user={user} />;
  else if (!user && ["login", "register", "employer"].includes(page))
    body = <Auth key={route} {...props} page={page} redirect={id} />;
  else if (page === "profile" && user && !org)
    body = <Profile {...props} redirect={id} />;
  else if (page === "applied" && user && !org) body = <Applied {...props} />;
  else if (page === "calendar" && user) body = <Calendar {...props} />;
  else if (page === "create" && org) body = <Builder {...props} />;
  else if (org && page === "app" && data.currentView !== route)
    body = <div className="splash">Loading application…</div>;
  else if (page === "app" && org && app)
    body = !app.data ? (
      <div className="splash">
        <LoaderCircle className="spin" />
        Loading application…
      </div>
    ) : (
      <Applicant
        {...props}
        app={app}
        job={jobs.find((j) => j.id === app.job)}
      />
    );
  else if (page === "dashboard" && org)
    body = <Dashboard {...props} filter={id} />;
  else if (page === "job" && !job && data.currentView !== route && !error)
    body = <div className="splash">Loading job…</div>;
  else if (page === "job" && job) body = <Job {...props} job={job} />;
  else if (page === "jobs" || ["login", "register", "employer"].includes(page))
    body = <Jobs {...props} />;
  else
    body = (
      <div className="empty">
        <h2>Page unavailable</h2>
        <p>Check the link or sign in with the account that owns this record.</p>
        <a className="btn" href={org ? "/hiring/pipeline" : "/jobs"}>
          Return to workspace
        </a>
      </div>
    );
  const auth = !user && body.type === Auth;
  const content = (
    <>
      {busy && <div className="loading" role="progressbar" />}
      <main className={auth ? "authPage" : "wrap page-" + page} key={route}>
        {(error || notice) && (
          <div
            role="alert"
            className={error ? "toast bad" : "toast"}
            onClick={() => {
              warn("");
              tell("");
            }}
          >
            {error || notice} ×
          </div>
        )}
        <fieldset disabled={busy}>{body}</fieldset>
      </main>
    </>
  );
  if (auth) return content;
  if (user)
    return (
      <Workspace {...props} page={page} logout={logout}>
        {content}
      </Workspace>
    );
  return (
    <>
      <PublicHeader page={page} />
      {content}
    </>
  );
}
function Auth({ page, redirect, returnTo, run, load, nav, busy }) {
  const [registerHere, switchForm] = useState(false);
  const login = page === "login" && !registerHere,
    [role, choose] = useState(
      page === "employer" ? "organization" : "candidate",
    );
  const [show, reveal] = useState(false);
  const employer = role === "organization";
  const suffix = redirect ? "/" + redirect : "";
  return (
    <div className="auth">
      <section className="portrait">
        <Brand home="home" />
        <div>
          <h1>
            {login ? (
              <>
                Welcome <i>back.</i>
              </>
            ) : employer ? (
              <>
                Meet your next
                <br />
                <i>teammate.</i>
              </>
            ) : (
              <>
                Your next role
                <br />
                <i>starts here.</i>
              </>
            )}
          </h1>
          <p>
            {login
              ? "Sign in to pick up where you left off."
              : employer
                ? "Post a role, review applications and run interviews in one workspace."
                : "Build your profile once. Use it to apply, track your progress and join interviews."}
          </p>
        </div>
      </section>
      <div className="accountForm">
        <div className="between">
          <a className="back" href={pathFor("jobs")}>
            <ArrowLeft /> Back to jobs
          </a>
          <div>
            {login ? "New to Cadence? " : "Already registered? "}
            <a
              className="link"
              onClick={
                returnTo?.startsWith("practice")
                  ? (e) => {
                      e.preventDefault();
                      switchForm(login);
                      reveal(false);
                    }
                  : undefined
              }
              href={pathFor((login ? "#register" : "#login") + suffix)}
            >
              {login ? "Create account" : "Sign in"}
            </a>
          </div>
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const info = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await request(login ? "login" : "register", { ...info, role });
              const next = await load();
              nav(
                next.user.role === "admin"
                  ? "admin"
                  : returnTo && returnTo !== "admin"
                    ? returnTo
                    : next.user.role === "organization"
                      ? "dashboard"
                      : redirect
                        ? "job" + suffix
                        : login
                          ? "jobs"
                          : "profile",
              );
            });
          }}
        >
          <div>
            <h2>{login ? "Sign in" : "Create your account"}</h2>
            <p>
              {login
                ? returnTo?.startsWith("practice")
                  ? "Sign in to start a private practice interview."
                  : "Enter your email and password to continue."
                : employer
                  ? "Set up a hiring workspace for your organization."
                  : "Create a candidate profile to apply for jobs."}
            </p>
          </div>
          {!login && (
            <>
              <div className="switch">
                {["candidate", "organization"].map((v) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={role === v}
                    className={role === v ? "on" : ""}
                    onClick={() => choose(v)}
                  >
                    {v === "candidate" ? <UserRound /> : <Building2 />}
                    {v === "candidate" ? "Candidate" : "Organization"}
                  </button>
                ))}
              </div>
              <label>
                {role === "organization" ? "Organization name" : "Full name"}
                <span className="inputIcon">
                  {employer ? <Building2 /> : <UserRound />}
                  <input
                    key={role}
                    name="name"
                    placeholder={
                      employer ? "Your company name" : "Your full name"
                    }
                    autoComplete={employer ? "organization" : "name"}
                    required
                    maxLength={90}
                  />
                </span>
              </label>
            </>
          )}
          <label>
            Email address
            <span className="inputIcon">
              <Mail />
              <input
                name="email"
                placeholder={employer ? "you@company.com" : "you@example.com"}
                type="email"
                autoComplete="email"
                required
              />
            </span>
          </label>
          <label>
            Password
            <span className="inputIcon">
              <LockKeyhole />
              <input
                name="password"
                type={show ? "text" : "password"}
                autoComplete={login ? "current-password" : "new-password"}
                required
                minLength={10}
                maxLength={128}
                placeholder={
                  login ? "Enter password" : "At least 10 characters"
                }
              />
              <button
                type="button"
                className="icon"
                aria-label={show ? "Hide characters" : "Show characters"}
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
          <button className="primary">
            {busy ? "Please wait…" : login ? "Sign in" : "Create account"}
            <ArrowRight />
          </button>
        </form>
        <footer>
          <Brand home="home" />
          <a href={pathFor("practice")}>
            Interview practice <ArrowRight />
          </a>
        </footer>
      </div>
    </div>
  );
}
function Profile({ user, run, tell, load, redirect, nav }) {
  const [resume, edit] = useState(user.resume || "");
  return (
    <form
      className="narrow stack"
      onSubmit={(e) => {
        e.preventDefault();
        const b = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          await request("profile", { ...b, resume });
          await load();
          if (redirect && resume.trim().length >= 30)
            return nav("job/" + redirect);
          tell("Profile saved. Changes apply to future applications.");
        });
      }}
    >
      <div className="heading">
        <h1>Your profile</h1>
      </div>
      <div className="profileGrid">
        <div className="stack">
          <div className="card stack">
            <div className="row">
              <Avatar name={user.name} />
              <div className="grow">
                <h3>{user.name}</h3>
                <p>{user.email}</p>
              </div>
            </div>
            <hr />
            <h2>Personal details</h2>
            <label>
              Full name
              <input
                name="name"
                defaultValue={user.name}
                required
                maxLength={90}
              />
            </label>
            <label>
              Professional headline
              <input
                name="headline"
                defaultValue={user.headline}
                maxLength={160}
                placeholder="Frontend developer"
              />
            </label>
            <label>
              Skills
              <input
                name="skills"
                maxLength={500}
                defaultValue={user.skills}
                placeholder="React, TypeScript, accessibility"
              />
            </label>
          </div>
          <small>
            Updates to your profile apply to future applications only.
          </small>
        </div>
        <div className="card stack">
          <div className="heading">
            <h2>Resume</h2>
            <label className="btn light">
              <Upload />
              Import PDF or TXT
              <input
                hidden
                type="file"
                accept=".pdf,.txt"
                onChange={(e) => {
                  const f = e.target.files[0];
                  if (f)
                    run(async () => {
                      const text = await resumeText(f);
                      if (!text.trim())
                        throw Error(
                          "No readable text. Paste your resume below.",
                        );
                      edit(text);
                    });
                }}
              />
            </label>
          </div>
          <p>
            Review the text before saving. Only the text is stored and shared
            with the jobs you apply to.
          </p>
          <textarea
            aria-label="Resume"
            rows={14}
            placeholder="Paste experience, projects and relevant training…"
            value={resume}
            onChange={(e) => edit(e.target.value)}
          />
          <small>{resume.length.toLocaleString()} / 18,000 characters</small>
          <button className="primary">
            <Check />
            Save profile
          </button>
        </div>
      </div>
    </form>
  );
}
function Job({ job: j, user, run, load, nav, apps }) {
  const org = user?.role === "organization",
    applied = apps.some((a) => a.job === j.id);
  return (
    <div className="stack">
      <a className="back" href={pathFor("jobs")}>
        <ArrowLeft />
        Jobs
      </a>
      <JobIntro job={j} />
      <div className="split roleLayout">
        <div className="stack">
          <RoleDescription job={j} />
          {user && !org && !applied && j.open === 1 && (
            <form
              id="application"
              tabIndex={-1}
              className="card stack"
              onSubmit={(e) => {
                e.preventDefault();
                const answers = new FormData(e.currentTarget).getAll("answer");
                run(async () => {
                  await request("apply", { id: j.id, answers, consent: true });
                  await load();
                  nav("applied");
                });
              }}
            >
              <h2>Apply to {j.company}</h2>
              {(user.resume?.length || 0) < 30 ? (
                <a className="link" href={pathFor("#profile/" + j.id)}>
                  Add your resume before applying →
                </a>
              ) : (
                <>
                  <details>
                    <summary>
                      <FileText /> {user.name} · Resume
                    </summary>
                    <p className="pre">{user.resume}</p>
                  </details>
                  {j.questions.map((q, i) => (
                    <label key={i}>
                      {q}
                      <textarea
                        name="answer"
                        rows={3}
                        required
                        maxLength={2500}
                      />
                    </label>
                  ))}
                  <label className="consent">
                    <input type="checkbox" required />I agree to share my
                    profile and answers with {j.company} and to AI screening,
                    interview preparation and evidence review through the
                    employer’s selected providers (Claude or OpenAI). The hiring
                    team reviews the results.
                  </label>
                  <button className="primary">
                    Submit application <ArrowRight />
                  </button>
                </>
              )}
            </form>
          )}
        </div>
        {org ? (
          <aside className="card stack sticky">
            <small>Private to your hiring team</small>
            <h3>Screening criteria</h3>
            {j.criteria.map((c, i) => (
              <div key={i}>
                <div className="between">
                  {c.name}
                  <b>{c.weight}%</b>
                </div>
                <meter value={c.weight} max={100} aria-label={c.name} />
              </div>
            ))}
            <p>
              Highlight from {j.threshold}/100 · {j.minutes} min with{" "}
              {j.profile}
            </p>
            <a className="btn primary" href={pathFor("#dashboard/" + j.id)}>
              View applicants
            </a>
            <button
              onClick={() =>
                run(async () => {
                  await request("toggle", { id: j.id, open: !j.open });
                  await load();
                })
              }
            >
              {j.open ? "Close posting" : "Reopen posting"}
            </button>
          </aside>
        ) : (
          <ApplicationGuide job={j}>
            {applied ? (
              <a href={pathFor("applied")} className="btn primary">
                View application
              </a>
            ) : !user ? (
              <a className="btn primary" href={pathFor("#register/" + j.id)}>
                Apply now
              </a>
            ) : j.open ? (
              <button
                className="primary"
                onClick={() => document.getElementById("application")?.focus()}
              >
                Apply now <ArrowRight />
              </button>
            ) : (
              <Badge>Closed</Badge>
            )}
            <a className="btn" href={pathFor("practice/" + j.id)}>
              Practise for this role
            </a>
          </ApplicationGuide>
        )}
      </div>
    </div>
  );
}
function Applied({ jobs, apps }) {
  return (
    <div className="stack">
      <h1>Applied jobs</h1>
      {!apps.length && (
        <div className="empty">
          <h3>No applications yet</h3>
          <a className="link" href={pathFor("jobs")}>
            Browse jobs →
          </a>
        </div>
      )}
      {apps.map((a) => {
        const j = jobs.find((j) => j.id === a.job);
        return (
          <div className="card stack" key={a.id}>
            <div className="between">
              <a href={pathFor("#job/" + j.id)}>
                <div className="row">
                  <Avatar name={j.company} />
                  <h2>{j.title}</h2>
                </div>
                <p>
                  {j.company} · Applied {localTime(a.created)}
                </p>
              </a>
              <Badge>{status(a)}</Badge>
            </div>
            {a.rounds.map((r) => (
              <div key={r.id} className="item">
                <div className="grow">
                  <h3>
                    {r.kind} · {r.minutes} min
                  </h3>
                  <p>
                    {localTime(r.scheduled)} · {r.state}
                  </p>
                </div>
                {r.result && <b>{r.result.total}/100</b>}
                {["Active", "Scheduled"].includes(r.state) && (
                  <a className="btn primary" href={pathFor("#room/" + r.id)}>
                    {r.state === "Active" ? "Resume" : "View invitation"}
                  </a>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Portal />);
