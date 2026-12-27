// Local text-only subset of SRT and WebVTT. Cue styles, regions, positions,
// inline markup and all other instructions from the file are deliberately inert.
export const MAX_SUBTITLE_BYTES = 2 * 1024 * 1024
const MAX_CUES = 20000

export function decodeSubtitles(bytes, choice = 'auto') {
  if (!bytes?.byteLength || bytes.byteLength > MAX_SUBTITLE_BYTES) throw new Error('请使用非空且不超过 2 MB 的字幕文件。')
  const start = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 3))
  let encoding = choice
  if (encoding === 'auto') {
    if (start[0] === 0xff && start[1] === 0xfe) encoding = 'utf-16le'
    else if (start[0] === 0xfe && start[1] === 0xff) encoding = 'utf-16be'
    else encoding = 'utf-8'
  }
  const decode = label => new TextDecoder(label, { fatal: true }).decode(bytes)
  let text
  try { text = decode(encoding) }
  catch {
    if (choice !== 'auto' || encoding !== 'utf-8') throw new Error('无法解码，请更换字幕编码。')
    try { encoding = 'gb18030'; text = decode(encoding) }
    catch { throw new Error('无法识别编码，请选择原文件的编码。') }
  }
  if (text.includes('\0')) throw new Error('字幕含有二进制字符，请检查文件或编码。')
  return { text, encoding }
}

function timestamp(value, vtt) {
  const m = vtt
    ? /^(?:(\d{2,4}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(value)
    : /^(\d{1,4}):([0-5]\d):([0-5]\d)[,.](\d{1,3})$/.exec(value)
  return m ? ((Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4].padEnd(3,'0')) : NaN
}

const entities = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0', lrm: '\u200e', rlm: '\u200f' }
function plainText(value) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:b|i|u|v|c|lang|ruby|rt|font)(?:[.\s][^<>]{0,256})?>/gi, '')
    .replace(/<(?:(?:\d{2,4}):)?\d{2}:\d{2}\.\d{3}>/g, '')
    .replace(/\{\\an[1-9]\}/gi, '')
    .replace(/&(lt|gt|amp|quot|apos|nbsp|lrm|rlm);/g, (_, name) => entities[name])
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()
}

export function parseSubtitles(text, filename) {
  const vtt = /\.vtt$/i.test(filename)
  if (!vtt && !/\.srt$/i.test(filename)) throw new Error('只支持 .vtt 或 .srt 字幕。')
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  const blocks = normalized.split(/\n[ \t]*\n+/)
  if (vtt && (!/^WEBVTT(?:[ \t]|$)/.test(blocks[0].split('\n')[0]) || blocks.shift().includes('-->'))) {
    throw new Error('VTT 文件需要 WEBVTT 标头和空行。')
  }
  const cues = []
  let skipped = 0
  for (const block of blocks) {
    if (!block.trim() || (vtt && /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/m.test(block.split('\n')[0]))) continue
    const lines = block.split('\n')
    const at = lines[0].includes('-->') ? 0 : 1
    const timing = /^\s*(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/.exec(lines[at] || '')
    const start = timing ? timestamp(timing[1], vtt) : NaN
    const end = timing ? timestamp(timing[2], vtt) : NaN
    const body = lines.slice(at + 1).join('\n')
    if (!(start >= 0 && end > start) || !body || body.length > 3000 || body.includes('-->')) { skipped++; continue }
    const content = plainText(body)
    if (!content) { skipped++; continue }
    cues.push({ start, end, text: content })
    if (cues.length > MAX_CUES) throw new Error('单个文件最多 20,000 条字幕。')
  }
  if (!cues.length) throw new Error('没有可用的字幕。请检查时间轴、文件类型和编码。')
  return { cues: cues.sort((a,b) => a.start - b.start), skipped }
}

function stamp(ms) {
  const pad = (n, digits = 2) => String(n).padStart(digits, '0')
  return pad(Math.floor(ms / 3600000)) + ':' + pad(Math.floor(ms / 60000) % 60) + ':' +
    pad(Math.floor(ms / 1000) % 60) + '.' + pad(ms % 1000, 3)
}

// Re-encode only validated numbers and escaped text. Unknown or malformed
// tags stay literal and cannot turn into markup, even after entity decoding.
export function composeVtt(cues, offsetMs) {
  if (!Number.isInteger(offsetMs) || Math.abs(offsetMs) > 600000) throw new Error('时间偏移必须在前后 600 秒内。')
  const lines = ['WEBVTT', '']
  for (const cue of cues) {
    if (cue.end + offsetMs <= 0) continue
    const line = cue.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g,'&gt;').replace(/\n\s*\n/g,'\n')
    lines.push(stamp(Math.max(0, cue.start + offsetMs)) + ' --> ' + stamp(cue.end + offsetMs), line, '')
  }
  return lines.join('\n') + '\n'
}
