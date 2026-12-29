import { test } from 'node:test'
import assert from 'node:assert/strict'
import { board, bound, envelope, fly, limits } from '../src/views/PostGame/flight.js'
import { readScores, route } from '../src/views/PostGame/route.js'
import { dailyMail, readDaily } from '../src/views/PostGame/daily.js'

// Input values use the same integer step as the keyboard and the sliders.
// Each solution runs through Matter.js, including the floating platforms.
const solutions = [
  [42, 67, 0], [62, 65, 0], [31, 72, 0], [52, 66, 0],
  [47, 47, 1], [47, 52, 1], [24, 50, 1], [68, 39, 2],
  [47, 76, 0], [67, 45, 1], [69, 38, 3], [71, 45, 2]
]
test('Every stop has an attainable three-star delivery and a unique reply', () => {
  assert.equal(route.length, solutions.length)
  assert.equal(new Set(route.map(level => level.letter)).size, route.length)
  for (const [i, level] of route.entries()) {
    const [angle, power, count] = solutions[i]
    const flight = fly(level, { angle, power })
    assert.equal(flight.result, 'mail', level.name)
    assert.equal(flight.score, 3, level.name)
    assert.equal(flight.bounces.length, count, level.name)
    assert.equal(flight.stamps.length, 2)
    assert.ok(flight.stamps[0] < flight.stamps[1])
    assert.deepEqual(flight, fly(level, { angle, power }), 'Preview and replay must agree')
    assert.equal(fly(level, level.start).score, i === 0 ? 3 : 0, 'Only the tutorial starts pre-aimed')
    assert.equal(flight.frames[0].x, envelope.x)
    assert.equal(flight.frames[0].y, envelope.y)
    for (const frame of flight.frames) {
      assert.ok(Number.isFinite(frame.angle) && frame.x < board.width && frame.y < board.water)
    }
  }
})

test('Only a delivered envelope scores, with one bonus per distinct stamp', () => {
  for (const [angle, power, score] of [[15, 90, 1], [25, 85, 2], [35, 70, 3], [30, 85, 0]]) {
    const result = fly(route[0], { angle, power })
    assert.equal(result.score, score)
    assert.equal(result.stamps.filter(Number.isInteger).length, score ? score - 1 : 2)
  }
})

test('Out of bounds, pier, stone and hot-air balloon failures all terminate', () => {
  const misses = [
    [0, 10, 30, 'sea'], [0, 10, 75, 'pier'], [0, 20, 100, 'far'], [0, 50, 95, 'high'],
    [3, 10, 45, 'stone'], [6, 30, 75, 'balloon'], [10, 10, 80, 'back']
  ]
  for (const [index, angle, power, reason] of misses) {
    const flight = fly(route[index], { angle, power })
    assert.equal(flight.result, reason)
    assert.equal(flight.score, 0)
    assert.ok(flight.frames.length < 480)
  }
})

test('Controls clamp to whole degrees and percentages, and wind changes the flight', () => {
  for (const [id, [min, max]] of Object.entries(limits)) {
    assert.equal(bound(id, -42), min)
    assert.equal(bound(id, 132), max)
    assert.equal(bound(id, 50.51), 51)
  }
  const x = wind => fly({ ...route[0], wind }, route[0].start).frames[65].x
  assert.ok(x(-3) < x(0) && x(0) < x(3))
})

test('Daily courses stay stable within a day and remain playable through a leap year', () => {
  const targets = new Set()
  const sky = new Set()
  const types = new Set()
  for (let i = 0; i < 366; i++) {
    const day = new Date(Date.UTC(2028, 0, i + 1)).toISOString().slice(0, 10)
    const { level, aim } = dailyMail(day)
    if (i < 16) assert.deepEqual(dailyMail(day), { level, aim })
    targets.add(JSON.stringify([level.stamps, level.box, level.wind]))
    sky.add(level.sky)
    types.add(level.balloon ? 'springboard' : 'wall')
    const flight = fly(level, aim)
    assert.equal(flight.score, 3, day)
    assert.equal(flight.bounces.length, level.rafts.length)
    assert.ok(level.box.x < board.width - 75 && level.box.y < board.water - 100)
  }
  assert.equal(targets.size, 366)
  assert.equal(sky.size, 3)
  assert.equal(types.size, 2)
})

test('Malformed local scores and impossible dates do not grant stars', () => {
  for (const value of [null, '', '{', 'false', '{}', '0']) {
    assert.deepEqual(readScores(value), route.map(() => 0))
    assert.deepEqual(readDaily(value), { day: '', score: 0 })
  }
  assert.deepEqual(readScores('[3,4,-2,1,2.5,"2",2]').slice(0, 7), [3, 0, 0, 1, 0, 0, 2])
  const entry = { day: '2028-02-29', score: 2 }
  assert.deepEqual(readDaily(JSON.stringify(entry)), entry)
  for (const wrong of [{ day: '2027-02-29' }, { day: '2027-14-33' }, { score: 4 }, { score: '2' }]) {
    assert.equal(readDaily(JSON.stringify({ ...entry, ...wrong })).score, 0)
  }
})
