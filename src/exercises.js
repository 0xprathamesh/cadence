import { skillList } from "./plan.js";
// Spoken examples double as offline questions. Keep each task small enough
// for a single interview turn and independent of any external code runner.
const react = [
  [
    "In a React cart, you edit the second row and sort by price. The edit moves to another product. What would you inspect first?",
    "React cart में दूसरी row बदलकर price से sort किया। बदलाव दूसरे product पर दिखा। पहले क्या जाँचेंगे?",
  ],
  [
    "In React checkout, changing shipping speed erases the delivery note. How would you trace where the note gets lost?",
    "React checkout में shipping speed बदलते ही delivery note मिट जाता है। आप कैसे पता लगाएँगे कि ऐसा कहाँ हो रहा है?",
  ],
  [
    "A React search box shows results for tea after you’ve typed team. How would you reproduce this reliably?",
    "React search में team लिखने के बाद भी tea के नतीजे आते हैं। आप यह bug दोबारा कैसे दिखाएँगे?",
  ],
  [
    "Every time you reopen a React chat window, one message appears an extra time. Where would you look first?",
    "React chat दोबारा खोलने पर हर बार message की एक और copy दिखती है। पहले कहाँ देखेंगे?",
  ],
];
const typescript = [
  [
    "An API returns price as a string. Your TypeScript cart displays 105 instead of 15 when adding 10 and 5. Where would you fix it?",
    "API से price string में आती है। TypeScript cart में 10 और 5 जोड़ने पर 105 आता है। इसे कहाँ ठीक करेंगे?",
  ],
  [
    "A TypeScript build passes, but a missing avatar crashes the profile page for new users. How would you catch this before release?",
    "TypeScript build पास है लेकिन avatar न मिलने पर profile page टूट जाता है। इसे release से पहले कैसे पकड़ेंगे?",
  ],
];
const accessibility = [
  [
    "After closing a dialog, pressing Tab takes you to the top of the page. What should happen instead?",
    "Dialog बंद करके Tab दबाने पर cursor पेज के शुरू में पहुँचता है। सही व्यवहार क्या होना चाहिए?",
  ],
  [
    "A screen reader stays silent when a payment fails. How would you make the error discoverable?",
    "Payment fail होने पर screen reader कुछ नहीं बोलता। Error का पता कैसे चलेगा?",
  ],
];
const frontend = {
  Projects: [
    [
      "Think of a UI bug you shipped. What clue helped you isolate the cause?",
      "आपके किसी UI bug की असली वजह किस सुराग से पता चली?",
    ],
    [
      "Pick a feature you had to simplify to meet a deadline. Which part did you cut?",
      "Deadline के लिए किसी feature का कौन सा हिस्सा आपको हटाना पड़ा?",
    ],
    [
      "Tell me about a change you shipped to an important screen. How did you check whether it helped users?",
      "किसी ज़रूरी screen में बदलाव के बाद आपने कैसे जाँचा कि users को फ़ायदा हुआ?",
    ],
  ],
  Technical: [
    [
      "Design a searchable list of fifty thousand orders for a low-end phone. What should load on the first screen?",
      "कमज़ोर phone पर पचास हज़ार orders की searchable list बनानी है। पहली screen पर क्या लोड करेंगे?",
    ],
    [
      "A customer clicks Pay twice on a slow connection. How would you design the checkout flow to prevent duplicate orders?",
      "Slow connection पर customer ने दो बार Pay दबाया। Duplicate order रोकने के लिए flow कैसा रखेंगे?",
    ],
    [
      "An editor works offline. Two people change the same title before reconnecting. What should they see when they come back online?",
      "दो लोगों ने offline एक ही title बदला। Online आते ही उन्हें क्या दिखाएँगे?",
    ],
  ],
  Coding: [
    [
      "Implement a folder toggle. Given expanded folder IDs and a clicked ID, return the new list without changing the input. Clicking B in A, B leaves A. Append closed folders.",
      "खुले folders की ID list और clicked ID लेकर नई list लौटाइए। A, B में B दबाने पर A बचे। बंद folder को अंत में जोड़ें। पुरानी list न बदलें।",
    ],
    [
      "Write a function for a menu’s down arrow. Given a zero-based index and item count, return the next index. Index 2 of 3 wraps to 0. Return minus one for an empty menu.",
      "Menu में down arrow के लिए index और item count से अगला index निकालिए। तीन items में 2 के बाद 0 आए। खाली menu के लिए माइनस एक लौटाएँ।",
    ],
    [
      "Implement merging two pages of product IDs in display order, keeping only the first occurrence. Combining A, B with B, C gives A, B, C. Either page may be empty.",
      "दो pages की product IDs क्रम से जोड़ें। हर ID एक बार रखें। A, B और B, C से A, B, C मिले। कोई भी page खाली हो सकता है।",
    ],
  ],
};
export function exercise(c, slot, lang = "en") {
  if (!slot || !/\bfront[ -]?end\b/i.test(c.role)) return;
  let pool = frontend[slot.section];
  if (slot.section === "Skills") {
    if (/^react(?:\.?js)?$/i.test(slot.skill)) pool = react;
    else if (/^(typescript|ts)$/i.test(slot.skill)) pool = typescript;
    else if (/accessibility|a11y|wcag/i.test(slot.skill)) pool = accessibility;
  }
  if (!pool) return;
  const seed = Number.isSafeInteger(c.exerciseSeed)
    ? Math.abs(c.exerciseSeed)
    : 0;
  // Count repeats within a skill separately from repeats of the round.
  const index =
    slot.section === "Skills"
      ? Math.floor(slot.index / Math.max(1, skillList(c).length))
      : slot.index;
  return pool[((seed % pool.length) + index) % pool.length][
    lang === "hi" ? 1 : 0
  ];
}
