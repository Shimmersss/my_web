import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { adminGroups, adminSection, filterSections } from '../src/views/Admin/sections.js'
import { createPptMonitor } from '../src/views/PptGenerate/taskMonitor.js'
import { passageBounds } from '../src/views/Excerpt/passage.js'
import { makeClips } from '../src/views/PptGenerate/sourceClips.js'
import { submissionKey } from '../src/views/PptGenerate/submission.js'
import { editInk, inkHistory, inks, maxStrokes, sampleInk } from '../src/views/Focus/lightInk.js'
import { createWindowTrail } from '../src/views/Focus/windowTrail.js'
import { pdfTextLines } from '../src/utils/pdfText.js'
import { requestChannel } from '../src/utils/requestChannel.js'
import { cleanExcerpt } from '../src/utils/excerpt.js'
import { clockLabel, createClock, dayKey, readClock, remainingMs, settle, toggleClock } from '../src/utils/focusClock.js'
import { dayHeading, nextStationDay, stationDay } from '../src/utils/stationDay.js'
import { ticketLabel } from '../src/components/common/ticketPrint.js'
import { taskRows } from '../src/utils/taskList.js'
import { tools } from '../src/utils/navigation.js'
import { contrastRatio, filterTemplates, specimenInk } from '../src/views/PptGenerate/styleLibrary.js'

test('the station, daily card and leaderboard roll over at Beijing midnight', () => {
  const midnight = Date.parse('2027-01-01T00:00:00+08:00')
  assert.equal(stationDay(midnight - 1), '2026-12-31')
  assert.equal(stationDay(midnight), '2027-01-01')
  assert.equal(nextStationDay(midnight - 1), midnight)
  assert.equal(nextStationDay(midnight), midnight + 86400000)
  assert.equal(dayHeading(stationDay(midnight)), '1月1日  星期五')
})

test('souvenir prints only day and public card labels from a matching snapshot', () => {
  const day = '2026-12-27'
  const card = { name: '星星', themeName: '海岸', date: day, username: 'private', balance: 99, id: 1 }
  assert.deepEqual(ticketLabel(day, card), { day, stamped: true, title: '星星', edition: '海岸' })
  assert.equal(ticketLabel(day, null).stamped, false)
  assert.equal(ticketLabel(day, { ...card, date: '2026-12-26' }).stamped, false)
  assert.deepEqual(ticketLabel(day, { date: day, name: '太阳' }), { day, stamped: true, title: '太阳', edition: '海岸线' })
})

test('locate exact, unique passages across PDF runs using native text offsets', () => {
  assert.deepEqual(passageBounds(['海', ' 岸\n🌊', '', '列 车', ' 到站'], ' 岸🌊\n列车'), {
    from: { run: 1, offset: 1 }, to: { run: 3, offset: 3 }
  })
  assert.deepEqual(passageBounds(['𠀀𠀁', ' \t海湾'], '𠀁海'), {
    from: { run: 0, offset: 2 }, to: { run: 1, offset: 3 }
  })
  assert.equal(passageBounds(['A B', ' A\nB'], 'AB'), null)
  assert.equal(passageBounds(['aaaa'], 'aaa'), null)
  assert.equal(passageBounds(['longer'], 'gone'), null)
  assert.equal(passageBounds(['short'], '   '), null)
})

test('selected PDF sections yield a text file with just the chosen words and page labels', async () => {
  const pdf = new File(['private original'], 'private name.pdf', { type: 'application/pdf' })
  const selection = [{ text: 'first 🔎', page: 4, id: 87 }, { text: '读一段。', page: 2, id: 243 }]
  const clips = makeClips(pdf, selection)
  assert.equal(clips.file.name, 'PDF 摘录.txt')
  assert.equal(clips.file.type, 'text/plain;charset=utf-8')
  assert.equal(await clips.file.text(), '【原文第 4 页】\nfirst 🔎\n\n【原文第 2 页】\n读一段。')
  assert.deepEqual(clips.pieces[0], { page: 4, text: 'first 🔎' })
  assert.throws(() => makeClips(pdf, []))
  assert.throws(() => makeClips(pdf, [{ page: 0, text: 'invalid' }]))
  assert.throws(() => makeClips(pdf, [{ page: 2, text: '  ' }]))
  const keys = submissionKey()
  const first = keys.for({ sourceFile: clips.file })
  const again = makeClips(pdf, selection.map(item => ({ ...item, id: item.id + 2 })), clips)
  assert.equal(keys.for({ sourceFile: again.file }), first)
  const sorted = makeClips(pdf, selection.reverse(), clips)
  assert.notEqual(keys.for({ sourceFile: sorted.file }), first)
  assert.equal(sorted.pieces[0].page, 2)
  assert.equal(clips.pieces[0].page, 4)
})

