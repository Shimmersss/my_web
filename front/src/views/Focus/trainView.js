import { glow, gull, randomSequence, star } from '@/utils/coast'

import { createAurora } from './aurora'
import { createRain } from './rain'
import { traceLight } from './windowTrail'

// Three distances, expressed in landscape pixels at a reference height of 940.
// Each tile is painted once; no scrolling copy of the full background is required.
const tileWidth = 2400
const tileHeight = 310
const mod = (n, d) => (n % d + d) % d
const TAU = Math.PI * 2

function vegetation(night, near) {
  const rand = randomSequence(near ? 253 : 995)
  const tile = document.createElement('canvas')
  tile.width = tileWidth
  tile.height = tileHeight
  const ctx = tile.getContext('2d')
  const colors = night
    ? ['#061324', '#0b1f38', '#09223e', '#133555', '#2d4860']
    : ['#112b32', '#173b37', '#23504a', '#43654a', '#9b884c']
  const terrain = x => {
    const phase = TAU * x / tileWidth
    return tileHeight - (near ? 35 : 83) - Math.sin(phase * 4) * 18 - 7 * Math.sin(phase * 11)
  }
  ctx.beginPath()
  ctx.moveTo(0, tileHeight)
  for (let x = 0; x <= tileWidth; x += 2) ctx.lineTo(x, terrain(x))
  ctx.lineTo(tileWidth, tileHeight)
  ctx.fillStyle = colors[1]
  ctx.fill()
  for (let i = 0; i < (near ? 550 : 1600); i++) {
    const x = rand() * tileWidth
    const h = 8 + 68 * rand() ** 3
    const y = terrain(x)
    const bend = (rand() - .84) * h * .44
    const color = colors[Math.floor(rand() * 3)]
    ctx.strokeStyle = color
    ctx.lineWidth = near ? 2.5 : 1.2
    ctx.beginPath()
    ctx.moveTo(x, y + 8)
    ctx.quadraticCurveTo(x, y - h / 2, x + bend, y - h)
    ctx.stroke()
    for (let j = 0; j < 9; j++) {
      const u = j / 10
      const d = j % 2 ? -1 : 1
      const r = near ? 5 + rand() * 15 : 5 + rand() * 7
      ctx.fillStyle = rand() < .2 && u < .45 ? colors[3] : color
      ctx.beginPath()
      ctx.ellipse(x + bend * (1 - u) ** 2 + d * r * .5, y - h * (1 - u), r, r * (near ? .22 : .42), -.6 * d, 0, TAU)
      ctx.fill()
    }
    if (rand() < .17) {
      ctx.fillStyle = night ? '#819995' : rand() < .6 ? '#e9b042' : '#f8d279'
      for (let j = 0; j < 5; j++) {
        const a = j * TAU / 5
        ctx.beginPath()
        ctx.ellipse(x + bend + Math.cos(a) * 3, y - h + Math.sin(a) * 3, 2.8, 1.9, a, 0, TAU)
        ctx.fill()
      }
    }
  }
  return tile
}

function drawStrip(ctx, tile, width, shift) {
  for (let x = -mod(shift, tileWidth); x < width; x += tileWidth) {
    ctx.drawImage(tile, Math.round(x), 940 - tileHeight)
  }
}

// A small inlet passes occasionally. Rasterise its textured hills and village once.
function paintInlet(night) {
  const rand = randomSequence(93)
  const shore = document.createElement('canvas')
  shore.width = 970
  shore.height = 138
  const ctx = shore.getContext('2d')
  const colors = night ? ['#112a4c', '#0c2742', '#0b223b'] : ['#466471', '#335362', '#254956']
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = colors[i]
    ctx.beginPath()
    ctx.moveTo(0, 121)
    for (let x = 0; x <= 970; x++) {
      const profile = Math.max(0, Math.sin(Math.PI * x / 970)) ** 1.4
      const h = (87 - i * 29 + 16 * Math.sin(x * .021 + i * 2) + 7 * Math.sin(x * .044) + rand() * 6)
      ctx.lineTo(x, 121 - profile * h)
    }
    ctx.closePath()
    ctx.fill()
  }
  for (let i = 0; i < 84; i++) {
    const x = 100 + rand() * 670
    const w = 4 + rand() * 12
    const y = 119 - Math.sin(Math.PI * x / 920) * (6 + rand() * 9)
    ctx.fillStyle = night ? '#1a334d' : rand() > .54 ? '#ae8a74' : '#849399'
    ctx.fillRect(x, y, w, 121 - y)
    ctx.fillStyle = night ? '#13223a' : '#62585a'
    ctx.fillRect(x - 1, y - 2, w + 2, 2)
    ctx.fillStyle = night ? '#ffd28b' : '#eac59a'
    for (let j = 1; j < w - 1; j += 4) if (rand() > .37) ctx.fillRect(x + j, y + 2, 1.8, 2.3)
    ctx.fillStyle = night ? '#ffdf9145' : '#ffd9a057'
    ctx.fillRect(x, 121 + rand() * 14, w * rand(), 1)
  }
  return shore
}

function headlands(ctx, inlet, width, t, horizon) {
  const period = 2900
  const shift = mod(t * 25 + 885, period)
  for (let x = -shift; x < width; x += period) {
    if (x + inlet.width < 0) continue
    ctx.drawImage(inlet, x, horizon - 66)
  }
}

