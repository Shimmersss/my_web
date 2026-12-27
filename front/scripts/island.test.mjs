import { test } from 'node:test'
import assert from 'node:assert/strict'
import { album, nextSeed, restore, serialize, validSeed } from '../src/views/Island/album.js'
import { brush, sizes, tools } from '../src/views/Island/brush.js'
import {
  area, copyIsland, createIsland, firstSeed, height, indexOf, item, survey, tideLimit, width
} from '../src/views/Island/world.js'

function draw(world, tool, x, y, radius = 6) {
  const stroke = brush(tool, radius)
  stroke.move(world, x, y)
  return stroke
}
function empty(altitude) {
  return {
    seed: firstSeed, altitude: new Int8Array(area).fill(altitude),
    objects: new Uint8Array(area), tide: 0, sky: 0
  }
}

test('Named simplex terrain and settlements replay exactly and different seeds produce distinct coasts', () => {
  const sample = createIsland()
  assert.deepEqual(sample, createIsland(firstSeed))
  assert.equal(new Set(tools.map(t => t.id)).size, 10)
  for (let i = 0; i < 24; i++) {
    const seed = '观潮湾-' + i
    const island = createIsland(seed)
    assert.deepEqual(island, createIsland(seed))
    assert.ok(island.altitude.some((h, j) => h !== sample.altitude[j]))
    assert.ok(island.altitude.every(h => h >= -80 && h <= 80))
    const stats = survey(island)
    assert.ok(stats.percent > 18 && stats.percent < 60)
    assert.ok(stats.islands >= 1)
    for (const id of [item.house, item.beacon, item.mill, item.sail, item.tree]) {
      assert.ok(island.objects.includes(id), seed + ' needs object ' + id)
    }
    const flooded = survey({ ...island, tide: tideLimit })
    const ebb = survey({ ...island, tide: -tideLimit })
    assert.ok(flooded.dry < stats.dry && ebb.dry > stats.dry)
  }
})

test('Sculpting interpolates across fast drags, respects bounds and does not depend on event frequency', () => {
  for (const size of sizes) {
    const slow = empty(-40)
    const fast = copyIsland(slow)
    const pass = brush('land', size)
    for (let x = 0; x < width; x++) pass.move(slow, x, 40)
    const stroke = brush('land', size)
    stroke.move(fast, -100, 40)
    stroke.move(fast, width + 100, 40)
    assert.deepEqual(slow, fast)
    assert.ok(Array.from({ length: width }, (_, i) => fast.altitude[indexOf(i, 40)]).every(h => h > 16))
    assert.equal(survey(fast).islands, 1)
    const canal = brush('water', size)
    canal.move(fast, 72, -40)
    canal.move(fast, 72, height * 2)
    assert.equal(survey(fast).islands, 2)
    assert.equal(fast.altitude[indexOf(width - 1, 0)], -40)
  }
})

test('A tide only hides objects. Digging away their foundations removes them', () => {
  const island = empty(8)
  assert.ok(draw(island, 'mill', 50, 50).changed)
  const mills = state => survey(state).guests.find(g => g.id === 'balloon').count
  assert.equal(mills(island), 1)
  island.tide = tideLimit
  assert.equal(mills(island), 0)
  assert.equal(island.objects[indexOf(50, 50)], item.mill)
  island.tide = 0
  assert.equal(mills(island), 1)
  assert.ok(draw(island, 'water', 50, 50).changed)
  assert.equal(island.objects[indexOf(50, 50)], 0)
  assert.ok(draw(island, 'sail', 50, 50).changed)
  assert.ok(draw(island, 'land', 50, 50).changed)
  assert.equal(island.objects[indexOf(50, 50)], 0)
})

test('Reclaiming shallow water preserves submerged plants until they reappear', () => {
  const island = empty(5)
  const centre = indexOf(46, 50)
  island.objects[centre] = item.tree
  island.tide = 16
  draw(island, 'land', 40, 50)
  assert.equal(island.objects[centre], item.tree)
  draw(island, 'land', 46, 50)
  assert.equal(island.objects[centre], item.tree)
  assert.ok(island.altitude[centre] > 16)
})