test('a postcard sketch remains reversible across a clear, branch and reopen without changing the saved lines', () => {
  const stroke = { color: inks[1].color, points: [{ x: 28, y: 5 }] }
  const star = { color: inks[2].color, points: [{ x: 8, y: 15 }] }
  const saved = Object.freeze([stroke, star])
  const reopened = inkHistory(saved)
  const cleared = editInk(reopened, 'clear')
  assert.deepEqual(cleared.lines, [])
  assert.equal(editInk(cleared, 'clear'), undefined)
  const restored = editInk(cleared, 'undo')
  assert.deepEqual(restored.lines, saved)
  assert.deepEqual(editInk(restored, 'redo').lines, [])
  const previous = editInk(restored, 'undo')
  assert.deepEqual(previous.lines, [stroke])
  const branch = editInk(previous, 'draw', stroke)
  assert.deepEqual(branch.lines, [stroke, stroke])
  assert.equal(editInk(branch, 'redo'), undefined)
  assert.deepEqual(saved, [stroke, star])
  assert.deepEqual(reopened.lines, saved)
})

test('ink buffers have a hard limit, ignore jitter and retain the endpoints of long strokes', () => {
  const stroke = { color: inks[0].color, points: [] }
  let history = inkHistory()
  assert.equal(editInk(history, 'undo'), undefined)
  assert.equal(editInk(history, 'draw', stroke), undefined)
  sampleInk(stroke, 0, 7)
  sampleInk(stroke, 2, 6)
  assert.equal(stroke.points.length, 1)
  for (let i = 1; i < 6000; i++) {
    sampleInk(stroke, i * 4, 7)
    assert.ok(stroke.points.length <= 768)
  }
  assert.deepEqual(stroke.points[0], { x: 0, y: 7 })
  assert.deepEqual(stroke.points.at(-1), { x: 5999 * 4, y: 7 })
  for (let i = 0; i < maxStrokes; i++) history = editInk(history, 'draw', stroke)
  assert.equal(history.lines.length, maxStrokes)
  assert.equal(editInk(history, 'draw', stroke), undefined)
  for (let i = 0; i < 100; i++) history = editInk(editInk(history, 'clear'), 'draw', stroke)
  assert.equal(history.undo.length, 64)
})

test('every root settings fragment has exactly one panel, including the extracted account ledger', async () => {
  const fragments = adminGroups.flatMap(group => group.items.map(([id]) => id))
  assert.equal(new Set(fragments).size, fragments.length)
  assert.equal(fragments.length, 16)
  const files = await Promise.all(['index.vue', 'AccountLedger.vue'].map(name =>
    readFile(new URL('../src/views/Admin/' + name, import.meta.url), 'utf8')
  ))
  const panels = files.flatMap(file => Array.from(file.matchAll(/<section [^>]*id="([\w-]+-panel)"/g), m => m[1]))
  assert.deepEqual(panels.sort(), [...fragments].sort())
  for (const id of fragments) assert.equal(adminSection('#' + id), id)
  for (const invalid of ['', '#unknown', '#providers-panel?key=123', '#constructor']) {
    assert.equal(adminSection(invalid), 'users-panel')
  }
})

test('settings finder searches Chinese synonyms and full-width input without changing the full directory', () => {
  function ids(query) { return filterSections(query).flatMap(g => g.items.map(([id]) => id)) }
  assert.deepEqual(ids('密码'), ['users-panel'])
  assert.deepEqual(ids('签到'), ['billing-panel'])
  assert.deepEqual(ids('保留'), ['storage-panel'])
  assert.deepEqual(ids('  ＰｐＴ  '), ['presentation-panel'])
  assert.deepEqual(ids('not-found'), [])
  assert.equal(ids('').length, 16)
})

