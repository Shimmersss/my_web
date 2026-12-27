import { tau, cycle, random, illuminate, shine, sprite, oval } from './motifs.js'
import { sky, trace, ring, fracture } from './movement.js'
import { veil, wave, mirror } from './atmosphere.js'

const artists = {
  sky, trace, ring, fracture, veil, wave, mirror,
  glow(ctx, c, s, t) {
    const pulse = .5 + .5 * Math.cos((t * 3 + c.phase) * tau)
    illuminate(ctx, c.x, c.y, c.radius * (.82 + .28 * pulse), s.palette[0], .22 + .53 * pulse)
    sprite(ctx, 'star', c.x, c.y, .18 * c.radius * (.5 + pulse), s.palette[1], .72, t * tau)
  },
  light(ctx, c, s, t) {
    shine(ctx, c.x, c.y, c.radius, s.palette[0], .63 + .32 * Math.sin(t * 2 * tau), t * Math.PI / 2 + c.rotation)
  }
}

export function paint(ctx, score, seconds, touch) {
  const t = cycle(seconds / score.seconds)
  const { width, height } = ctx.canvas
  ctx.setTransform(width / 100, 0, 0, height / 150, 0, 0)
  ctx.clearRect(0, 0, 100, 150)
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighter'
  for (const c of score.cues) artists[c.kind](ctx, c, score, t)
  // A touch on the card illuminates the point of contact without rotating its frame.
  if (!touch) return
  const p = (seconds - touch.time) / 1.42
  if (p < 0 || p > 1) return
  const k = 1 - (1 - p) ** 3
  const { x, y } = touch
  const col = score.palette
  illuminate(ctx, x, y, 24 * k, col[0], 1 - p)
  oval(ctx, x, y, 30 * k, 30 * k, col[1], (1 - p) ** 2 * .61, .38)
  for (let i = 0; i < 19; i++) {
    const a = tau * i / 19
    const r = k * 30 * (.55 + .53 * random(i + score.seed))
    sprite(ctx, i % 4 ? 'spark' : 'star', x + r * Math.cos(a), y + r * Math.sin(a) + p * p * 5,
      (i % 4 ? .58 : 1.93) * (1 - p), col[i % 2], (1 - p) ** 2, p * tau)
  }
}
