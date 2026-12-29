import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Rating, S_MAX, S_MIN, State } from 'ts-fsrs'
import {
  cardSeed, createNode, entries, example, modify, outlineText, parseOutline, readTree, talkSeed
} from '../src/views/MindMap/outline.js'
import {
  addCards, decodeDeck, encodeDeck, forecast, grade, makeCloze, parsePairs, queueFor, readDeck, sampleDeck
} from '../src/views/Recall/cards.js'
import { deckOwner, readLibrary } from '../src/views/Recall/library.js'
import { passageSeed } from '../src/utils/recallPassage.js'
import {
  clock, demo, distribute, elapsed, exportScript, parseScript, relative, reportText, startRun, summary, transition
} from '../src/views/Rehearsal/timing.js'

const base = Date.UTC(2026, 11, 27, 8)

test('Markdown, numbered lines and tabs become one literal, round-trippable outline', () => {
  const map = parseOutline('\uFEFF# 看海\r\n## 约定\r\n1. 时间\r\n\t- 周日\r\n2. 地点\r\n## 观察\r\n+ # 标题\r\n* <img src=x>\r\n')
  const result = '# 看海\n- 约定\n  - 时间\n    - 周日\n  - 地点\n- 观察\n  - # 标题\n  - <img src=x>'
  assert.equal(outlineText(map), result)
  assert.equal(outlineText(parseOutline(result)), result)
  assert.equal(outlineText(parseOutline(example)), example)
  assert.equal(entries(map).at(-1).ancestors.length, 2)
  assert.equal(outlineText(parseOutline('两层\n晴天\n  帽子\n雨天\n  雨伞')), '# 两层\n- 晴天\n  - 帽子\n- 雨天\n  - 雨伞')
})

test('Unsafe engine properties, repeated nodes and pathological imports never reach the diagram', () => {
  const node = createNode('安全')
  const foreign = { ...node, dangerouslySetInnerHTML: '<img src=x>', hyperLink: 'https://invalid', style: { color: 'red' } }
  assert.deepEqual(readTree(foreign), node)
  assert.throws(() => readTree({ ...node, id: '["]' }))
  assert.throws(() => readTree({ ...node, children: [node] }), /重复/)
  assert.throws(() => parseOutline('# 第一张\n# 第二张'), /第 2 行/)
  assert.throws(() => parseOutline('X\n' + 'y\n'.repeat(160)), /160/)
  assert.throws(() => parseOutline('X\n' + 'y'.repeat(121)), /120/)
  assert.throws(() => parseOutline('根\n1\n 2\n  3\n   4\n    5\n     6\n      7\n       8'), /8 层/)
  assert.throws(() => parseOutline('\n'.repeat(48001)), /48,000/)
  assert.throws(() => parseOutline('   '), /标题/)
})

test('Branch edits are immutable, preserve selection and have accessible reparenting equivalents', () => {
  const first = parseOutline('行程\n甲\n乙\n丙')
  const child = first.children[1]
  const { root: under } = modify(first, child.id, 'indent')
  assert.equal(under.children[0].children[0].topic, '乙')
  assert.equal(outlineText(first), '# 行程\n- 甲\n- 乙\n- 丙')
  const { root: same } = modify(under, child.id, 'outdent')
  assert.deepEqual(same, first)
  const { root: moved } = modify(same, child.id, 'up')
  assert.deepEqual(modify(moved, child.id, 'down').root, first)
  const added = modify(first, child.id, 'sibling', '丁')
  assert.equal(added.root.children[2].id, added.selection)
  const renamed = modify(added.root, added.selection, 'edit', '戊')
  assert.equal(renamed.root.children[2].topic, '戊')
  const removed = modify(renamed.root, renamed.selection, 'remove')
  assert.equal(removed.selection, first.id)
  assert.deepEqual(removed.root, first)
  assert.throws(() => modify(first, first.id, 'remove'))
  assert.throws(() => modify(first, first.children[0].id, 'indent'))
})