test('terminal SSE closes once, awaits the authoritative read and ignores late responses', async () => {
  let stream, done, signal
  const changes = []
  const monitor = createPptMonitor({
    connect() {
      stream = new EventTarget()
      stream.closed = 0
      stream.close = () => { stream.closed++ }
      return stream
    },
    read(id, abort) {
      signal = abort
      return new Promise(resolve => { done = status => resolve({ data: { taskId: id, status } }) })
    },
    progress() {},
    connection() {},
    update(task) { changes.push([task.taskId, task.status]) }
  })
  monitor.start('one')
  stream.dispatchEvent(new Event('done'))
  assert.equal(stream.closed, 1)
  const stale = done
  monitor.start('two')
  assert.equal(signal.aborted, true)
  stale('completed')
  stream.dispatchEvent(new Event('task-error'))
  assert.equal(stream.closed, 1)
  stream.onerror()
  done('error')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(changes, [['two', 'error']])
  monitor.start('three')
  stream.dispatchEvent(new Event('cancelled'))
  done('cancelled')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(changes.at(-1), ['three', 'cancelled'])
  monitor.stop()
})

test('a retried submission reuses the key until the body, file, or version changes', () => {
  const pending = submissionKey()
  const paper = { name: 'paper.pdf' }
  const original = { sourceFile: paper, prompt: '海浪' }
  const first = pending.for(original)
  assert.ok(first)
  assert.equal(pending.for({ ...original }), first)
  const changed = pending.for({ ...original, prompt: '潮汐' })
  assert.notEqual(changed, first)
  const replaced = pending.for({ ...original, prompt: '潮汐', sourceFile: { ...paper } })
  assert.notEqual(replaced, changed)
  const revision = pending.for({ taskId: 'abc', prompt: '改为五页' })
  assert.equal(pending.for({ taskId: 'abc', prompt: '改为五页' }), revision)
  assert.notEqual(pending.for({ taskId: 'xyz', prompt: '改为五页' }), revision)
  const saved = pending.for(original)
  pending.clear()
  assert.notEqual(pending.for(original), saved)
})

test('short taps, keyboard activation and drags have distinct behavior with bounded scene lifetimes', () => {
  const trail = createWindowTrail()
  const event = {
    button: 0, pointerId: 1, isPrimary: true, clientX: 15, clientY: 20, detail: 1,
    currentTarget: { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 80 }) }
  }
  trail.begin(event, true)
  trail.move({ ...event, clientX: 18 })
  assert.equal(trail.tapped(event), true)
  assert.equal(trail.frame(1).length, 0)
  trail.move({ ...event, clientX: 82 })
  assert.equal(trail.tapped(event), false)
  assert.equal(trail.tapped({ detail: 0 }), true)
  assert.equal(trail.frame(2)[0].u, .15)
  assert.equal(trail.frame(2)[0].v, .25)
  const count = trail.frame(5).length
  assert.ok(count > 0)
  trail.move({ ...event, clientY: 64 })
  trail.end(event)
  assert.ok(trail.frame(10).length > count)
  assert.equal(trail.frame(13.4).length, 0)
  trail.begin(event, true)
  for (let i = 0; i < 500; i++) trail.move({ ...event, clientX: i % 2 ? 97 : 3 })
  assert.ok(trail.frame(21, true).length <= 360)
  assert.ok(trail.frame(21, true).length > 0)
  assert.equal(trail.frame(23, true).length, 0)
  trail.end(event)
  trail.begin(event, false)
  trail.move({ ...event, clientX: 82 })
  assert.equal(trail.frame(24).length, 0)
})

test('extract text runs in PDF order, keep paragraph gaps, headings and English spaces', () => {
  const at = (str, y, height = 10, hasEOL = false) => ({ str, transform: [10, 0, 0, 10, 0, y], height, hasEOL })
  const text = pdfTextLines([
    at('手册', 680, 22), at('从车窗', 656), at('望出去，', 656), at('海面上有白帆。', 641, 10, true),
    at('Two', 611), at(' ', 611, 0), at('sails', 611), at('pass.', 598), { type: 'endMarkedContent' }
  ])
  assert.equal(text, '手册\n\n从车窗望出去，\n海面上有白帆。\n\nTwo sails\npass.')
  assert.equal(pdfTextLines([{ type: 'beginMarkedContent' }, { str: ' ' }]), '')
  assert.equal(pdfTextLines([{ str: 'a', hasEOL: true }, { str: 'b' }]), 'a\nb')
  assert.equal(pdfTextLines(['海', '岸', '01'].map((str, i) => ({
    str, transform: [1, 0, 0, 10, [2, 12, 200][i], 300], width: 10
  }))), '海岸 01')
})

