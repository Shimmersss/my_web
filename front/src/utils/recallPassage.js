// DOM textarea indices are UTF-16 offsets. Transfer the enclosing paragraph
// and the exact live selection, never a match found by searching for the word.
export function passageSeed(text, start, end) {
  const selected = text.slice(start, end)
  const answer = selected.trim()
  if (!answer) return { passage: text }
  if (/\n[^\S\n]*\n/.test(answer)) return { passage: answer }
  const from = start + selected.length - selected.trimStart().length
  const before = text.slice(0, from).split(/\n[^\S\n]*\n/).at(-1)
  const after = text.slice(from + answer.length).split(/\n[^\S\n]*\n/, 1)[0]
  if (!(before + after).trim()) return { passage: answer }
  return { passage: before + answer + after, range: [before.length, before.length + answer.length] }
}
