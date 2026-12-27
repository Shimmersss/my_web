/**
 * Compare a server readback with the interrupted operation. Never infer a successful
 * shuffle from an earlier reading, or exchange the user's two choices.
 */
export function drawRecovery({ drawId, picks, question, topicId, spreadId, optionA, optionB }, saved) {
  if (!drawId) {
    const matches = saved?.drawId && saved.state === "shuffled" && saved.question === question &&
      saved.spreadId === spreadId && saved.topicId === topicId &&
      (saved.options?.optionA || "") === optionA && (saved.options?.optionB || "") === optionB;
    return matches ? "resume" : "missing";
  }
  if (!saved?.drawId) return "expired";
  if (drawId !== saved.drawId) return "replaced";
  if (saved.state === "shuffled") return "confirm";
  // A second tab may have committed another selection on this exact deck.
  if (saved.picks?.length !== picks.length || picks.some((slot, i) => saved.picks[i] !== slot)) return "conflict";
  return "resume";
}