test('new reads replace stale task requests and all channels stop on unmount', () => {
  const page = new AbortController()
  const tasks = requestChannel(page.signal)
  const preview = requestChannel(page.signal)
  const old = tasks.begin()
  const independent = preview.begin()
  const next = tasks.begin()
  assert.equal(old.aborted, true)
  assert.equal(independent.aborted, false)
  assert.equal(next.aborted, false)
  preview.cancel()
  assert.equal(independent.aborted, true)
  assert.equal(next.aborted, false)
  page.abort()
  assert.equal(next.aborted, true)
  assert.equal(preview.begin().aborted, true)
})

test('style library searches Chinese titles, original identifiers, keywords and active categories', () => {
  const navy = { name: 'Navy Cyan Technology', displayName: '深蓝科技', design: 'navy-cyan-technology', family: '科技' }
  const paper = { displayName: '纸蓝研究', description: '文献与研究', family: '学术' }
  assert.deepEqual(filterTemplates([navy, paper], '蓝', '科技'), [navy])
  assert.deepEqual(filterTemplates([navy, paper], 'ＮＡＶＹ 科技', ''), [navy])
  assert.deepEqual(filterTemplates([navy, paper], 'navy-cyan', ''), [navy])
  assert.deepEqual(filterTemplates([navy, paper], '文献', ''), [paper])
  assert.deepEqual(filterTemplates([navy, paper], '文献', '科技'), [])
})

test('style samples use readable ink on light, dark and legacy palettes', () => {
  for (const palette of [
    ['2563EB', 'EFF6FF', 'F59E0B', 'FFFFFF', '0F172A'],
    ['57DAF5', '092944', '9DEAC6', 'F1F8FF', '112D47'],
    ['ffffff', '777777', '000000', '#ffffff', 'ffffff'], ['invalid', ''], null
  ]) {
    for (let index = 0; index < 5; index++) {
      const { background, ink, secondary } = specimenInk({ palette }, index)
      assert.ok(contrastRatio(ink, background) >= 4.5)
      assert.ok(contrastRatio(secondary, background) >= 4.5)
    }
  }
})

test('Chinese, Japanese and Latin line boundaries use only the two adjacent Unicode characters', () => {
  assert.equal(cleanExcerpt('海风\r\n吹来\n，浪花\n🌊').text, '海风吹来，浪花 🌊')
  assert.equal(cleanExcerpt('𠀀\n列車\nの窓').text, '𠀀列車の窓')
  assert.equal(cleanExcerpt('研究\nA组\n放大').text, '研究 A组放大')
  assert.equal(cleanExcerpt('The\nsea (\nat dawn\n).').text, 'The sea (at dawn).')
})

test('lists, headings, and paragraph breaks survive PDF cleanup', () => {
  const raw = '\n # 海边\n  1.  天色\n渐暗\n（2）帆船\n3、码头\n•波浪\u2029第2章\n回程\n\n\n'
  const text = '# 海边\n1. 天色渐暗\n（2）帆船\n3、码头\n•波浪\n\n第2章\n回程'
  assert.deepEqual(cleanExcerpt(raw), { text, joined: 1, repaired: 0 })
  assert.equal(cleanExcerpt(' \n \t \n').text, '')
  assert.equal(cleanExcerpt('温度是\n1.35 度').text, '温度是 1.35 度')
})

test('word repairs are opt-in and do not change list dashes or paragraph breaks', () => {
  const raw = 'inter-\nnational  con\u00ad\nference\n- Boat\nsea-\n\nside'
  assert.equal(cleanExcerpt(raw).repaired, 0)
  assert.deepEqual(cleanExcerpt(raw, { hyphens: true }), {
    text: 'international conference\n- Boat sea-\n\nside', joined: 3, repaired: 2
  })
  assert.equal(cleanExcerpt('a  b\nc', { join: false, spaces: false, hyphens: true }).text, 'a  b\nc')
  assert.equal(cleanExcerpt('a \nb', { spaces: false }).text, 'a b')
})

