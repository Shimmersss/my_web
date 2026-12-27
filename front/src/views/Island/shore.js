import { createNoise2D } from 'simplex-noise'
import { area, clamp, height, indexOf, item, randomFor, width } from './world.js'

// Discrete coasts keep the surf, wet sand and vegetation legible even when
// the game is scaled down to a phone. Between bands the colours interpolate.
const bands = [
  [-100, 0x185d91, 0x464484, 0x0c1b43],
  [-66, 0x207cb0, 0x6764a2, 0x162f5d],
  [-40, 0x259fbe, 0xab809d, 0x174675],
  [-20, 0x32bdbd, 0xeaa48b, 0x146283],
  [-10, 0x59d4c4, 0xf6bb8e, 0x227997],
  [-5, 0x87e3ca, 0xffd69d, 0x36a1ac],
  [-3, 0x9de6cf, 0xffd69d, 0x35a1ac],
  [-1.6, 0xedfff0, 0xfff3d5, 0x8ed9d5],
  [0, 0xfffee6, 0xfff2cd, 0xaee6d9],
  [1.3, 0xf2d391, 0xf6ad6a, 0x728f9b],
  [2.6, 0xe5b86e, 0xe9935f, 0x657891],
  [5.2, 0xffdc8b, 0xffbd78, 0x7f8da9],
  [9, 0xffe7a7, 0xffd887, 0x8e98b3],
  [10.4, 0xe5d37f, 0xf6be71, 0x62838e],
  [13, 0xbad968, 0xd6bc56, 0x3c7685],
  [24, 0x96ca5a, 0xb6a652, 0x2d686f],
  [40, 0x73b855, 0x8f8c48, 0x215765],
  [57, 0x5bac58, 0x757b44, 0x1c495b],
  [74, 0x52985a, 0x796347, 0x193b50],
  [100, 0x8aaf68, 0xa97a57, 0x274974]
]
const palettes = [1, 2, 3].map(time => {
  const table = new Uint8Array(1601 * 3)
  let i = 0
  for (let n = 0; n <= 1600; n++) {
    const h = n / 8 - 100
    while (h > bands[i + 1][0]) i++
    const lo = bands[i]
    const hi = bands[i + 1]
    const t = (h - lo[0]) / (hi[0] - lo[0])
    for (let c = 0; c < 3; c++) {
      const shift = (2 - c) * 8
      const a = (lo[time] >> shift) & 255
      const b = (hi[time] >> shift) & 255
      table[n * 3 + c] = a + (b - a) * t
    }
  }
  return table
})

function paper(size) {
  const rng = randomFor('island:paper')
  const noise = createNoise2D(rng)
  const field = new Int8Array(area * size * size)
  let i = 0
  for (let y = 0; y < height * size; y++) {
    for (let x = 0; x < width * size; x++) {
      field[i++] = noise(x / 21, y / 21) * 35 + noise(x / 6, y / 5) * 23 + (rng() - .5) * 44
    }
  }
  return field
}

export function createShore(size) {
  const canvas = document.createElement('canvas')
  canvas.width = width * size
  canvas.height = height * size
  const ctx = canvas.getContext('2d', { alpha: false })
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  const data = pixels.data
  const texture = paper(size)
  // Bilinear sample coordinates, shared between full tide changes and small
  // brush patches. One grid point corresponds to the centre of a cell.
  const sample = i => clamp((i + .5) / size - .5, 0, width - 1.001)
  const xs = Float32Array.from({ length: canvas.width }, (_, i) => sample(i))
  function update(world, patch) {
    const { altitude, tide, sky } = world
    const palette = palettes[sky]
    const left = patch ? Math.max(0, patch.left - 1) * size : 0
    const top = patch ? Math.max(0, patch.top - 1) * size : 0
    const right = patch ? Math.min(width, patch.right + 2) * size : canvas.width
    const bottom = patch ? Math.min(height, patch.bottom + 2) * size : canvas.height
    for (let py = top; py < bottom; py++) {
      const y = Math.min(height - 1.001, sample(py))
      const row = Math.floor(y)
      const dy = y - row
      let p = py * canvas.width + left
      for (let px = left; px < right; px++, p++) {
        const x = xs[px]
        const col = Math.floor(x)
        const dx = x - col
        const i = indexOf(col, row)
        const a = altitude[i]
        const b = altitude[i + 1]
        const c = altitude[i + width]
        const d = altitude[i + width + 1]
        const topH = a + (b - a) * dx
        const botH = c + (d - c) * dx
        const grain = texture[p]
        const h = topH + (botH - topH) * dy - tide + grain * .026
        const band = Math.round(h * 8 + 800) * 3
        const slope = botH - topH + (b - a) * (1 - dy) + (d - c) * dy
        const shine = h < -1 ? grain * .18 : grain * .32 + clamp(slope * 1.8, -27, 20)
        const shade = sky === 2 ? shine * .58 : shine
        data[p * 4] = palette[band] + shade
        data[p * 4 + 1] = palette[band + 1] + shade
        data[p * 4 + 2] = palette[band + 2] + shade * .8
        data[p * 4 + 3] = 255
      }
    }
    ctx.putImageData(pixels, 0, 0, left, top, right - left, bottom - top)
  }
  return { canvas, update }
}