test('Study snapshots include folded descendants and split wide answers without truncating content', () => {
  const first = parseOutline(example)
  const { root } = modify(first, first.children[0].id, 'toggle')
  assert.equal(root.children[0].expanded, false)
  assert.equal(modify(root, root.children[0].children[0].id, 'show').root.children[0].expanded, undefined)
  assert.equal(readDeck(cardSeed(root)).cards.length, 5)
  assert.equal(talkSeed(root).sections.length, 4)
  assert.match(talkSeed(root).sections[0].notes, /参照物/)
  const wide = createNode('长'.repeat(120))
  const labels = Array.from({ length: 159 }, (_, index) => String(index).padEnd(120, '海'))
  wide.children = labels.map(createNode)
  const cards = readDeck(cardSeed(wide)).cards
  assert.ok(cards.length > 1)
  assert.deepEqual(cards.flatMap(card => card.back.split('\n')), labels)
  assert.throws(() => cardSeed(createNode('一行')))
})

test('A cloze masks exactly the selected repetition, retaining only its paragraph', () => {
  const source = '私人段落\n\n第二段先看海，再看海。🌊\n\n另一个段落'
  const offset = source.lastIndexOf('海')
  const seed = passageSeed(source, offset, offset + 1)
  assert.equal(seed.passage, '第二段先看海，再看海。🌊')
  assert.deepEqual(makeCloze(seed.passage, ...seed.range), { front: '第二段先看海，再看【　　】。🌊', back: '海', plan: null })
  const wave = source.indexOf('🌊')
  assert.equal(makeCloze(source, wave, wave + 2).back, '🌊')
  assert.equal(makeCloze(source, wave, wave + 1), null)
  assert.equal(makeCloze(source, 1, wave), null)
  assert.equal(makeCloze(source, 1, 1), null)
  assert.equal(makeCloze('整段', 0, 2), null)
  assert.equal(makeCloze('甲 乙 丙', 1, 4).front, '甲 【　　】 丙')
  assert.equal(passageSeed(source, 0, 0).passage, source)
})

test('Batch entry accepts text and spreadsheets, rejects the entire invalid batch, and resets only edits', () => {
  const additions = parsePairs('水线 => 礁石\r\n方向\t灯塔\n\n')
  assert.equal(additions[1].back, '灯塔')
  assert.throws(() => parsePairs('水线 => 明天\n坏数据'), /第 2 行/)
  assert.throws(() => addCards([], [...additions, ...additions]), /重复/)
  const cards = addCards([], additions)
  cards[0].plan = grade(null, 3, base)
  cards[1].plan = grade(null, 4, base)
  const next = addCards(cards, parsePairs('水线 => 岸边'), 0)
  assert.equal(next[0].plan, null)
  assert.deepEqual(next[1], cards[1])
  assert.ok(cards[0].plan)
})

test('Backup boundary rejects dangerous shapes, oversized or invalid schedules and unknown schema', () => {
  const first = { ...sampleDeck.cards[0], plan: grade(null, 4, base) }
  const input = { name: '练习', cards: [first] }
  const encoded = encodeDeck(input)
  assert.deepEqual(decodeDeck('\uFEFF' + encoded), input)
  const extra = { ...first, private: 'details', plan: { ...first.plan, source: 'private' } }
  assert.deepEqual(readDeck({ ...input, cards: [extra] }), input)
  for (const value of ['null', '[{}]', '{}', 'x', encoded.replace('shimmer-cards/1', 'v0')]) {
    assert.throws(() => decodeDeck(value))
  }
  for (const plan of [{}, { ...first.plan, state: 7 }, { ...first.plan, reps: -1 }, { ...first.plan, due: 'now' },
    { ...first.plan, last_review: first.plan.due + 1 }, { ...first.plan, stability: NaN }, { ...first.plan, due: base + 500 * 86400000 }]) {
    assert.throws(() => readDeck({ ...input, cards: [{ ...first, plan }] }), /进度/)
  }
  assert.throws(() => readDeck({ ...input, cards: Array(301).fill(first) }), /300/)
  assert.throws(() => readDeck({ ...input, cards: Array(201).fill({ ...first, back: 'x'.repeat(600) }) }), /12 万/)
  assert.throws(() => decodeDeck('海'.repeat(350000)), /1 MB/)
})

