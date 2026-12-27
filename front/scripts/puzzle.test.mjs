import assert from 'node:assert/strict'
import test from 'node:test'
import { clockText, cutPuzzle, height, levels, newGame, readGame, shuffled, slotAt, width } from '../src/views/Puzzle/puzzle.js'
import { rasterType, cropArea } from '../src/views/Puzzle/photo.js'
import { createShelf } from '../src/views/Puzzle/shelf.js'

function sides(path) {
  // Traverse clockwise from top left. A matching edge must have identical
  // control points in reverse order, even at the neck of a tab.
  const commands = path.match(/[MLC][0-9. ]+/g)
  assert.equal(commands.length, 5)
  let previous
  return commands.map(command => {
    const coords = command.slice(1).split(' ').map(Number)
    const points = []
    if (previous) points.push(previous)
    for (let i = 0; i < coords.length; i += 2) points.push(coords.slice(i, i + 2))
    previous = points.at(-1)
    return points
  }).slice(1)
}

test('each cut stays in bounds with complementary Bézier tabs and flat borders', () => {
  for (const { count, columns, rows } of levels) {
    for (const seed of [0, 1, 27, 4294967295]) {
      const { pieces } = cutPuzzle(count, seed)
      const seams = pieces.map(piece => sides(piece.path))
      assert.equal(pieces.filter(p => p.edge).length, 2 * (columns + rows) - 4)
      for (const { id, x, y } of pieces) {
        const [top, right, bottom, left] = seams[id]
        assert.equal(slotAt(x, y, { width, height, top: 0, left: 0 }, columns, rows), id)
        if (id < columns) assert.deepEqual(top.map(p => p[1]), [0, 0])
        else assert.deepEqual(top, seams[id - columns][2].slice().reverse())
        if (id % columns === 0) assert.deepEqual(left.map(p => p[0]), [0, 0])
        else assert.deepEqual(left, seams[id - 1][1].slice().reverse())
        if (id % columns === columns - 1) assert.deepEqual(right.map(p => p[0]), [width, width])
        if (id >= count - columns) assert.deepEqual(bottom.map(p => p[1]), [height, height])
      }
    }
  }
})

test('Headbreaker reconnects a restored partial game in any order and rejects wrong or repeated placements', () => {
  for (const { count } of levels) {
    for (let seed = 0; seed < 25; seed++) {
      const game = { ...newGame(count), seed }
      let board = cutPuzzle(count, seed)
      for (const id of game.order) {
        assert.equal(board.solved(), false)
        assert.equal(board.place(id, (id + 1) % count), false)
        assert.equal(board.place(id, -1), false)
        assert.equal(board.place(id, id), true)
        assert.equal(board.place(id, id), false)
        game.placed.push(id)
        if (game.placed.length === Math.floor(count / 2)) {
          const restored = readGame(JSON.stringify(game), count)
          assert.deepEqual(restored, game)
          const before = board.pieces
          board = cutPuzzle(count, restored.seed)
          assert.deepEqual(board.pieces, before)
          for (const applied of restored.placed) assert.equal(board.place(applied, applied), true)
        }
      }
      assert.equal(board.solved(), true)
    }
  }
})

test('bad storage cannot provide duplicate, stale-difficulty or tampered tiles', () => {
  const game = newGame(6)
  for (const data of [null, '', '{', [], 'x'.repeat(10000)]) assert.equal(readGame(data, 6), undefined)
  for (const patch of [
    { seed: -1 }, { order: [1, 2, 3, 4, 5, 5] }, { order: [0, 1, 2, 3, 4, 5.1] },
    { placed: [3, 3] }, { placed: [-1] }, { placed: [6] }, { placed: game.order },
    { elapsed: -9 }, { hints: '0' }, { best: null }, { misses: {} }
  ]) assert.equal(readGame(JSON.stringify({ ...game, ...patch }), 6), undefined)
  assert.equal(readGame(JSON.stringify(game), 12), undefined)
  assert.deepEqual(readGame(JSON.stringify({ ...game, url: 'ignored', source: 'not saved' }), 6), game)
  assert.equal(newGame(6, { ...game, elapsed: 123, best: 1567 }).best, 1567)
})

test('private progress only goes to the page and never touches browser storage', () => {
  const shelf = createShelf(['bakery'])
  const game = newGame(12)
  shelf.remember('local', 12)
  shelf.save('local', 12, game)
  assert.deepEqual(shelf.read('local', 12), game)
  assert.equal(shelf.available.value, true)
  assert.equal(createShelf([]).read('local', 12), undefined)
})

test('only unfinished temporary placements need leave protection across difficulty changes', () => {
  const shelf = createShelf([])
  const six = newGame(6)
  const twelve = newGame(12)
  six.hints++
  shelf.save('local', 6, six)
  assert.equal(shelf.unsaved, false)
  six.placed.push(1)
  shelf.save('local', 6, six)
  assert.equal(shelf.unsaved, true)
  twelve.placed.push(3)
  shelf.save('local', 12, twelve)
  shelf.save('local', 6, newGame(6))
  assert.equal(shelf.unsaved, true)
  twelve.placed = [...twelve.order]
  twelve.best = 10000
  shelf.save('local', 12, twelve)
  assert.equal(shelf.unsaved, false)
})

test('photo input accepts only known raster signatures and aspect-fill crops follow the slider', () => {
  assert.equal(rasterType([255, 216, 255]), 'image/jpeg')
  assert.equal(rasterType([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png')
  assert.equal(rasterType(Buffer.from('RIFF1234WEBP')), 'image/webp')
  assert.equal(rasterType(Buffer.from('<svg></svg>')), '')
  assert.deepEqual(cropArea(1260, 1260, 50), [0, 210, 1260, 840])
  assert.deepEqual(cropArea(2100, 840, 100), [840, 0, 1260, 840])
})

test('scaled mouse and touch coordinates never wrap to another row outside the board', () => {
  const rect = { left: 40, top: 140, width: 276, height: 184 }
  assert.equal(slotAt(40, 140, rect, 4, 3), 0)
  assert.equal(slotAt(315.9, 323.9, rect, 4, 3), 11)
  assert.equal(slotAt(316, 140, rect, 4, 3), -1)
  assert.equal(slotAt(200, 130, rect, 4, 3), -1)
  assert.equal(slotAt(30, 260, rect, 4, 3), -1)
  assert.equal(clockText(63321), '01:03')
  assert.equal(clockText(6000000), '100:00')
  const order = [0, 1, 2, 3]
  assert.deepEqual(shuffled(order, () => 0), [1, 2, 3, 0])
  assert.deepEqual(order, [0, 1, 2, 3])
  assert.deepEqual(shuffled([1, 2], () => .999), [2, 1])
})
