import Manufacturer from 'headbreaker/src/manufacturer.js'
import anchors from 'headbreaker/src/anchor.js'
import inserts from 'headbreaker/src/insert.js'
import spatial from 'headbreaker/src/spatial-metadata.js'
import validators from 'headbreaker/src/validator.js'

// One coordinate space for the tray, the dragged piece and the board. Each cut
// divides evenly, including the 7 by 5 layout, so a snap is exact at any DPR.
export const width = 1260
export const height = 840
export const levels = [[3, 2], [4, 3], [6, 4], [7, 5]].map(([columns, rows]) => ({
  columns, rows, count: columns * rows
}))

export function shuffled(items, random = Math.random) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; --i) {
    const other = Math.floor(random() * (i + 1))
    ;[copy[i], copy[other]] = [copy[other], copy[i]]
  }
  if (copy.length > 1 && copy.every((item, i) => item === items[i])) copy.push(copy.shift())
  return copy
}

function seeded(seed) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Symmetric Béziers give each insert a narrow neck. The opposite edge is
// traversed backwards with its complementary insert, along the same curve.
function edge(x, y, dx, dy, insert, size) {
  if (insert.isNone()) return 'L' + (x + dx) + ' ' + (y + dy)
  const sign = insert.isTab() ? 1 : -1
  const nx = Math.sign(dy) * sign
  const ny = -Math.sign(dx) * sign
  const point = (t, depth) => [
    x + t * dx + nx * size * depth,
    y + t * dy + ny * size * depth
  ]
  return 'C' + [
    point(.23, .025), point(.475, -.09), point(.422, .046),
    point(.38, .14), point(.382, .218), point(.5, .218),
    point(.618, .218), point(.62, .14), point(.578, .046),
    point(.525, -.09), point(.77, .025), point(1, 0)
  ].flat().map(n => Math.round(n * 1000) / 1000).join(' ')
}

function tile(piece, id) {
  const { x: w, y: h } = piece.diameter
  const { x, y } = piece.metadata.targetPosition
  const size = Math.min(w, h)
  const left = x - w / 2
  const top = y - h / 2
  const margin = .24 * size
  const path = 'M' + left + ' ' + top +
    edge(left, top, w, 0, piece.up, size) +
    edge(left + w, top, 0, h, piece.right, size) +
    edge(left + w, top + h, -w, 0, piece.down, size) +
    edge(left, top + h, 0, -h, piece.left, size) + 'Z'
  return {
    id, path, x, y, edge: piece.inserts.some(insert => insert.isNone()),
    viewBox: [left - margin, top - margin, w + 2 * margin, h + 2 * margin].join(' '),
    dragWidth: (w + 2 * margin) / width
  }
}

export function cutPuzzle(count, seed) {
  const { columns, rows } = levels.find(level => level.count === count)
  const generator = new Manufacturer()
  const random = seeded(seed)
  const insert = () => random() < .5 ? inserts.Tab : inserts.Slot
  generator.withDimensions(columns, rows)
  const radius = { x: width / columns / 2, y: height / rows / 2 }
  generator.withHeadAt(anchors.Anchor.import(radius))
  generator.withStructure({ pieceRadius: radius })
  generator.withInsertsGenerator(insert)
  const puzzle = generator.build()
  puzzle.attachValidator(new validators.PuzzleValidator(spatial.solved))

  // Manufacturer uses one vertical sequence per row. Vary it per column too.
  const pieces = puzzle.pieces.map((part, id) => {
    if (id >= columns) part.up = puzzle.pieces[id - columns].down.complement()
    if (id < count - columns) part.down = insert()
    part.metadata.targetPosition = part.centralAnchor.asVector()
    // Keep loose pieces apart and well away from all natural anchors.
    part.relocateTo(-width * (id + 1), -height)
    return tile(part, id)
  })
  function place(id, slot) {
    if (!Number.isInteger(id) || !Number.isInteger(slot)) return false
    const part = puzzle.pieces[id]
    const target = puzzle.pieces[slot]?.metadata.targetPosition
    if (!part || !target || spatial.absolutePosition(part)) return false
    const previous = part.centralAnchor.copy()
    part.relocateTo(target.x, target.y)
    if (!spatial.absolutePosition(part)) {
      part.recenterAround(previous)
      return false
    }
    part.drop()
    return true
  }
  return { pieces, columns, rows, place, solved: () => puzzle.isValid() }
}

export function newGame(count, previous) {
  return {
    seed: Math.floor(Math.random() * 4294967296),
    order: shuffled(Array.from({ length: count }, (_, i) => i)),
    placed: [], elapsed: 0, misses: 0, hints: 0,
    best: previous?.best || 0
  }
}

export function readGame(raw, count) {
  if (typeof raw !== 'string' || raw.length > 2048) return
  let saved
  try { saved = JSON.parse(raw) } catch { return }
  const indexes = list => Array.isArray(list) && list.length <= count &&
    list.every(id => Number.isInteger(id) && id >= 0 && id < count) &&
    new Set(list).size === list.length
  const duration = n => Number.isInteger(n) && n >= 0 && n <= 365 * 86400000
  if (!saved || !indexes(saved.order) || saved.order.length !== count || !indexes(saved.placed)) return
  const { seed, order, placed, elapsed, misses, hints, best } = saved
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
    ![elapsed, best, misses, hints].every(duration) || (placed.length === count && !best)) return
  return { seed, order, placed, elapsed, misses, hints, best }
}

export function clockText(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000)
  const pad = n => String(n).padStart(2, '0')
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)
}

export function slotAt(clientX, clientY, rect, columns, rows) {
  const x = (clientX - rect.left) / rect.width
  const y = (clientY - rect.top) / rect.height
  if (x >= 0 && x < 1 && y >= 0 && y < 1) return Math.floor(y * rows) * columns + Math.floor(x * columns)
  return -1
}
