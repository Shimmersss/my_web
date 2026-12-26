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

// A small ink landscape while the larger artwork is in flight or unavailable.
// Its horizon, bridge, headlamps and sun line up with the normal animation.
function drawHills(ctx, night) {
  const sky = night ? '#071d35' : '#ffedcf'
  const bank = night ? '#0b2842' : '#32696a'
  const ink = night ? '#05182e' : '#183c46'
  const light = night ? '#ffd485' : '#ffdfae'
  function silhouette(color, d) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(d))
  }
  ctx.fillStyle = night ? '#ffedb0' : '#ffb15e'
  ctx.beginPath()
  ctx.arc(1275, 139, 45, 0, 2 * Math.PI)
  ctx.fill()

  silhouette(night ? '#213f61' : '#a1cbd0',
    'M644 433L925 389 972 395 1150 331 1190 336 1448 224 1493 232 1766 129 2172 225V452H644Z')
  silhouette(night ? '#173753' : '#579597',
    'M855 432L1100 375 1151 377 1585 257 1639 272 2050 165 2172 194V450H855Z')
  const sea = ctx.createLinearGradient(0, 428, 0, 724)
  sea.addColorStop(0, night ? '#376580' : '#92d6ce')
  sea.addColorStop(1, night ? '#0c294a' : '#24848b')
  ctx.fillStyle = sea
  ctx.fillRect(600, 428, 1572, 296)
  silhouette(bank, 'M890 428L1090 412 1218 364 1315 350 1457 314 1674 289 2172 246V439Z')
  for (const x of [922, 1052]) {
    ctx.save()
    ctx.translate(x, x === 922 ? 524 : 470)
    ctx.scale(x === 922 ? 1 : .55, 1)
    silhouette('#fff6d9', 'M-24 -5L2 -63V-5ZM7 -47L25 -5H7Z')
    silhouette(ink, 'M-39 0H40L31 8H-27Z')
    ctx.restore()
  }
  silhouette(ink, 'M1178 734Q1231 519 1364 463L2013 391 2172 311V734Z')
  for (let i = 0; i < 5; i++) {
    ctx.save()
    ctx.translate(1360 + i * 137, 456 - i * 14)
    silhouette(bank, 'M0 300V62A58 58 0 0 1 116 62V300Z')
    ctx.restore()
  }
  ctx.save()
  ctx.translate(1360, 438)
  ctx.transform(1, -.1, 0, 1, 0, 0)
  ctx.fillStyle = ink
  ctx.fillRect(-31, -2, 865, 13)
  for (const offset of [0, 136, 360]) {
    const width = offset ? 218 : 130
    ctx.fillStyle = night ? '#8c4933' : '#c95837'
    ctx.fillRect(offset, -114, width, 103)
    ctx.fillStyle = light
    ctx.fillRect(offset, -103, width, 58)
    ctx.fillStyle = ink
    for (let x = offset + 9; x + 28 < offset + width; x += 28) ctx.fillRect(x, -96, 20, 40)
  }
  ctx.restore()
  silhouette(bank, 'M1465 724Q1620 638 1832 599T2172 452V724Z')
  const paper = ctx.createLinearGradient(594, 0, 883, 0)
  paper.addColorStop(0, sky)
  paper.addColorStop(1, sky + '00')
  ctx.fillStyle = paper
  ctx.fillRect(588, 317, 305, 409)
}

export function drawCoast(ctx, width, height, time, night, fallback = false) {
  ctx.clearRect(0, 0, width, height)
  const scale = Math.max(width / 2172, height / 724)
  ctx.save()
  ctx.translate(width - 2172 * scale, (height - 724 * scale) * .52)
  ctx.scale(scale, scale)
  if (fallback) drawHills(ctx, night)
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
