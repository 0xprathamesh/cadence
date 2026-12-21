import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { infrastructure, password, postgres } from "./db.js";
import {
  addJob,
  putProfile,
  addAnswers,
  saveLines,
  saveScores,
} from "./records.js";
import { calculate } from "../assessment.js";
import { jobFields } from "./validation.js";
import { teams, tracks } from "./demo-roles.js";

const first =
  "Anika Dev Neha Ishan Mira Kabir Riya Omar Kavya Arjun Tara Adil Meera Neil Zara Rohan Nisha Kunal Dia Vijay Sara Aman Leela Jay Ishita Arav Maya Ravi Asha Yash Priya Nikhil Anya Sameer Isha Rahul Sana Harsh Aditi Joel Noor Vihaan".split(
    " ",
  );
const surnames =
  "Bose Patel Sen Rao Mehta Khan Iyer Shah Das Roy Singh Nair Joshi Kapoor Menon Desai Ali".split(
    " ",
  );
const now = Date.now(),
  hour = 3600000,
  day = 24 * hour;
const domain = "@demo.cadence.test";
const marker = "demo-pipeline-v1";
const file =
  ".cadence/" + marker + (process.env.DB_NAME ? "-test" : "") + ".tsv";
const approaches = [
  "I’d reproduce it on a slower device and trace the state changes alongside the network log.",
  "I’d follow one request ID through the service logs and compare the order of events with the database writes.",
  "I’d isolate the affected cohort and recalculate the metric from raw events before changing the model.",
  "I’d observe three people completing the task and test a revised prototype against the current flow.",
  "I’d compare affected segments and speak to users before deciding whether to pause the rollout.",
  "I’d check recent deployment changes and resource metrics, then reproduce the issue in staging.",
  "I’d review recent cases with the people handling them and trace one handoff from start to finish.",
];
const methods = [
  "interviewed users",
  "reviewed incident reports",
  "mapped the current workflow",
  "ran a small pilot",
  "compared two approaches",
  "paired with a teammate",
];
const checks = [
  "compared weekly results",
  "checked the busiest hour",
  "sampled individual cases",
  "reviewed feedback",
  "tested edge cases",
  "repeated the pilot",
];
const codingTask =
  "Implement uniqueIds(ids) in JavaScript. Return the first occurrence of each non-empty string in order. Ignore nulls and non-strings. Include tests for duplicates and empty input.";

function accountList() {
  return [
    ...teams.map(([name, slug]) => ["organization", name, slug + domain]),
    ...first.map((n, i) => [
      "candidate",
      n + " " + surnames[i % surnames.length],
      n.toLowerCase() + domain,
    ]),
  ];
}
function credentials() {
  const accounts = accountList();
  if (!existsSync(file)) {
    const rows = accounts.map((row) =>
      [...row, randomBytes(18).toString("base64url")].join("\t"),
    );
    writeFileSync(
      file,
      "Role\tName\tEmail\tPassword\n" + rows.join("\n") + "\n",
      { mode: 0o600, flag: "wx" },
    );
  }
  const rows = readFileSync(file, "utf8").trimEnd().split("\n").slice(1);
  return accounts.map((row, i) => {
    const values = rows[i]?.split("\t");
    if (values?.slice(0, 3).join("\t") !== row.join("\t") || !values[3])
      throw Error("Unexpected demo credentials file");
    return values;
  });
}
function opening(t, k) {
  const [company, , base, mission] = teams[(t + k) % 7];
  const [area, skills, , , roles] = tracks[t];
  const [title, primary, goal, issue] = roles[k];
  const level = /Lead/.test(title)
    ? "Lead"
    : /Senior/.test(title)
      ? "Senior"
      : /Associate/.test(title)
        ? "Entry-level"
        : ["Mid-level", "Senior", "Mid-level", "Entry-level", "Senior"][
            (t + k * 2) % 5
          ];
  const location = base.startsWith("Remote")
    ? base
    : base + ((t + k) % 2 ? " · Hybrid" : " · On-site");
  const jd = `${company} ${mission}. Join our ${area.toLowerCase()} team to ${goal}.

Responsibilities
- Own a project to ${goal}, from the first working version through rollout.
- Investigate cases where ${issue}. Work with the team to prevent a repeat.
- Define a success measure and share the results of your first release.

Requirements
- Practical experience with ${primary} and ${skills.split(", ")[0]}.
- Bring an example of a decision you made with incomplete information.
- ${level === "Entry-level" ? "Coursework, internships and personal projects are welcome." : level === "Lead" ? "Experience mentoring colleagues and setting team priorities." : "Experience delivering a project with colleagues from another discipline."}

This is a fictional Cadence demo opening.`;
  return jobFields({
    title,
    location,
    jd,
    level,
    skills: primary + ", " + skills,
    minutes: [15, 20, 30][(t + k) % 3],
    profile: ["Aria", "Evan", "Tara", "Rishi"][(t + k) % 4],
    threshold: [65, 70, 75][k % 3],
    questions: [
      `Tell us about a project where you used ${primary}. What did you personally own?`,
      `Suppose ${issue}. What would you check first?`,
    ],
    criteria: [
      { name: primary + " in practice", weight: 45 },
      { name: "Problem investigation", weight: 35 },
      { name: "Measuring impact", weight: 20 },
    ],
  });
}

