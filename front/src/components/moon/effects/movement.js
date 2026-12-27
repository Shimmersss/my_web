import { tau, cycle, fade, random, line, illuminate, oval, sprite, bezier } from './motifs.js'

const rising = new Set(['bubble', 'ember', 'firefly', 'spark', 'seed', 'stone'])
const scale = {
  ember: .4, snow: .48, seed: .42, firefly: .59, spark: .32, dust: .32,
  bubble: 1.3, flake: 1.4, paper: 2.35, feather: 2.5, maple: 1.78, shard: 1.81, stone: 1.43
}
export function sky(ctx, cue, score, t) {
  const { start, end, wind, top, bottom, object, count } = cue
  const reverse = rising.has(object) && bottom > top
  for (let i = 0; i < count; i++) {
    const k = score.seed + 13 * i
    const r = random(k + 2)
    const turns = object === 'rain' ? 7 + i % 3 : object === 'firefly' ? 1 : 1 + i % 2
    const p = cycle(random(k) + t * turns)
    const phase = 2 * t + r
    const size = (scale[object] || 1.35) * (.34 + .88 * r)
    const y = top + (bottom - top) * (reverse ? 1 - p : p)
    const x = start + (end - start) * random(k + 1) + wind * (p - .5) + Math.sin((p + phase) * tau) * (object === 'rain' ? 0 : 2 + r * 3)
    const color = score.palette[i % 3 === 0 ? 1 : 0]
    const alpha = fade(p) * (.49 + .42 * Math.sin(phase * tau) ** 2)
    if (object === 'rain') {
      line(ctx, color, alpha * .62, .12 + .1 * r, x, y, x + wind * .054, y + 3 + 5 * r)
    } else sprite(ctx, object, x, y, size, color, alpha, (p + r) * tau, phase)
  }
}

export function trace(ctx, cue, score, t) {
  const { path, object, phase } = cue
  const [main, accent] = score.palette
  const liquid = object === 'water' || object === 'silk'
  const speed = object === 'meteor' ? 2 : liquid ? 3 : 1
  const head = cycle(t + phase)
  const progress = cycle(head * speed)
  const hue = object === 'water' ? accent : main
  if (liquid) {
    ctx.beginPath()
    ctx.moveTo(path[0], path[1])
    ctx.bezierCurveTo(...path.slice(2))
    ctx.globalAlpha = .48
    ctx.strokeStyle = hue
    ctx.lineWidth = object === 'silk' ? .55 : .35
    ctx.stroke()
  }

  const count = object === 'gull' ? 5 : object === 'glyph' ? 8 : object === 'fish' ? 4 : 27
  for (let i = count - 1; i >= 0; i--) {
    const k = i * 7 + score.seed
    const u = i / count
    // A trail may still be reaching the horizon after its head has started the next pass.
    const p = cycle(progress - u * (liquid || object === 'glyph' ? 1 : .38))
    if (p <= 0 || p >= 1) continue
    const [x, y] = bezier(path, p)
    const [ax, ay] = bezier(path, p + .01)
    const angle = Math.atan2(ay - y, ax - x)
    const lift = Math.sin(p * tau * 3 + u * 7)
    const opacity = fade(p) * (1 - .64 * u)
    if (object === 'gull' || object === 'fish' || object === 'glyph') {
      const mid = Math.abs(.5 - u)
      const size = object === 'glyph' ? 1.65 : (3.35 - mid * 2)
      sprite(ctx, object, x, y + Math.sin(i * 11) * 4, size, i % 2 ? accent : hue, opacity, object === 'gull' ? 0 : angle, t * 8 + i)
    } else if (['meteor', 'water', 'silk', 'thread', 'spark'].includes(object)) {
      const w = object === 'silk' ? 1.25 : .51
      const offset = object === 'silk' ? Math.sin(t * tau * 3 + p * 21) * 1.8 : 0
      line(ctx, hue, opacity * (1 - u), w * (1 - u * .62), x, y + offset, ax, ay + offset)
      if (i % 4 === 0) illuminate(ctx, x, y + offset, i === 0 ? 4 : 1.4, hue, opacity * .73)
      if (i === 0) sprite(ctx, 'star', x, y, liquid ? 1.25 : 2.3, '#fffbd5', opacity, angle)
    } else if (i === 0) {
      sprite(ctx, object, x, y, object === 'dust' || object === 'firefly' ? .99 : 3.47, main, opacity, angle, t * 14)
    } else if (object !== 'leaf' && object !== 'maple') {
      sprite(ctx, 'dust', x, y + (random(k) - .5) * 8 * u + lift * u, .11 + random(k + 1) * .37, accent, opacity * (1 - u))
    }
  }
}

