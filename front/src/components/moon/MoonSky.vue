<template>
  <div class="moon-sky" aria-hidden="true">
    <canvas ref="field"></canvas>
  </div>
</template>
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useMoonMotion } from '@/composables/useMoonMotion'
import { cycle, fade, line, random, sprite } from './effects/motifs'
import { project } from './effects/projection'

const props = defineProps({ paused: Boolean, scene: Object })
const { reducedMotion } = useMoonMotion()
const field = ref(null)
const stars = Array.from({ length: 228 }, (_, i) => ({
  x: random(i + 789), y: random(i + 82) * .663,
  size: .38 + .77 * random(213 + 3 * i),
  phase: random(i + 97) * 2 * Math.PI,
  speed: 1 + random(i + 4336) * 1.35
}))
const lights = Array.from({ length: 44 }, (_, i) => ({
  x: random(i + 405), drift: random(i + 16) * 64 + 6,
  phase: random(i + 199), speed: .025 + random(i + 4) * .065
}))
const crests = Array.from({ length: 36 }, (_, i) => ({
  phase: random(i + 826), spread: random(i + 908) - .5, brightness: .5 * random(489 + i)
}))
// The points stay fixed between resizes. Only their brightness and glints move.
let sky = []
let ctx, resize, visible
let width, height, density, id = 0, played = 0, last, onscreen = false, started = 0
function paint(t) {
  ctx.clearRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = '#c8ebff'
  for (const star of sky) {
    const intensity = .5 + .5 * Math.sin(t * star.speed + star.phase)
    ctx.globalAlpha = .14 + intensity * .56
    ctx.fill(star.point)
    if (star.size > 1.04) {
      sprite(ctx, 'star', star.x, star.y, 1.8 + intensity * 2.5, '#ffdc98', intensity * .68)
      ctx.fillStyle = '#c8ebff'
    }
  }
  for (let i = 0; i < Math.min(width / 16, lights.length); i++) {
    const light = lights[i]
    const p = cycle(light.phase + t * light.speed)
    const x = light.x * width + light.drift * Math.cos(4 * p)
    const y = (.94 - .59 * p) * height
    sprite(ctx, 'firefly', x, y, .7 + 1.1 * light.phase, '#ffd482', fade(p) * (.48 + .32 * Math.sin(10 * p)))
  }
  // A narrow glint on the wave crests follows the painted reflection from the horizon.
  for (let i = 0; i < crests.length; i++) {
    const crest = crests[i]
    const p = cycle(crest.phase + t * .15)
    const x = width * .5 + crest.spread * width * (.04 + p * .085)
    const y = height * (.701 + p * .17)
    line(ctx, '#ffda9f', fade(p) * crest.brightness, .6 + p, x - i / 3, y, x + i / 3, y)
  }
  const p = cycle((t + 4) / 11) * 6.5
  if (p < 1) {
    const x = (1 - .39 * p) * width, y = (.02 + p * .39) * height
    for (let i = 0; i < 20; i++) {
      const a = i / 20
      line(ctx, '#c9f6ff', fade(p) * .72 * (1 - a) ** 2, 1.4 - a, x + i * 6, y - i * 2.7, x + i * 6 + 6, y - i * 2.7 - 2.7)
    }
    sprite(ctx, 'star', x, y, 3, '#c9f6ff', fade(p))
  }
  if (props.scene) project(ctx, props.scene, t - started, width, height)
}
function tick(now) {
  id = 0
  if (last == null || now - last > 40) {
    if (last) played += Math.min((now - last) / 1000, .2)
    last = now
    paint(played)
  }
  id = requestAnimationFrame(tick)
}
function update() {
  if (id) cancelAnimationFrame(id)
  last = undefined
  id = 0
  if (ctx && onscreen && !props.paused && !document.hidden && !reducedMotion.value) id = requestAnimationFrame(tick)
}
function fit() {
  const canvas = field.value
  if (!canvas || !ctx || (width === canvas.clientWidth && height === canvas.clientHeight && density === devicePixelRatio)) return
  width = canvas.clientWidth
  height = canvas.clientHeight
  density = devicePixelRatio
  if (!width || !height) return
  const scale = Math.min(1.5, devicePixelRatio, 1850 / width, 1400 / height)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  sky = stars.slice(0, Math.ceil(width / 5)).map(star => {
    const point = new Path2D()
    const x = width * star.x, y = height * star.y
    point.arc(x, y, star.size, 0, Math.PI * 2)
    return { ...star, x, y, point }
  })
  paint(played)
}
watch([reducedMotion, () => props.paused], update)
watch(() => props.scene, () => {
  started = played
  if (ctx && width && height) paint(played)
})
onMounted(() => {
  ctx = field.value.getContext('2d')
  if (!ctx) return
  fit()
  visible = new IntersectionObserver(([entry]) => { onscreen = entry.isIntersecting; update() })
  visible.observe(field.value)
  resize = new ResizeObserver(fit)
  resize.observe(field.value)
  document.addEventListener('visibilitychange', update)
})
onBeforeUnmount(() => {
  visible?.disconnect()
  resize?.disconnect()
  document.removeEventListener('visibilitychange', update)
  onscreen = false
  update()
  if (ctx) ctx.canvas.width = ctx.canvas.height = 0
  ctx = null
})
</script>
<style scoped>
.moon-sky, canvas { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
.moon-sky {
  background:linear-gradient(180deg, #050f1c55, transparent 36%, #07182211 68%, #030e1caa 100%), url('/tarot/cinema/shore.webp') center center / 100% 100% no-repeat, #06151f;
  z-index:-3;
}
@media(max-aspect-ratio: 1/1) { .moon-sky { background-size:100% 100%, 165% 100% } }
</style>
