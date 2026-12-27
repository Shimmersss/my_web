<template>
  <div class="sea">
    <canvas ref="canvas" class="map" tabindex="0" role="application" aria-label="海岛画布"
      aria-describedby="island-keys cursor-info" @focus="onFocus" @keydown="keyDown" @keyup="keyUp" @blur="blur"
      @pointerdown="press" @pointermove="move" @pointerup="lift" @pointerleave="leave"
      @pointercancel="cancel" @lostpointercapture="cancel">
      可在这里用方向键移动笔刷，按空格或回车绘制海岛。
    </canvas>
    <span v-show="cursor" class="pointer" :class="{ drawing }" :style="ring" aria-hidden="true"></span>
    <span class="sr" id="cursor-info" :aria-live="keyboard ? 'polite' : 'off'">{{ position }}</span>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { brush, tools } from './brush'
import { createView } from './paint'
import { clamp, copyIsland, height, indexOf, survey, width } from './world'

const props = defineProps({ world: Object, stats: Object, tool: Object, radius: Number, play: Boolean })
const emit = defineEmits(['commit', 'message', 'select'])
const canvas = ref(null)
const cursor = ref(false)
const keyboard = ref(false)
const drawing = ref(false)
const x = ref(width / 2)
const y = ref(height / 2)
const ring = computed(() => ({
  left: (x.value + .5) / width * 100 + '%',
  top: (y.value + .5) / height * 100 + '%',
  width: (props.tool.fixed ? (props.tool.id === 'trail' ? 2 : 8) : props.radius * 2) / width * 100 + '%'
}))
const position = computed(() => {
  const h = props.world.altitude[indexOf(x.value, y.value)] - props.world.tide
  return '第 ' + (x.value + 1) + ' 列，第 ' + (y.value + 1) + ' 行，' +
    (h < -1 ? '海水' : h < 2 ? '潮线' : h < 11 ? '沙滩' : '草地') + '，' + props.tool.label
})

let view, observer, request, previous = 0, time = 0
let shown = true
let repaint = true
let patch = null
let pointer = null
let draft, stroke, committed

function schedule() {
  if (view && !document.hidden && shown && !request) request = requestAnimationFrame(frame)
}
function frame(now) {
  request = null
  if (!shown || document.hidden) return
  if (repaint || (props.play && now - previous >= 50)) {
    if (repaint) {
      view.render(draft || props.world, draft ? survey(draft) : props.stats, patch)
      patch = null
      repaint = false
    }
    if (props.play && previous) time += Math.min(now - previous, 100) / 1000
    previous = now
    view.animate(time)
  }
  if (props.play) schedule()
}
function update(bounds) {
  if (!bounds) patch = null
  else if (!repaint) patch = bounds
  else if (patch) {
    patch.left = Math.min(patch.left, bounds.left)
    patch.right = Math.max(patch.right, bounds.right)
    patch.top = Math.min(patch.top, bounds.top)
    patch.bottom = Math.max(patch.bottom, bounds.bottom)
  }
  repaint = true
  schedule()
}
function start(id) {
  pointer = id
  drawing.value = true
  draft = copyIsland(props.world)
  stroke = brush(props.tool.id, props.radius)
  step()
}
function step() {
  const bounds = stroke.move(draft, x.value, y.value)
  if (bounds) update(bounds)
}
function finish(commit) {
  if (!drawing.value) return
  if (commit && stroke.changed) {
    committed = draft
    emit('commit', draft)
  } else if (!commit) update()
  else emit('message', stroke.error)
  draft = stroke = null
  pointer = null
  drawing.value = false
}
function point(event) {
  const rect = canvas.value.getBoundingClientRect()
  x.value = clamp(Math.floor((event.clientX - rect.left) * width / rect.width), 0, width - 1)
  y.value = clamp(Math.floor((event.clientY - rect.top) * height / rect.height), 0, height - 1)
  cursor.value = true
  keyboard.value = false
}
function press(event) {
  if (!event.isPrimary || event.button !== 0 || drawing.value) return
  canvas.value.setPointerCapture(event.pointerId)
  canvas.value.focus({ preventScroll: true })
  point(event)
  start(event.pointerId)
}
function move(event) {
  if (!event.isPrimary || (drawing.value && event.pointerId !== pointer)) return
  point(event)
  if (drawing.value) step()
}
function lift(event) {
  if (pointer !== event.pointerId) return
  move(event)
  finish(true)
  cursor.value = event.pointerType === 'mouse'
}
function cancel(event) {
  if (pointer !== event.pointerId) return
  finish(false)
  cursor.value = false
}
function leave() {
  if (!drawing.value && !keyboard.value) cursor.value = false
}
function onFocus() {
  if (canvas.value.matches(':focus-visible')) keyboard.value = cursor.value = true
}
function focusMap() {
  canvas.value.focus({ preventScroll: true })
  canvas.value.scrollIntoView({ block: 'center', behavior: 'instant' })
}
function blur() {
  if (pointer === 'keys') finish(true)
  cursor.value = false
  keyboard.value = false
}
function keyDown(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
  if (event.key === 'Escape') {
    finish(false)
    cursor.value = false
    return
  }
  if (drawing.value && pointer !== 'keys') return
  const steps = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
  const stepKey = Object.hasOwn(steps, event.key)
  const apply = event.key === ' ' || event.key === 'Enter'
  const digit = /^[0-9]$/.test(event.key)
  if (!stepKey && !apply && !digit) return
  event.preventDefault()
  keyboard.value = cursor.value = true
  if (digit && !drawing.value) emit('select', tools[(Number(event.key) + 9) % 10])
  if (apply && !drawing.value && !event.repeat) start('keys')
  if (stepKey) {
    const [dx, dy] = steps[event.key]
    const distance = event.shiftKey ? 5 : 1
    x.value = clamp(x.value + dx * distance, 0, width - 1)
    y.value = clamp(y.value + dy * distance, 0, height - 1)
    if (drawing.value) step()
  }
}
function keyUp(event) {
  if (pointer === 'keys' && (event.key === ' ' || event.key === 'Enter')) finish(true)
}

