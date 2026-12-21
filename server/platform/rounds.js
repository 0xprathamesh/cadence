import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { jobSQL, readWork, saveLines, snapshot } from "./records.js";
import { tracking } from "./usage.js";
import { submit } from "./worker.js";
import { interviewTurn } from "../assessment.js";
import { profileFor, isCheckIn } from "../../src/profiles.js";
import { sessionUser, check, owns, conflict, str } from "./validation.js";
const query = `select r.*, a.candidate,a.job,j.org,j.profile,t.reviewer default_reviewer,t.llm default_llm,t.voice default_voice from rounds r join applications a on a.id=r.app join jobs j on j.id=a.job join teams t on t.id=j.org where r.id=$1`;
export async function liveSpeech(env, infra, req, id) {
  const u = await sessionUser(infra.db, req);
  const r = await infra.db.one(query, [id]);
  owns(
    u?.role === "candidate" &&
      u.id === r?.candidate &&
      r.kind === "Interview" &&
      r.state === "Active" &&
      +r.deadline > Date.now(),
  );
  check(await infra.allow("mic:" + id, 10), "Reconnect limit", 429);
  const tracker = tracking(env, infra, { id: r.org }, "transcription", id);
  return {
    lang: profileFor(r.profile).lang,
    deadline: +r.deadline,
    valid: async () => {
      const [user, row] = await Promise.all([
        sessionUser(infra.db, req),
        infra.db.one("select state from rounds where id=$1", [id]),
      ]);
      return user?.id === u.id && row?.state === "Active";
    },
    meter: (ms) => tracker.record("saaras:v3", ms),
  };
}
export async function roundAction(ctx) {
  const { env, infra, u, b, action, signal, res } = ctx;
  const { redis, db, prefix, emit } = infra;
  const r = await db.one(query, [b.id]);
  const org = u.role === "organization";
  owns(r && (org ? r.org : r.candidate) === u.id);
  const coding = r.kind === "Coding";
  const frame = prefix + "frame:" + r.id;
  if (action === "cancel") {
    owns(org);
    conflict(
      await db.run(
        "update rounds set state='Cancelled' where id=$1 and state='Scheduled'",
        [r.id],
      ),
    );
    await emit("round", r.org, r.candidate);
    return {};
  }
  const active = r.state === "Active" && +r.deadline > Date.now();
  if (action === "monitor") {
    owns(org && coding && active);
    const value = await redis.get(frame);
    return value
      ? JSON.parse(db.read(Buffer.from(value, "base64"), frame))
      : {};
  }
  owns(!org);
  const settings = {
    id: r.org,
    llm: r.llm || r.default_llm,
    voice: r.voice || r.default_voice,
  };
  const info = async () => {
    const row = await db.one(
      "select id,kind,state,deadline,task,code,revision from rounds where id=$1",
      [r.id],
    );
    const work = await readWork(db, row);
    delete row.code;
    return { ...row, deadline: +row.deadline, work };
  };
  if (action === "start") {
    conflict(
      r.scheduled <= Date.now() && (active || r.state === "Scheduled"),
      "This round is not available.",
    );
    if (coding) check(b.sharing === true, "Start sharing your entire screen.");
    if (active) return info();
  } else conflict(active, "The round has ended.");
  if (action === "frame") {
    check(
      coding &&
        typeof b.image === "string" &&
        b.image.length < 150000 &&
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.image),
    );
    await redis.set(
      frame,
      db
        .seal(JSON.stringify({ time: Date.now(), image: b.image }), frame)
        .toString("base64"),
      { EX: 6 },
    );
    return {};
  }
  if (action === "event") {
    check(
      coding &&
        [
          "Focus lost",
          "Left fullscreen",
          "Sharing stopped",
          "Display changed",
          "Clipboard blocked",
          "Page left",
        ].includes(b.event),
    );
    if (b.event !== "Clipboard blocked") await redis.del(frame);
    await db.run(
      "insert into proctor_events(round,event,time) select $1,$2,$3 where (select count(*) from proctor_events where round=$1)<150",
      [r.id, b.event, Date.now()],
    );
    await emit("proctor", r.org);
    return {};
  }
  if (action === "speech") {
    check(!coding);
    const { lines } = await readWork(db, r);
    const last = lines.at(-1);
    owns(
      last.who !== "You" &&
        (last.text === b.text || isCheckIn(r.profile, b.text)),
    );
    check(
      await infra.allow("voice:" + r.id, 15),
      "Too many speech requests.",
      429,
    );
    const response = await tracking(
      env,
      infra,
      settings,
      "speech",
      r.id,
    ).speech({ text: b.text, profile: r.profile }, signal);
    res.setHeader("Content-Type", "application/octet-stream");
    await pipeline(Readable.fromWeb(response.body), res);
    return;
  }
  const starting = action === "start";
  if (!starting) conflict(r.revision === b.revision);
  let done = action === "finish",
    lines = [],
    offset = 0,
    code = null;
  if (coding && !starting) {
    check(done || action === "save");
    conflict(
      await redis.exists(frame),
      "Restore screen sharing before saving.",
    );
    check(typeof b.code === "string" && b.code.length <= 30000);
    code = db.seal(b.code, "code:" + r.id);
  } else if (!coding && !done) {
    check(starting || action === "answer");
    const previous = starting ? [] : (await readWork(db, r)).lines;
    offset = previous.length;
    check(offset < 100);
    const text = starting ? null : str(b.text, 3500);
    const token = randomUUID(),
      lock = prefix + "turn:" + r.id + ":" + r.revision;
    conflict(
      await redis.set(lock, token, { NX: true, EX: 25 }),
      "A response is already in progress.",
    );
    try {
      const [job, submission] = await Promise.all([
        db.one(jobSQL + " where j.id=$1", [r.job]),
        snapshot(db, r.app),
      ]);
      const next = await interviewTurn(
        tracking(env, infra, settings, "interview", r.id),
        job,
        previous,
        text,
        signal,
        {
          ...submission,
          answers: submission.answers.map((a, i) => [job.questions[i], a]),
        },
      );
      lines = next.lines;
      done = next.done;
    } catch {
      check(
        false,
        "Interviewer unavailable. Your saved progress is safe. Try again.",
        503,
      );
    } finally {
      await redis.eval(
        "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end",
        { keys: [lock], arguments: [token] },
      );
    }
  }
  await db.tx(async (d) => {
    const now = Date.now();
    if (starting)
      conflict(
        await d.run(
          "update rounds set state='Active',started=$1,deadline=$2,llm=$3,voice=$4,reviewer=$6 where id=$5 and state='Scheduled'",
          [
            now,
            now + r.minutes * 60000,
            settings.llm,
            settings.voice,
            r.id,
            r.default_reviewer || settings.llm,
          ],
        ),
      );
    else
      conflict(
        await d.run(
          "update rounds set code=$1,revision=revision+1 where id=$2 and revision=$3 and state='Active' and deadline>$4",
          [code, r.id, r.revision, now],
        ),
      );
    await saveLines(d, r.id, lines, offset);
    if (done) await submit(d, r.id, r.app);
  });
  if (done) await redis.del(frame);
  if (done || starting) await emit("round", r.org, r.candidate);
  return info();
}
