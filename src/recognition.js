// Speech recognition often emits small acknowledgments and mic checks
// as complete utterances. Keep them out of the scored conversation.
export function recognitionAction(text, checking = false) {
  const phrase = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}']+/gu, " ")
    .trim();
  if (!phrase) return "ignore";
  if (checking && /^(yes|yes please|please|sure|हाँ)$/.test(phrase))
    return "answer";
  if (
    /^(?:(?:hello|hi|hey|okay|ok|yeah|yep|right|hmm+|um+|uh+|ah+|sure|नमस्ते|हेलो|अच्छा|ठीक है)\s*)+$/u.test(
      phrase,
    ) ||
    /^(?:hello |hi |hey )?(?:can you hear me|are you there|testing|mic check|one two three|hello there|not at all)$/.test(
      phrase,
    )
  )
    return "ignore";
  return "answer";
}
