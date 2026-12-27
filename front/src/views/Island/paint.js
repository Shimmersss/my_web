import { area, height, item, visible, width } from './world.js'
import { createShore, drawSurface, flecks } from './shore.js'
import { blades, createSprites, guest } from './sprites.js'

function glow(ctx, x, y, r, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, '#ffcb6200')
  ctx.fillStyle = gradient
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

function lighthouse(ctx, x, y, t) {
  ctx.save()
  ctx.translate(x, y - 9.3)
  ctx.rotate(Math.sin(t / 3) * .62 - .26)
  const beam = ctx.createLinearGradient(0, 0, 37, 0)
  beam.addColorStop(0, '#ffeda378')
  beam.addColorStop(1, '#ffcb7300')
  ctx.fillStyle = beam
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(37, -7)
  ctx.lineTo(37, 7)
  ctx.fill()
  glow(ctx, 0, 0, 6, '#fff4acb0')
  ctx.restore()
}

function gulls(ctx, t, night) {
  if (night) return
  ctx.strokeStyle = '#ffffeb'
  ctx.lineWidth = .35
  for (let i = 0; i < 4; i++) {
    const x = (t * 2 + i * 6.6 + 15) % (width + 18) - 9
    const y = Math.sin(t / 2 + i * .8) * 1.4 + 11 + (i % 2) * 6
    const lift = Math.sin(t * 3.5 + i * 2) * .9
    ctx.beginPath()
    ctx.moveTo(x - 2.4, y - lift)
    ctx.quadraticCurveTo(x - 1, y - .8, x, y + .55)
    ctx.quadraticCurveTo(x + 1, y - .8, x + 2.4, y - lift)
    ctx.stroke()
  }
}

function visitors(ctx, t, groups, active, sea) {
  function paint(id, x, y, scale) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    guest(ctx, id, Math.sin(t * 7 + x))
    ctx.restore()
  }
  if (active.has('whale') && sea) {
    paint('whale', sea.x + Math.sin(t * .5) * 1.4, sea.y + Math.cos(t * 1.5) * .51, .16)
  }
  if (active.has('balloon')) {
    const x = 24 + Math.sin(t * .12) * 12
    const y = 17 + Math.cos(t * .51) * 1.5
    glow(ctx, x + 6, y + 18, 7, '#162a4c3b')
    paint('balloon', x, y, .27)
  }
  if (active.has('butterfly')) {
    const flowers = groups[item.flowers]
    for (let i = 0; i < 6; i++) {
      const { x, y } = flowers[Math.floor(i * flowers.length / 6)]
      paint('butterfly', x + Math.sin(t + y) * 2, y - 4 + Math.cos(t * 2 + x), .093)
    }
  }
  if (active.has('lantern')) {
    for (const { x, y } of groups[item.house].slice(0, 5)) {
      const lift = (t * .6 + x) % 20
      const cx = x + Math.sin(t * .8 + y) * 2
      const cy = y - 9 - lift
      glow(ctx, cx, cy, 6, '#fbb44a91')
      paint('lantern', cx, cy, .11)
    }
  }
}

export function createView(canvas, size) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const base = document.createElement('canvas')
  const b = base.getContext('2d', { alpha: false })
  canvas.width = base.width = width * size
  canvas.height = base.height = height * size
  b.scale(size, size)
  ctx.scale(size, size)
  const shore = createShore(size)
  let sky, tide, seed, drawSprite, marks, groups, glints, active, sea
  function render(world, stats, patch) {
    const reset = sky !== world.sky || tide !== world.tide || seed !== world.seed
    if (sky !== world.sky) drawSprite = createSprites(size, world.sky)
    if (seed !== world.seed) marks = flecks(world.seed)
    sky = world.sky
    tide = world.tide
    seed = world.seed
    if (reset || !patch || patch.terrain) shore.update(world, reset ? null : patch)
    b.drawImage(shore.canvas, 0, 0, width, height)
    drawSurface(b, world, marks)
    groups = Array.from({ length: item.trail }, () => [])
    glints = marks.filter(m => m.light > .963 && world.altitude[m.i] - tide < -12)
    sea = null
    active = new Set(stats.guests.filter(g => g.count >= g.goal).map(g => g.id))
    let cost = Infinity
    for (let i = 0; i < area; i++) {
      const id = world.objects[i]
      const depth = world.altitude[i] - tide
      const x = i % width + .5
      const y = Math.floor(i / width) + .5
      if (active.has('whale') && depth < 0 && !id && x > 9 && x < width - 9 && y > 8 && y < height - 7) {
        const distance = (x - 126) ** 2 + (y - 80) ** 2 + depth * 6
        if (distance < cost) {
          cost = distance
          sea = { x, y }
        }
      }
      if (!id || id === item.trail || !visible(id, depth)) continue
      groups[id].push({ x, y })
      const scale = id < item.house ? .82 + (i * 73 % 37) * .01 : id === item.house ? 1.1 : 1
      const variant = id === item.house ? (x * 3 + y * 5) % 13 < 7 : i * 77 % 13 <= 5
      drawSprite(b, id, x, y, variant, scale)
    }
    if (sky) {
      for (const { x, y } of groups[item.house]) glow(b, x + 1, y - 1.5, 7, '#ffbf4657')
    }
  }
  // Only the small moving details are updated between brush strokes.
  function animate(t) {
    ctx.drawImage(base, 0, 0, width, height)
    ctx.strokeStyle = sky === 2 ? '#9cddf295' : '#fff7d9bc'
    ctx.lineCap = 'round'
    ctx.lineWidth = .23
    ctx.beginPath()
    for (const { x, y } of glints) {
      const r = Math.sin(t * 2 + x * .8 + y * .6)
      if (r < .5) continue
      ctx.moveTo(x - r * 1.3, y)
      ctx.lineTo(x + r * 1.3, y)
      if (r > .89) {
        ctx.moveTo(x, y - .55)
        ctx.lineTo(x, y + .55)
      }
    }
    ctx.stroke()
    for (const { x, y } of groups[item.mill]) {
      ctx.save()
      ctx.translate(x, y - 6)
      ctx.scale(.1, .1)
      blades(ctx, t * .62 + .59, sky)
      ctx.restore()
    }
    if (sky) for (const { x, y } of groups[item.beacon]) lighthouse(ctx, x, y, t)
    gulls(ctx, t, sky === 2)
    visitors(ctx, t, groups, active, sea)
  }
  return { render, animate }
}