function railway(ctx, width, t, night) {
  const shade = night ? '#071122' : '#192c35'
  const rim = night ? '#283a59' : '#a66d43'
  const spacing = 2710
  ctx.fillStyle = shade
  ctx.strokeStyle = shade
  // Catenary sag and masts pass together at the speed of the near bank.
  for (let x = mod(-t * 364 + 2040, spacing) - spacing; x < width; x += spacing) {
    ctx.lineWidth = 2
    for (const y of [16, 37]) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + spacing / 2, y + 106, x + spacing, y)
      ctx.stroke()
    }
    ctx.fillStyle = shade
    ctx.fillRect(x - 9, -1, 18, 942)
    ctx.fillRect(x - 48, 46, 96, 9)
    ctx.fillRect(x - 15, 157, 30, 5)
    ctx.fillRect(x - 37, 13, 11, 34)
    ctx.fillRect(x + 26, 13, 11, 34)
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(x - 43, 52)
    ctx.lineTo(x, 110)
    ctx.lineTo(x + 43, 52)
    ctx.stroke()
    ctx.fillStyle = rim
    ctx.fillRect(x + 6, 0, 2, 940)
    ctx.fillRect(x - 48, 45, 96, 2)
  }
  ctx.fillStyle = shade
  ctx.fillRect(-1, 813, width + 2, 11)
  ctx.fillRect(-1, 877, width + 2, 5)
  ctx.fillStyle = rim
  ctx.fillRect(-1, 812, width + 2, 1.5)
  for (let x = -mod(t * 510, 304); x < width; x += 304) {
    ctx.fillStyle = shade
    ctx.fillRect(x, 810, 12, 134)
    ctx.fillRect(x - 3, 808, 18, 8)
    ctx.fillStyle = rim
    ctx.fillRect(x - 2, 807, 16, 1.5)
    ctx.fillRect(x + 10, 825, 2, 57)
  }
}

export function trainRenderer() {
  const rand = randomSequence(4210)
  const reflections = Array.from({ length: 244 }, () => ({
    u: rand(), v: rand(), f: 1 + rand() * 3, phase: TAU * rand(), length: 3 + rand() * 17
  }))
  let weather, lights, previous
  let strength = 0
  const tiles = new Map()
  return (ctx, width, height, time, night, rain, trail, aurora, still) => {
    if (!tiles.has(night)) {
      tiles.set(night, { near: vegetation(night, true), bank: vegetation(night, false), inlet: paintInlet(night) })
    }
    const { near, bank, inlet } = tiles.get(night)
    const points = trail.frame(time, rain)
    const scale = height / 940
    const w = width / scale
    const zoom = Math.max(1, w / 1672)
    const offset = (w - zoom * 1672) * .67
    const top = (1 - zoom) * 940 * .59
    const horizon = top + 596 * zoom
    const sunX = offset + 1193 * zoom
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.scale(scale, scale)
    const target = night && !rain && aurora ? 1 : 0
    if (still || previous === undefined || rain || !night) strength = target
    else {
      const step = (time - previous) / .92
      strength = target ? Math.min(1, strength + step) : Math.max(0, strength - step)
    }
    previous = time
    if (strength) {
      lights ??= createAurora()
      lights(ctx, w, horizon, time, strength * strength * (3 - 2 * strength))
    }
    ctx.globalCompositeOperation = 'screen'
    glow(ctx, sunX, top + 495 * zoom, 125 * zoom, night ? '#c8edff34' : '#ffb75255')
    for (let i = 0; i < reflections.length; ++i) {
      const p = reflections[i]
      const k = (.5 + Math.sin(time * p.f + p.phase) * .5) ** 4
      if (night && i % 2 === 0) {
        ctx.globalAlpha = k
        star(ctx, p.u * w, p.v * horizon * .77, 2.4, 3.5, '#e7f4ff')
      }
      const y = horizon + 7 + p.v * Math.max(0, 846 - horizon)
      const x = i % 3 ? sunX + (p.u - .5) * (155 + 275 * p.v) : p.u * w
      ctx.globalAlpha = k * (i % 3 ? .82 : .32)
      ctx.fillStyle = night ? '#b3deff' : '#ffde9d'
      ctx.fillRect(x + 6 * Math.sin(p.phase + time), y, p.length, 1.2 + p.v * 1.75)
      if (i % 14 === 0) star(ctx, x, y, 6 * k, 10 * k, '#fff8d1')
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    headlands(ctx, inlet, w, time, horizon)
    if (!night) {
      for (let i = 0; i < 5; i++) {
        const x = w + 200 - mod(time * 73 + i * 35 + 330, w + 800)
        gull(ctx, x, horizon - 135 - 28 * Math.sin(time * .65 + i) - 23 * i, 15 - i, time * 4 + i * 1.3, '#20384a')
      }
    }
    drawStrip(ctx, bank, w, time * 154)
    railway(ctx, w, time, night)
    drawStrip(ctx, near, w, time * 646)
    if (rain) {
      weather ??= createRain()
      weather(ctx, w, time, points)
    } else {
      traceLight(ctx, points, w, time, night)
    }
    ctx.restore()
  }
}
