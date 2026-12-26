// PDF.js text runs do not contain the paragraph breaks inserted by our text view.
// Ignore layout whitespace when locating a quote. Never guess between two matches.
// Offsets in a DOM Range are UTF-16 code units, including for non-BMP ideographs.
export function passageBounds(runs, passage) {
  const compact = value => value.replace(/[\s\u0000]+/gu, '')
  const wanted = compact(passage)
  if (!wanted) return null
  const page = runs.map(compact).join('')
  const start = page.indexOf(wanted)
  if (start < 0 || page.indexOf(wanted, start + 1) !== -1) return null
  let index = 0, from
  for (let run = 0; run < runs.length; run++) {
    const text = runs[run]
    for (let offset = 0; offset < text.length; offset++) {
      if (/[\s\u0000]/u.test(text[offset])) continue
      if (index === start) from = { run, offset }
      if (++index === start + wanted.length) return { from, to: { run, offset: offset + 1 } }
    }
  }
  return null
}
