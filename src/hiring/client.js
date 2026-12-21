import { endpoint } from "../endpoints";
export async function request(action, body = {}, opts = {}) {
  const { method, url, payload } = endpoint(action, body);
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(payload),
    signal: AbortSignal.timeout(38000),
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && action !== "login")
      window.dispatchEvent(new Event("session-ended"));
    throw Error(data.error || "Please try again.");
  }
  if (["login", "register", "logout"].includes(action)) {
    try {
      localStorage.setItem("cadence-session-change", String(Date.now()));
    } catch {}
  }
  return data;
}
export const localTime = (time) =>
  new Date(time).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function status(app) {
  const r = app.rounds.find((r) => r.state !== "Cancelled");
  if (["Hired", "Declined"].includes(app.state)) return app.state;
  if (r)
    return (
      r.kind +
      " · " +
      ({ Pending: "Scoring", Reviewed: "Scored" }[r.state] || r.state)
    );
  return { Pending: "Screening", Reviewed: "Screened" }[app.state] || app.state;
}
export async function resumeText(file) {
  if (file.size > 5000000) throw Error("Choose a file under 5 MB.");
  if (file.name.toLowerCase().endsWith(".txt")) return file.text();
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 15) throw Error("Use a PDF with at most 15 pages.");
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((x) => (x.str || "") + (x.hasEOL ? "\n" : " "))
          .join(""),
      );
    }
    return pages.join("\n").trim();
  } finally {
    await task.destroy();
  }
}
