import { clamp, height, indexOf, inside, isBuilding, item, near, visible, width } from './world.js'

export const tools = [
  { id: 'land', label: '造陆', hint: '在海上拖动，画一片新陆地。' },
  { id: 'water', label: '挖水', hint: '划过陆地挖出水道，沿途的建筑和植物也会被清走。' },
  { id: 'tree', label: '种树', hint: '涂过空地，松树、果树和椰树会随地势生长。' },
  { id: 'flowers', label: '花田', hint: '在空地上画出花丛，等蝴蝶来访。' },
  { id: 'trail', label: '小径', hint: '拖出一条小径，沿途草木会让路。', fixed: true },
  { id: 'house', label: '小屋', hint: '点一块空地建屋，房子附近要留出间距。', fixed: true },
  { id: 'mill', label: '风车', hint: '点陆地建一座风车，给叶片留出旋转的空间。', fixed: true },
  { id: 'beacon', label: '灯塔', hint: '点陆地建塔，换到晚霞或星夜，看灯束扫过海面。', fixed: true },
  { id: 'sail', label: '帆船', hint: '在海面点一下，让帆船停泊。', fixed: true },
  { id: 'clear', label: '清理', hint: '擦掉沿途的装饰、植物和建筑，保留原来的地形。' }
]
export const sizes = [3, 6, 10]

function build(world, x, y, id) {
  const at = indexOf(x, y)
  const sail = id === item.sail
  if (!visible(id, world.altitude[at] - world.tide)) return sail ? '帆船需要放在水里。' : '请换到陆地，或先造陆。'
  const top = id === item.beacon ? 12 : id === item.mill ? 10 : 7
  if (x < 4 || x >= width - 4 || y < top || y >= height - 1) return '离画面边缘太近了，往岛心挪一点。'
  if (near(world, x, y, 8, isBuilding)) return '附近已有建筑或帆船，挪开一点试试。'
  if (!sail) {
    for (let dy = -5; dy <= 2; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (!inside(x + dx, y + dy)) continue
        const i = indexOf(x + dx, y + dy)
        if (world.objects[i] < item.house) world.objects[i] = 0
      }
    }
  }
  world.objects[at] = id
  return ''
}

function sculpt(world, i, x, y, d, r, land) {
  // Max/min against the same rounded mound means a slow brush and a quick
  // pass leave the same coastline. Revisiting a point does not add height.
  const fringe = Math.sin(.72 * x + .32 * y) * 2 + Math.cos(.91 * y - .41 * x) * 2
  const distance = Math.sqrt(d) / r
  const rise = Math.round(29 * (1 - distance) - 52 * Math.max(0, distance - 1) ** 2 + fringe)
  const before = world.altitude[i]
  const next = land ? Math.max(before, world.tide + rise) : Math.min(before, world.tide - rise)
  if (before === next) return false
  world.altitude[i] = next
  const id = world.objects[i]
  // Raising a submerged house or digging around a stranded boat should
  // restore it, even if this brush pass only reaches the edge of its cell.
  if (id && (id === item.sail) === land && !visible(id, next - world.tide)) world.objects[i] = 0
  return true
}

function grow(world, i, x, y, flowers) {
  const altitude = world.altitude[i] - world.tide
  if (altitude < 3 || world.objects[i] || near(world, x, y, 4, isBuilding)) return false
  if (near(world, x, y, flowers ? 2 : 3, Boolean)) return false
  if (flowers) world.objects[i] = item.flowers
  else world.objects[i] = altitude < 12 ? item.palm : altitude > 35 || i % 5 <= 1 ? item.pine : item.tree
  return true
}

function dab(world, tool, radius, cx, cy) {
  const focus = indexOf(cx, cy)
  if (tool === 'trail') {
    if (world.altitude[focus] - world.tide <= 1 || world.objects[focus] >= item.house) return false
    world.objects[focus] = item.trail
    return true
  }
  const terrain = tool === 'land' || tool === 'water'
  const planting = tool === 'tree' || tool === 'flowers'
  const edge = terrain ? radius * 1.6 : radius
  let changed = planting && grow(world, focus, cx, cy, tool === 'flowers')
  for (let y = Math.max(0, cy - Math.floor(edge)); y <= Math.min(height - 1, cy + edge); y++) {
    for (let x = Math.max(0, cx - Math.floor(edge)); x <= Math.min(width - 1, cx + edge); x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (d > edge ** 2) continue
      const i = indexOf(x, y)
      if (terrain) {
        if (sculpt(world, i, x, y, d, radius, tool === 'land')) changed = true
      } else if (tool === 'clear' && world.objects[i]) {
        world.objects[i] = 0
        changed = true
      } else if (planting && ((x * 7 + y * 13) % 5 === 1 || (x * 17 + y) % 7 === 0)) {
        if (grow(world, i, x, y, tool === 'flowers')) changed = true
      }
    }
  }
  return changed
}

// One stroke can span many pointer events or keyboard steps. The caller owns
// a private draft until release, so cancel and undo both operate atomically.
export function brush(tool, radius) {
  let last
  let changed = false
  let error = ''
  const single = isBuilding(item[tool])
  const terrain = tool === 'land' || tool === 'water'
  function move(world, x, y) {
    x = clamp(Math.round(x), 0, width - 1)
    y = clamp(Math.round(y), 0, height - 1)
    if (last && (single || (last.x === x && last.y === y))) return null
    const from = last || { x, y }
    last = { x, y }
    let dirty = false
    if (single) {
      error = build(world, x, y, item[tool])
      dirty = !error
    } else {
      const steps = Math.max(1, Math.abs(x - from.x), Math.abs(y - from.y))
      for (let k = 1; k <= steps; k++) {
        const px = Math.round(from.x + (x - from.x) * k / steps)
        const py = Math.round(from.y + (y - from.y) * k / steps)
        if (dab(world, tool, radius, px, py)) dirty = true
      }
    }
    if (!dirty) return null
    changed = true
    const span = Math.ceil(radius * 1.6)
    return {
      terrain,
      left: Math.min(x, from.x) - span, top: Math.min(y, from.y) - span,
      right: Math.max(x, from.x) + span, bottom: Math.max(y, from.y) + span
    }
  }
  return {
    move,
    get changed() { return changed },
    get error() {
      if (changed) return ''
      if (error) return error
      if (tool === 'tree' || tool === 'flowers') return '找一块有空位的陆地，或先用清理笔刷。'
      if (tool === 'trail') return '请在没有建筑的陆地上画小径。'
      if (tool === 'clear') return '这里没有可清理的物件。'
      return tool === 'land' ? '这里已经足够高了。' : '这里已经足够深了。'
    }
  }
}
