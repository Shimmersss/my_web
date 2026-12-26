// Keep the document's own reading order. A larger baseline gap or heading-size
// change starts a new paragraph. The editor lets readers correct multi-column order.
export function pdfTextLines(items) {
  const lines = []
  let line = ''
  let baseline
  let right
  let height = 0
  let hardBreak = false
  function finish() {
    if (line.trim()) lines.push(line.trimEnd())
    line = ''
  }
  for (const item of items) {
    if (typeof item?.str !== 'string') continue
    const str = item.str.replace(/\u0000/g, '')
    const y = item.transform?.[5]
    const x = item.transform?.[4]
    const size = Math.abs(item.height) || Math.abs(item.transform?.[3]) || 0
    if (str.trim()) {
      const gap = Number.isFinite(y) && Number.isFinite(baseline) ? Math.abs(y - baseline) : 0
      const unit = Math.max(height, size)
      if (hardBreak || (unit && gap > unit * 0.7)) {
        finish()
        if (lines.length && unit && (gap > unit * 1.95 || (height && size && Math.min(height, size) < unit * 0.76))) {
          lines.push('')
        }
      } else if (unit && Number.isFinite(right) && x - right > unit * .33 && !/\s$/.test(line) && !/^\s/.test(str)) {
        // Separate distant text runs (page numbers, captions) without breaking
        // contiguous CJK glyphs or assuming left-to-right reading order for RTL.
        line += ' '
      }
      right = item.dir !== 'rtl' && Number.isFinite(item.width) && Number.isFinite(x) ? x + item.width : undefined
      baseline = y
      height = size
      hardBreak = false
    }
    line += str
    hardBreak ||= Boolean(item.hasEOL)
  }
  finish()
  return lines.join('\n').trim()
}
