import { promisify } from "node:util";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { openStore } from "./store.js";
import { draftJob, interviewTurn } from "../../server/assessment.js";
import { levels } from "../../src/plan.js";
import { profiles } from "../../src/profiles.js";
const derive = promisify(scrypt);
const random = () => randomBytes(32).toString("hex");
const digest = (t) => createHash("sha256").update(t).digest("hex");
function check(ok, message = "Check the form fields.", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function str(v, n, min = 1) {
  check(
    typeof v === "string" && v.trim().length >= min && v.length <= n,
    "Enter between " + min + " and " + n + " characters.",
  );
  return v.trim();
}
const validId = (x) => Number.isSafeInteger(x) && x > 0;
const owns = (v) => check(v, "This record is unavailable.", 403);
const conflict = (v, msg = "This record changed. Refresh and try again.") =>
  check(v, msg, 409);
function jobFields(b) {
  check(
    Array.isArray(b.questions) &&
      b.questions.length <= 10 &&
      Array.isArray(b.criteria) &&
      b.criteria.length > 0 &&
      b.criteria.length <= 10,
  );
  const criteria = b.criteria.map((c) => ({
    name: str(c?.name, 180),
    weight: c.weight,
  }));
  check(
    criteria.every((c) => validId(c.weight)) &&
      criteria.reduce((s, c) => s + c.weight, 0) === 100,
    "Criteria must total 100%.",
  );
  check(
    levels.includes(b.level) &&
      profiles.some((p) => p.name === b.profile) &&
      [10, 15, 20, 30, 45].includes(b.minutes),
  );
  check(
    Number.isInteger(b.threshold) && b.threshold >= 0 && b.threshold <= 100,
  );
  return {
    title: str(b.title, 100),
    location: str(b.location, 100),
    jd: str(b.jd, 5400, 30),
    skills: str(b.skills, 360),
    questions: b.questions.map((q) => str(q, 350)),
    criteria,
    level: b.level,
    profile: b.profile,
    minutes: b.minutes,
    threshold: b.threshold,
  };
}
export function hiring(env, store = openStore(env), ask = interviewTurn) {
  const { run, one, all, atomic, submit } = store;
  const limits = new Map(),
    frames = new Map(),
    listeners = new Set();
  const cleanup = setInterval(() => {
    for (const [id, v] of frames)
      if (Date.now() - v.time > 6000) frames.delete(id);
    for (const [k, v] of limits) if (Date.now() > v.until) limits.delete(k);
    run("DELETE FROM sessions WHERE expires<=?", Date.now());
  }, 60000);
  cleanup.unref();
  function limit(key, n) {
    let v = limits.get(key);
    if (!v || v.until < Date.now())
      limits.set(key, (v = { count: 0, until: Date.now() + 60000 }));
    check(++v.count <= n, "Too many requests. Please wait a minute.", 429);
  }
  function workspace(user, requested) {
    const org = user?.role === "organization";
    const jobs = all(
      "SELECT j.*,u.name company FROM jobs j JOIN users u ON u.id=j.org WHERE " +
        (org
          ? "org=?"
          : "open=1 OR j.id IN (SELECT job FROM applications WHERE candidate=?)") +
        " ORDER BY j.id DESC",
      user?.id || 0,
    ).map(({ spec, ...row }) => ({ ...row, ...JSON.parse(spec) }));
    if (!user) return { jobs };
    // Return the resume and full evidence only for the open applicant.
    const detail = org && validId(requested) ? requested : 0;
    const apps = all(
      `SELECT a.id,a.job,a.created,a.state,u.name,
        CASE WHEN a.id=:detail THEN u.email END email,
        CASE WHEN a.id=:detail THEN a.data END data,
        CASE WHEN a.id=:detail THEN a.result
          WHEN a.result IS NOT NULL THEN json_object('total',json_extract(a.result,'$.total')) END result
       FROM applications a JOIN jobs j ON j.id=a.job JOIN users u ON u.id=a.candidate WHERE ` +
        (org ? "j.org=?" : "a.candidate=?") +
        " ORDER BY a.id DESC",
      { detail },
      user.id,
    ).map((a) => ({
      ...a,
      data: a.data ? JSON.parse(a.data) : undefined,
      result: JSON.parse(a.result),
      rounds: [],
    }));
    const byId = new Map(apps.map((a) => [a.id, a]));
    for (const r of all(
      `SELECT r.id,r.app,r.scheduled,r.kind,r.state,r.minutes,r.started,r.deadline,
        CASE WHEN r.app=:detail THEN r.task END task,
        CASE WHEN r.app=:detail THEN r.events END events,
        CASE WHEN r.app=:detail AND r.state!='Active' THEN r.work END work,
        CASE WHEN r.app=:detail THEN r.result
          WHEN r.result IS NOT NULL THEN json_object('total',json_extract(r.result,'$.total')) END result
       FROM rounds r JOIN applications a ON a.id=r.app JOIN jobs j ON j.id=a.job WHERE ` +
        (org ? "j.org=?" : "a.candidate=?") +
        " ORDER BY r.id DESC",
      { detail },
      user.id,
    )) {
      byId.get(r.app).rounds.push({
        ...r,
        task: org || r.state !== "Scheduled" ? r.task : undefined,
        events: JSON.parse(r.events),
        result: JSON.parse(r.result),
        work: org && r.state !== "Active" ? JSON.parse(r.work) : undefined,
      });
    }
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        ...JSON.parse(user.profile),
      },
      jobs,
      apps,
    };
  }
  async function dispatch(action, b, req, res, signal) {
    const cookie =
      req.headers.cookie?.match(
        /(?:^|; *)cadence=([a-f0-9]{64})(?:;|$)/,
      )?.[1] || "";
    const token = digest(cookie);
    const u = one(
      "SELECT u.* FROM users u JOIN sessions s ON s.user=u.id WHERE token=? AND expires>?",
      token,
      Date.now(),
    );
    const setCookie = (value) =>
      res.setHeader(
        "Set-Cookie",
        "cadence=" +
          value +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          (value ? 604800 : 0),
      );
    if (action === "state") return workspace(u, b.detail);
    if (action === "logout") {
      run("DELETE FROM sessions WHERE token=?", token);
      setCookie("");
      return {};
    }
    if (action === "register" || action === "login") {
      limit("auth:" + req.socket.remoteAddress, 24);
      const email = str(b.email, 254).toLowerCase();
      check(/^\S+@\S+\.\S+$/.test(email), "Enter a valid email address.");
      check(
        typeof b.password === "string" &&
          b.password.length >= 10 &&
          b.password.length <= 128,
        "Use a password of 10 to 128 characters.",
      );
      const existing = one("SELECT * FROM users WHERE email=?", email);
      const salt = existing?.hash.split(".")[0] || random();
      const hash = await derive(b.password, salt, 64);
      let id;
      if (action === "register") {
        check(["organization", "candidate"].includes(b.role));
        const created = run(
          "INSERT OR IGNORE INTO users(email,name,role,hash) VALUES(?,?,?,?)",
          email,
          str(b.name, 90),
          b.role,
          salt + "." + hash.toString("hex"),
        );
        conflict(created.changes, "Account already exists. Sign in instead.");
        id = created.lastInsertRowid;
      } else {
        check(
          existing &&
            timingSafeEqual(
              hash,
              Buffer.from(existing.hash.split(".")[1], "hex"),
            ),
          "Incorrect email or password.",
          401,
        );
        id = existing.id;
      }
      const value = random();
      run("DELETE FROM sessions WHERE token=?", token);
      run(
        "INSERT INTO sessions VALUES(?,?,?)",
        digest(value),
        id,
        Date.now() + 604800000,
      );
      setCookie(value);
      return {};
    }
    check(u, "Please sign in again.", 401);
    limit(u.id, 180);
    const org = u.role === "organization";
    if (action === "profile") {
      owns(!org);
      run(
        "UPDATE users SET name=?,profile=? WHERE id=?",
        str(b.name, 90),
        JSON.stringify({
          headline: str(b.headline, 160, 0),
          skills: str(b.skills, 500, 0),
          resume: str(b.resume, 18000, 0),
        }),
        u.id,
      );
      return {};
    }
    if (action === "draft") {
      owns(org);
      limit("draft" + u.id, 8);
      const brief = str(b.brief, 5000, 8);
      try {
        const d = await draftJob(env, brief, b.current);
        return jobFields({ ...d, profile: "Aria", minutes: 20, threshold: 65 });
      } catch {
        check(
          false,
          "Draft unavailable. Try a shorter brief or fill the form manually.",
          503,
        );
      }
    }
    if (action === "publish") {
      owns(org);
      const spec = jobFields(b);
      return {
        id: run(
          "INSERT INTO jobs(org,created,spec) VALUES(?,?,?)",
          u.id,
          Date.now(),
          JSON.stringify(spec),
        ).lastInsertRowid,
      };
    }
    check(validId(b.id));
    if (action === "toggle") {
      owns(
        org &&
          run("UPDATE jobs SET open=1-open WHERE org=? AND id=?", u.id, b.id)
            .changes,
      );
      return {};
    }
    if (action === "apply") {
      owns(!org);
      const job = one("SELECT * FROM jobs WHERE id=? AND open=1", b.id);
      conflict(job, "This posting has closed.");
      const profile = JSON.parse(u.profile);
      check(profile.resume?.length >= 30, "Add your resume in Profile first.");
      check(b.consent === true, "Review and accept the application notice.");
      check(
        Array.isArray(b.answers) &&
          b.answers.length === JSON.parse(job.spec).questions.length,
      );
      const data = {
        ...profile,
        answers: b.answers.map((a) => str(a, 2500)),
        consented: Date.now(),
      };
      return atomic(() => {
        const app = run(
          "INSERT OR IGNORE INTO applications(job,candidate,created,data) VALUES(?,?,?,?)",
          b.id,
          u.id,
          Date.now(),
          JSON.stringify(data),
        );
        conflict(app.changes, "You have already applied.");
        run("INSERT INTO queue(app) VALUES(?)", app.lastInsertRowid);
        return { id: app.lastInsertRowid };
      });
    }
    if (["schedule", "retry", "decision"].includes(action)) {
      const a = one(
        "SELECT a.*,j.org,j.spec FROM applications a JOIN jobs j ON j.id=a.job WHERE a.id=?",
        b.id,
      );
      owns(org && a?.org === u.id);
      if (action === "retry") {
        conflict(
          ["Reviewed", "Needs review"].includes(a.state) &&
            !one(
              "SELECT id FROM rounds WHERE app=? AND state IN ('Scheduled','Active','Pending')",
              a.id,
            ),
          "Finish the current round before retrying.",
        );
        return atomic(() => {
          if (b.round) {
            check(validId(b.round));
            conflict(
              run(
                "UPDATE rounds SET state='Pending' WHERE id=? AND app=? AND state='Needs review'",
                b.round,
                a.id,
              ).changes,
            );
          } else
            conflict(
              run(
                "UPDATE applications SET state='Pending' WHERE id=? AND state='Needs review'",
                a.id,
              ).changes,
            );
          run(
            "INSERT INTO queue(app,round) VALUES(?,?)",
            a.id,
            b.round || null,
          );
          return {};
        });
      }
      conflict(
        !one(
          "SELECT id FROM rounds WHERE app=? AND state IN ('Scheduled','Active','Pending')",
          a.id,
        ),
        "Finish or cancel the current round first.",
      );
      conflict(
        ["Reviewed", "Needs review"].includes(a.state),
        "This application is not ready for a decision.",
      );
      if (action === "decision") {
        check(["Declined", "Hired"].includes(b.decision));
        run("UPDATE applications SET state=? WHERE id=?", b.decision, a.id);
        return {};
      }
      const coding = b.kind === "Coding";
      check(coding || b.kind === "Interview");
      const minutes = coding ? b.minutes : JSON.parse(a.spec).minutes;
      check([10, 15, 20, 30, 45, 60, 90].includes(minutes));
      const time = b.time || Date.now();
      check(
        validId(time) &&
          time >= Date.now() - 60000 &&
          time < Date.now() + 31536000000,
        "Choose a current or future time.",
      );
      run(
        "INSERT INTO rounds(app,kind,scheduled,minutes,task) VALUES(?,?,?,?,?)",
        a.id,
        b.kind,
        time,
        minutes,
        coding ? str(b.task, 4500, 20) : "",
      );
      return {};
    }
    const r = one(
      "SELECT r.*,a.candidate,j.org,j.spec FROM rounds r JOIN applications a ON a.id=r.app JOIN jobs j ON j.id=a.job WHERE r.id=?",
      b.id,
    );
    owns(r && (org ? r.org : r.candidate) === u.id);
    if (action === "cancel") {
      owns(org);
      conflict(
        run(
          "UPDATE rounds SET state='Cancelled' WHERE id=? AND state='Scheduled'",
          r.id,
        ).changes,
      );
      return {};
    }
    const coding = r.kind === "Coding";
    if (action === "monitor") {
      owns(org && coding && r.state === "Active");
      const frame = frames.get(r.id);
      return frame && Date.now() - frame.time < 6000 ? frame : {};
    }
    owns(!org);
    const job = JSON.parse(r.spec);
    const work = JSON.parse(r.work);
    const room = () =>
      one(
        "SELECT id,kind,state,deadline,task,work,revision FROM rounds WHERE id=?",
        r.id,
      );
    async function getTurn(text) {
      check(!listeners.has(r.id), "A response is already in progress.", 409);
      listeners.add(r.id);
      try {
        return await ask(env, job, work.lines || [], text, signal);
      } catch {
        check(
          false,
          "Interviewer unavailable. Your saved progress is safe. Try again.",
          503,
        );
      } finally {
        listeners.delete(r.id);
      }
    }
    if (action === "start") {
      conflict(
        ["Scheduled", "Active"].includes(r.state) && r.scheduled <= Date.now(),
        "The round is not available yet.",
      );
      if (coding)
        check(b.sharing === true, "Start sharing your entire screen.");
      if (r.state === "Scheduled") {
        if (!coding) work.lines = (await getTurn()).lines;
        const now = Date.now();
        conflict(
          run(
            "UPDATE rounds SET state='Active',started=?,deadline=?,work=? WHERE id=? AND state='Scheduled'",
            now,
            now + r.minutes * 60000,
            JSON.stringify(work),
            r.id,
          ).changes,
        );
      }
      return room();
    }
    conflict(
      r.state === "Active" && Date.now() < r.deadline,
      "The round has ended.",
    );
    if (action === "frame") {
      check(
        coding &&
          typeof b.image === "string" &&
          b.image.length < 150000 &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.image),
      );
      frames.set(r.id, { image: b.image, time: Date.now() });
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
      if (b.event !== "Clipboard blocked") frames.delete(r.id);
      const events = JSON.parse(r.events);
      if (events.length < 150) {
        events.push({ event: b.event, time: Date.now() });
        run(
          "UPDATE rounds SET events=? WHERE id=?",
          JSON.stringify(events),
          r.id,
        );
      }
      return {};
    }
    conflict(b.revision === r.revision);
    let done = action === "finish";
    if (coding) {
      check(done || action === "save");
      check(
        frames.get(r.id)?.time > Date.now() - 8000,
        "Restore screen sharing before saving.",
        409,
      );
      work.code =
        typeof b.code === "string" && b.code.length <= 30000 ? b.code : null;
      check(work.code !== null, "Keep your solution below 30,000 characters.");
    } else if (!done) {
      check(action === "answer" && work.lines.length < 100);
      const next = await getTurn(str(b.text, 3500));
      work.lines = next.lines;
      done = next.done;
    }
    return atomic(() => {
      conflict(
        run(
          "UPDATE rounds SET work=?,revision=revision+1 WHERE id=? AND state='Active' AND revision=? AND deadline>?",
          JSON.stringify(work),
          r.id,
          r.revision,
          Date.now(),
        ).changes,
      );
      if (done) {
        submit(r.id);
        frames.delete(r.id);
      }
      return room();
    });
  }
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    try {
      check(
        req.method === "POST" &&
          /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host) &&
          req.headers.origin === "http://" + req.headers.host &&
          req.headers["content-type"] === "application/json",
        "Unsupported origin or method.",
        403,
      );
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        check(size <= 170000, "Request too large.", 413);
        chunks.push(chunk);
      }
      let b;
      try {
        b = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        check(false);
      }
      check(b && typeof b === "object" && !Array.isArray(b));
      const data = await dispatch(
        req.url.slice("/hire/".length),
        b,
        req,
        res,
        controller.signal,
      );
      res.end(JSON.stringify(data));
    } catch (e) {
      if (!e.status) console.error("Hiring request", e.name, e.code);
      res.statusCode = e.status || 500;
      res.end(
        JSON.stringify({
          error: e.status
            ? e.message
            : "Could not save this request. Please try again.",
        }),
      );
    }
  };
}
