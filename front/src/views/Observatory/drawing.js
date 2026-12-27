import { edgesOf } from './patterns.js'

const turn = Math.PI * 2
const gold = '#ffdb91'
const colors = { Sun: '#ffdd7f', Moon: '#fff4d3', Mercury: '#d7c8ba', Venus: '#fff0bd', Mars: '#ff956f', Jupiter: '#ffd298', Saturn: '#e8cea2' }

function circle(ctx, x, y, radius) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, turn)
}

function glow(ctx, x, y, radius, color) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius)
  fill.addColorStop(0, color + 'aa')
  fill.addColorStop(.25, color + '40')
  fill.addColorStop(1, color + '00')
  ctx.fillStyle = fill
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

function skySurface(ctx, r, day) {
  const color = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
  color.addColorStop(0, day ? '#123f66' : '#09152f')
  color.addColorStop(.8, day ? '#246080' : '#10294a')
  color.addColorStop(1, day ? '#3e758d' : '#15475b')
  ctx.fillStyle = color
  circle(ctx, 0, 0, r)
  ctx.fill()
  ctx.clip()
}

// A soft guide to the galactic equator, not a simulated distribution of stars.
function galaxyRibbon(ctx, r, points) {
  ctx.beginPath()
  let previous = false
  for (const p of points) {
    if (p) {
      if (previous) ctx.lineTo(r * p.x, r * p.y)
      else ctx.moveTo(r * p.x, r * p.y)
    }
    previous = !!p
  }
  for (let step = 10; step >= 1; step--) {
    ctx.strokeStyle = 'rgba(146, 151, 229, .018)'
    ctx.lineWidth = r * step * .032
    ctx.stroke()
  }
  ctx.lineWidth = 1
}

function grid(ctx, r) {
  ctx.strokeStyle = '#a8d2ed30'
  for (const ring of [1 / 3, 2 / 3]) {
    circle(ctx, 0, 0, ring * r)
    ctx.stroke()
  }
  ctx.save()
  ctx.setLineDash([2, 5])
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = i * turn / 12
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.stroke()
  ctx.restore()
}

function rim(ctx, r, size, overhead) {
  ctx.strokeStyle = '#f5d08cbd'
  ctx.lineWidth = 1.2
  circle(ctx, 0, 0, r)
  ctx.stroke()
  ctx.strokeStyle = '#f5d08c6b'
  ctx.lineWidth = .8
  circle(ctx, 0, 0, r + 10)
  ctx.stroke()
  for (let i = 0; i < 180; i++) {
    const theta = i * turn / 180
    const x = Math.cos(theta)
    const y = Math.sin(theta)
    const length = i % 15 === 0 ? 9 : i % 5 === 0 ? 6 : 3
    ctx.strokeStyle = length === 9 ? gold : '#e4c5899e'
    ctx.beginPath()
    ctx.moveTo(x * (r + 1), y * (r + 1))
    ctx.lineTo(x * (r + length), y * (r + length))
    ctx.stroke()
  }
  if (!overhead) return
  const fontSize = size >= 450 ? 15 : 12
  ctx.font = '500 ' + fontSize + 'px "Station Tools", "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = gold
  ctx.strokeStyle = '#071833db'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  const axis = r + 12 + fontSize / 2
  for (const [x, y, label] of [[0, -axis, '北'], [axis, 0, '西'], [0, axis, '南'], [-axis, 0, '东']]) {
    ctx.strokeText(label, x, y)
    ctx.fillText(label, x, y)
  }
}

function starColor(bv) {
  if (bv == null || bv < .4 && bv >= 0) return '#e0eeff'
  if (bv < 0) return '#9dd4ff'
  if (bv < .8) return '#fff7dd'
  if (bv < 1.3) return '#ffd593'
  return '#ffab7c'
}

function stars(ctx, r, points) {
  const k = Math.max(.76, Math.min(1.4, r / 235))
  for (let i = points.length - 1; i >= 0; i--) {
    const { magnitude, color, x, y } = points[i]
    const tone = starColor(color)
    const size = k * Math.max(.53, 2.6 - magnitude * .42)
    if (magnitude < 2.4) glow(ctx, x * r, y * r, size * 5.8, tone)
    ctx.globalAlpha = Math.min(1, 1.62 - magnitude * .21)
    ctx.fillStyle = tone
    circle(ctx, x * r, y * r, size)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function moon(ctx, x, y, radius, { fraction, phase }) {
  ctx.save()
  ctx.translate(x, y)
  if (phase > 180) ctx.scale(-1, 1)
  circle(ctx, 0, 0, radius)
  ctx.fillStyle = '#2b4960'
  ctx.fill()
  ctx.strokeStyle = '#efdeae99'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2)
  const width = 1 - 2 * fraction
  ctx.ellipse(0, 0, radius * Math.abs(width), radius, 0, Math.PI / 2, -Math.PI / 2, width > 0)
  ctx.fillStyle = colors.Moon
  ctx.fill()
  ctx.restore()
}

function body(ctx, r, point) {
  const x = point.x * r
  const y = point.y * r
  const radius = point.id === 'Moon' || point.id === 'Sun' ? 8 : 3.8
  const tone = colors[point.id]
  glow(ctx, x, y, radius * 4, tone)
  if (point.id === 'Moon') return moon(ctx, x, y, radius, point)
  circle(ctx, x, y, radius)
  ctx.fillStyle = tone
  ctx.fill()
  if (point.id === 'Saturn') {
    ctx.strokeStyle = tone
    ctx.beginPath()
    ctx.ellipse(x, y, 7, 2, -.5, 0, turn)
    ctx.stroke()
  }
}

function connect(ctx, r, edges, color, width) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  for (const [a, b] of edges) {
    ctx.moveTo(r * a.x, r * a.y)
    ctx.lineTo(r * b.x, r * b.y)
  }
  ctx.stroke()
  ctx.lineWidth = 1
}