test('Backups use the live FSRS bounds at each learning, review and relearning step', () => {
  const input = plan => ({ name: '潮汐', cards: [{ ...sampleDeck.cards[0], plan }] })
  let plan = null
  for (const [rating, state, step] of [
    [Rating.Again, State.Learning, 0], [Rating.Good, State.Learning, 1],
    [Rating.Good, State.Review, 0], [Rating.Again, State.Relearning, 0], [Rating.Good, State.Review, 0]
  ]) {
    plan = grade(plan, rating, plan?.due ?? base)
    assert.deepEqual([plan.state, plan.learning_steps], [state, step])
    for (const stability of [S_MIN, plan.stability, S_MAX]) {
      const expected = { ...plan, stability }
      const restored = decodeDeck(encodeDeck(input(expected))).cards[0].plan
      assert.deepEqual(restored, expected)
      const options = forecast(restored, restored.due)
      assert.equal(options.length, 4)
      for (const option of options) assert.ok(grade(restored, option.value, restored.due).due > restored.due)
    }
    for (const invalid of [
      { stability: 0.000001 }, { stability: S_MIN / 2 }, { stability: S_MAX + 1 },
      { learning_steps: state === State.Learning ? 2 : 1 },
      { scheduled_days: state === State.Review ? 0 : 1 }, { reps: 1e8 }, { lapses: plan.reps }
    ]) {
      const malformed = JSON.stringify({ format: 'shimmer-cards/1', ...input({ ...plan, ...invalid }) })
      assert.throws(() => decodeDeck(malformed), /进度/)
    }
  }
})

test('An invalid stored deck cannot hide valid decks or expose other owners', () => {
  const deck = { owner: 'visitor', revision: 1, id: 1, updated: base, ...sampleDeck }
  const invalid = { ...sampleDeck.cards[0], plan: { ...grade(null, 1, base), stability: 0.000001 } }
  const rows = [
    deck, { ...deck, id: 2, updated: base + 1 }, { ...deck, id: 3, cards: [invalid] },
    { ...deck, id: 4, cards: new Array(1) }, { ...deck, id: 5, cards: null },
    { ...deck, id: 6, cards: [null] }, { ...deck, id: 7, revision: '1' },
    { ...deck, id: 8, updated: 1n }, { ...deck, id: 9, owner: 'account:2' }
  ]
  const { decks, skipped } = readLibrary('visitor', rows)
  assert.equal(skipped, 5)
  assert.deepEqual(decks.map(row => row.id), [2, 1, 8])
  assert.deepEqual(readLibrary('account:2', rows).decks.map(row => row.id), [9])
  assert.equal(rows[2].cards[0].plan.stability, 0.000001)
  for (const row of decks) assert.equal(queueFor(row.cards, base).length, deck.cards.length)
})

test('The due queue orders overdue before new, supports free review, and survives a local clock rollback', () => {
  const items = [null, grade(null, 1, base), grade(null, 4, base)].map(plan => ({ plan }))
  assert.deepEqual(queueFor(items, base), [0])
  assert.deepEqual(queueFor(items, items[1].plan.due), [1, 0])
  assert.deepEqual(queueFor(items, items[2].plan.due), [1, 2, 0])
  assert.deepEqual(queueFor(items, base, true), [0, 1, 2])
  assert.equal(grade(items[1].plan, 3, base - 500).last_review, base)
  assert.equal(forecast(null, base).length, 4)
  assert.throws(() => grade(null, 9, base))
})

test('Long FSRS sequences remain readable at the maximum interval and after fails', () => {
  for (let n = 0; n < 12; n++) {
    let plan = null
    for (let i = 0; i < 160; i++) {
      const rating = n < 4 ? n + 1 : ((n * i + i * i + 3) % 4) + 1
      plan = grade(plan, rating, plan?.due ?? base)
      assert.ok(plan.due >= plan.last_review)
      assert.ok(plan.scheduled_days <= 367)
      assert.equal(plan.reps, i + 1)
    }
    assert.deepEqual(decodeDeck(encodeDeck({ name: '追踪', cards: [{ ...sampleDeck.cards[0], plan }] })).cards[0].plan, plan)
  }
})

test('Script paragraphs, CRLF, long first lines and budget remainders preserve the planned content', () => {
  const plan = parseScript('开场\r\n声音\r\n  \r\n第二段\r\n下一句')
  assert.deepEqual(plan.sections, [{ title: '开场', notes: '声音' }, { title: '第二段', notes: '下一句' }])
  const long = '题'.repeat(130)
  assert.equal(parseScript(long).sections[0].notes, long)
  assert.throws(() => parseScript('讲\n\n'.repeat(161)), /160/)
  assert.throws(() => parseScript('长'.repeat(24001)), /24,000/)
  assert.throws(() => parseScript('x'.repeat(120001)), /12 万/)
  assert.deepEqual(distribute(1, 7), [9, 9, 9, 9, 8, 8, 8])
  assert.equal(distribute(120, 160).reduce((a, b) => a + b), 7200)
  for (const minutes of [0, .01, 121, Infinity, NaN]) assert.throws(() => distribute(minutes, 12))
  assert.equal(clock(3661.9), '01:01:01')
  assert.equal(relative(-15), '少用 00:15')
})