function visibility() {
  if (document.hidden || !shown) {
    finish(false)
    cancelAnimationFrame(request)
    request = null
    previous = 0
  } else schedule()
}
watch(() => props.world, next => {
  if (next !== committed) {
    finish(false)
    update()
  }
  committed = null
})
watch([() => props.radius, () => props.tool], () => finish(false))
watch(() => props.play, () => { previous = 0; schedule() })
onMounted(() => {
  view = createView(canvas.value, window.innerWidth < 720 ? 6 : 10)
  observer = new IntersectionObserver(entries => {
    shown = entries[0].isIntersecting
    visibility()
  })
  observer.observe(canvas.value)
  document.addEventListener('visibilitychange', visibility)
  schedule()
})
onBeforeUnmount(() => {
  observer.disconnect()
  cancelAnimationFrame(request)
  document.removeEventListener('visibilitychange', visibility)
  view = draft = stroke = null
})

async function png() {
  const photo = document.createElement('canvas')
  const picture = createView(photo, 10)
  picture.render(props.world, props.stats)
  picture.animate(time)
  const blob = await new Promise(resolve => photo.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('PNG unavailable')
  return blob
}
defineExpose({ png, focusMap })
</script>
<style scoped>
.sea { position: relative; width: 100%; min-width: 0; border-radius: 20px; overflow: clip; isolation: isolate; }
.map {
  display: block; width: 100%; height: auto; aspect-ratio: 1.5; background: #288fa9; cursor: crosshair;
  border-radius: inherit; touch-action: pinch-zoom; user-select: none; -webkit-user-select: none;
}
.map:focus-visible { outline-offset: -4px; outline-color: white; }
.pointer {
  position: absolute; transform: translate(-50%, -50%); border-radius: 50%; aspect-ratio: 1;
  border: 2px solid #fff; box-shadow: 0 0 0 1px #13345199, inset 0 0 0 1px #133451b0;
  pointer-events: none; min-width: 12px; background: #ffffff11;
}
.pointer::before {
  position: absolute; content: ''; top: 50%; left: 50%; transform: translate(-50%, -50%);
  width: 4px; height: 4px; border: 1px solid #345; border-radius: 50%; background: white;
}
.pointer.drawing { border-style: dashed; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 600px) { .sea { border-radius: 14px; } }
</style>
