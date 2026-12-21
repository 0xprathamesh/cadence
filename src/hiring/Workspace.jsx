import { pathFor } from "../routes";
import React, { useState } from "react";
import {
  ChartColumn,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  FileCheck2,
  LogOut,
  Mic,
  PanelLeft,
  Plus,
  UserRound,
  UsersRound,
  X,
  Menu,
  Building2,
  Clock3,
} from "lucide-react";
import { localTime } from "./client";

export function Brand({ home = "jobs" }) {
  return (
    <a className="logo" href={pathFor("#" + home)}>
      <svg aria-hidden="true" viewBox="0 0 40 40">
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + (i * 25 + 132) + " 20 20)"}
            fill="currentColor"
            d="M18 1h5l-1 12h-3z"
          />
        ))}
      </svg>
      Cadence
    </a>
  );
}
export function Avatar({ name }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={"avatar tone" + (name.charCodeAt(0) % 5)}
    >
      {letters}
    </span>
  );
}
export function Badge({ children }) {
  const value = String(children);
  const tone = /Declined|Cancelled|Closed/.test(value)
    ? "neutral"
    : /Needs review|Pending|Screening/.test(value)
      ? "waiting"
      : /Active|Scheduled|Scoring/.test(value)
        ? "scheduled"
        : "positive";
  return <span className={"tag " + tone}>{children}</span>;
}
export function Workspace({
  page,
  user,
  apps,
  jobs,
  logout,
  children,
  summary,
}) {
  const [open, toggle] = useState(false),
    [compact, collapse] = useState(false);
  const org = user.role === "organization",
    home = org ? "dashboard" : "jobs";
  const upcoming = apps
    .flatMap((a) => a.rounds)
    .filter((r) => ["Scheduled", "Active"].includes(r.state));
  const links = org
    ? [
        ["dashboard", "Pipeline", UsersRound, summary?.total ?? apps.length],
        [
          "jobs",
          "Job postings",
          BriefcaseBusiness,
          jobs.filter((j) => j.open).length,
        ],
        [
          "calendar",
          "Interviews",
          CalendarDays,
          summary?.upcoming ?? upcoming.length,
        ],
        ["create", "New job", Plus],
        ["usage", "Usage & models", ChartColumn],
      ]
    : [
        ["jobs", "All jobs", BriefcaseBusiness],
        ["applied", "Applied jobs", FileCheck2, apps.length],
        [
          "calendar",
          "Interviews",
          CalendarDays,
          summary?.upcoming ?? upcoming.length,
        ],
        ["profile", "Profile", UserRound],
      ];
  const section = page === "app" ? "dashboard" : page === "job" ? "jobs" : page;
  const title =
    page === "practice"
      ? "Interview practice"
      : links.find((l) => l[0] === section)?.[1] || "Jobs";
  return (
    <div
      className={
        "workspace " + (compact ? "compact " : "") + (open ? "expanded" : "")
      }
    >
      {open && (
        <button
          className="curtain"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside id="side-menu" className="rail" onClick={() => toggle(false)}>
        <Brand home={home} />
        <div className="identity">
          {org ? <Building2 /> : <Avatar name={user.name} />}
          <div>
            <b>{user.name}</b>
            <small>{org ? "Hiring partner" : "Candidate"}</small>
          </div>
        </div>
        <nav aria-label="Workspace">
          {links.map(([to, name, Icon, n]) => (
            <a
              key={to}
              href={pathFor("#" + to)}
              title={name}
              aria-current={section === to ? "page" : undefined}
            >
              <Icon />
              <span>{name}</span>
              {n > 0 && <small>{n}</small>}
            </a>
          ))}
        </nav>
        <nav className="tools">
          <a
            title="Interview practice"
            aria-current={section === "practice" ? "page" : undefined}
            href={pathFor("practice")}
          >
            <Mic />
            <span>Interview practice</span>
          </a>
        </nav>
        <div className="signout">
          <button
            className="icon"
            aria-label="Log out"
            title="Log out"
            onClick={logout}
          >
            <LogOut />
            <span>Log out</span>
          </button>
        </div>
      </aside>
      <div className="canvas">
        <div className="crumb">
          <button
            className="icon desktop"
            aria-label="Toggle sidebar"
            onClick={() => collapse(!compact)}
          >
            <PanelLeft />
          </button>
          <button
            aria-expanded={open}
            aria-controls="side-menu"
            aria-label="Menu"
            className="icon mobile"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <span>{org ? "Hiring" : "Candidate"}</span>
          <ChevronRight />
          <a href={pathFor("#" + section)}>{title}</a>
          {section !== page && (
            <>
              <ChevronRight />
              {page === "app" ? "Application" : "Role details"}
            </>
          )}
          <a className="nextMeet" href={pathFor("calendar")} title="Interviews">
            <CalendarDays />
            {(summary?.upcoming ?? upcoming.length) > 0 && (
              <span>{summary?.upcoming ?? upcoming.length}</span>
            )}
          </a>
          <Avatar name={user.name} />
        </div>
        {children}
      </div>
    </div>
  );
}
export function Calendar({ user, apps, jobs }) {
  const org = user.role === "organization";
  const [past, view] = useState(false);
  const rounds = apps
    .flatMap((app) =>
      app.rounds.map((r) => ({
        ...r,
        app,
        job: jobs.find((j) => j.id === app.job),
      })),
    )
    .filter((r) => ["Scheduled", "Active"].includes(r.state) !== past)
    .sort((a, b) => (a.scheduled - b.scheduled) * (past ? -1 : 1));
  return (
    <div className="stack">
      <div className="heading">
        <h1>Interviews</h1>
        <div className="switch">
          <button className={!past ? "on" : ""} onClick={() => view(false)}>
            Upcoming
          </button>
          <button className={past ? "on" : ""} onClick={() => view(true)}>
            History
          </button>
        </div>
      </div>
      <p>Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      <div className="list">
        {rounds.map((r) => (
          <div className="item" key={r.id}>
            <div className="date">
              <small>
                {new Date(r.scheduled).toLocaleString("en", { month: "short" })}
              </small>
              {new Date(r.scheduled).getDate()}
            </div>
            <div className="grow">
              <h3>{org ? r.app.name : r.job.title}</h3>
              <p>
                {org ? r.job.title : r.job.company} · {r.kind}
              </p>
              <small>
                <Clock3 /> {localTime(r.scheduled)} · {r.minutes} min
              </small>
            </div>
            <Badge>{r.state}</Badge>
            <a
              className="btn"
              href={pathFor(
                org ? "#app/" + r.app.id : past ? "#applied" : "#room/" + r.id,
              )}
            >
              {org
                ? "View candidate"
                : past
                  ? "Application"
                  : "View invitation"}
              <ChevronRight />
            </a>
          </div>
        ))}
        {!rounds.length && (
          <div className="empty">
            <CalendarDays />
            <h3>{past ? "No past rounds" : "No upcoming interviews"}</h3>
            <p>
              {org
                ? "Open an application in your pipeline to schedule a round."
                : "Your interview and coding invitations will appear here."}
            </p>
            <a className="link" href={pathFor(org ? "#dashboard" : "#applied")}>
              {org ? "View pipeline" : "View applications"} →
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
