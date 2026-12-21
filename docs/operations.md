# Cadence operations guide

Local hiring platform and interview practice studio. Use Docker Compose, Node 25.5 and npm on the same machine as the browser. Both servers bind to loopback.

## Run locally

Run `npm ci`. On a new installation copy .env.example to .env.local and configure the selected providers. Claude and Sarvam are the defaults. OpenAI and ElevenLabs are optional. Never prefix credentials with VITE_.

1. Run `npm run services` to provision private credentials once and start PostgreSQL 17 and Redis.
2. On a fresh installation only, set a temporary administrator password in a shell with echo disabled. In zsh run `read -rs 'secret?Temporary password (10+ characters) ' && printf '%s' "$secret" | node server/platform/bootstrap.js` and then `unset secret`. The bootstrap stores a salted hash.
3. Stop any older SQLite server before `npm run migrate`. The first migration imports an existing .cadence/hiring.db in a transaction and creates admin@cadence.com. Repeated migrations skip the import. Sign in at /admin and replace the temporary password before accessing the console.
4. Run `npm run build && npm start` for http://127.0.0.1:4173 or `npm run dev` for http://127.0.0.1:5174. After a reboot use `npm run services && npm start` with the existing build and credentials.

## Hiring workflow

1. Open the homepage and choose **I’m hiring**. Register one account for your organization. In **New job**, describe the role to the selected model or fill in the form manually. Select **Review job** to preview the public description and questions. Screening criteria, weights and thresholds are private to the organization. Select **Publish job** to list the opening. The threshold highlights applications for human review. It never rejects them.
2. Use another browser profile for a candidate. Register, import a text-based PDF or TXT resume, check the extracted text, and save the profile. Choose an open role, complete its questions, and submit. Only the text is saved. The application keeps a snapshot of answers and resume.
3. Open **Pipeline** in the employer window. Choose an application to see criterion evidence and scores. Check the source material. Approve an interview or coding round for immediate or later entry. The candidate sees the invitation in **Applied jobs**. There is no outbound email or calendar integration.
4. In **Applied jobs**, open the invitation. The scheduled time determines the earliest join time. The server starts the clock on admission and does not reset it on refresh. The interview accepts automatic voice turns and typed answers. Coding requires a single display, supported Chromium screen APIs, fullscreen and permission to share the entire display. The employer can view an in-memory preview on the application page updated approximately every two seconds. Browser restrictions deter interruptions and log events, but cannot establish misconduct or prevent circumvention. Review events manually. Submitted code is reviewed by inspection only.
5. After assessment, the employer can schedule another round or record a hiring decision. Interview scores use the posting criteria. Code scores use correctness (50%), edge cases (30%) and clarity (20%). Claude supplies per-criterion points and evidence. The server validates and weights them. These are practice estimates with no validated predictive accuracy. Review missing or inappropriate evidence before using any result.

### Storage and operations

PostgreSQL stores typed rows for accounts, jobs, criteria, applications, answers, rounds, turns, scores and usage. Workers lease durable assessment jobs using SKIP LOCKED. Redis handles cache entries, shared request limits, locks and ephemeral encrypted display previews. Pub/sub events trigger authorized browser refreshes over server-sent events. Clients can refetch state after reconnecting. See src/endpoints.js for the /api/v1 method and route map. Application lists are paginated. Open /hiring/applications/1 directly after signing in as its organization.

Passwords use salted scrypt. Sensitive text including resumes, responses, transcripts, code and assessment evidence uses record-bound AES-256-GCM. Names, email addresses and operational metadata remain readable to the database. Back up PostgreSQL and protect .cadence/services.env separately. Losing FIELD_KEY makes encrypted data unrecoverable. Keep the original SQLite file and sidecars private pending rollback review. They retain plaintext records. New writes go only to PostgreSQL. The selected providers receive the content needed for screening, interviewing and scoring.

### Team billing

Use /hiring/usage for one organization and /admin for cross-team usage. Settings apply to future interviews. In-progress interviews keep their assigned models. Speech recognition uses Sarvam. The separate practice studio uses fixed providers. Unaffiliated practice traffic has no team attribution.