test('The monotonic clock excludes pauses and skipped pages and keeps repeated visits in recording order', () => {
  let run = startRun([0, 1, 2], 100)
  run = transition(run, 2100, 1, false)
  run = transition(run, 3100, 1, true)
  assert.deepEqual(elapsed(run, 7000), { total: 3, page: 1 })
  run = transition(run, 10100, 1, false)
  run = transition(run, 11100, 0, false)
  run = transition(run, 14100, 0, true)
  assert.deepEqual(run.visits, [
    { index: 0, start: 0, end: 2 }, { index: 1, start: 2, end: 4 }, { index: 0, start: 4, end: 7 }
  ])
  const result = summary(run, demo.sections.map(part => ({ ...part, target: 60 })))
  assert.equal(result.time, 7)
  assert.equal(result.planned, 180)
  assert.deepEqual(result.rows.map(row => row.actual), [5, 2, 0])
  assert.match(reportText(result), /未讲/)
  assert.ok(!reportText(result).includes(demo.sections[0].notes))
})

test('Rehearsing a single page cannot accrue time on other slides', () => {
  const run = startRun([2], 7)
  assert.throws(() => transition(run, 20, 1, false))
  const stop = transition(run, 1807, 2, true)
  const report = summary(stop, demo.sections.map(part => ({ ...part, target: 60 })))
  assert.equal(report.rows.length, 1)
  assert.equal(report.single, true)
  assert.equal(report.rows[0].index, 2)
  assert.equal(report.time, 1.8)
  assert.equal(report.planned, 60)
})

test('Rehearsal exports preserve headings, blank cues, manual timings and the maximum page count', () => {
  const parts = demo.sections.map((part, i) => ({ ...part, target: 61 - i }))
  parts.push({ title: '  标题  ', notes: '\n第 1 段 · 2 秒 · 引文\n\n| 另一行\n', target: 1 })
  parts.push({ title: '', notes: '', target: 1 })
  const saved = exportScript(parts)
  assert.deepEqual(parseScript('\uFEFF' + saved.replaceAll('\n', '\r\n')).sections, parts)
  const long = Array.from({ length: 160 }, (_, i) => ({
    title: '长'.repeat(120), notes: i < 5 ? '\n'.repeat(24000) : '', target: 45
  }))
  const text = exportScript(long)
  assert.ok(Buffer.byteLength(text) < 1024 * 1024)
  assert.deepEqual(parseScript(text).sections, long)
  assert.throws(() => exportScript([...long, parts[0]]), /160/)
  assert.throws(() => parseScript(saved.replace('61 秒', '0 秒')), /计划/)
  assert.throws(() => parseScript(saved.replace('61 秒', '7200 秒')), /计划/)
  assert.throws(() => parseScript(saved.replace('第 2 段', '第 1 段')), /格式/)
  assert.throws(() => parseScript(saved.replace('讲稿 v1', '讲稿 v2')), /格式/)
  assert.throws(() => parseScript(saved.replace('| 早上', '早上')), /格式/)
  long[5].notes = '字'
  assert.throws(() => exportScript(long), /12 万/)
})

test('Recall keeps the visitor shelf and separates matching account IDs in different previews', () => {
  assert.equal(deckOwner(null, 'local'), 'visitor')
  assert.equal(deckOwner(7), 'account:7')
  const local = deckOwner(7, 'local')
  assert.notEqual(local, deckOwner(7))
  assert.notEqual(local, deckOwner(8, 'local'))
  assert.notEqual(local, deckOwner(7, 'temporary'))
  const cards = [{ ...sampleDeck, owner: local, revision: 1, id: 5, updated: 1700000000000 }]
  assert.equal(readLibrary(local, cards).decks.length, 1)
  assert.equal(readLibrary(deckOwner(7, 'temporary'), cards).decks.length, 0)
})
