import { createNoise2D } from 'simplex-noise'

export const width = 144
export const height = 96
export const area = width * height
export const firstSeed = '青柚湾·615'
export const item = Object.freeze({
  pine: 1, tree: 2, palm: 3, flowers: 4, house: 5, mill: 6, beacon: 7, sail: 8, trail: 9
})
export const skies = ['晴日', '晚霞', '星夜']
export const tideLimit = 16
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
export const indexOf = (x, y) => y * width + x
export const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height
export const isBuilding = id => id >= item.house && id <= item.sail
export const visible = (id, altitude) => id === item.sail ? altitude < -1 : altitude > 1

// A named seed gets independent repeatable streams for terrain, plants and art.
export function randomFor(text) {
  let state = 2166136261
  for (const ch of text) state = Math.imul(state ^ ch.codePointAt(0), 16777619)
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function terrain(seed) {
  const random = randomFor(seed)
  const noise = createNoise2D(random)
  const angle = (random() - .5) * .63
  const tilt = random() < .5 ? -1 : 1
  const bay = .35 + random() * .16
  const size = .63 + random() * .13
  const altitude = new Int8Array(area)
  const ellipse = (x, y, rx, ry) => 1 - Math.sqrt((x / rx) ** 2 + (y / ry) ** 2)
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const u = (col + .5) * 2 / width - 1
      const v = (row + .5) * 2 / height - 1
      const x = tilt * (u * Math.cos(angle) + v * Math.sin(angle)) + noise(u * 1.7, v * 1.7) * .105
      const y = v * Math.cos(angle) - u * Math.sin(angle) + noise(u * 1.9 + 7, v * 1.9) * .12
      // A crescent bay, a long headland and small keys in the outer shallows.
      const coast = Math.max(
        Math.min(
          Math.max(ellipse(x + .1, y + .02, size, .73), ellipse(x - .39, y + .27, .31, .33)),
          -ellipse(x - bay, y - .38, .42, .47)
        ),
        ellipse(x - .58, y - .53, .14, .19) * .54,
        ellipse(x + .68, y + .6, .11, .115) * .42,
        ellipse(x + .72, y - .35, .10, .13) * .36
      )
      const detail = noise(x * 4, y * 3) * 10 + noise(x * 9, y * 7) * 5 + noise(x * 22, y * 14) * 2
      const edge = (.91 - Math.max(Math.abs(u), Math.abs(v))) * 410
      altitude[indexOf(col, row)] = clamp(Math.round(Math.min(coast * 76 + detail, edge)), -80, 80)
    }
  }
  return altitude
}

export function near(world, x, y, radius, matches) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius || !inside(x + dx, y + dy)) continue
      const index = indexOf(x + dx, y + dy)
      if (matches(world.objects[index], world.altitude[index] - world.tide)) return true
    }
  }
  return false
}

function settle(world) {
  const random = randomFor(world.seed + ':settlement')
  const { altitude, objects } = world
  function site(cx, cy, type, target) {
    let best = Infinity
    let place
    for (let y = 13; y < height - 6; y++) {
      for (let x = 7; x < width - 7; x++) {
        const i = indexOf(x, y)
        const h = altitude[i]
        if (type === item.sail ? h > -18 : h < 9) continue
        const cost = (x - cx) ** 2 + (y - cy) ** 2 + .4 * (h - target) ** 2
        if (cost > best || near(world, x, y, 11, isBuilding)) continue
        if (near(world, x, y, 3, (_, h) => !visible(type, h))) continue
        best = cost
        place = { x, y }
      }
    }
    if (place) objects[indexOf(place.x, place.y)] = type
    return place
  }
  const village = site(63, 47, item.house, 30)
  const cottage = site(79, 50, item.house, 28)
  const mill = site(60, 29, item.mill, 32)
  site(107, 45, item.beacon, 12)
  site(25, 70, item.sail, -37)
  site(123, 30, item.sail, -36)

  function link(a, b) {
    if (!a || !b) return
    const length = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * 2)
    for (let k = 0; k <= length; k++) {
      const t = k / length
      const x = Math.round(a.x + t * (b.x - a.x) + Math.sin(t * Math.PI) * 1.8)
      const y = Math.round(a.y + t * (b.y - a.y) + Math.sin(t * Math.PI * 2) * 1.3)
      const i = indexOf(x, y)
      if (!objects[i] && altitude[i] > 3) objects[i] = item.trail
    }
  }
  link(village, cottage)
  link(mill, village)
  const forest = createNoise2D(random)
  let flowers = 0
  for (let count = 0; count < 5600; count++) {
    const i = Math.floor(random() * area)
    const h = altitude[i]
    if (h < 5 || objects[i] || (h < 11 && count > 2500)) continue
    const x = i % width
    const y = Math.floor(i / width)
    const growth = forest(x / 21, y / 21)
    if (growth < -.18 && random() > .035) continue
    if (near(world, x, y, 6, isBuilding) || near(world, x, y, 3, Boolean)) continue
    if (flowers < 12 && growth < .25 && h >= 10) {
      objects[i] = item.flowers
      flowers++
    } else {
      objects[i] = h < 12 ? item.palm : h > 35 || random() > .57 ? item.pine : item.tree
    }
  }
}

export function createIsland(seed = firstSeed) {
  const world = { seed, altitude: terrain(seed), objects: new Uint8Array(area), tide: 0, sky: 0 }
  settle(world)
  return world
}

export function copyIsland(world) {
  return { ...world, altitude: world.altitude.slice(), objects: world.objects.slice() }
}

// Use four-way land connectivity, ignoring tiny exposed rocks.
export function survey(world) {
  const { altitude, objects, tide } = world
  const visited = new Uint8Array(area)
  const queue = new Uint16Array(area)
  const counts = Array(item.trail + 1).fill(0)
  let islands = 0
  let dry = 0
  let tail
  function visit(i) {
    if (visited[i] || altitude[i] <= tide) return
    visited[i] = 1
    queue[tail++] = i
  }
  for (let i = 0; i < area; i++) {
    if (objects[i] && visible(objects[i], altitude[i] - tide)) counts[objects[i]]++
    if (visited[i] || altitude[i] <= tide) continue
    tail = 0
    visit(i)
    for (let head = 0; head < tail; head++) {
      const p = queue[head]
      if (p % width) visit(p - 1)
      if (p % width !== width - 1) visit(p + 1)
      if (p >= width) visit(p - width)
      if (p < area - width) visit(p + width)
    }
    dry += tail
    if (tail >= 24) islands++
  }
  const guests = [
    { name: '蝴蝶', id: 'butterfly', need: '花丛', count: counts[item.flowers], goal: 24 },
    { name: '热气球', id: 'balloon', need: '风车', count: counts[item.mill], goal: 2 },
    { name: '小鲸鱼', id: 'whale', need: '岛屿', count: islands, goal: 4 },
    { name: '祈愿灯', id: 'lantern', need: '小屋', count: counts[item.house], goal: 4 }
  ]
  return { dry, islands, guests, percent: Math.round(dry / area * 100) }
}