test('Construction constraints, pathways, planting and clearing apply to the intended cells', () => {
  const island = empty(23)
  const terrain = island.altitude.slice()
  assert.ok(draw(island, 'house', 62, 30).changed)
  assert.match(draw(island, 'beacon', 64, 32).error, /挪开/)
  assert.match(draw(island, 'mill', 1, 1).error, /边缘/)
  assert.match(draw(island, 'sail', 110, 35).error, /水里/)
  assert.match(draw(empty(-30), 'house', 15, 15).error, /陆地/)
  const cottage = brush('house', 6)
  cottage.move(island, 108, 36)
  cottage.move(island, 124, 36)
  assert.equal(island.objects.filter(id => id === item.house).length, 2, 'One building per click')
  assert.ok(draw(island, 'tree', 42, 42).changed)
  assert.ok(draw(island, 'flowers', 76, 70).changed)
  const trail = brush('trail', 3)
  trail.move(island, 32, 42)
  trail.move(island, 92, 42)
  assert.equal(island.objects[indexOf(42, 42)], item.trail)
  assert.ok(draw(island, 'clear', 42, 42).changed)
  assert.equal(island.objects[indexOf(42, 42)], 0)
  assert.equal(island.objects[indexOf(76, 70)], item.flowers)
  assert.deepEqual(island.altitude, terrain)
})

test('All four guests can be present at once on the first island', () => {
  const island = createIsland()
  assert.ok(survey(island).guests.every(g => g.count < g.goal))
  for (const [tool, x, y, size] of [
    ['land', 12, 87], ['land', 132, 62], ['mill', 72, 35],
    ['house', 84, 31], ['house', 107, 69], ['flowers', 72, 34, 10]
  ]) assert.ok(draw(island, tool, x, y, size).changed)
  assert.ok(survey(island).guests.every(g => g.count >= g.goal))
})

test('Island counting ignores rocks, diagonal contact and wrapping across the canvas edge', () => {
  const island = empty(-8)
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 4; x++) {
      island.altitude[indexOf(x, y)] = 12
      island.altitude[indexOf(x + 4, y + 6)] = 12
      island.altitude[indexOf(width - x - 1, y)] = 12
    }
  }
  island.altitude[indexOf(70, 70)] = 2
  assert.equal(survey(island).islands, 3)
  assert.equal(survey(island).dry, 73)
  island.altitude[indexOf(4, 5)] = 2
  assert.equal(survey(island).islands, 2)
})

test('Whole strokes, tide settings and seed changes are reversible with bounded history', () => {
  const original = createIsland()
  const log = album(original)
  const draft = copyIsland(original)
  const stroke = brush('water', 6)
  stroke.move(draft, 24, 35)
  stroke.move(draft, 88, 46)
  assert.notDeepEqual(draft.altitude, original.altitude)
  log.commit(draft)
  log.commit({ ...draft, tide: 8 })
  log.commit(createIsland('海上月'))
  log.undo()
  assert.equal(log.world.tide, 8)
  log.undo()
  assert.deepEqual(log.world, draft)
  log.undo()
  assert.equal(log.world, original)
  assert.ok(!log.undoable)
  log.redo()
  assert.equal(log.world, draft)
  log.commit({ ...draft, sky: 2 })
  assert.ok(!log.redoable)
  for (let i = 0; i < 40; i++) log.commit({ ...draft, sky: i % 3 })
  for (let i = 0; i < 32; i++) log.undo()
  assert.ok(!log.undoable)
})

test('Editable saves are compact, versioned and validated before use', () => {
  const island = createIsland('星河湾·9')
  draw(island, 'water', 56, 41)
  island.sky = 2
  island.tide = -13
  const file = serialize(island)
  assert.ok(Buffer.byteLength(file) < 40000)
  assert.deepEqual(restore(file), island)
  const data = JSON.parse(file)
  const fill = value => Buffer.alloc(area, value).toString('base64')
  for (const input of [null, '', '{}', '[]', '{', '0', '1'.repeat(40001)]) assert.equal(restore(input), null)
  for (const fields of [
    { version: 0 }, { seed: '../other' }, { tide: 17 }, { tide: 1.2 }, { sky: '1' },
    { altitude: fill(100) }, { altitude: fill(-90) }, { altitude: '' }, { objects: '!' },
    { objects: fill(73) }, { objects: fill(item.mill) }, { objects: fill(item.flowers) }
  ]) assert.equal(restore(JSON.stringify({ ...data, ...fields })), null)
  for (const text of ['', ' ', '<img>', 'a/b', ' x', '岛'.repeat(21)]) assert.ok(!validSeed(text))
  for (const text of [firstSeed, nextSeed(firstSeed), '小鲸鱼-012', 'Tea Bay_3']) assert.ok(validSeed(text))
})
