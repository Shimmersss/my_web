import { fly } from './flight.js'

// Start with a playable arc, then use its path through the real Matter world
// to place the stamps and the postbox. Columns: wind, angle, power, optional
// springboard centre and tilt. Different periods vary the delivery points.
const paths = [
  [-3, 42, 73], [2, 55, 45, 566, -3], [3, 60, 64], [-2, 31, 54, 520, -4],
  [-4, 46, 76], [4, 37, 46, 530, 1], [1, 55, 67], [3, 65, 47, 492, -8],
  [-2, 50, 72], [1, 46, 49, 530, 1], [4, 37, 66], [-3, 25, 60, 560, -5],
  [-1, 46, 69], [2, 37, 48, 566, -3], [2, 60, 67], [4, 60, 43, 530, 1]
]

export function dailyMail(day) {
  const seed = Math.abs(Math.floor(Date.parse(day) / 86400000))
  const [wind, angle, power, x, tilt] = paths[seed % paths.length]
  const rafts = x ? [{ x, y: 433, width: 174, tilt }] : []
  const aim = { angle, power }
  const { frames } = fly({ wind, rafts, stamps: [], walls: [], box: { x: 1200, y: 400 } }, aim)
  const point = at => {
    const frame = frames.find(p => p.x >= at)
    return { x: Math.round(frame.x), y: Math.round(frame.y) }
  }
  const target = point(785 + seed * 23 % 51)
  const ridge = point(460 + seed * 29 % 93)
  const level = {
    name: '今日加急', sky: seed % 3, wind, rafts,
    box: { x: target.x + 50, y: target.y },
    stamps: [point(300 + seed * 19 % 71), point(665 + seed * 31 % 61)],
    start: { angle: 42, power: 57 },
    walls: x ? [] : [{ x: ridge.x, top: ridge.y + 58 + seed % 44, width: 78 }],
    balloon: x ? { x, y: 124 + seed % 59 } : undefined,
    tip: x ? '从气球下方穿过，借浮台跳向邮筒。' : '顺着邮票的弧线飞，越过石堤。',
    letter: '加急信收到了。明天换一条航线见！'
  }
  return { level, aim }
}

export const dailyKey = 'shimmer.sea-post.daily.v1'
export function readDaily(value) {
  try {
    const { day, score } = JSON.parse(value)
    if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      new Date(day).toISOString().slice(0, 10) === day &&
      Number.isInteger(score) && score >= 1 && score <= 3) return { day, score }
  } catch { /* Ignore malformed or unavailable scores. */ }
  return { day: '', score: 0 }
}
