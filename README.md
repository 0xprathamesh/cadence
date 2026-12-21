# Cadence

Cadence brings job applications, voice interviews, coding rounds, and hiring decisions into one workspace. Candidates can practise against the same job description in a private session. Hiring teams can trace an assessment back to the candidate’s own words before deciding what to do next.

[Quick start](#quick-start) · [Try the demo](#try-the-demo) · [Architecture](#architecture) · [Operations guide](docs/operations.md)

![Cadence practice workspace showing role requirements, interviewer selection and device checks with fictional candidate data](docs/practice.png)

## From posting to decision

| Workspace | What you can do |
| --- | --- |
| Candidate | Browse openings, import a résumé, answer role-specific questions, and join scheduled rounds from **Applied jobs**. |
| Hiring partner | Draft a posting, set private criteria and weights, inspect cited evidence, invite candidates to rounds, and record decisions. |
| Interview practice | Sign in, choose a posting or paste a job description, then tune the mix of skills, project, technical, and coding questions. Review the transcript and request coaching. |
| Administration | Compare daily usage across teams, inspect estimated costs, and review model selections. Each team can choose separate live and review models. |

## Quick start

Use Node.js 25.5, npm, Docker Compose, and a Chromium browser on the same machine. The servers bind to loopback. You can explore the seeded pipeline and scripted practice without provider keys.

```sh
git clone https://github.com/0xprathamesh/cadence.git
cd cadence
npm ci
cp .env.example .env.local
npm run services
```

On a **fresh install only**, create the initial administrator password. This zsh command hides your input and stores a salted hash.

```zsh
read -rs 'secret?Temporary password (10+ characters) ' && printf '%s' "$secret" | node server/platform/bootstrap.js
unset secret
```

Start the app with fictional demo data. Skip the seed step for an empty workspace.

```sh
npm run migrate
npm run seed
npm run build
npm start
```

Open [Cadence](http://127.0.0.1:4173). Sign in at [Admin](http://127.0.0.1:4173/admin) with `admin@cadence.com` and replace the temporary password. For development, run `npm run dev` on port 5174.

## Try the demo

The seed creates **7 organizations, 35 openings, 42 candidates, and 210 applications**. Generated logins stay in `.cadence/demo-pipeline-v1.tsv`. Use separate browser profiles for the two accounts.

1. **As a hiring partner**, open [Pipeline](http://127.0.0.1:4173/hiring/pipeline). Filter by role, open an application, and compare the review with the submitted résumé and answers.
2. **As a candidate**, open [Jobs](http://127.0.0.1:4173/jobs) and choose **Practise for this role**. In Settings select scripted practice, turn off the microphone for typed answers, and review the transcript when you finish.
3. **For a live session**, add the relevant keys to `.env.local` and restart the server. Practice uses Anthropic for conversation and Sarvam for speech. Hiring teams can also configure OpenAI for language tasks and ElevenLabs for speech synthesis. Live requests send relevant content to providers and may incur charges.

## Architecture

```mermaid
flowchart LR
  UI[React + Vite] <-->|HTTP, SSE, WebSocket| API[Node.js server]
  API --> DB[(PostgreSQL 17)]
  API <--> R[(Redis)]
  DB -->|Leased assessment jobs| W[Worker]
  W -->|Scores and citations| DB
  W -->|Updates| R
  API <-->|Conversation and speech| AI[Model providers]
  W <-->|Structured review| AI
```

- **Interview timing** — Adaptive mode uses the latest answer for a targeted follow-up. Fast mode prepares a possible next question while the candidate speaks. Preloading can increase costs.
- **Evidence retrieval** — [BM25 search](server/retrieval.js) ranks passages from one authorized application and up to six reviewed rounds. The [assessment validator](server/assessment.js) checks quotes against source text and computes the weighted score on the server. A matching quote establishes where the text came from. Reviewers still need to assess its meaning.
- **Background work** — [Workers](server/platform/worker.js) lease jobs from PostgreSQL. Redis handles caching, request limits, and event delivery. The [database schema](server/platform/schema.sql) and [API map](src/endpoints.js) show how records and requests fit together.

## Verification

```sh
npm run unit
npm run eval:retrieval
npm run build
```

The offline retrieval fixture checks ranking and no-match behavior. For browser tests, simulated providers, and isolated test databases, follow the [operations guide](docs/operations.md).

## Before deployment

Keep this build local. Protect `.env.local` and `.cadence/`, especially the field encryption key. Losing it makes encrypted records unrecoverable. See the [operations guide](docs/operations.md) for access controls, backups, retention, and deployment gaps.

Hiring decisions require human review. Scores are advisory. Coding rounds record browser events and support screen sharing, but those signals alone cannot establish misconduct. Submitted code is reviewed by inspection and never executed.
