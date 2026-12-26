import { wipeMist } from './windowTrail'
import { randomSequence } from '@/utils/coast'

const tau = Math.PI * 2

// Paint a bead once. A shaded upper edge and two specular highlights stay legible
// on both a sunlit horizon and dark foliage without a full-frame pixel readback.
function createBead() {
  const bead = document.createElement('canvas')
  bead.width = 48
  bead.height = 56
  const ctx = bead.getContext('2d')
  const fill = ctx.createLinearGradient(22, 5, 27, 51)
  fill.addColorStop(0, '#07162bb8')
  fill.addColorStop(.52, '#15264135')
  fill.addColorStop(.82, '#cdeaff26')
  fill.addColorStop(1, '#f3fdffdb')
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(20, 3)
  ctx.bezierCurveTo(37, -2, 49, 33, 39, 45)
  ctx.bezierCurveTo(26, 62, -3, 51, 5, 28)
  ctx.quadraticCurveTo(11, 6, 20, 3)
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#182a4368'
  ctx.stroke()
  ctx.fillStyle = '#f3fdffec'
  ctx.beginPath()
  ctx.ellipse(15, 15, 3, 6, .54, 0, tau)
  ctx.ellipse(12, 23, 1.7, 2.1, 0, 0, tau)
  ctx.fill()
  return bead
}

export function createRain() {
  const random = randomSequence(19)
  const drops = Array.from({ length: 480 }, () => ({
    u: random(), v: random(), phase: random() * tau, size: 1.5 + 9 * random() ** 4,
    speed: .5 + random() * .74, slant: .04 + random() * .22
  }))
  const bead = createBead()
  const pane = document.createElement('canvas')
  const glass = pane.getContext('2d')
  let mist
  return (view, width, t, points) => {
    const scale = Math.min(1.25, Math.sqrt(1_500_000 / (width * 940)))
    if (pane.width !== Math.ceil(width * scale) || pane.height !== Math.ceil(940 * scale)) {
      pane.width = Math.ceil(width * scale)
      pane.height = Math.ceil(940 * scale)
      glass.setTransform(pane.width / width, 0, 0, pane.height / 940, 0, 0)
      mist = glass.createLinearGradient(0, 0, 0, 940)
      mist.addColorStop(0, '#9ebbd75e')
      mist.addColorStop(.42, '#94bada53')
      mist.addColorStop(.64, '#c3dae549')
      mist.addColorStop(1, '#91acc75e')
    }
    drawRain(view, width, t)
    glass.clearRect(0, 0, width, 940)
    glass.fillStyle = mist
    glass.fillRect(0, 0, width, 940)
    drawBeads(glass, width, t)
    wipeMist(glass, points, width, t)
    view.drawImage(pane, 0, 0, width, 940)
  }

  function drawRain(ctx, width, t) {
    ctx.save()
    ctx.fillStyle = '#17355722'
    ctx.fillRect(0, 0, width, 940)
    // Wind drives distant streaks faster than droplets adhering to the window.
    for (let layer = 0; layer < 2; layer++) {
      ctx.strokeStyle = layer ? '#c5efff48' : '#cfe6f526'
      ctx.lineWidth = layer ? 1.45 : .9
      ctx.beginPath()
      for (let i = layer; i < drops.length * Math.min(1, width / 1330 + .24); i += 2) {
        const p = drops[i]
        const fall = t * p.speed * (layer ? 1.59 : .91)
        const drift = fall * 1010 * (.5 + p.slant)
        const x = (p.u - drift / (width + 48) % 1 + 1) % 1 * (width + 48) - 12
        const y = ((p.v + fall) % 1) * 1010 - 62
        const length = (layer ? 42 : 24) * p.speed
        ctx.moveTo(x, y)
        ctx.lineTo(x - length * (.5 + p.slant), y + length)
      }
      ctx.stroke()
    }

    ctx.restore()
  }

  function drawBeads(ctx, width, t) {
    ctx.save()
    ctx.lineCap = 'round'
    for (const p of drops) {
      // Repeat in screen-height tiles so portrait panes never crowd with drops.
      const large = p.size > 7.5
      const age = t * p.speed + p.phase
      const pace = 20 * age - 10 * Math.sin(age * 1.95)
      const y = (p.v * 1070 + (large ? pace : 0)) % 1070 - 55
      const x0 = p.u * 1760 - (large ? y * p.slant + 1.3 * Math.sin(y / 18) : 0)
      const r = p.size * (.81 + .19 * Math.sin(age * .7))
      ctx.globalAlpha = Math.min(1, r / 7 + .3)
      for (let x = x0 % 1760; x < width + 8; x += 1760) {
        if (x < -16) continue
        if (large) {
          const length = 6 + 42 * (1 - Math.cos(age * 1.95))
          const trail = ctx.createLinearGradient(x, y, x, y - length)
          trail.addColorStop(0, '#ceecff52')
          trail.addColorStop(1, '#c8e4ff00')
          ctx.strokeStyle = trail
          ctx.lineWidth = r * .5
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(x + p.slant * length * .35, y - length / 2, x + p.slant * length + 2, y - length)
          ctx.stroke()
        }
        ctx.drawImage(bead, x - r / 2, y - r * .6, r, r * 1.2)
      }
    }
    ctx.restore()
  }
}
