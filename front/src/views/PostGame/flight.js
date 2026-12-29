import Matter from 'matter-js'

const { Engine, World, Bodies, Body, Events } = Matter
export const envelope = { x: 171, y: 391 }
export const board = { width: 1000, height: 562, water: 524 }
export const limits = { angle: [10, 75], power: [30, 100] }
export const tick = 1000 / 120
const radians = degrees => degrees * Math.PI / 180

export function bound(field, value) {
  const [min, max] = limits[field]
  return Math.max(min, Math.min(max, Math.round(value)))
}

// The preview and actual launch use the same fixed-size steps. A short flight
// is computed once, then displayed according to elapsed time, even on slow phones.
export function fly(level, aim) {
  const engine = Engine.create({ gravity: { x: level.wind * 0.045, y: 0.84 } })
  const letter = Bodies.circle(envelope.x, envelope.y, 16, {
    frictionAir: 0.002, friction: 0, restitution: 0.04
  })
  const power = bound('power', aim.power) * 0.2
  const angle = radians(bound('angle', aim.angle))
  Body.setVelocity(letter, { x: power * Math.cos(angle), y: -power * Math.sin(angle) })
  const { x, y } = level.box
  const sensor = { isSensor: true, isStatic: true }
  const objects = [
    Bodies.rectangle(x, y, 75, 58, { ...sensor, label: 'mail' }),
    ...level.stamps.map((point, i) => Bodies.circle(point.x, point.y, 22, { ...sensor, label: 'stamp-' + i })),
    ...level.walls.map(wall => Bodies.rectangle(wall.x, wall.top + 260, wall.width, 520, { ...sensor, label: 'stone' })),
    ...(level.balloon ? [
      Bodies.circle(level.balloon.x, level.balloon.y, 51, { ...sensor, label: 'balloon' }),
      Bodies.rectangle(level.balloon.x, level.balloon.y + 64, 36, 48, { ...sensor, label: 'balloon' })
    ] : []),
    ...level.rafts.map((raft, i) => {
      const pad = Bodies.rectangle(raft.x, raft.y, raft.width, 26, {
        label: 'raft-' + i, angle: radians(raft.tilt), isStatic: true
      })
      // Matter resets restitution on static bodies at creation.
      pad.restitution = 0.95
      return pad
    }),
    Bodies.rectangle(x + 60, y + 215, 246, 270, { ...sensor, label: 'pier' }),
    Bodies.rectangle(80, 525, 260, 144, { ...sensor, label: 'pier' })
  ]
  World.add(engine.world, [letter, ...objects])
  const frames = []
  const stamps = []
  const bounces = []
  let result = ''
  Events.on(engine, 'collisionStart', ({ pairs }) => {
    for (const { bodyA, bodyB } of pairs) {
      const label = (bodyA === letter ? bodyB : bodyA).label
      if (label.startsWith('stamp-')) {
        const index = Number(label.slice(6))
        if (stamps[index] === undefined) stamps[index] = frames.length
      } else if (label.startsWith('raft-')) {
        bounces.push({ index: Number(label.slice(5)), frame: frames.length })
      } else result = label
    }
  })
  frames.push({ ...envelope, angle: -angle * 180 / Math.PI })
  while (!result && frames.length < 480) {
    Engine.update(engine, tick)
    const { x: px, y: py } = letter.position
    const tilt = Math.atan2(letter.velocity.y, letter.velocity.x) * 180 / Math.PI
    frames.push({ x: px, y: py, angle: tilt })
    if (py < -15) result = 'high'
    if (px < -15) result = 'back'
    if (px > board.width + 15) result = 'far'
    if (py >= board.water) result = 'sea'
  }
  Events.off(engine)
  Engine.clear(engine)
  return {
    frames, stamps, bounces, result: result || 'sea',
    score: result === 'mail' ? 1 + stamps.filter(Number.isInteger).length : 0
  }
}