export function flecks(seed) {
  const rng = randomFor(seed + ':texture')
  return Array.from({ length: 5200 }, () => {
    const x = rng() * width
    const y = rng() * height
    return { x, y, i: indexOf(Math.floor(x), Math.floor(y)), size: rng(), light: rng() }
  })
}

export function drawSurface(ctx, world, marks) {
  const { altitude, tide, sky, objects } = world
  const night = sky === 2
  const surf = night ? '#66dff07d' : '#d9fff58f'
  const sun = night ? '#b4ecee9c' : '#ffffe4a6'
  const deep = night ? '#0c345e80' : '#17578545'
  const turf = night ? '#70d4c24d' : '#fff19473'
  const shade = night ? '#10335d64' : '#395c2954'
  ctx.lineCap = 'round'
  for (const { x, y, i, size: r, light } of marks) {
    const h = altitude[i] - tide
    if (h < -1) {
      if (r < .42 && h < -12) continue
      ctx.strokeStyle = light > .7 ? surf : deep
      ctx.lineWidth = .07 + light * .105
      ctx.beginPath()
      ctx.moveTo(x - r, y)
      ctx.quadraticCurveTo(x, y - .16, x + r, y)
      if (light > .8) {
        ctx.moveTo(x - r * .4, y + .32)
        ctx.lineTo(x + r, y + .32)
      }
      ctx.stroke()
    } else if (h < 11) {
      ctx.fillStyle = light > .35 ? sun : shade
      ctx.beginPath()
      ctx.ellipse(x, y, .10 + r * .2, .08 + r * .06, 0, 0, 2 * Math.PI)
      ctx.fill()
    } else {
      if (r < .22) continue
      ctx.strokeStyle = light > .5 ? turf : shade
      ctx.lineWidth = .12
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + .6 * r, y - .05)
      if (r > .7) {
        ctx.moveTo(x + .22, y)
        ctx.lineTo(x, y - .42)
        ctx.moveTo(x + .32, y)
        ctx.lineTo(x + .38, y - .5)
      }
      ctx.stroke()
    }
  }
  // Average neighbours once so winding paths do not look like staircases.
  const links = new Map()
  function centre(i) {
    if (links.has(i)) return links.get(i)
    const x = i % width
    const y = Math.floor(i / width)
    let dx = 0, dy = 0, weight = 1
    for (const delta of [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1]) {
      const j = i + delta
      if (objects[j] !== item.trail || altitude[j] - tide <= 1 || Math.abs(x - j % width) > 1) continue
      dx += j % width - x
      dy += Math.floor(j / width) - y
      weight++
    }
    const point = [x + dx / weight + .5, y + dy / weight + .5]
    links.set(i, point)
    return point
  }
  ctx.beginPath()
  for (let i = 0; i < area; i++) {
    if (objects[i] !== item.trail || altitude[i] - tide <= 1) continue
    const [x, y] = centre(i)
    ctx.moveTo(x, y)
    ctx.lineTo(x + .01, y)
    for (const delta of [1, width, width + 1, width - 1]) {
      const j = i + delta
      if (objects[j] !== item.trail || altitude[j] - tide <= 1 || Math.abs(i % width - j % width) > 1) continue
      ctx.moveTo(x, y)
      ctx.lineTo(...centre(j))
    }
  }
  ctx.lineWidth = 1.7
  ctx.strokeStyle = night ? '#456775' : '#b39151'
  ctx.stroke()
  ctx.lineWidth = 1.34
  ctx.strokeStyle = ['#fceaad', '#ffd593', '#8695ad'][sky]
  ctx.stroke()
}
