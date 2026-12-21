export const profiles = [
  {
    name: "Aria",
    gender: "Female",
    locale: "English",
    lang: "en",
    source: "Sarvam",
    id: "simran",
  },
  {
    name: "Evan",
    gender: "Male",
    locale: "English",
    lang: "en",
    source: "Sarvam",
    id: "rohan",
  },
  {
    name: "Tara",
    gender: "Female",
    locale: "Indian English",
    lang: "en",
    source: "Sarvam",
    id: "ritu",
  },
  {
    name: "Rishi",
    gender: "Male",
    locale: "Indian English",
    lang: "en",
    source: "Sarvam",
    id: "aditya",
  },
  {
    name: "Asha",
    gender: "Female",
    locale: "Hindi",
    lang: "hi",
    source: "Sarvam",
    id: "priya",
  },
  {
    name: "Kabir",
    gender: "Male",
    locale: "Hindi",
    lang: "hi",
    source: "Sarvam",
    id: "shubh",
  },
];
export const profileFor = (name) =>
  profiles.find((p) => p.name === name) || profiles[0];
export function sample(p) {
  return p.lang === "hi"
    ? "नमस्ते, मेरा नाम " + p.name + " है। क्या हम इंटरव्यू शुरू करें?"
    : "Hi, I'm " +
        p.name +
        ". Let's start with a project you enjoyed working on.";
}
const prompts = {
  en: [
    [
      "Take your time. Would it help if I rephrased that?",
      "Would you like another moment to think?",
      "Should I explain what I’m asking in a different way?",
    ],
    [
      "Would a more specific follow-up help?",
      "Would you like to break the question into smaller parts?",
    ],
    ["Are you still there? I’ll wait until you’re ready."],
  ],
  hi: [
    [
      "आराम से सोचिए। क्या मैं सवाल फिर से समझाऊँ?",
      "क्या आपको सोचने के लिए थोड़ा और समय चाहिए?",
    ],
    ["क्या हम इस सवाल को छोटे हिस्सों में बाँटकर देखें?"],
    ["क्या आप अभी भी जुड़े हैं? जब आप तैयार हों, तब जवाब दीजिए।"],
  ],
};
// Count only uninterrupted time when it is the candidate's turn.
export function checkIns(lang, now = () => performance.now()) {
  let since = null,
    step = 0,
    round = -1;
  return {
    question() {
      since = null;
      step = 0;
      round++;
    },
    tick(blocked) {
      if (blocked) {
        since = null;
        return;
      }
      if (step >= 3) return;
      since ??= now();
      if (now() - since < [14000, 22000, 32000][step]) return;
      const choices = prompts[lang][step++];
      since = null;
      return choices[Math.max(0, round) % choices.length];
    },
  };
}

export function isCheckIn(profile, text) {
  return prompts[profileFor(profile).lang].some((group) =>
    group.includes(text),
  );
}
