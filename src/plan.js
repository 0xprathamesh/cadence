export const sections = ["Skills", "Projects", "Technical", "Coding"];
export const levels = ["Entry-level", "Mid-level", "Senior", "Lead"];
export const difficulty = ["Foundation", "Standard", "Stretch"];
export const presets = {
  Balanced: [20, 30, 30, 20],
  Engineering: [10, 20, 30, 40],
  Portfolio: [30, 50, 20, 0],
  Behavioral: [40, 60, 0, 0],
};
export const focusByRole = {
  "Frontend Developer": "React, TypeScript, Accessibility",
  "Backend Developer": "API design, SQL, Reliability",
  "Full Stack Developer": "React, Node.js, Databases",
  "Product Designer": "User research, Prototyping, Design systems",
  "Product Manager": "Discovery, Prioritization, Product metrics",
  "Data Analyst": "SQL, Statistics, Visualization",
  "Software Engineer": "Data structures, Testing, System design",
};
export const defaultPlan = {
  mode: "Adaptive",
  role: "Frontend Developer",
  level: "Mid-level",
  difficulty: "Standard",
  minutes: 20,
  kind: "Balanced",
  weights: presets.Balanced,
  skills: focusByRole["Frontend Developer"],
  jd: "",
  profile: "Aria",
  style: "Conversational",
};
export const skillList = (c) =>
  [
    ...new Set(
      c.skills
        .split(/[,\n]/)
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
export function problem(c) {
  if (!c.role.trim() || c.role.length > 100) return "Enter a job title.";
  if (
    !levels.includes(c.level) ||
    !difficulty.includes(c.difficulty) ||
    ![10, 15, 20, 30, 45].includes(c.minutes)
  )
    return "Choose a level, difficulty and duration.";
  if (c.jd.length > 6000 || c.skills.length > 360)
    return "Keep the description under 6,000 characters and skills under 360.";
  if (c.skills.split(/[,\n]/).filter((v) => v.trim()).length > 12)
    return "Choose up to 12 focus skills.";
  if (!skillList(c).length && !c.jd.trim())
    return "Add a job description or a skill to focus on.";
  if (
    c.weights.length !== 4 ||
    c.weights.some((v) => !Number.isInteger(v) || v < 0 || v > 100) ||
    c.weights.reduce((a, b) => a + b, 0) !== 100
  )
    return "Set the four percentages to a total of 100%.";
}
// Closest integer allocation, with a guaranteed slot for every enabled round.
export function allocation(c) {
  const size = Math.max(4, Math.round(c.minutes / 2.5));
  const ideal = c.weights.map((w) => (w * size) / 100);
  const counts = ideal.map((n) => (n > 0 ? 1 : 0));
  for (let i = counts.reduce((a, b) => a + b, 0); i < size; i++) {
    const gaps = ideal.map((n, j) => (n > 0 ? n - counts[j] : -Infinity));
    counts[gaps.indexOf(Math.max(...gaps))]++;
  }
  return counts;
}
export function agenda(c) {
  const skills = skillList(c);
  let i = 0;
  return allocation(c).flatMap((n, k) =>
    Array.from({ length: n }, (_, index) => ({
      section: sections[k],
      index,
      skill: skills.length ? skills[i++ % skills.length] : c.role,
    })),
  );
}
export function planReducer(c, action) {
  switch (action.type) {
    case "preset":
      return { ...c, kind: action.name, weights: presets[action.name] };
    case "weight":
      return {
        ...c,
        kind: "Custom",
        weights: c.weights.map((v, i) =>
          action.index === i ? action.value : v,
        ),
      };
    case "role": {
      const role = action.value;
      const auto = !c.skills || Object.values(focusByRole).includes(c.skills);
      const skills = auto
        ? Object.hasOwn(focusByRole, role)
          ? focusByRole[role]
          : ""
        : c.skills;
      const portfolio =
        ["Product Manager", "Product Designer"].includes(role) &&
        c.kind === "Balanced";
      return {
        ...c,
        role,
        skills,
        ...(portfolio ? { kind: "Portfolio", weights: presets.Portfolio } : {}),
      };
    }
    case "edit":
      return { ...c, ...action.patch };
    default:
      throw Error("Unknown plan action");
  }
}
export function intent(text) {
  if (
    /^(please )?(repeat|rephrase|clarify|say that again|can you (explain|repeat|rephrase)|could you (explain|repeat|rephrase)|दोबारा|फिर से)/i.test(
      text.trim(),
    )
  )
    return "clarify";
  if (/^(skip|pass|next question|आगे बढ़ें)[.! ]*$/i.test(text.trim()))
    return "skip";
  return "answer";
}
export function target(config, lines) {
  const slots = agenda(config);
  const count = lines.filter(
    (l) => l.who === "You" && !l.clarify && !l.probe && !l.fragment,
  ).length;
  return { slot: slots[count], count, total: slots.length };
}
export const styles = {
  Conversational:
    "Warm and concise. Use a natural transition tied to a specific example.",
  Direct:
    "Neutral and precise. Ask the question immediately. Probe unsupported claims.",
  Coaching:
    "Patient and encouraging. If the candidate struggles, ask a smaller question without revealing the solution.",
};
