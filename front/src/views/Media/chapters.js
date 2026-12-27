// Read the user's description without rewriting it. Only an explicit timestamp
// followed by a title makes a chapter. Keep unrecognized and duplicate lines in the text.
export function chapterSheet(raw, duration) {
  const end = Number.isFinite(duration) && duration > 0 ? duration : null
  const byStart = new Map()
  const rest = []
  let excluded = 0
  for (const line of String(raw ?? '').split(/\r\n?|\n/)) {
    const text = line.trim()
    // Normalize only the timestamp, never the displayed title.
    const match = /^([0-9０-９:：]{4,10})\s+(.+)$/u.exec(text)
    const parts = match && /^(?:(\d{1,3}):([0-5]\d)|(\d{1,3})):([0-5]\d)$/.exec(match[1].normalize('NFKC'))
    if (!parts) {
      rest.push(line)
      continue
    }
    const start = 3600 * Number(parts[1] || 0) + 60 * Number(parts[2] || parts[3]) + Number(parts[4])
    if (byStart.has(start) || (end != null && start >= end)) {
      excluded++
      rest.push(line)
      continue
    }
    byStart.set(start, { start, title: match[2] })
  }
  const list = [...byStart.values()].sort((a,b) => a.start - b.start)
  const chapters = list.map((c, i) => ({ ...c, end:list[i+1]?.start ?? end }))
  return { chapters, excluded, text:rest.join('\n').trim() }
}

export function chapterAt(chapters, position) {
  if (!Number.isFinite(position)) return null
  return chapters.findLast(c => c.start <= position) ?? null
}

export function validLoop(start, end, duration) {
  return Number.isFinite(start) && Number.isFinite(end) && Number.isFinite(duration) &&
    start >= 0 && end <= duration && end - start >= 1
}
