import { randomSequence } from '@/utils/coast'

// Each ray is a column of light. A folded sheet of them appears brightest
// where we see the sheet edge-on. The painting and the ink stay untouched.
function surface(width = 1, height = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

function column(colors) {
  const brush = surface(4, 256)
  const gradient = brush.createLinearGradient(0, 0, 0, 256)
  for (const [stop, color] of colors) gradient.addColorStop(stop, color)
  brush.fillStyle = gradient
  brush.fillRect(0, 0, 4, 256)
  return brush.canvas
}

const green = [
  [0, '#7d5eff00'], [.22, '#a466ff23'], [.43, '#36c9fb4a'], [.68, '#32feb0a8'],
  [.78, '#86ffc7ec'], [.82, '#55ffadb0'], [.88, '#10f6ab26'], [1, '#12fabc00']
]
const blue = [
  [0, '#a156ff00'], [.28, '#c072ff45'], [.64, '#775bff86'], [.78, '#8aa4ffcf'],
  [.82, '#71dfff75'], [.92, '#628fff14'], [1, '#628fff00']
]

function fold(pen, bristles, source, time, far) {
  const w = pen.canvas.width, h = pen.canvas.height
  const n = Math.round(w * (far ? 1.08 : 1.48))
  const t = time * (far ? -.26 : .33) + (far ? 7 : 0)
  const tilt = far ? -.09 : .145
  const rayWidth = far ? 5.4 : 3.6
  let lastX
  const phase = .17 * Math.sin(.78 * t)
  pen.save()
  pen.transform(1, 0, tilt, 1, 0, 0)
  for (let j = 0; j < n; j++) {
    const u = j / n
    const a = 8.1 * u + phase
    const wave = 16 * u + .78 * Math.sin(a + t) + t
    const bend = 36 * u + 1.1 * Math.cos(wave - t) - .61 * t
    const strands = bristles[j]
    const x = w * (u * 1.38 - .19 + .056 * Math.sin(wave) + .012 * Math.sin(bend))
    const foot = h * ((far ? .42 : .54) + .14 * Math.sin(a + .7 * t)
      + .089 * Math.cos(wave) + .028 * Math.sin(bend + 1.5))
    const height = h * (.71 + .24 * Math.sin(a - t) + .08 * Math.cos(bend) + .17 * strands)
    const current = .7 + .16 * Math.cos(wave - 2.7 * t) + .14 * Math.sin(bend + 1.2 * t)
    // Share power between densely clustered rays instead of burning out the folds.
    const step = lastX === undefined ? 1 : Math.abs(x - lastX)
    lastX = x
    const edge = Math.max(0, Math.min(1, x / w * 5.5, (1 - x / w) * 6))
    pen.globalAlpha = Math.min(1, (.19 + edge * .81) * (far ? .054 : .159) * current * (.52 + .88 * strands) * (.16 + .84 * step))
    pen.drawImage(source, x - tilt * foot - rayWidth / 2, foot - .78 * height, rayWidth, height)
  }
  pen.restore()
}

export function createAurora() {
  const pen = surface()
  const bloom = surface(86, 36)
  const near = column(green), far = column(blue)
  const random = randomSequence(8735)
  const bristles = Float32Array.from({ length: 1640 }, () => random())
  let previous = -Infinity

  return (ctx, w, horizon, t, intensity) => {
    // Update only the light at 24 Hz. The train, reflections and pointer
    // trail follow the main frame clock, including during a slow pointer drag.
    const width = Math.max(290, Math.min(1080, Math.ceil(w * .72)))
    const height = Math.min(490, Math.ceil(horizon * .75))
    if (width !== pen.canvas.width || height !== pen.canvas.height) {
      pen.canvas.width = width
      pen.canvas.height = height
      previous = -Infinity
    }
    if (t - previous >= 1 / 24 - .001) {
      previous = t
      pen.clearRect(0, 0, width, height)
      pen.globalCompositeOperation = 'lighter'
      fold(pen, bristles, far, t, true)
      fold(pen, bristles, near, t, false)
      bloom.clearRect(0, 0, 86, 36)
      bloom.drawImage(pen.canvas, 0, 0, 86, 36)
    }
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = intensity * .7
    ctx.drawImage(bloom.canvas, 0, 0, w, horizon)
    ctx.globalAlpha = intensity
    ctx.drawImage(pen.canvas, 0, 0, w, horizon)
    // The reflected area breaks into short segments. The ripples broaden
    // toward the viewer, each catching a different part of the current sky.
    const depth = Math.max(0, 840 - horizon)
    for (let i = 0; i < 198; i++) {
      const d = bristles[i]
      const phase = i * 12.9 - t * (1.2 + d * 1.6)
      const dx = (3 + 11 * d) * Math.sin(phase) + 6 * Math.cos(phase * .84)
      const y = horizon + depth * (.066 + .94 * d)
      const sy = 28 - d * 23 + Math.cos(phase) * 1.2
      const length = 3 + 10 * bristles[i + 200] * (1 + d)
      const x = 12 + bristles[i + 400] * (66 - length)
      ctx.globalAlpha = intensity * (.35 + .28 * Math.sin(phase)) * (1 - d * d)
      ctx.drawImage(bloom.canvas, x, sy, length, 1,
        w * x / 86 + dx, y, w * length / 86, .85 + d * 2.4)
    }
    ctx.restore()
  }
}
