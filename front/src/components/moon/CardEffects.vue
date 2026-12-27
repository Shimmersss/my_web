<template>
  <canvas ref="canvas" class="card-movement" :class="{ inverted: reversed }" :data-effect="score.label" aria-hidden="true"></canvas>
</template>
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { paint } from './effects/paint.js'

const props = defineProps({ score: { type: Object, required: true }, reversed: Boolean })
const canvas = ref(null)
let ctx, observer, resize
let frame = 0
let inView = false
let played = 0
let last = null
let contact

function draw(timestamp) {
  frame = 0
  if (!inView || document.hidden || !ctx) return
  // Match the speed of the artwork across refresh rates; never replay time spent off screen.
  if (last === null || timestamp - last >= 1000 / 30 - 1) {
    played += last === null ? 0 : Math.min(.1, (timestamp - last) / 1000)
    last = timestamp
    paint(ctx, props.score, played, contact)
  }
  frame = requestAnimationFrame(draw)
}
function syncPlayback() {
  if (frame) cancelAnimationFrame(frame)
  last = null
  frame = 0
  if (inView && !document.hidden && ctx) frame = requestAnimationFrame(draw)
}
function fit() {
  const el = canvas.value
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.min(800, Math.max(1, Math.round(el.clientWidth * ratio)))
  const h = Math.min(1200, Math.max(1, Math.round(el.clientHeight * ratio)))
  if (w !== el.width || h !== el.height) {
    el.width = w
    el.height = h
    if (ctx) paint(ctx, props.score, played, contact)
  }
}
function touch(event) {
  const box = canvas.value.getBoundingClientRect()
  if (!box.width || !box.height) return
  const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
  const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
  contact = { x: (props.reversed ? 1 - x : x) * 100, y: (props.reversed ? 1 - y : y) * 150, time: played }
}
function replay() {
  played = 0
  contact = { x: 50, y: 75, time: 0 }
}
defineExpose({ touch, replay })
onMounted(() => {
  ctx = canvas.value.getContext('2d')
  if (!ctx) return
  fit()
  resize = new ResizeObserver(fit)
  resize.observe(canvas.value)
  observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncPlayback()
  })
  observer.observe(canvas.value)
  document.addEventListener('visibilitychange', syncPlayback)
})
onBeforeUnmount(() => {
  inView = false
  observer?.disconnect()
  resize?.disconnect()
  document.removeEventListener('visibilitychange', syncPlayback)
  if (frame) cancelAnimationFrame(frame)
  if (ctx) ctx.canvas.width = ctx.canvas.height = 0
  ctx = null
})
</script>
<style scoped>
.card-movement {
  position:absolute;
  grid-row:1;
  inset:0;
  pointer-events:none;
  z-index:3;
  width:100%;
  height:100%;
  transform:translate3d(var(--art-offset-x),var(--art-offset-y),5px);
  mix-blend-mode:screen;
}
.inverted { transform:translate3d(calc(-1 * var(--art-offset-x)),calc(-1 * var(--art-offset-y)),5px) rotate(180deg) }
</style>
