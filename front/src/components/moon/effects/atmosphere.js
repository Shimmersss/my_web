import { tau, cycle, fade, random, line, illuminate, oval, sprite } from './motifs.js'

function shaft(ctx, x, y, dx, dy, startWidth, endWidth, color, intensity) {
  const light = ctx.createLinearGradient(x, y, x + dx, y + dy)
  light.addColorStop(0, color + 'aa')
  light.addColorStop(.25, color)
  light.addColorStop(1, color + '00')
  ctx.fillStyle = light
  ctx.globalAlpha = intensity
  ctx.beginPath()
  const length = Math.hypot(dx, dy) || 1, nx = dy / length, ny = -dx / length
  ctx.moveTo(x - nx * startWidth, y - ny * startWidth)
  ctx.lineTo(x + nx * startWidth, y + ny * startWidth)
  ctx.lineTo(x + dx + nx * endWidth, y + dy + ny * endWidth)
  ctx.lineTo(x + dx - nx * endWidth, y + dy - ny * endWidth)
  ctx.fill()
}

export function veil(ctx, cue, score, t) {
  const { object, x, y, spread: w, height: h } = cue
  const [main, accent] = score.palette
  const angle = t * tau
  const sin = Math.sin(angle)
  const strength = .5 + sin * .37
  const seed = score.seed
  switch (object) {
    case 'aurora':
      for (let i = 0; i < 79; i++) {
        const z = i / 78, px = x + w * (z - .5)
        const offset = Math.sin(tau * z + angle) + .43 * Math.cos(z * 19 - angle)
        const height = h * (.64 + .2 * Math.sin(z * 9 + angle * 2))
        shaft(ctx, px, y + offset * 8, Math.cos(z * 3 + angle) * 7, -height, 1.1, 1.6,
          z < .52 ? main : accent, .11 + .1 * Math.sin(i * 1.32 + angle) ** 2)
      }
      break
    case 'beacon':
      for (let i = 0; i < 8; i++) {
        shaft(ctx, x, y, w * (.95 - i / 42), sin * h, 1, (i + 1) * .94, main, .068)
      }
      illuminate(ctx, x, y, 14, main, .85)
      break
    case 'rays':
    case 'prism':
      for (let i = 0; i < 13; i++) {
        const z = i / 12, c = object === 'prism' ? ['#ff8c9d', '#fff891', '#87fff3', '#b48cff'][i % 4] : main
        const drift = Math.sin(angle + i * .6)
        shaft(ctx, x + w * (z - .5) * .42, y, (z - .5) * w + drift * 8 - w * .14, h, .38 + random(seed + i), 2 + i % 4, c, .12 + .07 * drift)
      }
      break
    case 'mist':
    case 'ink':
    case 'breath': {
      const breath = object === 'breath'
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1, .58)
      if (object === 'ink') ctx.globalCompositeOperation = 'source-over'
      for (let i = 0; i < 19; i++) {
        const p = cycle(t * (breath ? 2 : 1) + random(seed + i))
        const px = w * (p - (breath ? 0 : .5))
        const py = h * ((breath ? -p : .5 * Math.cos(i * 21 + angle)) + .17 * Math.sin(angle * 2 + i))
        const color = object === 'ink' ? '#243456' : object === 'mist' ? accent : '#fff5e0'
        illuminate(ctx, px, py, h * (.22 + .63 * p), color, fade(p) * .235)
      }
      ctx.restore()
      break
    }
    case 'constellation': {
      let from
      for (let i = 0; i < 9; i++) {
        const px = x + (i / 8 - .5) * w
        const py = y + (random(seed + i) - .5) * h + Math.sin(angle + i) * 1.7
        const phase = cycle(t * 2 - i * .063)
        if (from) line(ctx, main, .62 * fade(phase), .2, ...from, px, py)
        sprite(ctx, 'star', px, py, 1.16 + .81 * Math.cos(phase * tau), i % 2 ? accent : main, .8, angle)
        from = [px, py]
      }
      break
    }
    case 'warp':
      for (let i = 0; i < 38; i++) {
        const a = tau * random(seed + 8 * i), p = cycle(random(seed + i) + t * 3)
        const dx = Math.cos(a) * w * .5, dy = Math.sin(a) * h * .5
        const radius = .19 + .96 * p * p, head = radius + .18 * p
        line(ctx, i % 2 ? main : accent, fade(p) * .68, .11 + .27 * p, x + dx * radius, y + dy * radius, x + dx * head, y + dy * head)
      }
      break
    case 'balance':
      for (const side of [-1, 1]) {
        const px = x + side * w * .5, py = y + h * sin * side * .27
        line(ctx, main, .7, .22, x, y - h * 2, px, py)
        oval(ctx, px, py, 4.5, 1.5, accent, .82, .38, 0, Math.PI)
        illuminate(ctx, px, py, 6, main, side === 1 ? strength : 1 - strength)
      }
      break
    case 'moon': {
      const sweep = -.54 + .14 * sin
      oval(ctx, x, y, w, h, main, .78, .58, sweep, sweep + 1.52 + strength)
      const a = angle - .4
      sprite(ctx, 'star', x + Math.cos(a) * w, y + Math.sin(a) * h, 2.3, main, .91, a)
      illuminate(ctx, x, y, w * 1.62, main, strength * .44)
      break
    }
    case 'wind':
    case 'sand':
      for (let i = 0; i < (object === 'wind' ? 12 : 54); i++) {
        const k = seed + i
        const p = cycle(t * (1 + i % 2) + random(k))
        const px = x + (p - .5) * w, py = y + h * ((random(k + 50) - .5) * .8 + .16 * Math.sin(angle + p * 6 + i))
        const a = fade(p) * random(k + 70) * .74
        if (object === 'sand') {
          sprite(ctx, 'dust', px, py, .19 + random(k + 18) * .22, main, a)
          line(ctx, main, a, .17, px, py, px - 2, py - .32)
        } else {
          ctx.strokeStyle = main
          ctx.globalAlpha = a * .84
          ctx.lineWidth = .2
          ctx.beginPath()
          ctx.moveTo(px - 20, py + 4)
          ctx.quadraticCurveTo(px - 6, py - 2, px, py)
          ctx.stroke()
        }
      }
      break
    case 'ash':
    case 'spray':
      for (let i = 0; i < 46; i++) {
        const k = seed + i * 3, p = cycle(random(k) + t * (object === 'ash' ? 1 : 3))
        const width = w * (random(k + 1) - .5), height = (.36 + .64 * random(k + 2)) * h
        const px = x + width * (.14 + .94 * p)
        const py = y - height * (object === 'ash' ? p : 3.1 * p * (1 - p))
        sprite(ctx, object === 'ash' ? 'ember' : 'drop', px, py, .53 * (1 - p * .48), i % 3 ? main : accent, fade(p) * .83, p * tau)
      }
  }
}

export function wave(ctx, cue, score, t) {
  for (let i = 0; i < 3; i++) {
    const p = cycle(t * 2 + i / 3)
    const rx = cue.radius * p, ry = rx * cue.flatten
    const opacity = fade(p) * (1 - p) * .9
    oval(ctx, cue.x, cue.y, rx, ry, score.palette[0], opacity * .7, .22)
    oval(ctx, cue.x, cue.y, rx, ry, score.palette[1], opacity, .49, .14, 2.42)
  }
}

export function mirror(ctx, cue, score, t) {
  for (let i = 0; i < 36; i++) {
    const z = i / 36, phase = (t * 3 + random(score.seed + i)) * tau
    const x = cue.x + cue.width * (random(i + 21) - .5 + .23 * Math.cos(phase)) * (.25 + z)
    const y = cue.y + z * cue.depth + .32 * Math.sin(phase)
    const w = (.02 + .24 * z) * cue.width * (.86 + .51 * Math.cos(phase))
    line(ctx, score.palette[i % 2], .5 + .43 * Math.sin(phase), .17 + .25 * z, x - w, y, x + w, y)
  }
}
