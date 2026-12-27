import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { moonlitCards, moonlitCardGroups, cardForResult, collectionCounts, neighbors, cardFromQuery } from '../src/data/moonlitDeck.js'
import { linkedPrint } from '../src/data/moonlitPrint.js'
import { scores } from '../src/components/moon/effects/scores.js'
import optics from '../src/components/moon/depth/optics.json' with { type: 'json' }
import { matchingGroups } from '../src/views/MoonlitCollection/catalogue.js'
import { unpackDraw, rememberConfirmation, readConfirmation, forgetConfirmation } from '../src/views/MoonlitDraw/receipt.js'

const asset = name => new URL('../public' + name, import.meta.url)
test('a direct link can preload only the exact public print selected by the catalogue', () => {
  for (const item of [...moonlitCards,...moonlitCardGroups]) {
    const requested = cardFromQuery(item.id)
    assert.equal(linkedPrint('?card=' + item.id),'/tarot/cinema/plates/' + requested.id + '.webp')
  }
  for (const query of ['','?card=','?card=major-22','?card=major-08-theme-06',
    '?card=major-03&card=major-04','?card=major-08%2F..','?card=major-18-theme-01%0A']) {
    assert.equal(linkedPrint(query),null)
  }
})
test('22 × 5 independent identities, covers, guidance, old snapshots and exact backend catalogue', () => {
  const backend = readFileSync(new URL('../../backen/src/main/resources/moonlit-variants-v1.json', import.meta.url))
  const client = readFileSync(new URL('../src/data/moonlitVariants.json', import.meta.url))
  assert.deepEqual(client, backend)
  assert.equal(moonlitCards.length, 110)
  assert.equal(moonlitCardGroups.length, 22)
  assert.deepEqual(moonlitCardGroups.flatMap(group => group.themes.map(card => card.id)), moonlitCards.map(card => card.id))
  for (const group of moonlitCardGroups) {
    assert.equal(group.themes.length, 5)
    assert.ok(group.themes.every(card => card.cardId === group.id))
  }
  assert.equal(new Set(moonlitCards.map(c => c.id)).size, 110)
  assert.equal(new Set(moonlitCards.map(c => c.dailyGuidanceZh)).size, 110)
  assert.deepEqual(moonlitCards.map(({id,number,meaning,...c}) => c), JSON.parse(backend).cards)
  for (const c of moonlitCards) {
    assert.ok(existsSync(asset(c.image)))
    const print = readFileSync(asset('/tarot/cinema/plates/' + c.id + '.webp'))
    assert.equal(print.toString('ascii',8,12),'WEBP')
    assert.ok(print.length > 50000 && print.length < 600000, c.id)
    assert.ok(c.viewerUrl.includes(c.cardId + '/' + c.themeId))
    assert.equal(cardForResult({variantId:c.id}).id,c.id)
  }
  assert.equal(cardForResult({ cardId:'major-18' }).themeId, 'theme-01')
  for (const group of moonlitCardGroups) {
    assert.equal(cardForResult({ variantId:group.id }), group.themes[0])
    assert.equal(cardForResult({ cardId:group.id }), group.themes[0])
    assert.equal(cardForResult({ variantId:'invalid', cardId:group.id }), null)
  }
  assert.equal(cardFromQuery(['major-18']), null)
  assert.equal(cardForResult({ variantId:'invalid' }), null)
  assert.equal(cardFromQuery('major-18').id, 'major-18-theme-01')
})
test('the portable depth set includes all 440 colour planes and 110 original ink layers', () => {
  assert.deepEqual(Object.keys(optics), moonlitCards.map(card => card.id))
  for (const { id, viewerUrl } of moonlitCards) {
    const settings = optics[id]
    let bytes = readFileSync(asset(viewerUrl.split('?')[0] + 'assets/lineart.png')).length
    for (const layer of ['background','subject','effects','text']) {
      const data = readFileSync(asset('/tarot/cinema/depth/' + id + '/' + layer + '.webp'))
      assert.equal(data.toString('ascii', 8, 12), 'WEBP')
      assert.equal(data.length, data.readUInt32LE(4) + 8)
      bytes += data.length
    }
    assert.equal(bytes, settings.light, id)
    assert.ok(bytes < settings.full && bytes < 1500000, id)
    assert.ok(settings.backgroundDepth <= 0 && settings.subjectDepth >= 0 && settings.effectsDepth >= 0 && settings.subjectScale > 0, id)
  }
})
test('each work has a different sequence even stripping duration, positions, seed and colour', () => {
  const programs = [...scores.values()]
  assert.deepEqual([...scores.keys()], moonlitCards.map(c => c.id))
  assert.equal(new Set(programs.map(s => s.label)).size, 110)
  const bodies = programs.map(s => s.cues.map(c => c.kind + '/' + (c.object || '')).join(' '))
  assert.equal(new Set(bodies).size, 110)
  for (const { palette, seconds, cues } of programs) {
    assert.equal(palette.length, 2)
    assert.ok(palette.every(c => /^#[0-9a-f]{6}$/i.test(c)))
    assert.ok(seconds >= 4 && seconds < 30)
    for (const c of cues) {
      if (c.kind === 'trace') assert.equal(c.path.length, 8)
      assert.ok(!JSON.stringify(c).includes('null'))
    }
  }
  assert.equal(neighbors(moonlitCards[0], -1).id, moonlitCards.at(-1).id)
  assert.equal(neighbors(moonlitCards.at(-1), 1).id, moonlitCards[0].id)
  assert.equal(neighbors(moonlitCards[23], 5).themeId, moonlitCards[23].themeId)
})
test('one theme does not unlock the others, saved filters and searches select the matched cover', () => {
  const first = moonlitCards[0], moon = cardFromQuery('major-18-theme-02')
  const counts = collectionCounts([{ variantId: moon.id, count: 2 }, {variantId:'__proto__', count:9}])
  assert.deepEqual(counts, { [moon.id]: 2 })
  const search = (term = '', filter = 'all') => matchingGroups({
    counts, saved:[first.id,moon.id], term, filter, history:[{card:moon},{card:first},{card:moon}]
  })
  assert.equal(search().length, 22)
  assert.equal(search('', 'owned').length, 1)
  assert.equal(search('', 'missing').length, 22)
  assert.equal(search('', 'saved').length, 2)
  assert.deepEqual(search('', 'recent').map(entry => entry.cover.id), [moon.id,first.id])
  assert.equal(search('月亮 幻月潜流')[0].cover.id, moon.id)
  assert.equal(search('深海幻月', 'missing').length, 0)
  assert.equal(search('雪夜站台')[0].group.name, '恋人')
  assert.equal(search('zzzz').length, 0)
})
test('an incomplete batch is never shown as a paid result, repeats with distinct draw IDs are legal', () => {
  const row = { variantId:moonlitCards[0].id, count:1, drawId:'a', credits:8 }
  const five = Array.from({length:5}, (_,i) => ({ ...row, drawId:randomUUID(), count:i + 1 }))
  assert.equal(unpackDraw(row,1)[0].card.id, row.variantId)
  assert.equal(unpackDraw(row,5), null)
  assert.equal(unpackDraw({...row, variantId:'unknown'},1), null)
  assert.equal(unpackDraw({credits:4, results:five},5)[4].count, 5)
  assert.equal(unpackDraw({credits:4, results:[...five.slice(1),five[4]]},5), null)
})
test('unfinished confirmation is scoped to an account, validated and not consumed by stale responses', () => {
  const memory = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', { configurable:true, value: {
    setItem:(k,v) => memory.set(k,v), getItem:k => memory.get(k), removeItem:k => memory.delete(k)
  }})
  try {
    const first = { owner:5, requestId:randomUUID(), count:5, price:3 }
    const second = { ...first, requestId:randomUUID() }
    rememberConfirmation(first)
    assert.equal(readConfirmation(8), null)
    assert.deepEqual(readConfirmation(5), first)
    rememberConfirmation(second)
    forgetConfirmation(first)
    assert.deepEqual(readConfirmation(5), second)
    forgetConfirmation(second)
    assert.equal(readConfirmation(5), null)
    rememberConfirmation({ ...first, count:3 })
    assert.equal(readConfirmation(5), null)
    rememberConfirmation({ ...first, price:0 })
    assert.equal(readConfirmation(5), null)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous)
    else delete globalThis.sessionStorage
  }
})