function labels(ctx, r, candidates, selected) {
  const rects = []
  const small = r < 185
  const h = small ? 13 : 16
  ctx.font = '500 ' + (h - 2) + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const item of candidates) {
    if (!item || item.altitude < 0) continue
    const target = selected === item
    const w = ctx.measureText(item.name).width + 6
    const yGap = h / 2 + (target ? 14 : item.vector ? 4 : 9)
    const xGap = w / 2 + (target ? 14 : item.vector ? 4 : 9)
    const offsets = [[0, yGap], [0, -yGap], [xGap, 0], [-xGap, 0]]
    if (target) offsets.push([xGap, yGap], [-xGap, -yGap], [-xGap, yGap], [xGap, -yGap])
    for (const [dx, dy] of offsets) {
      const x = item.x * r + dx
      const y = item.y * r + dy
      if (Math.hypot(Math.abs(x) + w / 2, Math.abs(y) + h / 2) > r - 1) continue
      if (rects.some(box => Math.abs(box.x - x) < (box.w + w) / 2 + 4 && Math.abs(box.y - y) < h + 3)) continue
      if (!target && candidates.some(p => p && Math.abs(p.x * r - x) < w / 2 + 3 && Math.abs(p.y * r - y) < h / 2 + 3)) continue
      ctx.lineWidth = 3
      ctx.strokeStyle = '#071833d4'
      ctx.strokeText(item.name, x, y)
      ctx.fillStyle = target ? gold : item.vector ? '#d5eafb' : '#ffd8a0'
      ctx.fillText(item.name, x, y)
      rects.push({ x, y, w, h, item })
      break
    }
    if (rects.length >= (small ? 6 : 14)) break
  }
  return rects
}

export function drawMap(ctx, size, { sky, selected, featured, showNames, showLines, showGrid }) {
  const r = size / 2 - (size < 450 ? 27 : 32)
  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.save()
  skySurface(ctx, r, sky.sun.altitude >= 0)
  galaxyRibbon(ctx, r, sky.galaxy)
  if (showGrid) grid(ctx, r)
  if (showLines) connect(ctx, r, sky.lines, '#80d4d490', 1.15)
  const group = showLines && featured ? featured.members.map(id => sky.byId.get(id)) : []
  if (group.length) {
    const edges = edgesOf(featured)
      .map(pair => pair.map(id => sky.byId.get(id)))
      .filter(([a, b]) => a.altitude >= 0 && b.altitude >= 0)
    connect(ctx, r, edges, gold, 1.8)
  }
  stars(ctx, r, sky.points)
  const bodies = sky.bodies.filter(p => p.altitude >= 0)
  for (const point of bodies) body(ctx, r, point)
  if (selected.altitude >= 0) {
    ctx.strokeStyle = gold
    ctx.lineWidth = 1.5
    circle(ctx, r * selected.x, r * selected.y, 11)
    ctx.stroke()
  }
  const candidates = showNames
    ? [selected, ...group, ...bodies, sky.byId.get(11767), ...sky.points.filter(p => p.named)]
    : [selected]
  const rects = labels(ctx, r, [...new Set(candidates)], selected)
  ctx.restore()
  rim(ctx, r, size, true)
  ctx.restore()

  // Labels and their dots resolve to the same object. Prefer prominent
  // objects in a small touch area while retaining access to faint stars.
  return (x, y) => {
    x -= size / 2
    y -= size / 2
    const hit = rects.find(box => Math.abs(x - box.x) <= box.w / 2 && Math.abs(y - box.y) <= box.h / 2)
    if (hit) return hit.item
    let best = null
    let score = 13
    for (const p of [...bodies, ...sky.points]) {
      const distance = Math.hypot(p.x * r - x, p.y * r - y)
      const value = distance - (!p.vector ? 5 : p.magnitude < 2 ? 3 : 0)
      if (value < score) {
        score = value
        best = p
      }
    }
    return best
  }
}

export function drawTour(ctx, size, tour, count) {
  const r = size / 2 - 12
  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.save()
  skySurface(ctx, r, false)
  stars(ctx, r, tour.points)
  const byId = new Map(tour.targets.map(p => [p.id, p]))
  connect(ctx, r, edgesOf(tour, count).map(([a, b]) => [byId.get(a), byId.get(b)]), gold, 2)
  ctx.restore()
  rim(ctx, r, size, false)
  ctx.restore()
}