Usage begins with instrumented calls. Daily totals use India time. Credits are estimates at 100 per USD and INR_PER_USD defaults to 90. Review server/platform/usage.js against [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI](https://developers.openai.com/api/docs/pricing), [Sarvam](https://www.sarvam.ai/api-pricing) and [ElevenLabs](https://elevenlabs.io/pricing/api) before billing. Each event records rates and conversion. Token counts, synthesized character counts and forwarded audio duration can differ from invoices due to provider rounding, plan terms, failed requests and interruptions.

Keep this local build on loopback. Before any public launch, implement verified employer identity, account recovery, HTTPS and secure cookie configuration, data retention and deletion, backups, shared quotas, operational monitoring and a privacy and accessibility review. The current employer account represents one organization with one login.

## Interview practice

Sign in as a candidate or hiring partner and open **Interview practice** at `/practice`. Select a job posting or follow **Practise for this role** from its listing. Practice sessions are separate from submitted applications.

1. Paste a job description of at least 30 characters and choose **Suggest plan with Claude**. This sends the description to Anthropic. Alternatively enter the role and focus skills yourself. Remove private information before sharing. Review seniority, difficulty and interviewer style.
2. Choose a preset or edit the four weights to total 100%. The mix allocates question counts, not scores or elapsed minutes. Cadence budgets about one question per 2.5 minutes. Each nonzero area receives at least one slot and the remaining slots go to the largest deficits. Check the displayed counts for short sessions.
3. Select the name under the orb to preview interviewers. Test the microphone and speaker. The camera is a local preview. Use the mic control before starting for typed answers only. Settings offers Fast or Adaptive mode, optional longer pauses and scripted practice.
4. Answer by voice or type and send. Rephrasing keeps the same slot. Skipping consumes it. Coding rounds pause the mic and accept code or pseudocode. Submitted code is never executed. The session ends on the last answer, time limit or manual end.
5. Inspect coverage and transcript in Review. **Get feedback** sends the text, submitted code and role context for evidence-based coaching. A generated review is advisory. Delete saved sessions in History.

## Timing and speech

Adaptive is the default. Claude sees the latest answer before advancing, including at round boundaries. It can ask one focused follow-up per question without consuming an extra slot. Fast mode is optional. It prepares the next question before you finish, but sends brief answers, rephrasing requests and final answers through the live path. Preloading can bill unused generations.

Trailing hesitation or an unfinished clause such as “uh…” or “but…” keeps the answer open for eight seconds. If you resume during that time, the phrases merge. After that, a gentle prompt gives you more time on the same question. An explicit skip still moves on.

Sarvam Saaras v3 receives 16 kHz microphone audio via the local WebSocket relay. Speech start signals interrupt playback. The server holds the credentials, and the client receives only speech events and transcript text. Select 1.5, 3 or 8 seconds for longer pauses. An idle candidate receives at most three localized prompts, after successive waits of 14, 22 and 32 seconds. Typing, playback, coding and processing pause the checks.

The 800–1,500 ms target applies to prepared Fast responses with automatic detection. The UI estimates elapsed time from recent local mic activity or transcript receipt until scheduling audio. The live test separately measures the Web Audio source end event to the first scheduled output. It excludes physical device delay. Network, model, voice availability and longer pauses affect results.

Claude Haiku 5.5 is configured for low effort. A truncated or empty reply triggers a labeled scripted question. Sarvam Bulbul v3 streams 24 kHz PCM for all six profiles. English profiles use en-IN and Hindi profiles use hi-IN. Override individual speakers with the SARVAM_VOICE_ settings in .env.example. Offline voices depend on browser support.

## Practice boundaries

The API validates request size, origin, model inputs and structured outputs, cancels disconnected calls and limits a local process to 90 requests per minute and six concurrent requests. The standalone server only serves the built application, capture worklet and hashed assets. Provider keys stay on the server. The browser encrypts the last 30 sessions with AES-GCM before writing localStorage. The account key is derived from FIELD_KEY and the signed-in user ID and is delivered through an authenticated, uncached endpoint. Clearing site data or losing FIELD_KEY removes access to history. Raw job descriptions and audio are excluded from saved history. Questions may paraphrase the description. Browser dictation may use an external service.

Practice AI requests and speech connections require an active candidate or hiring partner session. Each open speech connection rechecks the session every 15 seconds. Legacy plaintext history under cadence-v1 has no account owner. The workspace leaves it untouched and never imports it.

## Verification

For isolated hiring tests, create the disposable database once with `docker compose --env-file .cadence/services.env exec -T db createdb -U cadence_owner cadence_ui_test`. Run the following after building. Use a separate terminal for the checks. Stop the test server afterwards.

```sh
DB_NAME=cadence_ui_test npm run migrate
DB_NAME=cadence_ui_test npm run seed
PORT=4178 DB_NAME=cadence_ui_test ANTHROPIC_API_KEY=mock SARVAM_API_KEY=mock ELEVENLABS_API_KEY=mock OPENAI_API_KEY=mock node --env-file=.cadence/services.env --import ./tests/mock-provider.mjs server/start.js

node --env-file=.cadence/services.env platform-check.mjs
node hiring-browser.mjs
node practice-auth.mjs
BASE_URL=http://127.0.0.1:4178 npm test
```

- `npm run unit` exercises allocation, validation, prompt boundaries, interruption, dropped transcripts, check-ins and fallback handling.
- Practice checks use local seeded demo logins. With the dev server up and demo data seeded, `npm test` adds browser checks with simulated providers. Set BROWSER_PATH for a Chromium installation outside /Applications/Brave Browser.app. Use BASE_URL=http://127.0.0.1:4173 for a production build.
- `node production-test.mjs` tests the production server using a synthetic job description and example answer.
- `BASE_URL=http://127.0.0.1:4173 node live-test.mjs --spoken` tests synthetic speech and rejects playback overlap. Add --fast to benchmark preloaded turns. The browser is muted and the microphone source is generated from text.
- `node profile-test.mjs` checks previews and a Hindi check-in on macOS with the dev server.

The last three commands send synthetic data to real providers and may incur charges.

## Local demo data

After migration run `npm run seed` once. The transaction adds seven demo teams with five roles each, 42 fictional candidates and 210 applications. It leaves existing records intact. The migration marker demo-pipeline-v1 prevents duplicate inserts on subsequent runs.

Use the private, tab-separated file `.cadence/demo-pipeline-v1.tsv` for the generated logins. The first seven rows after the header are employer accounts. Sign in at /login, then visit /hiring/pipeline or /interviews. Candidate accounts can view /applications. Keep this file private and out of version control. The job descriptions identify the listings as fictional. Only use this dataset for local testing.

Demo assessments and transcripts are synthetic. Seeding never submits work to the AI queue or creates billing records. Manually retrying assessments, applying or joining live interviews uses the configured providers as usual.

## Evidence review and retrieval

The hiring pipeline at /hiring/pipeline filters by the most recent non-cancelled round, with final decisions taking precedence. Counts respect the selected job and search. Meets target overlaps the workflow stages. The recruiting team controls invitations and decisions.

### Model routing

At /hiring/usage choose one model for drafting and live interviews and another for screening, interview assessment and evidence questions. Existing teams default to the live model until configured. The server pins both models on round start. The worker uses the pinned reviewer for that round. New screening jobs and evidence searches use the current review configuration. GPT-5.4 is an optional higher-cost model. The [OpenAI rate table](https://developers.openai.com/api/docs/models/gpt-5.4) informs its local estimates. No provider key or model choice is accepted from the candidate.

### Retrieval and checks

1. The server checks the employer owns the application before decrypting its snapshot. It never uses the candidate's later profile edits. POST /api/v1/applications/:id/evidence accepts a question of 3–360 characters. It searches the submission and up to six latest reviewed rounds.
2. server/retrieval.js splits candidate material into passages of up to 620 characters and builds a per-request BM25 index. Unicode tokenization and an alias map handle common technical terms. Interviewer questions provide context only. No external embedding service or shared plaintext index is used.
3. Evidence questions send the six strongest lexical matches to the review model. No match skips inference. Live questions can use up to two related excerpts from the application. Automatic scoring uses the whole submission up to 24 passages. For longer inputs it retrieves across criteria and samples coverage. A zero score from partial material requires manual review.
4. server/assessment.js validates structured output, criterion order, score range and exact substring citations. Weighted arithmetic runs on the server. Invalid responses fail closed. The worker retries transient or malformed responses up to twice before manual review. Empty submissions and explicit abstentions go directly to manual review.
5. Scores store the model and prompt version. Excerpts and suggested follow-ups are encrypted. Existing and synthetic scores have no retroactive citations. Evidence queries are metered under evidence. Their questions and responses are not persisted by the application.

A matching excerpt establishes text provenance only. It does not verify truth or whether an interpretation follows. Keyword search may miss paraphrases. Check the original work and avoid treating missing evidence as missing ability. Do not use a score alone for a hiring decision.

Run `npm run eval:retrieval` for the small offline fixture (top-1, top-3, mean reciprocal rank and no-match checks). Run `npm run unit` for malformed outputs, quote fabrication, scope, partial coverage and interview context. The browser and platform checks above use simulated inference. Assess real model quality separately on representative consented material before deployment.
