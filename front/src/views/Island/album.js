import { area, createIsland, isBuilding, item, skies, tideLimit } from './world.js'

export const albumKey = 'shimmer.island.v1'
export const validSeed = seed => typeof seed === 'string' && /^[\p{L}\p{N}· _-]{1,20}$/u.test(seed) && seed.trim() === seed
export function nextSeed(current) {
  const words = ['晚风', '蜜柚', '花火', '小鹿', '云朵', '珊瑚', '夏日', '铃兰', '蜜桃', '月见']
  const coast = ['湾', '港', '岬', '岛', '屿']
  const choose = values => values[Math.floor(Math.random() * values.length)]
  let seed
  do {
    seed = choose(words) + choose(coast) + '·' + (100 + Math.floor(Math.random() * 900))
  } while (seed === current)
  return seed
}

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)))
}
function decode(text, Type, min, max) {
  if (typeof text !== 'string' || text.length !== area * 4 / 3) return null
  const data = Type.from(atob(text), ch => ch.charCodeAt(0))
  return data.length === area && !data.some(value => value < min || value > max) ? data : null
}

export function serialize(world) {
  const { seed, tide, sky, altitude, objects } = world
  return JSON.stringify({ version: 1, seed, tide, sky, altitude: encode(altitude), objects: encode(objects) })
}
export function restore(value) {
  if (!value || typeof value !== 'string' || value.length > 40000) return null
  try {
    const { version, seed, tide, sky, altitude, objects } = JSON.parse(value)
    if (version !== 1 || !validSeed(seed) || !Number.isInteger(tide) || Math.abs(tide) > tideLimit ||
      !Number.isInteger(sky) || !skies[sky]) return null
    const relief = decode(altitude, Int8Array, -80, 80)
    const marks = decode(objects, Uint8Array, 0, item.trail)
    if (!relief || !marks) return null
    // Files can come from another browser. Reject implausibly dense imports
    // before any sprites or animated sails are built on the canvas.
    let buildings = 0
    let plants = 0
    for (const id of marks) {
      if (isBuilding(id) && ++buildings > 320) return null
      if (id > 0 && id < item.house && ++plants > 4200) return null
    }
    return { seed, tide, sky, altitude: relief, objects: marks }
  } catch { return null }
}

export function album(initial = createIsland()) {
  const past = []
  const future = []
  let current = initial
  return {
    get world() { return current },
    get undoable() { return past.length > 0 },
    get redoable() { return future.length > 0 },
    commit(next) {
      past.push(current)
      if (past.length > 32) past.shift()
      future.length = 0
      current = next
    },
    undo() {
      if (!past.length) return
      future.push(current)
      current = past.pop()
    },
    redo() {
      if (!future.length) return
      past.push(current)
      current = future.pop()
    }
  }
}
