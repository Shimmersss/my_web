// Small sprites are vector shapes so the same choreography can be shown on a phone or projected.
export const tau = Math.PI * 2
export const cycle = n => n - Math.floor(n)
export const fade = p => Math.max(0, Math.min(1, p * 6, (1 - p) * 6))
export function random(seed) {
  let n = Math.imul(seed | 0, 0x9e3779b1)
  n ^= n >>> 16
  n = Math.imul(n, 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function line(ctx, color, alpha, weight, x, y, ex, ey) {
  ctx.strokeStyle = color
  ctx.lineWidth = weight
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha))
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(ex, ey)
  ctx.stroke()
}
export function oval(ctx, x, y, rx, ry, color, alpha, width = 0, start = 0, end = tau) {
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha))
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, start, end)
  if (width) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  } else {
    ctx.fillStyle = color
    ctx.fill()
  }
}

export function illuminate(ctx, x, y, radius, color, alpha) {
  if (alpha < .003 || radius < .005) return
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(.26, color + '8c')
  gradient.addColorStop(.64, color + '22')
  gradient.addColorStop(1, color + '00')
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// These outlines fit in a unit circle, except for glints and the swept wings.
const outlines = {
  star: 'M0 -1.55 Q.1 -.12 1 0 Q.1 .12 0 1.55 Q-.1 .12 -1 0 Q-.1 -.12 0 -1.55',
  drop: 'M0 -1 Q-1.14 .64 0 .88 Q1.14 .64 0 -1',
  maple: 'M0 1 L-.08 .56 -.65 .7 -.5 .44 -1 -.1 -.56 -.1 -.65 -.55 -.21 -.3 0 -1 .23 -.3 .63 -.61 .55 -.1 .98 -.05 .46 .41 .62 .69 .07 .56 Z',
  leaf: 'M-.92 .51 Q-.55 -.98 1 -.65 Q.58 .77 -.92 .51',
  petal: 'M-.84 .52 Q-.76 -.48 -.08 -.73 Q.43 -.96 .56 -.65 L.52 -.33 .91 -.29 Q.99 .53 -.84 .52',
  rose: 'M-.34 .66 C-1 .21 -.89 -1 .01 -.65 C.88 -1 .99 .24 .33 .66 Q.05 .44 -.34 .66',
  feather: 'M-.2 1 Q-1 .14 -.4 -.68 L-.2 -.53 -.21 -.83 .26 -1.4 Q.7 -.71 .43 -.15 L.14 .04 .43 .04 Q.25 .84 -.2 1',
  shard: 'M0 -1 L.51 -.32 .38 .29 0 1 -.47 .24 -.37 -.4Z',
  stone: 'M-.9 -.55 .42 -.75 .97 -.14 .56 .82 -.42 .68Z',
  paper: 'M-.78 -.43 .8 -.74 .71 .39 -.7 .83Z',
  fish: 'M1 0 Q.41 -.6 -.55 -.1 L-1 -.43 -.92 0 -1 .43 -.55 .1 Q.41 .6 1 0',
  crane: 'M-1 -.18 L-.3 -.03 -.6 -.93 .18 -.13 .65 -.64 1 -.36 .7 -.43 .29 .2 .02 .32Z',
  wing: 'M0 0 C1.48 -1.43 1 -.1 .64 -.05 Q1 .97 .01 .16',
  glyph: 'M0 -1 .72 0 0 1 -.72 0Z M-.19 -.42 .18 .41 M.19 -.42 -.18 .41',
  white: 'M0 -1 L0 1 .36 .19Z'
}
const paths = new Map()
function shape(name) {
  if (!paths.has(name)) paths.set(name, new Path2D(outlines[name]))
  return paths.get(name)
}

export function sprite(ctx, object, x, y, size, color, alpha, angle = 0, phase = 0) {
  if (alpha < .007 || size <= .005) return
  const shimmer = Math.sin(phase * tau)
  if (['dust', 'firefly', 'spark', 'seed', 'snow', 'ember', 'planet', 'star', 'meteor'].includes(object)) {
    illuminate(ctx, x, y, size * (object === 'star' ? 2.5 : 4.6), color, alpha * .64)
    if (object !== 'star' && object !== 'meteor') {
      oval(ctx, x, y, size, object === 'ember' ? size * 1.82 : size, color, alpha)
      oval(ctx, x - .14 * size, y - .2 * size, .49 * size, .49 * size, '#ffffff', .85 * alpha)
      return
    }
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size, size)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.globalAlpha = alpha
  ctx.lineWidth = .11
  if (object === 'flake') {
    for (let i = 0; i < 6; i++) {
      line(ctx, color, alpha, .13, 0, 0, 0, 1)
      line(ctx, color, alpha, .09, 0, .58, .2, .74)
      line(ctx, color, alpha, .09, 0, .58, -.2, .74)
      ctx.rotate(tau / 6)
    }
  } else if (object === 'bubble') {
    oval(ctx, 0, 0, 1, 1, color, alpha * .58, .13)
    oval(ctx, 0, 0, .8, .8, '#ffffff', alpha, .19, 3.3, 4.66)
    oval(ctx, .28, .55, .24, .13, color, alpha)
  } else if (object === 'butterfly' || object === 'gull') {
    const flap = .55 + .43 * Math.cos(phase * tau)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side * (object === 'gull' ? 1.1 : flap), 1)
      if (object === 'gull') {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(.22, -.5 * flap, 1, -.95 * flap)
        ctx.quadraticCurveTo(.39, -.03, 0, .08)
        ctx.fill()
      } else {
        ctx.fill(shape('wing'))
        oval(ctx, .58, -.22, .18, .12, '#fff7dc', alpha)
      }
      ctx.restore()
    }
  } else if (object === 'glyph') {
    ctx.stroke(shape('glyph'))
  } else {
    if (['petal', 'leaf', 'maple', 'rose', 'paper', 'shard'].includes(object)) ctx.scale(.35 + .65 * Math.abs(shimmer), 1)
    if (object === 'fish') ctx.transform(1, .16 * shimmer, .08 * shimmer, 1, 0, 0)
    ctx.fill(shape(object === 'meteor' ? 'star' : object))
    if (object === 'shard' || object === 'stone') {
      ctx.fillStyle = '#ffffff'
      ctx.fill(shape('white'))
    } else if (object === 'feather' || object === 'leaf' || object === 'crane') {
      line(ctx, '#fffbde', alpha, .08, -.25, .9, .2, -.8)
    }
  }
  ctx.restore()
}

export function bezier(path, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
  return [a * path[0] + b * path[2] + c * path[4] + d * path[6],
    a * path[1] + b * path[3] + c * path[5] + d * path[7]]
}

export function shine(ctx, x, y, radius, color, strength, spin) {
  illuminate(ctx, x, y, radius * 1.6, color, strength * .67)
  for (let i = 0; i < 12; i++) {
    const a = spin + tau * i / 12, r = radius * (i % 3 ? .54 : 1)
    const ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r
    const gradient = ctx.createLinearGradient(x, y, ex, ey)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(.38, color + 'c0')
    gradient.addColorStop(1, color + '00')
    line(ctx, gradient, strength, i % 3 ? .25 : .48, x, y, ex, ey)
  }
  // The elongated star repeats every half turn, the twelve rays every quarter turn.
  sprite(ctx, 'star', x, y, radius * .23, '#fff4d0', strength, spin * 2)
}
