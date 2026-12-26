import { glow, star } from '../../utils/coast.js'

// A finished stroke stays intact while the toolbar returns and the user
// finds the shutter. Its age starts at the last sample, even for slow hands.
const exposureSeconds = 4.5
const fadeSeconds = 3.8
const ageOf = (point, now) => Math.max(0, now - point.stroke.last - exposureSeconds)

// Pointer coordinates stay in the current window for a few seconds of scene time.
// Normalised positions survive a rotation. Sampling by distance also bounds work
// on devices with high-frequency pens. A tap is still the ordinary button action.
export function createWindowTrail() {
  const points = []
  let stroke, moved, time = 0, sequence = 0

  function record(x, y, start = false) {
    const { box, ink } = stroke
    ink.last = time
    points.push({ u: (x - box.left) / box.width, v: (y - box.top) / box.height, time, stroke: ink, start, id: ++sequence })
    if (points.length > 360) points.shift()
  }
  function begin(event, enabled) {
    if (!event.isPrimary || event.button !== 0) return
    moved = false
    if (!enabled) return
    const element = event.currentTarget
    stroke = { id: event.pointerId, ink: { last: time }, x: event.clientX, y: event.clientY, box: element.getBoundingClientRect() }
    element.setPointerCapture(event.pointerId)
  }
  function move(event) {
    if (stroke?.id !== event.pointerId) return
    const dx = event.clientX - stroke.x
    const dy = event.clientY - stroke.y
    const distance = Math.hypot(dx, dy)
    if (distance < (moved ? 3 : 7)) return
    if (!moved) record(stroke.x, stroke.y, true)
    moved = true
    const count = Math.min(24, Math.ceil(distance / 9))
    for (let i = 1; i <= count; i++) record(stroke.x + i * dx / count, stroke.y + i * dy / count)
    stroke.x = event.clientX
    stroke.y = event.clientY
  }
  return {
    begin,
    move,
    end(event) { if (stroke?.id === event.pointerId) stroke = null },
    tapped(event) { return !event.detail || !moved },
    reset() { points.length = 0; stroke = null },
    frame(seconds, rain) {
      time = seconds
      while (points.length && (rain ? seconds - points[0].time >= 9 : ageOf(points[0], seconds) >= fadeSeconds)) {
        points.shift()
      }
      return points
    }
  }
}

export function traceLight(ctx, points, width, time, night) {
  if (!points.length) return
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const tint = night ? '#acecff' : '#ffca59'
  ctx.strokeStyle = night ? '#c9f3ff' : '#ffe699'
  let previous
  for (const p of points) {
    const age = ageOf(p, time)
    const life = 1 - age / fadeSeconds
    const phase = p.id * 4.745
    const drift = age + (night ? 0 : Math.min(.5, (time - p.time) * .13))
    const x = p.u * width - drift * (night ? 3 : 24) + Math.sin(phase) * drift * 5
    const y = p.v * 940 - drift * (night ? 1 : 17) + Math.cos(phase) * drift * 5
    const size = 1.1 + 4.4 * (.5 + .5 * Math.sin(phase + time * 4)) ** 3
    if (previous && !p.start && age < 2.85) {
      ctx.globalAlpha = Math.max(0, 1 - age / 2.85) ** 1.65 * (night ? .86 : .44)
      ctx.lineWidth = 2.6 * life
      ctx.beginPath()
      ctx.moveTo(previous.x, previous.y)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    ctx.globalAlpha = life
    if (p.start || p.id % 7 === 0 || p === points.at(-1)) {
      glow(ctx, x, y, size * 5 + 10, tint + 'aa')
      star(ctx, x, y, size + 3, size * 1.6 + 4, '#fff8c7')
    } else {
      ctx.fillStyle = '#fff4b1'
      ctx.beginPath()
      ctx.arc(x, y, life * size * .55, 0, Math.PI * 2)
      ctx.fill()
    }
    previous = { x, y }
  }
  ctx.restore()
}

// Erase the condensation layer only. Rain outside and the moving coast remain
// intact through the wiped section. Points condense again from oldest to newest.
export function wipeMist(ctx, points, width, time) {
  if (!points.length) return
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.strokeStyle = '#000'
  ctx.lineCap = ctx.lineJoin = 'round'
  const size = Math.max(45, Math.min(80, width * .088))
  for (const [spread, strength] of [[1.27, .25], [1.08, .52], [.88, 1]]) {
    let previous, alpha
    for (const point of points) {
      const fade = Math.max(0, (time - point.time - 3) / 6)
      const value = Math.ceil((1 - fade) * 24) / 24
      if (alpha !== value) {
        if (previous) ctx.stroke()
        alpha = value
        ctx.globalAlpha = value * strength
        ctx.lineWidth = size * spread * (.73 + .27 * value)
        ctx.beginPath()
        if (previous) ctx.moveTo(previous.u * width, previous.v * 940)
      }
      if (point.start || !previous) ctx.moveTo(point.u * width, point.v * 940)
      else ctx.lineTo(point.u * width, point.v * 940)
      previous = point
    }
    ctx.stroke()
  }
  ctx.restore()
}
