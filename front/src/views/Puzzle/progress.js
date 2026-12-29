export const prefix = 'shimmer.puzzle.v1.'

export const sceneList = [
  { id: 'bakery', title: '面包店的早晨' },
  { id: 'winter', title: '初雪来信' },
  { id: 'sunset', title: '落日航线' },
  { id: 'day', title: '晴空列车', right: true },
  { id: 'night', title: '月下站台', right: true },
  { id: 'midnight', title: '星夜海湾' }
]

export const levels = [[3, 2], [4, 3], [6, 4], [7, 5]].map(([columns, rows]) => ({
  columns, rows, count: columns * rows
}))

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
