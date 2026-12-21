const paths = {
  home: "",
  jobs: "jobs",
  job: "jobs",
  app: "hiring/applications",
  dashboard: "hiring/pipeline",
  create: "hiring/jobs/new",
  calendar: "interviews",
  room: "interviews",
  applied: "applications",
  profile: "profile",
  register: "register",
  employer: "employer",
  login: "login",
  practice: "practice",
  admin: "admin",
  usage: "hiring/usage",
};
export function pathFor(key) {
  const [name, id] = key.replace(/^#/, "").split("/");
  return "/" + (paths[name] ?? name) + (id && id !== "0" ? "/" + id : "");
}
export function routeOf(path) {
  const p = path.replace(/^\/|\/$/g, "");
  if (!p) return "home";
  if (p === "jobs") return "jobs";
  if (p === "interviews") return "calendar";
  if (/^jobs\/\d+$/.test(p)) return "job/" + p.split("/")[1];
  if (/^interviews\/\d+$/.test(p)) return "room/" + p.split("/")[1];
  for (const [key, value] of Object.entries(paths)) {
    if (p === value && !["app", "room", "job"].includes(key)) return key;
    if (
      ["app", "dashboard", "register", "login", "profile", "practice"].includes(
        key,
      ) &&
      p.startsWith(value + "/") &&
      /^\d+$/.test(p.slice(value.length + 1))
    )
      return key + p.slice(value.length);
  }
  return "missing";
}
export function navigate(key, replace = false) {
  const url = pathFor(key);

  history[replace ? "replaceState" : "pushState"](null, "", url);
  dispatchEvent(new Event("popstate"));
}
