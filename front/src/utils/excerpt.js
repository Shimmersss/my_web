const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const marker = /^(?:[•●▪◦‣]|[*+-]\s|[（(]?\d{1,3}(?:[）)、]|\.\s)|#{1,6} |>|第[一二三四五六七八九十\d]+[章节])/u
const heading = /^(?:#{1,6} |第[一二三四五六七八九十\d]+[章节])/u
const closing = /^[,.;:!?，。！？、；：）”」』》】％)\]]/u
const opening = /[（“‘「『【《(\[]$/u

function separator(last, first) {
  if (closing.test(first) || opening.test(last) || /[，。！？、；：“”）】」》]$/u.test(last)) return ''
  if (cjk.test(last) && cjk.test(first)) return ''
  return ' '
}

// Intentional hard breaks (paragraphs, list items) win over word-joining heuristics.
export function cleanExcerpt(text, { join = true, hyphens = false, spaces = true } = {}) {
  const lines = text.replace(/\u2029/g, '\n\n').replace(/\r\n?|\u2028/g, '\n').split('\n')
  const output = []
  let joined = 0
  let repaired = 0
  let paragraph = true
  for (const line of lines) {
    const part = spaces ? line.trim().replace(/[\t \u00a0]+/g, ' ') : line
    if (!part.trim()) {
      if (!paragraph) output.push('\n\n')
      paragraph = true
      continue
    }
    if (!paragraph) {
      const prev = output.at(-1)
      if (!join || marker.test(part.trimStart()) || heading.test(prev.trimStart())) output.push('\n')
      else if (hyphens && /[a-zA-Z]{2}[-\u00ad]$/.test(prev) && /^[a-z]/.test(part)) {
        output[output.length - 1] = prev.slice(0, -1)
        repaired++
        joined++
      } else {
        const space = /\s$/.test(prev) || /^\s/.test(part) ? '' : separator(prev.slice(-2).match(/.$/u)?.[0] || '', part.match(/^./u)[0])
        output.push(space)
        joined++
      }
    }
    output.push(part)
    paragraph = false
  }
  if (paragraph) output.pop()
  return { text: output.join(''), joined, repaired }
}