const noon = new Date(2026, 10, 12, 12).valueOf()
test('focus deadlines survive missed ticks, storage round trips and clock drift', () => {
  const clock = toggleClock(createClock(25), noon)
  const restored = readClock(JSON.parse(JSON.stringify(clock)))
  assert.equal(remainingMs(restored, noon - 1000), 1500000)
  assert.equal(clockLabel(remainingMs(restored, noon + 123456)), '22:57')
  assert.equal(clockLabel(remainingMs(restored, noon + 1500000)), '00:00')
  assert.equal(clockLabel(createClock(120).remaining), '120:00')
})

test('pause, resume and restart preserve completed time only', () => {
  const started = toggleClock(createClock(1), noon)
  const paused = toggleClock(started, noon + 21000)
  assert.equal(remainingMs(paused, noon + 500000), 39000)
  const resumed = toggleClock(paused, noon + 500000)
  assert.equal(resumed.deadline, noon + 539000)
  const arrived = toggleClock(resumed, resumed.deadline)
  assert.equal(arrived.phase, 'arrived')
  assert.equal(settle(arrived, noon + 600000), arrived)
  assert.deepEqual(arrived.tally, { day: dayKey(noon), minutes: 1, count: 1 })
  const again = toggleClock(arrived, noon + 600000)
  assert.equal(again.deadline, noon + 660000)
  assert.equal(settle(again, again.deadline).tally.count, 2)
})

test('arrivals count on the deadline date, even when restored later, and rest never counts', () => {
  const late = new Date(2026, 10, 12, 23, 59, 40).valueOf()
  const earlier = { day: dayKey(noon), count: 3, minutes: 45 }
  const ride = toggleClock(createClock(1, 'focus', earlier), late)
  const arrived = settle(ride, late + 86400000 * 2)
  assert.deepEqual(arrived.tally, { day: dayKey(late + 60000), minutes: 1, count: 1 })
  const rest = toggleClock(createClock(5, 'break', arrived.tally), late + 120000)
  assert.deepEqual(settle(rest, rest.deadline).tally, arrived.tally)
})

test('invalid or stale persisted shapes revert to a safe fresh clock', () => {
  for (const fragment of [
    { duration: '1500000' }, { duration: 60001 }, { duration: 7260000 }, { phase: 'unknown' },
    { phase: 'running', deadline: -1 }, { mode: 'other' }, { tally: {} }, { remaining: 0 },
    { remaining: Number.NaN }, { tally: { day: '', count: -1, minutes: -1 } }
  ]) assert.deepEqual(readClock({ ...createClock(5), ...fragment }), createClock())
  assert.deepEqual(readClock(null), createClock())
})

test('task links preserve feature routes and only include the task id', () => {
  const entries = new Map(tools.map(tool => [tool.key, tool]))
  const tasks = [
    { taskId: 't', feature: 'Translate', status: 'translating' },
    { taskId: 'p', feature: 'Contact', status: 'completed' },
    { taskId: 'i', feature: 'ImageGenerate', status: 'error' },
    { taskId: 'u', feature: 'ImageGenerate', status: 'constructor' },
    { taskId: 'c', feature: 'Contact', status: 'cancelled' }
  ]
  const rows = taskRows(tasks, entries)
  assert.deepEqual(rows.map(row => row.to.path), ['/translate', '/contact', '/image-generate', '/image-generate', '/contact'])
  assert.deepEqual(rows.map(row => row.group), ['active', 'done', 'failed', 'other', 'cancelled'])
  assert.deepEqual(rows[0].to.query, { taskId: 't' })
})

test('missing, locked, unrelated or malformed task rows are hidden', () => {
  const entries = new Map([['Translate', { needsLogin: true }], ['Contact', {}], ['Admin', {}]])
  assert.deepEqual(taskRows([
    null, { taskId: 3, feature: 'Contact' }, { taskId: ' ', feature: 'Contact' },
    { taskId: 'a', feature: 'Admin' }, { taskId: 'b', feature: 'Translate' },
    { taskId: 'i', feature: 'ImageGenerate' }
  ], entries), [])
  assert.deepEqual(taskRows(null, entries), [])
})
