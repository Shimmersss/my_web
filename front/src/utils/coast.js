// The painted master is 2172 × 724. These paths stay in painting coordinates at all crops.
export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function star(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - h)
  ctx.quadraticCurveTo(x + w * .08, y - h * .08, x + w, y)
  ctx.quadraticCurveTo(x + w * .08, y + h * .08, x, y + h)
  ctx.quadraticCurveTo(x - w * .08, y + h * .08, x - w, y)
  ctx.quadraticCurveTo(x - w * .08, y - h * .08, x, y - h)
  ctx.fill()
}

export function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = light
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

export function gull(ctx, x, y, span, beat, color) {
  // Bank and flap around the shoulder, trailing outer primaries lag behind the inner wing.
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(span, span)
  ctx.rotate(-.15 + .17 * Math.sin(beat * .21))
  const lift = -.25 + .54 * Math.sin(beat)
  const tip = -.18 + .69 * Math.sin(beat - .66)
  ctx.fillStyle = color
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(0, .07)
    ctx.quadraticCurveTo(.45 * side, lift, side, tip)
    ctx.quadraticCurveTo(.56 * side, lift - .32, 0, -.08)
    ctx.fill()
  }
  ctx.restore()
}

function meteor(ctx, time, startX, startY) {
  if (time > 1.5) return
  const dx = 355 * time, dy = 119 * time
  const x = startX - dx, y = startY + dy
  const length = Math.min(190, dx)
  const tail = ctx.createLinearGradient(x, y, x + length, y - length / 3)
  ctx.globalAlpha = Math.sin(time * Math.PI / 1.5)
  tail.addColorStop(0, '#ffedc0')
  tail.addColorStop(1, '#fffde000')
  ctx.strokeStyle = tail
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + length, y - length / 3)
  ctx.stroke()
  star(ctx, x, y, 7, 9, '#fffce1')
  glow(ctx, x, y, 28, '#ffc97d90')
}

const random = randomSequence(711)
const glints = Array.from({ length: 135 }, () => {
  const y = 439 + random() * 238
  const x = 680 + random() * (445 - (y - 439) * 1.17)
  return { x, y, speed: 1.5 + 2.6 * random(), phase: random() * 6.28, size: 5 + random() * 14 }
})
const dust = Array.from({ length: 41 }, () => ({
  x: random(), y: random(), phase: random() * Math.PI * 2, speed: .4 + random() * 1.1
}))

export function drawCoast(ctx, width, height, time, night) {
  ctx.clearRect(0, 0, width, height)
  const scale = Math.max(width / 2172, height / 724)
  ctx.save()
  ctx.translate(width - 2172 * scale, (height - 724 * scale) * .52)
  ctx.scale(scale, scale)
  ctx.globalCompositeOperation = 'screen'
  for (const [i, point] of glints.entries()) {
    const { y, speed, phase, size } = point
    const x = point.x + 11 * Math.sin(phase + time * .96)
    const amplitude = (.5 + .5 * Math.sin(speed * time + phase)) ** 4
    ctx.globalAlpha = amplitude * .91
    if (i % 8 === 0) {
      star(ctx, x, y, size * .8, size * 1.14, '#fffde6')
      glow(ctx, x, y, size * 1.7, '#fff2bcba')
    } else {
      ctx.fillStyle = '#fff8cb'
      ctx.fillRect(x, y, size * (1 + amplitude), 1.9 + amplitude * 2)
    }
  }
  ctx.globalAlpha = .78 + .14 * Math.sin(time * 1.45)
  glow(ctx, 1275, 139, 157, night ? '#ffdf903c' : '#ffd26e7c')
  glow(ctx, 1425, 300, 39, '#ffd071d0')
  for (const [x, y] of [[1384,402], [1468,402], [1766,311], [2080,310], [2014,334], [1936,348]]) {
    glow(ctx, x, y, night ? 35 : 21, night ? '#ffc159ae' : '#ffd76d73')
  }
  for (const [i, p] of dust.entries()) {
    const blink = .54 + .46 * Math.sin(time * p.speed * 2.3 + p.phase)
    if (night) {
      ctx.globalAlpha = blink * .8
      const x = 660 + p.x * 940, y = 25 + p.y * (x < 1030 ? 209 : 120)
      star(ctx, x, y, i % 4 ? 2 : 5, i % 4 ? 3 : 7, '#fffada')
    }
    const x = 1620 + p.x * 554 + 30 * Math.sin(time * .48 + p.phase)
    const y = 710 - (p.y * 330 + time * p.speed * 16) % 330
    ctx.globalAlpha = Math.min(1, (710 - y) / 60, (y - 380) / 58) * blink
    glow(ctx, x, y, night ? 13 : 8, '#ffd569aa')
    ctx.fillStyle = '#fff5a9'
    ctx.beginPath()
    ctx.arc(x, y, night ? 2.9 : 2.2, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (night) {
    meteor(ctx, (time + .18) % 10, 1225, 28)
    meteor(ctx, (time + 5.2) % 10, 1624, -17)
  } else {
    ctx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 4; i++) {
      const u = ((time + 2.6 - i * .67 + 21) % 21) / 15
      if (u > 1) continue
      const x = 793 + 931 * u
      const y = 252 - u * 152 + 14 * i + 21 * Math.sin(6 * u + i * .75)
      ctx.globalAlpha = Math.min(1, u * 7, (1 - u) * 6)
      gull(ctx, x, y, 18 - i * 2, time * 4.7 + i * 2, i % 3 ? '#355156' : '#fffaf0')
    }
  }
  ctx.restore()
}
