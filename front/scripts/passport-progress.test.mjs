import assert from 'node:assert/strict'
import test from 'node:test'
import { albumKey, serialize } from '../src/views/Island/album.js'
import { createIsland } from '../src/views/Island/world.js'
import { isProgressKey, readProgress } from '../src/views/Passport/progress.js'

const post = 'shimmer.sea-post.v1'
const chess = 'shimmer.chess.mates.v1'
const sky = id => 'shimmer.sky.stamp.v1.' + id
const puzzle = (id, count) => 'shimmer.puzzle.v1.' + id + '.' + count
const scenes = ['bakery', 'winter', 'sunset', 'day', 'night', 'midnight']
const stars = ['winter', 'spring', 'summer', 'autumn', 'cross', 'queen', 'hexagon', 'dipper']
const studies = ['quay', 'west', 'pony', 'sail', 'wave', 'lanterns', 'tide', 'leap']
const island = serialize(createIsland('海盐湾'))
const zero = { post: 0, puzzle: 0, sky: 0, chess: 0, island: 0 }
const read = data => readProgress(key => data[key] ?? null)
const game = (count, best = 15000) => JSON.stringify({
  seed: 16, order: Array.from({ length: count }, (_, i) => i), placed: [1], elapsed: 500,
  misses: 0, hints: 1, best
})

test('An empty passport reads only known public game keys and watches their clear events', () => {
  const expected = [
    post, chess, albumKey, ...stars.map(sky),
    ...scenes.flatMap(id => [6, 12, 24, 35].map(count => puzzle(id, count)))
  ]
  const seen = []
  const progress = readProgress(key => { seen.push(key); return null })
  assert.deepEqual(progress, { available: true, counts: zero })
  assert.deepEqual(seen.sort(), expected.sort())
  assert.ok([...expected, null].every(isProgressKey))
  for (const key of [undefined, '', post + '.extra', 'shimmer.sea-post.daily.v1', 'shimmer.puzzle.v1.last',
    puzzle('local', 6), puzzle('bakery', 100), sky('unknown'), 'shimmer-recall']) {
    assert.equal(isProgressKey(key), false)
    assert.ok(!seen.includes(key))
  }
})

test('Existing achievements reach all five maxima, counting scenes and solved studies only once', () => {
  const data = {
    [post]: JSON.stringify(Array(12).fill(3)), [chess]: JSON.stringify([...studies, 'wave', 'unknown']),
    [albumKey]: island, [puzzle('bakery', 6)]: game(6)
  }
  for (const scene of scenes) data[puzzle(scene, 35)] = game(35)
  for (const star of stars) data[sky(star)] = '1'
  assert.deepEqual(read(data), { available: true, counts: { post: 12, puzzle: 6, sky: 8, chess: 8, island: 1 } })
})

test('Unfinished puzzle scenes, unrelated progress and malformed records cannot award stamps', () => {
  const data = {
    [post]: '[0,1,3,-1,4,0.5,"2",null]', [chess]: '["tide","tide","unknown",true]',
    [sky('cross')]: '1', [sky('queen')]: 'true', [sky('spring')]: '01',
    [puzzle('local', 6)]: game(6), [puzzle('midnight', 6)]: game(6, 0),
    [puzzle('winter', 12)]: game(6), [puzzle('day', 6)]: '{"best":10}',
    [puzzle('night', 12)]: '{', [puzzle('night', 24)]: game(24),
    [albumKey]: JSON.stringify({ ...JSON.parse(island), tide: 99 })
  }
  assert.deepEqual(read(data), { available: true, counts: { post: 2, puzzle: 1, sky: 1, chess: 1, island: 0 } })
})

test('Oversized, broken or missing saves are ignored independently of storage availability', () => {
  const padded = ' '.repeat(40001)
  assert.deepEqual(read({
    [post]: padded + '[3]', [puzzle('bakery', 6)]: padded + game(6), [chess]: padded + '["quay"]',
    [albumKey]: padded + island, [sky('cross')]: padded + '1'
  }), { available: true, counts: zero })
  for (const raw of ['{', 'null', '{}', true, 1]) {
    assert.deepEqual(readProgress(() => raw), { available: true, counts: zero })
  }
  assert.deepEqual(readProgress(key => {
    if (key === albumKey) throw new Error('storage disabled')
    return key === post ? '[3]' : null
  }), { available: false, counts: zero })
})
