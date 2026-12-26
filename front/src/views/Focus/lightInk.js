import { glow, star } from '../../utils/coast.js'

export const inks = [
  { name: '星蓝', color: '#70d5ff' },
  { name: '琥珀', color: '#ffbe50' },
  { name: '蔷薇', color: '#ff8da6' },
]
export const maxStrokes = 36

// Strokes are immutable once committed. The history only copies references.
// A clear operation is one reversible step, even after reopening the editor.
export function inkHistory(existing = []) {
  return {
    lines: existing.slice(),
    undo: existing.map((_, index) => existing.slice(0, index)),
    redo: [],
  }
}

export function editInk(state, action, line) {
  if (action === 'undo' || action === 'redo') {
    const stack = state[action]
    if (!stack.length) return
    return {
      lines: stack.at(-1),
      undo: action === 'undo' ? state.undo.slice(0, -1) : [...state.undo, state.lines],
      redo: action === 'redo' ? state.redo.slice(0, -1) : [...state.redo, state.lines],
    }
  }
  if (action === 'draw' && (!line?.points?.length || state.lines.length >= maxStrokes)) return
  if (action === 'clear' && !state.lines.length) return
  if (action !== 'draw' && action !== 'clear') return
  return {
    lines: action === 'draw' ? [...state.lines, line] : [],
    undo: [...state.undo.slice(-63), state.lines],
    redo: []
  }
}

export function sampleInk(line, x, y) {
  const p = line.points
  const last = p.at(-1)
  if (last && Math.hypot(last.x - x, last.y - y) < 3) return
  // Downsample unusually long strokes while retaining both ends.
  if (p.length >= 768) line.points = p.filter((_, i) => i % 2 === 0 || i === p.length - 1)
  line.points.push({ x, y })
}

export function paintInk(ctx, lines, width, height) {
  const unit = Math.min(width, height) / 960
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const { color, points } of lines) {
    if (!points.length) continue
    const sparks = [points[0]]
    if (points.length > 1) {
      ctx.beginPath()
      ctx.moveTo(points[0].x, points[0].y)
      let distance = 0
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i]
        ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
        distance += Math.hypot(a.x - b.x, a.y - b.y)
        if (distance > 127 * unit && sparks.length < 95) {
          sparks.push(b)
          distance = 0
        }
      }
      ctx.lineTo(points.at(-1).x, points.at(-1).y)
      if (distance > 39 * unit) sparks.push(points.at(-1))
      for (const [weight, ink] of [[15, color + '26'], [8, color + '70'], [4, color], [1.8, '#fffdeb']]) {
        ctx.lineWidth = weight * unit
        ctx.strokeStyle = ink
        ctx.stroke()
      }
    }
    sparks.forEach(({ x, y }, i) => {
      const size = unit * (points.length === 1 ? 21 : (i % 3 === 0 ? 10 : 6))
      glow(ctx, x, y, size * 4, color + 'd9')
      star(ctx, x, y, size * 1.1, size * 1.55, color)
      star(ctx, x, y, size * .83, size * 1.3, '#fffbe9')
    })
  }
  ctx.restore()
}
