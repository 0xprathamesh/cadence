import { Voiceprint } from "./Voiceprint";
import { pathFor } from "../routes";
import React, { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  Search as SearchIcon,
  Plus,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Building2,
} from "lucide-react";
import { Avatar, Badge } from "./Workspace";
import { levels } from "../plan";
import { localTime } from "./client";
function Search({ value, find }) {
  return (
    <label className="search">
      <SearchIcon />
      <input
        type="search"
        aria-label="Search jobs"
        placeholder="Job title, company or skill"
        value={value}
        onChange={(e) => find(e.target.value)}
      />
    </label>
  );
}
export function Jobs({ user, jobs, apps }) {
  const [search, find] = useState(""),
    [level, choose] = useState(""),
    [location, locate] = useState(""),
    [order, sort] = useState("Newest first");
  const org = user?.role === "organization";
  const listings = jobs.filter((j) => org || j.open);
  const filtered = level || location || search.trim();
  const results = listings.filter(
    (j) =>
      (!level || level === j.level) &&
      (!location || location === j.location) &&
      [j.title, j.skills, j.company, j.location]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (order === "Oldest first") results.reverse();
  function reset() {
    find("");
    choose("");
    locate("");
  }
  const next = apps
    .flatMap((a) => a.rounds)
    .filter((r) => ["Scheduled", "Active"].includes(r.state))
    .sort((a, b) => a.scheduled - b.scheduled)[0];
  const invited =
    next && jobs.find((j) => j.id === apps.find((a) => a.id === next.app)?.job);
  return (
    <>
      <section className="boardTitle">
        <div>
          <h1>{org ? "Job postings" : "Open roles"}</h1>
          <p>
            {org
              ? "Manage your listings and review applications."
              : "Search by company, role or skill."}
          </p>
          {org ? (
            <a className="btn primary" href={pathFor("create")}>
              <Plus />
              Post a job
            </a>
          ) : (
            user && (
              <a href="/applications" className="link">
                My applications <ArrowRight />
              </a>
            )
          )}
        </div>
        <Voiceprint />
      </section>
      {user && !org && next && (
        <a href={pathFor("#room/" + next.id)} className="callout">
          <CalendarDays />
          <div className="grow">
            <b>
              {next.kind} · {invited?.title} at {invited?.company}
            </b>
            <p>
              {next.state === "Active"
                ? "Resume round"
                : localTime(next.scheduled)}{" "}
              · {next.minutes} min
            </p>
          </div>
          <ChevronRight />
        </a>
      )}
      <div className="filters" id="positions">
        <Search value={search} find={find} />
        <select
          value={location}
          aria-label="Location"
          onChange={(e) => locate(e.target.value)}
        >
          <option value="">All locations</option>
          {[...new Set(listings.map((j) => j.location))].sort().map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Seniority"
          value={level}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All levels</option>
          {levels.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Sort by"
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          <option>Newest first</option>
          <option>Oldest first</option>
        </select>
      </div>
      <div className="between resultCount">
        <b role="status">
          {results.length} {results.length === 1 ? "role" : "roles"}
        </b>
        {filtered && results.length > 0 && (
          <button className="icon" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>
      <div className="list positions">
        {results.map((j) => (
          <a key={j.id} href={pathFor("#job/" + j.id)} className="item">
            <Avatar name={j.company} />
            <div className="grow">
              <h3>{j.title}</h3>
              <p>
                {j.company} · {j.location} · {j.level}
              </p>
              <div className="skills">
                {j.skills
                  .split(",")
                  .slice(0, 4)
                  .map((s, i) => (
                    <span key={i}>{s.trim()}</span>
                  ))}
              </div>
            </div>
            {org ? (
              <>
                <Badge>{j.open ? "Open" : "Closed"}</Badge>
                <b>
                  {j.applicants ?? apps.filter((a) => a.job === j.id).length}{" "}
                  applied
                </b>
              </>
            ) : apps.some((a) => a.job === j.id) ? (
              <Badge>Applied</Badge>
            ) : (
              <small>
                {new Date(j.created).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </small>
            )}
            <ArrowUpRight />
          </a>
        ))}
        {!results.length && (
          <div className="empty">
            <BriefcaseBusiness />
            <h3>
              {filtered
                ? "No matching jobs"
                : org
                  ? "Publish your first role"
                  : "No open positions yet"}
            </h3>
            <p>
              {filtered
                ? "Try a different skill or adjust your filters."
                : org
                  ? "Describe your opening and review the draft before publishing."
                  : "Get your profile ready so you can apply when a role opens."}
            </p>
            {filtered ? (
              <button onClick={reset}>Clear filters</button>
            ) : (
              <a
                className="btn"
                href={pathFor(
                  org ? "#create" : user ? "#profile" : "#register",
                )}
              >
                {org ? "Create job" : user ? "View profile" : "Create profile"}
                <ArrowRight />
              </a>
            )}
          </div>
        )}
      </div>
      {!user && (
        <div className="partner">
          <Building2 />
          <div className="grow">
            <b>Building your team?</b>
            <p>Post a role and review candidates with Cadence.</p>
          </div>
          <a className="btn" href={pathFor("employer")}>
            I’m hiring
            <ArrowUpRight />
          </a>
        </div>
      )}
    </>
  );
}