export function ring(ctx, cue, score, t) {
  const { x, y, rx, ry, tilt, object, speed } = cue
  const [main, second] = score.palette
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt * tau / 360)
  const theta = (t * speed - .25) * tau
  const curves = ['planet', 'gear', 'orbit', 'mirror', 'seal', 'solstice'].includes(object)
  if (curves) {
    oval(ctx, 0, 0, rx, ry, main, .35, .22)
    oval(ctx, 0, 0, rx, ry, main, .78, .52, theta - .82, theta)
  }
  if (object === 'gear' || object === 'seal') {
    ctx.rotate(theta)
    oval(ctx, 0, 0, rx * .82, ry * .82, second, .51, .18)
    const ticks = object === 'seal' ? 8 : rx > 12 ? 36 : 18
    for (let i = 0; i < ticks; i++) {
      ctx.rotate(tau / ticks)
      line(ctx, main, .6, i % 3 ? .35 : .56, 0, ry * .87, 0, ry * 1.04)
      if (i % 3 === 0) sprite(ctx, object === 'seal' ? 'glyph' : 'star', 0, ry * .78, 1.24, second, .84)
    }
  } else if (object === 'orbit' || object === 'mirror') {
    for (let i = 0; i < 46; i++) {
      const a = theta - i * .026
      sprite(ctx, 'dust', Math.cos(a) * rx, Math.sin(a) * ry, .64 - i * .012, i % 4 ? main : second, .93 - i * .02)
      if (object === 'mirror') sprite(ctx, 'dust', -Math.cos(a) * rx, -Math.sin(a) * ry, .47, second, .87 - i * .018)
    }
  } else {
    const n = object === 'planet' ? 3 : object === 'fish' ? 5 : object === 'season' ? 4 : 12
    for (let i = 0; i < n; i++) {
      const a = theta + i * tau / n
      const z = .5 + .5 * Math.sin(a)
      const px = Math.cos(a) * rx, py = Math.sin(a) * ry
      const style = object === 'solstice' ? (i < n / 2 ? 'flake' : 'ember')
        : object === 'season' ? ['petal', 'leaf', 'maple', 'flake'][i] : object
      const color = object === 'solstice' ? (i < n / 2 ? main : second) : i % 2 ? second : main
      const angle = Math.atan2(ry * Math.cos(a) * speed, -rx * Math.sin(a) * speed)
      const r = object === 'fish' ? 3.3 : object === 'season' ? 3 : object === 'planet' ? 1.65 : 1.48
      sprite(ctx, style, px, py, r * (.54 + z * .67), color, .5 + .42 * z, angle, i + t * 5)
      if (i === 0 || object === 'season') illuminate(ctx, px, py, 5.2, color, .49)
    }
  }
  ctx.restore()
}

export function fracture(ctx, cue, score, t) {
  const { x, y, endX, endY, phase } = cue
  const p = cycle(t + phase)
  if (p > .56) return
  let px = x, py = y
  for (let i = 1; i <= 16; i++) {
    const u = i / 16, k = score.seed + i * 41
    const qx = x + u * (endX - x) + Math.sin(u * Math.PI) * 7 * (random(k) - .5)
    const qy = y + u * (endY - y)
    const opacity = fade(Math.max(0, (p - u * .13) * 2.6))
    if (opacity > 0) {
      line(ctx, score.palette[0], opacity * .29, 1.28, px, py, qx, qy)
      line(ctx, '#fff9dd', opacity * .93, .33, px, py, qx, qy)
      if (i % 4 === 0) line(ctx, score.palette[1], opacity * .72, .24, px, py, px - 4, py + 5)
      illuminate(ctx, qx, qy, 4.2, score.palette[0], opacity * .38)
    }
    px = qx
    py = qy
  }
}