async function application(db, job, person, t, k, n) {
  const { id, profile } = person;
  const stage = (n + k + t) % 6;
  const created = job.created + (2 + stage * 3 + n) * hour;
  const state = [
    "Needs review",
    "Reviewed",
    "Reviewed",
    "Reviewed",
    "Hired",
    "Declined",
  ][stage];
  const base = [0, 67, 77, 82, 91, 46][stage] + ((t * 3 + n + k) % 7);
  const primary = job.skills.split(",")[0];
  const answers = [
    `I used ${primary} on ${tracks[t][2]}. I ${methods[n]} and ${tracks[t][3]}.`,
    approaches[t] + " I also " + checks[n] + " on a similar project.",
  ];
  const result =
    stage === 0
      ? null
      : calculate(job.criteria, [
          {
            points: base,
            evidence:
              "Describes using " + primary + " on " + tracks[t][2] + ".",
          },
          { points: base + 2, evidence: approaches[t] },
          {
            points: base - 6,
            evidence:
              "The applicant " +
              tracks[t][3] +
              " but did not quantify the change.",
          },
        ]);
  const { id: app } = await db.one(
    "insert into applications(job,candidate,created,state,headline,skills,consented,total) values($1,$2,$3,$4,$5,$6,$3,$7) returning id",
    [
      job.id,
      id,
      created,
      state,
      profile.headline,
      profile.skills,
      result?.total,
    ],
  );
  await db.run("update applications set resume=$1 where id=$2", [
    db.seal(profile.resume, "app:" + app),
    app,
  ]);
  await addAnswers(db, app, answers);
  await saveScores(db, app, null, result);
  if (stage < 2 || stage === 5) return;
  const scheduled = now + (1 + t * 2 + k * 3) * hour;
  if (stage === 2) {
    await db.run(
      "insert into rounds(app,kind,scheduled,minutes,task) values($1,'Interview',$2,$3,'')",
      [app, scheduled, job.minutes],
    );
    return;
  }
  const start = created + day;
  const lines = [
    job.questions[1],
    answers[1],
    "How would you tell whether your change worked?",
    `I’d repeat the original scenario. On my last project I ${tracks[t][3]} and ${checks[n]}.`,
  ];
  const grade = calculate(job.criteria, [
    {
      points: base - 4,
      evidence: "Uses a project example to explain verification.",
    },
    { points: base + 1, evidence: answers[1] },
    { points: base - 3, evidence: lines[3] },
  ]);
  const { id: round } = await db.one(
    "insert into rounds(app,kind,scheduled,minutes,state,started,deadline,total,task) values($1,'Interview',$2,$3,'Reviewed',$2,$4,$5,'') returning id",
    [app, start, job.minutes, start + job.minutes * 60000, grade.total],
  );
  await saveLines(
    db,
    round,
    lines.map((text, i) => ({
      text,
      who: i % 2 ? "You" : job.profile,
      number: 1,
      section: "Projects",
      probe: i === 2,
    })),
  );
  await saveScores(db, app, round, grade);
  if (stage === 3 && [0, 1, 2, 5].includes(t))
    await db.run(
      "insert into rounds(app,kind,scheduled,minutes,task) values($1,'Coding',$2,45,$3)",
      [app, scheduled + day, codingTask],
    );
}

async function seed(db) {
  await db.one("select pg_advisory_xact_lock(481732)");
  if (await db.one("select 1 from migrations where name=$1", [marker]))
    return [];
  const orgs = [],
    people = [];
  for (const [role, name, email, secret] of credentials()) {
    const { id } = await db.one(
      "insert into users(role,name,email,hash) values($1,$2,$3,$4) returning id",
      [role, name, email, await password(secret)],
    );
    if (role === "organization") {
      await db.run("insert into teams(id) values($1)", [id]);
      orgs.push(id);
    } else {
      const t = Math.floor(people.length / 6),
        n = people.length % 6;
      const [headline, shared, project, metric, roles] = tracks[t];
      const skills = shared + ", " + roles.map((r) => r[1]).join(", ");
      const profile = {
        headline,
        skills,
        resume: `${name} · ${headline}\nSkills: ${skills}\nProject: I developed ${project}. I ${methods[n]}, ${metric} and ${checks[n]} before the team expanded the pilot.\nSynthetic demo profile.`,
      };
      await putProfile(db, id, profile);
      people.push({ id, profile });
    }
  }
  for (let k = 0; k < 5; k++)
    for (let t = 0; t < 7; t++) {
      const spec = opening(t, k);
      const { id } = await addJob(db, orgs[(t + k) % 7], spec);
      const created = now - 12 * day + (7 * k + t) * 6 * hour;
      await db.run("update jobs set created=$1 where id=$2", [created, id]);
      for (let n = 0; n < 6; n++)
        await application(
          db,
          { ...spec, id, created },
          people[t * 6 + n],
          t,
          k,
          n,
        );
    }
  await db.run("insert into migrations(name) values($1)", [marker]);
  return orgs;
}
if (
  process.env.NODE_ENV === "production" ||
  !["cadence", "cadence_ui_test"].includes(process.env.DB_NAME || "cadence")
)
  throw Error("Local demo databases only");
const infra = await infrastructure(process.env);
try {
  const owner = postgres(process.env, true);
  const ids = await owner.tx(seed).finally(() => owner.close());
  await infra.emit("jobs", ...ids);
  console.log(
    ids.length
      ? "Demo pipeline created"
      : "Demo already seeded. No data changed.",
  );
  console.log("Local login file:", file);
} finally {
  await infra.close();
}
