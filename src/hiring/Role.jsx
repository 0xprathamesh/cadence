import { Voiceprint } from "./Voiceprint";
import React from "react";
import {
  MapPin,
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  MessagesSquare,
  AudioLines,
} from "lucide-react";
import { Avatar } from "./Workspace";
export function JobIntro({ job }) {
  return (
    <div className="jobIntro">
      <Voiceprint />
      <div className="row">
        <Avatar name={job.company} />
        <b>{job.company}</b>
      </div>
      <h1>{job.title}</h1>
      <div className="roleFacts">
        <span>
          <MapPin /> {job.location}
        </span>
        <span>
          <BriefcaseBusiness /> {job.level}
        </span>
        {job.created && (
          <span>
            <CalendarDays /> Posted{" "}
            {new Date(job.created).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </div>
    </div>
  );
}
export function RoleDescription({ job }) {
  const blocks = [];
  for (const raw of job.jd.split(/\r?\n/)) {
    const line = raw.trim().replace(/\*\*/g, "");
    if (!line) continue;
    if (/^([-*•]|\d+[.)])\s+/.test(line)) {
      if (!Array.isArray(blocks.at(-1))) blocks.push([]);
      blocks.at(-1).push(line.replace(/^([-*•]|\d+[.)])\s+/, ""));
    } else blocks.push(line);
  }
  return (
    <article className="roleCopy">
      <h2>About the role</h2>
      {blocks.map((block, i) =>
        Array.isArray(block) ? (
          <ul key={i}>
            {block.map((v, k) => (
              <li key={k}>{v}</li>
            ))}
          </ul>
        ) : /^(#{1,5}\s|.{1,68}:$|responsibilities$|requirements$|qualifications$|benefits$|what you.ll do$|what we.re looking for$)/i.test(
            block,
          ) ? (
          <h3 key={i}>{block.replace(/^#+\s*|:$/g, "")}</h3>
        ) : (
          <p key={i}>{block}</p>
        ),
      )}
      <h3>Skills</h3>
      <div className="skills">
        {job.skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s, i) => (
            <span key={i}>{s}</span>
          ))}
      </div>
    </article>
  );
}
export function ApplicationGuide({ job, children }) {
  const n = job.questions.length;
  return (
    <aside className="card stack sticky guide">
      <h2>What to expect</h2>
      <div>
        <FileText />
        Apply with your résumé
      </div>
      {n > 0 && (
        <div>
          <MessagesSquare />
          {n} application question{n === 1 ? "" : "s"}
        </div>
      )}
      <div>
        <AudioLines />
        {job.minutes} min AI interview if invited
      </div>
      <p>
        Cadence helps screen applications. The hiring team reviews the results
        and sends invitations.
      </p>
      {children}
    </aside>
  );
}
