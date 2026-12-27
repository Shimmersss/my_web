import { onScopeDispose, ref } from 'vue'

// One audio graph follows the three moon pages. A visit always starts silent.
const cues = {
  shuffle: [0.1, 2.24, 1],
  flip: [3.06, 0.7, .65],
  light: [5.32, 3.22, 12]
}
const enabled = ref(false)
const starting = ref(false)
const supported = typeof window !== 'undefined' && typeof window.AudioContext === 'function'
let engine

export function moonCue(name) {
  const room = engine
  if (!room?.deck || !enabled.value || document.hidden || !cues[name]) return
  const { ctx, deck, output, last } = room
  const time = ctx.currentTime
  if (ctx.state !== 'running' || time - (last.get(name) ?? -10) < .15) return
  const [start, length, volume] = cues[name]
  const source = ctx.createBufferSource()
  source.buffer = deck
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, time)
  gain.gain.linearRampToValueAtTime(volume, time + .017)
  gain.gain.setValueAtTime(volume, time + length - .09)
  gain.gain.linearRampToValueAtTime(0, time + length)
  source.connect(gain).connect(output)
  source.onended = () => { source.disconnect(); gain.disconnect() }
  source.start(time, start, length)
  last.set(name, time)
}

function stop() {
  const room = engine
  engine = null
  enabled.value = false
  starting.value = false
  document.removeEventListener('visibilitychange', visibility)
  if (!room) return
  room.controller.abort()
  const { ctx, output } = room
  if (ctx.state !== 'running') { ctx.close().catch(() => {}); return }
  output.gain.cancelScheduledValues(ctx.currentTime)
  output.gain.setTargetAtTime(0, ctx.currentTime, .03)
  setTimeout(() => ctx.close().catch(() => {}), 160)
}

function visibility() {
  const room = engine
  if (!room) return
  const changing = document.hidden ? room.ctx.suspend() : room.ctx.resume()
  changing.catch(() => { if (room === engine) stop() })
}

async function toggle() {
  if (engine) return stop()
  if (!supported) return
  const ctx = new AudioContext()
  const controller = new AbortController()
  const output = ctx.createGain()
  output.gain.value = 0
  output.connect(ctx.destination)
  const room = { ctx, controller, output, last: new Map() }
  engine = room
  starting.value = true
  async function load(name) {
    const response = await fetch('/tarot/cinema/' + name + '.mp3', { signal: controller.signal })
    if (!response.ok) throw new Error('音效加载失败')
    return ctx.decodeAudioData(await response.arrayBuffer())
  }
  try {
    const [shore, deck] = await Promise.all([load('shore'), load('deck'), ctx.resume()])
    if (engine !== room) return
    const bed = ctx.createBufferSource()
    bed.buffer = shore
    bed.loop = true
    bed.loopEnd = Math.min(23, shore.duration)
    const level = ctx.createGain()
    level.gain.value = 2.4
    bed.connect(level).connect(output)
    room.deck = deck
    bed.start()
    output.gain.setTargetAtTime(1, ctx.currentTime, .35)
    starting.value = false
    enabled.value = true
    document.addEventListener('visibilitychange', visibility)
    if (document.hidden) visibility()
  } catch (error) {
    if (engine === room) { stop(); throw error }
  }
}
export function useMoonSound({ host = false } = {}) {
  if (host) onScopeDispose(stop)
  return { enabled, starting, toggle, supported }
}
