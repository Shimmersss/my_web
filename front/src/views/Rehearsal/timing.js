export const maxPages = 160
export const maxNotes = 24000
export const maxTotal = 120000
export const maxDuration = 2 * 60 * 60
export const audioLimit = 600
export const demo = {
  title: '用三分钟，讲一场潮汐',
  minutes: 3,
  sections: [
    { title: '一张照片里的疑问', notes: '早上来时，岸边有一块像猫的礁石。\n傍晚回来，它怎么不见了？\n\n给听众一点时间，猜一猜。' },
    { title: '把两次观察放在一起', notes: '把相机放回同一个位置，镜头对准灯塔。\n比较早晚的水线，找到不随海水移动的参照物。\n\n说到这里，停一下，指给大家看。' },
    { title: '明天还来吗？', notes: '同一处海岸，隔几个小时就是另一幅风景。\n如果明天同一时间回来，水线会一样高吗？\n\n把这个问题留给观众。' }
  ]
}

// Prefixing each cue line keeps blank lines and even literal headers
// unambiguous in an editable UTF-8 text file. A PDF itself is never embedded.
const signature = '闪闪小站 · 排练讲稿 v1'
export const maxScriptBytes = 1024 * 1024

function checkPlan(sections) {
  if (!sections.length || sections.length > maxPages) throw new Error('讲稿需要 1 至 160 段。')
  let total = 0
  let seconds = 0
  for (const { title, notes, target } of sections) {
    if (title.length > 120 || /[\r\n\0]/.test(title) || notes.includes('\0') || notes.length > maxNotes) {
      throw new Error('标题限一行 120 字符，每段提词最多 24,000 字符。')
    }
    total += notes.length
    if (total > maxTotal) throw new Error('提词合计最多 12 万字符。')
    seconds += target
    if (!Number.isInteger(target) || target < 1 || seconds > maxDuration) {
      throw new Error('请核对每段计划，至少 1 整秒，合计不超过 120 分钟。')
    }
  }
  return seconds
}

export function exportScript(sections) {
  checkPlan(sections)
  const parts = sections.map(({ title, notes, target }, i) =>
    '第 ' + (i + 1) + ' 段 · ' + target + ' 秒 · ' + title + '\n| ' + notes.replaceAll('\n', '\n| '))
  return [signature, ...parts].join('\n\n') + '\n'
}

function readScript(text) {
  const invalid = () => new Error('讲稿格式有误，请选择本站导出的完整讲稿。')
  if (text.length > maxScriptBytes || new TextEncoder().encode(text).length > maxScriptBytes) throw invalid()
  const [header, ...parts] = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n\n')
  if (header !== signature || parts.length > maxPages) throw invalid()
  const sections = parts.map((paragraph, i) => {
    const [first, ...lines] = paragraph.split('\n')
    const match = /^第 (\d+) 段 · (\d+) 秒 · ([\s\S]*)$/.exec(first)
    if (!match || Number(match[1]) !== i + 1 || !lines.length || lines.some(line => !line.startsWith('| '))) throw invalid()
    return { title: match[3], notes: lines.map(line => line.slice(2)).join('\n'), target: Number(match[2]) }
  })
  const seconds = checkPlan(sections)
  return { title: '我的讲稿', sections, minutes: Math.max(.1, Math.ceil(seconds / 6) / 10) }
}

export function parseScript(text) {
  text = text?.replace(/^\uFEFF/, '')
  if (text?.startsWith('闪闪小站 · 排练讲稿 v')) return readScript(text)
  if (!text?.trim() || text.length > maxTotal || text.includes('\0')) throw new Error('请写入 1 至 12 万字符的讲稿。')
  const paragraphs = text.trim().split(/\r?\n[^\S\n]*\n(?:[^\S\n]*\n)*/)
  if (paragraphs.length > maxPages) throw new Error('讲稿最多分成 160 段，可以减少空行。')
  const sections = paragraphs.map((paragraph, i) => {
    const lines = paragraph.trim().split(/\r?\n/)
    const heading = lines[0].trim()
    const short = heading.length <= 120
    const notes = (short ? lines.slice(1).join('\n') : paragraph).trim()
    if (notes.length > maxNotes) throw new Error('第 ' + (i + 1) + ' 段超过 24,000 字符，请用空行拆分。')
    return { title: short ? heading : '第 ' + (i + 1) + ' 段', notes }
  })
  return { title: '我的讲稿', sections }
}

export function distribute(minutes, count) {
  const seconds = Math.round(Number(minutes) * 60)
  if (!Number.isInteger(count) || count < 1 || count > maxPages ||
      !Number.isInteger(seconds) || seconds < count || seconds > maxDuration) {
    throw new Error('计划总时长最多 120 分钟，每段至少 1 秒。')
  }
  return Array.from({ length: count }, (_, i) => Math.floor(seconds / count) + (i < seconds % count ? 1 : 0))
}

export function clock(seconds, round = Math.floor) {
  const total = Math.max(0, round(seconds))
  const pad = n => String(n).padStart(2, '0')
  const h = Math.floor(total / 3600)
  return (h ? pad(h) + ':' : '') + pad(Math.floor(total / 60) % 60) + ':' + pad(total % 60)
}

// Every interval is measured against the same monotonic source. The list keeps
// repeat visits in playback order. Paused time is never a visit.
export function startRun(indices, now) {
  return {
    indices, index: indices[0], activeSince: now, visits: [], time: 0,
    totals: Array(indices.at(-1) + 1).fill(0)
  }
}

export function elapsed(run, now) {
  const live = run.activeSince === null ? 0 : Math.max(0, now - run.activeSince) / 1000
  return { total: run.time + live, page: run.totals[run.index] + live }
}

export function transition(run, now, index, paused) {
  if (!run.indices.includes(index)) throw new RangeError('该段不在本次排练中。')
  const { total, page } = elapsed(run, now)
  const totals = run.totals.slice()
  totals[run.index] = page
  const visit = { index: run.index, start: run.time, end: total }
  const visits = run.visits.slice()
  if (visit.end > visit.start) {
    const last = visits.at(-1)
    if (last?.index === visit.index) visits[visits.length - 1] = { ...last, end: total }
    else visits.push(visit)
  }
  return { ...run, visits, totals, time: total, index, activeSince: paused ? null : now }
}

export function summary(run, sections) {
  const rows = run.indices.map(index => ({
    index, label: sections[index].title || '第 ' + (index + 1) + ' 段',
    target: sections[index].target, actual: run.totals[index]
  }))
  const planned = rows.reduce((sum, row) => sum + row.target, 0)
  return { rows, planned, time: run.time, visits: run.visits, single: run.indices.length === 1 && sections.length > 1 }
}

export function relative(seconds) {
  const delta = Math.round(seconds)
  if (!delta) return '正好'
  return (delta < 0 ? '少用 ' : '超出 ') + clock(Math.abs(delta))
}

export function reportText(result) {
  return [
    result.single ? '单段排练记录' : '整场排练记录',
    '计划 ' + clock(result.planned) + '，实际 ' + clock(result.time, Math.round) + '，' + relative(result.time - result.planned),
    '',
    ...result.rows.map(row => (row.index + 1) + '. ' + row.label + '\n   计划 ' + clock(row.target) +
      '    实际 ' + (row.actual ? clock(row.actual, Math.round) : '未讲')),
    '', '实际时间不含暂停，回讲计入对应段落。'
  ].join('\n')
}
