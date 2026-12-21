export const endpoints = {
  evidence: ["POST", "applications/:id/evidence"],
  pipeline: ["GET", "applications"],
  state: ["GET", "workspace"],
  login: ["POST", "sessions"],
  logout: ["DELETE", "sessions/current"],
  register: ["POST", "accounts"],
  rotate: ["PUT", "accounts/password"],
  profile: ["PUT", "profile"],
  usage: ["GET", "usage"],
  models: ["PUT", "teams/:id/models"],
  draft: ["POST", "jobs/draft"],
  publish: ["POST", "jobs"],
  toggle: ["PATCH", "jobs/:id"],
  apply: ["POST", "jobs/:id/applications"],
  schedule: ["POST", "applications/:id/rounds"],
  retry: ["POST", "applications/:id/retry"],
  decision: ["PUT", "applications/:id/decision"],
  cancel: ["DELETE", "rounds/:id"],
  start: ["POST", "rounds/:id/start"],
  answer: ["POST", "rounds/:id/answers"],
  save: ["PUT", "rounds/:id/code"],
  finish: ["POST", "rounds/:id/finish"],
  event: ["POST", "rounds/:id/events"],
  frame: ["PUT", "rounds/:id/display"],
  monitor: ["GET", "rounds/:id/display"],
  speech: ["POST", "rounds/:id/speech"],
  events: ["GET", "events"],
};
export function endpoint(action, body = {}) {
  const [method, path] = endpoints[action];
  const payload = { ...body };
  let url = "/api/v1/" + path.replace(":id", body.id);
  if (path.includes(":id")) delete payload.id;
  if (method === "GET") {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(payload))
      if (v != null) params.set(k, v);
    if (params.size) url += "?" + params;
  }
  return { method, url, payload };
}
