import assert from "node:assert/strict";
import WebSocket from "ws";
import { demoAccount } from "./tests/practice-login.mjs";
const origin = process.env.BASE_URL || "http://127.0.0.1:4178";
async function api(path, method = "GET", cookie = "", body) {
  return fetch(origin + "/api/" + path, {
    method,
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
  });
}
async function denied(cookie) {
  await Promise.all(
    ["status", "practice-key", "plan", "voice", "review", "interview"].map(
      async (path) => {
        const res = await api(
          path,
          ["status", "practice-key"].includes(path) ? "GET" : "POST",
          cookie,
        );
        assert.equal(res.status, 401, path);
      },
    ),
  );
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(
      origin.replace("http:", "ws:") + "/api/listen?lang=en",
      { origin, headers: { cookie }, handshakeTimeout: 3000 },
    );
    ws.on("open", () => {
      ws.close();
      reject(Error("Unauthenticated speech accepted"));
    });
    ws.on("error", (e) => (e.message.includes("403") ? resolve() : reject(e)));
  });
}
await denied("");
const keys = [];
for (const index of [7, 0, 7]) {
  const login = await api(
    "v1/sessions",
    "POST",
    "",
    demoAccount(origin, index),
  );
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  try {
    const status = await api("status", "GET", cookie);
    assert(status.ok);
    const res = await api("practice-key", "GET", cookie);
    assert(res.ok);
    keys.push((await res.json()).key);
  } finally {
    assert((await api("v1/sessions/current", "DELETE", cookie, {})).ok);
  }
  await denied(cookie);
}
assert(keys[0] && keys[1] && keys[0] !== keys[1]);
assert(keys[2] === keys[0]);
console.log(
  "Guest and signed-out HTTP and speech denied. Candidate and organization keys are stable and distinct.",
);
