<template>
  <dialog ref="studio" aria-label="明信片光绘" @cancel.stop.prevent="finish(false)" @keydown="shortcut">
    <header>
      <button type="button" aria-label="取消光绘" @click="finish(false)">取消</button>
      <h2>光绘</h2>
      <button type="button" class="done" aria-label="完成光绘" @click="finish(true)">完成</button>
    </header>
    <div class="stage">
      <div class="sheet" :style="{ '--photo': frame.width + ' / ' + frame.height }">
        <canvas ref="scene" aria-hidden="true" :width="frame.width" :height="frame.height" />
        <canvas ref="layer" aria-label="光绘画布" aria-describedby="ink-guide" role="application" tabindex="0"
          :width="frame.width" :height="frame.height" @pointerdown="start" @pointermove="move"
          @pointerup="end" @pointercancel="discard" @lostpointercapture="discard" @keydown="keyDraw" @blur="leaveCanvas" />
        <i v-if="cursor" aria-hidden="true" :class="{ drawing: pen }" :style="{
          left: cursor.x / frame.width * 100 + '%', top: cursor.y / frame.height * 100 + '%', color
        }"></i>
      </div>
    </div>
    <p id="ink-guide" role="status">
      <template v-if="full">已画满 {{ maxStrokes }} 笔，可撤销或清空后继续</template>
      <template v-else-if="cursor">{{ pen ? '方向键画线，空格收笔' : '方向键移动，回车点星，空格起笔' }}</template>
      <template v-else>轻点落星，拖动画线<span class="sr">。方向键移动，回车点星，空格起笔或收笔</span></template>
    </p>
    <footer>
      <div class="palette" role="group" aria-label="画笔颜色">
        <button v-for="ink in inks" :key="ink.color" type="button" :aria-pressed="color === ink.color"
          :title="ink.name" :aria-label="ink.name" :style="{ '--ink': ink.color }" @click="color = ink.color">
          <span></span>
        </button>
      </div>
      <div role="group" aria-label="编辑笔迹">
        <button type="button" aria-label="撤销一笔" title="撤销一笔" :disabled="!history.undo.length" @click="change('undo')">
          <n-icon size="21"><ArrowUndoOutline /></n-icon>
        </button>
        <button type="button" aria-label="重做一笔" title="重做一笔" :disabled="!history.redo.length" @click="change('redo')">
          <n-icon size="21"><ArrowRedoOutline /></n-icon>
        </button>
        <button type="button" aria-label="清空笔迹" :disabled="!history.lines.length" @click="change('clear')">清空</button>
      </div>
    </footer>
  </dialog>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowRedoOutline, ArrowUndoOutline } from '@vicons/ionicons5'
import { editInk, inkHistory, inks, maxStrokes, paintInk, sampleInk } from './lightInk'

const props = defineProps({ frame: { type: Object, required: true }, lines: { type: Array, required: true }, night: Boolean })
const emit = defineEmits(['close'])
const studio = ref(null)
const scene = ref(null)
const layer = ref(null)
const color = ref(inks[props.night ? 0 : 1].color)
const history = shallowRef(inkHistory(props.lines))
const full = computed(() => history.value.lines.length >= maxStrokes)
const cursor = ref(null)
const pen = shallowRef(null)
let pointer, scheduled

function committed() {
  const { width, height } = props.frame
  const ctx = scene.value.getContext('2d')
  ctx.drawImage(props.frame, 0, 0)
  paintInk(ctx, history.value.lines, width, height)
}

function preview() {
  if (scheduled) return
  scheduled = requestAnimationFrame(() => {
    scheduled = 0
    const { width, height } = props.frame
    const ctx = layer.value.getContext('2d')
    ctx.clearRect(0, 0, width, height)
    if (pen.value) paintInk(ctx, [pen.value], width, height)
  })
}

function change(action, line) {
  const next = editInk(history.value, action, line)
  if (!next) return
  history.value = next
  if (action === 'draw') {
    // The existing strokes are already baked into the base canvas.
    paintInk(scene.value.getContext('2d'), [line], props.frame.width, props.frame.height)
  } else committed()
}

function settle(keep) {
  const line = pen.value
  if (!line) return
  pointer = undefined
  pen.value = null
  if (keep) change('draw', line)
  preview()
}

function bounded(x, y) {
  return { x: Math.max(0, Math.min(props.frame.width, x)), y: Math.max(0, Math.min(props.frame.height, y)) }
}

function start(event) {
  if (!event.isPrimary || event.button !== 0 || pointer !== undefined) return
  settle(true)
  cursor.value = null
  if (full.value) return
  pointer = event.pointerId
  layer.value.setPointerCapture(pointer)
  pen.value = { color: color.value, points: [] }
  move(event)
}

function move(event) {
  if (pointer !== event.pointerId) return
  const box = layer.value.getBoundingClientRect()
  if (!box.width || !box.height) return
  const point = bounded((event.clientX - box.left) / box.width * props.frame.width,
    (event.clientY - box.top) / box.height * props.frame.height)
  sampleInk(pen.value, point.x, point.y)
  preview()
}
function end(event) {
  if (pointer !== event.pointerId) return
  move(event)
  settle(true)
}
function discard(event) {
  if (pointer === event.pointerId) settle(false)
}

