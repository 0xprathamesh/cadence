import React, { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Plus,
  AudioLines,
  ArrowUpRight,
} from "lucide-react";
import { Brand, Avatar } from "./Workspace";
import { Voiceprint } from "./Voiceprint";

const exchange = [
  [
    "Aria · AI interviewer",
    "Your checkout slowed down after a release. Where would you look first?",
  ],
  [
    "Candidate",
    "I’d compare request timings before and after the release, then profile the page on a slow phone.",
  ],
  [
    "Aria · AI interviewer",
    "The requests look fine, but the page freezes when you type. How would you narrow it down?",
  ],
];
function Conversation() {
  const [index, select] = useState(0);
  return (
    <section aria-label="Sample interview" className="conversation">
      <div className="sampleTitle">
        <AudioLines /> Sample interview <span>Frontend engineer</span>
      </div>
      <Voiceprint />
      <div aria-live="polite" className="lineCopy">
        <b>{exchange[index][0]}</b>
        <p>{exchange[index][1]}</p>
      </div>
      <div className="sampleControls">
        <span>{String(index + 1).padStart(2, "0")} / 03</span>
        <div>
          {exchange.map(([who], i) => (
            <i key={i} className={i <= index ? "played" : ""} />
          ))}
        </div>
        <button
          aria-label="Previous turn"
          disabled={!index}
          onClick={() => select(index - 1)}
        >
          <ArrowLeft />
        </button>
        <button
          aria-label={index === 2 ? "Restart example" : "Next turn"}
          onClick={() => select((index + 1) % 3)}
        >
          {index === 2 ? "Replay" : <ArrowRight />}
        </button>
      </div>
    </section>
  );
}
const journeys = [
  [
    [
      "Apply with one profile",
      "Upload your résumé once. Review the role and answer the team’s questions before sharing your application.",
    ],
    [
      "See where you stand",
      "Follow your application from screening to review. If the team invites you, your interview time appears in your workspace.",
    ],
    [
      "Talk through your work",
      "An AI interviewer asks about the role and follows up on your answers. You can also practise before your interview.",
    ],
  ],
  [
    [
      "Describe the role",
      "Start with a short brief or write the posting yourself. Preview the job and application questions before publishing.",
    ],
    [
      "Review the evidence",
      "Choose the skills that matter. Cadence screens each application and shows your team the evidence behind each score.",
    ],
    [
      "Invite and decide",
      "Schedule a voice interview or a proctored coding round. Review the transcript and assessment before making the hiring decision.",
    ],
  ],
];
export function Landing({ user, jobs }) {
  const org = user?.role === "organization";
  const [team, setTeam] = useState(org);
  const hiring = org
    ? "/hiring/jobs/new"
    : user
      ? "/applications"
      : "/employer";
  const desk =
    user?.role === "admin"
      ? "/admin"
      : org
        ? "/hiring/pipeline"
        : "/applications";
  const steps = journeys[+team];
  return (
    <main className="landing">
      <section className="intro">
        <div className="introCopy">
          <h1>
            Good hiring
            <br />
            starts with a<br />
            <i>conversation.</i>
          </h1>
          <p>
            Apply for a role and talk through real work in an AI interview.
            Hiring teams review your answers and decide who moves forward.
          </p>
          <div className="row">
            <a className="btn primary" href="/jobs">
              {org ? "Job postings" : "Explore jobs"}
              <ArrowRight />
            </a>
            <a className="btn" href={hiring}>
              {org ? "Post a job" : user ? "My applications" : "I’m hiring"}
              <ArrowUpRight />
            </a>
          </div>
        </div>
        <Conversation />
      </section>
      {jobs.some((j) => j.open) && (
        <section className="openings">
          <div className="heading">
            <h2>Open roles</h2>
            <a className="link" href="/jobs">
              View all <ArrowRight />
            </a>
          </div>
          {jobs
            .filter((j) => j.open)
            .slice(0, 3)
            .map((job) => (
              <a key={job.id} className="opening" href={"/jobs/" + job.id}>
                <Avatar name={job.company} />
                <div>
                  <h3>{job.title}</h3>
                  <p>
                    {job.company} · {job.location}
                  </p>
                </div>
                <span>{job.level}</span>
                <ArrowUpRight />
              </a>
            ))}
        </section>
      )}
      <section id="how" className="journey">
        <h2>How Cadence works</h2>
        <div className="switcher">
          {["For candidates", "For hiring teams"].map((t, i) => (
            <button
              key={t}
              aria-pressed={team === !!i}
              onClick={() => setTeam(!!i)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="steps">
          {steps.map(([title, desc], i) => (
            <article key={title}>
              <span>0{i + 1}</span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
        <a
          className="btn primary"
          href={user ? desk : team ? hiring : "/register"}
        >
          {user
            ? "Open workspace"
            : team
              ? "Create a hiring account"
              : "Create a profile"}{" "}
          <ArrowRight />
        </a>
      </section>
      <section className="answers">
        <h2>Common questions</h2>
        {[
          [
            "Can I browse jobs without an account?",
            "Yes. You’ll need a candidate account and résumé to submit your application.",
          ],
          [
            "Who makes the hiring decision?",
            "Cadence uses AI to help assess applications and interviews. The hiring team reviews the results, sends invitations and makes the final decision.",
          ],
          [
            "What does the employer receive?",
            "The team gets your profile, résumé and answers when you apply. For interview rounds, it can also review your transcript and assessment. Practice sessions stay separate.",
          ],
          [
            "What do I need for a coding round?",
            "Use a supported desktop browser with one display. Proctored rounds require fullscreen and screen sharing. Your employer can see the shared screen during the round.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        <Brand home="home" />
        <a href="/jobs">{org ? "Job postings" : "Browse jobs"}</a>
        <a href={hiring}>
          {org ? "Post a job" : user ? "My applications" : "For employers"}
        </a>
        <a href="/practice">Interview practice</a>
      </footer>
    </main>
  );
}
