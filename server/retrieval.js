// In-memory retrieval over one authorized submission. Nothing is indexed across users.
const stop = new Set(
  "a an and are as at be by can did do does for from has have how i in is it of on or show tell the their this to what when where which with you your evidence experience shows their they which about please were".split(
    " ",
  ),
);
const aliases = new Map([
  ["built", "build"],
  ["building", "build"],
  ["implemented", "build"],
  ["developed", "build"],
  ["ownership", "owned"],
  ["led", "owned"],
  ["designed", "design"],
  ["deployment", "deploy"],
  ["deployments", "deploy"],
  ["deployed", "deploy"],
  ["metrics", "metric"],
  ["measured", "metric"],
  ["measurement", "metric"],
  ["js", "javascript"],
  ["ts", "typescript"],
  ["postgres", "postgresql"],
  ["k8s", "kubernetes"],
  ["a11y", "accessibility"],
  ["accessible", "accessibility"],
  ["testing", "test"],
  ["tests", "test"],
  ["reactjs", "react"],
  ["react.js", "react"],
  ["nodejs", "node.js"],
  ["latency", "performance"],
  ["debugging", "debug"],
  ["debugged", "debug"],
  ["optimisation", "optimization"],
]);
function terms(text) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+(?:\.[\p{L}\p{N}]+)*(?:\+\+|#)?/gu) || []
  )
    .filter((t) => !stop.has(t))
    .map((t) => aliases.get(t) || t);
}
export function passages(work, prefix = "") {
  const docs = [];
  function add(source, raw, context = "") {
    let text = (raw || "").trim();
    while (text) {
      let end = text.length;
      if (end > 620) {
        const part = text.slice(0, 620);
        end = Math.max(part.lastIndexOf("\n"), part.lastIndexOf(". ") + 1);
        if (end < 260) end = Math.max(400, part.lastIndexOf(" "));
      }
      const slice = text.slice(0, end).trim();
      if (slice)
        docs.push({
          id: prefix + "S" + (docs.length + 1),
          source: prefix + source,
          text: slice,
          ...(context && { context: context.slice(0, 350) }),
        });
      text = text.slice(end).trimStart();
    }
  }
  add("Résumé", work.resume);
  add("Listed skills", work.skills);
  work.answers?.forEach(([q, a], i) => add("Answer " + (i + 1), a, q));
  let question = "";
  work.lines?.forEach((l, i) => {
    if (l.who !== "You") question = l.text;
    else if (!l.skipped && !l.clarify) add("Turn " + (i + 1), l.text, question);
  });
  add("Code", work.code);
  return docs;
}

// BM25 with query term deduplication. Question context is never eligible for citation.
export function indexPassages(docs) {
  const freq = new Map();
  let size = 0;
  const index = docs.map((doc) => {
    const tokens = terms(doc.text),
      counts = new Map();
    for (const word of tokens) counts.set(word, (counts.get(word) || 0) + 1);
    for (const w of counts.keys()) freq.set(w, (freq.get(w) || 0) + 1);
    size += tokens.length;
    return { doc, counts, len: tokens.length };
  });
  const avg = size / docs.length || 1;
  return (query, limit = 6) => {
    const words = new Set(terms(query));
    const hits = [];
    for (const { doc, counts, len } of index) {
      let score = 0;
      for (const w of words) {
        const n = counts.get(w);
        if (n)
          score +=
            (Math.log(
              1 + (docs.length - freq.get(w) + 0.5) / (freq.get(w) + 0.5),
            ) *
              n *
              2.2) /
            (n + 1.2 * (0.25 + (0.75 * len) / avg));
      }
      if (score > 0) hits.push({ doc, score });
    }
    return hits
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((h) => h.doc);
  };
}
export function shortlist(docs, queries, limit = 24) {
  if (docs.length <= limit) return docs;
  const search = indexPassages(docs);
  const ranked = queries.map((q) => search(q, limit));
  const chosen = new Set();
  // Reserve space for each question as well as the start and end of a submission.
  const heads = new Map();
  for (const d of docs) if (!heads.has(d.source)) heads.set(d.source, d);
  const take = (d) => {
    if (d && chosen.size < limit) chosen.add(d);
  };
  take(docs[0]);
  take(docs.at(-1));
  for (const d of heads.values()) if (d.source.startsWith("Answer ")) take(d);
  for (let i = 0; i < limit; i++)
    for (const ranking of ranked) take(ranking[i]);
  for (let i = 1; i < limit; i++)
    take(docs[Math.floor((i * docs.length) / limit)]);
  for (const d of docs) take(d);
  return docs.filter((d) => chosen.has(d));
}
export function citation(docs, id, quote) {
  const doc = docs.find((d) => d.id === id);
  if (
    !doc ||
    typeof quote !== "string" ||
    quote.trim().length < Math.min(8, doc.text.length) ||
    quote.length > 320 ||
    !doc.text.includes(quote.trim())
  )
    throw Error("Invalid source citation");
  return { source: doc.source, quote: quote.trim() };
}