function leaveCanvas() {
  if (pointer === undefined) settle(true)
  cursor.value = null
}
function keyDraw(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || pointer !== undefined) return
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const delta = directions[event.key]
  if (!delta && event.key !== ' ' && event.key !== 'Enter') return
  event.preventDefault()
  event.stopPropagation()
  const { width, height } = props.frame
  const at = cursor.value || { x: width / 2, y: height / 2 }
  if (delta) {
    const step = Math.min(width, height) * (event.shiftKey ? .07 : .015)
    cursor.value = bounded(at.x + step * delta[0], at.y + step * delta[1])
    if (pen.value) {
      sampleInk(pen.value, cursor.value.x, cursor.value.y)
      preview()
    }
  } else if (!event.repeat) {
    cursor.value = at
    if (pen.value) settle(true)
    else if (!full.value) {
      pen.value = { color: color.value, points: [{ ...at }] }
      if (event.key === 'Enter') settle(true)
      else preview()
    }
  }
}

function shortcut(event) {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || event.isComposing) return
  event.preventDefault()
  settle(true)
  change(event.shiftKey ? 'redo' : 'undo')
}

function finish(save) {
  settle(save)
  studio.value.close()
  emit('close', save ? history.value.lines : null)
}

onMounted(() => {
  studio.value.showModal()
  committed()
})
onBeforeUnmount(() => cancelAnimationFrame(scheduled))
</script>

<style scoped>
dialog {
  margin: 0; max-width: none; max-height: none; width: 100vw; height: 100vh; height: 100dvh;
  background: radial-gradient(ellipse at 50% 44%, #203645, #09141f 82%); border: 0; color: #fff6df;
  padding: max(8px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right))
    max(12px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  overscroll-behavior: contain;
}
dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; gap: 10px; }
dialog::backdrop { background: #081420; }
button, header, footer, footer div { display: flex; align-items: center; justify-content: center; }
button {
  cursor: pointer; background: transparent; border: 0; border-radius: 24px; color: inherit;
  min-width: 44px; min-height: 44px; font: inherit; font-size: 14px;
}
button:disabled { opacity: .4; cursor: default; }
button:enabled:hover { background: #ffffff14; }
button:focus-visible, canvas:focus-visible { outline: 2px solid #ffd39b; outline-offset: 2px; }
header { width: min(1180px, 100%); margin-inline: auto; justify-content: space-between; }
header h2 { font: 500 21px/1.4 var(--station-serif); letter-spacing: .12em; }
header button { min-width: 72px; font-size: 15px; }
button.done, button.done:hover { background: #ffdbab; color: #182738; font-weight: 600; }
.stage { min-width: 0; min-height: 0; display: grid; place-items: center; container-type: size; }
.sheet { position: relative; width: min(100%, 100cqh * var(--photo)); aspect-ratio: var(--photo); box-shadow: 0 8px 42px #02091187; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
canvas[tabindex] { touch-action: none; cursor: crosshair; user-select: none; }
.sheet i { position: absolute; width: 15px; height: 15px; border: 2px solid currentColor; border-radius: 50%; box-shadow: 0 0 10px #153f51; transform: translate(-50%, -50%); pointer-events: none; }
.sheet i.drawing { background: currentColor; }
footer { gap: 18px; margin: auto; width: max-content; max-width: 100%; background: #1c3544; border: 1px solid #ffffff26; border-radius: 32px; padding: 5px 10px; }
footer div + div { position: relative; padding-left: 17px; }
footer div + div::before { content: ''; position: absolute; left: 0; width: 1px; background: #ffffff2c; height: 20px; }
.palette span { width: 19px; height: 19px; border-radius: 50%; box-shadow: 0 0 12px var(--ink); background: var(--ink); }
button[aria-pressed=true] span { outline: 2px solid #fff; outline-offset: 3px; }
p { margin: 0; text-align: center; font-size: 13px; color: #e3e9ed; line-height: 1.4; }
.sr { position: absolute; width: 1px; height: 1px; clip-path: inset(100%); overflow: hidden; }
@media (max-width: 375px) {
  footer { padding: 3px; gap: 5px; }
  footer div + div { padding-left: 5px; }
}
@media (max-height: 490px) {
  dialog[open] { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr) auto; gap: 6px; }
  header { grid-column: 1 / -1; }
  .stage { grid-row: 2 / 4; }
  footer { grid-column: 2; grid-row: 2 / 4; flex-direction: column; border-radius: 19px; gap: 3px; padding: 3px; }
  footer div { flex-direction: column; }
  footer div + div { padding: 0; }
  footer div + div::before { display: none; }
  footer button { min-height: clamp(32px, 12dvh, 42px); }
  p { position: absolute; top: 22px; left: 25%; width: 50%; font-size: 12px; }
  h2 { visibility: hidden; }
}
@media(prefers-reduced-motion: no-preference) {
  dialog[open] { animation: reveal .25s ease-out both; }
  @keyframes reveal { from { opacity: 0; } }
}
</style>
