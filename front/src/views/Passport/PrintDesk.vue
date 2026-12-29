<template>
  <div class="print-desk">
    <div ref="stage" class="postcard" :aria-busy="!ready" @click.self="place">
      <canvas ref="canvas" :width="width" :height="height" role="img"
        :aria-label="scene.title + '明信片，' + caption" :class="{ pending: !ready }" />
      <button v-for="stamp in buttons" :key="stamp.id" type="button"
        class="sticker" :class="{ selected: active === stamp.id, held: drag?.id === stamp.id }"
        :style="style(stamp)" :aria-label="'移动' + names[stamp.id]" aria-describedby="placement-tip"
        @pointerdown.prevent="grab($event, stamp)" @pointermove="move"
        @pointerup="release" @pointercancel="cancel" @lostpointercapture="cancel"
        @keydown="key($event, stamp)" @click="!drag && (active = stamp.id)">
        <img :ref="el => { images[stamp.id] = el }" :src="sources[stamp.id]" draggable="false" alt="" />
      </button>
      <div v-if="!ready" class="waiting" role="status">
        {{ issue || '正在冲印风景…' }}
        <button v-if="issue" class="station-action" type="button" @click="load">重试</button>
      </div>
    </div>
    <div class="tools" role="group" aria-label="摆放纪念章">
      <select aria-label="当前纪念章" :value="active" @change="choose($event.target.value)">
        <option v-for="id in unlocked" :key="id" :value="id">{{ names[id] }}</option>
      </select>
      <button type="button" aria-label="逆时针旋转" title="逆时针旋转" @click="edit({ angle: current.angle - 15 })">
        <n-icon aria-hidden="true"><RefreshOutline class="ccw" /></n-icon>
      </button>
      <button type="button" aria-label="顺时针旋转" title="顺时针旋转" @click="edit({ angle: current.angle + 15 })">
        <n-icon aria-hidden="true"><RefreshOutline /></n-icon>
      </button>
      <button type="button" aria-label="缩小印章" title="缩小印章" :disabled="current.size === 184"
        @click="edit({ size: current.size - 40 })"><n-icon aria-hidden="true"><RemoveOutline /></n-icon></button>
      <button type="button" aria-label="放大印章" title="放大印章" :disabled="current.size === 344"
        @click="edit({ size: current.size + 40 })"><n-icon aria-hidden="true"><AddOutline /></n-icon></button>
      <button type="button" :aria-label="current.visible ? '收起印章' : '放回印章'" :title="current.visible ? '收起印章' : '放回印章'"
        @click="edit({ visible: !current.visible })"><n-icon aria-hidden="true"><EyeOffOutline v-if="current.visible"/><EyeOutline v-else/></n-icon></button>
      <button class="undo" aria-label="撤销摆放" title="撤销摆放" type="button" :disabled="!past.length" @click="undo">
        <n-icon aria-hidden="true"><ArrowUndoOutline /></n-icon>
      </button>
      <button class="restore" type="button" :disabled="!dirty" @click="reset">重新排列</button>
    </div>
    <p id="placement-tip" class="tip">
      {{ current.visible ? '拖动印章，或选好后点画面放置。选中印章后可用方向键微调。' : '这枚印章已收起。点画面放回，或点眼睛按钮恢复原位。' }}
    </p>
    <span class="sr" role="status">{{ names[active] }}{{ current.visible ? '，横向 ' + Math.round(current.x / width * 100) + '%，纵向 ' + Math.round(current.y / height * 100) + '%，角度 ' + current.angle + ' 度' : '已收起' }}</span>
  </div>
</template>

<script setup>
import { computed, ref, shallowRef, watch, onBeforeUnmount, onMounted } from 'vue'
import { NIcon } from 'naive-ui'
import { AddOutline, ArrowUndoOutline, EyeOffOutline, EyeOutline, RefreshOutline, RemoveOutline } from '@vicons/ionicons5'
import { width, height, defaultLayout, position, toCard, background, compose } from './card'

const props = defineProps({
  scene: Object, day: String, caption: String, unlocked: Array, sources: Object, names: Object
})
const emit = defineEmits(['change', 'ready'])
const stage = ref()
const canvas = ref()
const ready = ref(false)
const issue = ref('')
const images = {}
const active = ref('arrival')
const original = defaultLayout()
const layout = shallowRef(original)
const past = shallowRef([])
const drag = shallowRef(null)
const dirty = computed(() => JSON.stringify(layout.value) !== JSON.stringify(original))
const current = computed(() => layout.value.find(piece => piece.id === active.value))
const placed = computed(() => {
  const available = layout.value.filter(piece => piece.visible && props.unlocked.includes(piece.id))
  if (drag.value) return available.map(s => s.id === drag.value.id ? drag.value.preview : s)
  return available
})
// Keep keyboard focus when a move brings a stamp to the top. Only the paint
// order changes. Moving the focused button in the DOM would blur it.
const buttons = computed(() => props.unlocked.map(id => placed.value.find(s => s.id === id)).filter(Boolean))
watch(layout, () => emit('change', dirty.value))
watch(() => props.unlocked, list => {
  if (!list.includes(active.value)) active.value = 'arrival'
  if (drag.value && !list.includes(drag.value.id)) drag.value = null
})

function style(piece) {
  return {
    left: piece.x / width * 100 + '%', top: piece.y / height * 100 + '%',
    zIndex: drag.value?.id === piece.id ? placed.value.length : placed.value.indexOf(piece),
    width: piece.size / width * 100 + '%',
    transform: 'translate(-50%, -50%) rotate(' + piece.angle + 'deg)'
  }
}
function commit(next) {
  if (JSON.stringify(layout.value) === JSON.stringify(next)) return
  past.value = [...past.value.slice(-23), layout.value]
  layout.value = next
}
function edit(changes) {
  if (drag.value) return
  const next = position(current.value, { visible: true, ...changes })
  commit([...layout.value.filter(piece => piece.id !== active.value), next])
}
function undo() {
  drag.value = null
  if (!past.value.length) return
  layout.value = past.value.at(-1)
  past.value = past.value.slice(0, -1)
}
function reset() {
  drag.value = null
  active.value = 'arrival'
  commit(original)
}
function point(event) { return toCard(event, stage.value.getBoundingClientRect()) }
function place(event) { if (ready.value && !drag.value) edit(point(event)) }
function choose(id) {
  if (!props.unlocked.includes(id)) return
  drag.value = null
  active.value = id
  images[id]?.parentElement.focus({ preventScroll: true })
}
function key(event, stamp) {
  if (event.key === 'Escape' && drag.value) {
    event.preventDefault()
    drag.value = null
    return
  }
  if (event.metaKey || event.ctrlKey || event.altKey || drag.value) return
  const step = event.shiftKey ? 54 : 12
  const delta = {
    ArrowUp: { y: stamp.y - step }, ArrowDown: { y: stamp.y + step },
    ArrowLeft: { x: stamp.x - step }, ArrowRight: { x: stamp.x + step }
  }[event.key]
  if (!delta) return
  event.preventDefault()
  active.value = stamp.id
  edit(delta)
}
function grab(event, stamp) {
  if (!ready.value || drag.value || event.button !== 0 || !event.isPrimary) return
  const node = event.currentTarget
  node.focus({ preventScroll: true })
  node.setPointerCapture(event.pointerId)
  const start = point(event)
  active.value = stamp.id
  drag.value = { id: stamp.id, pointer: event.pointerId, dx: start.x - stamp.x, dy: start.y - stamp.y, preview: stamp }
}
function move(event) {
  const hold = drag.value
  if (event.pointerId !== hold?.pointer) return
  const { x, y } = point(event)
  drag.value = { ...hold, preview: position(hold.preview, { x: x - hold.dx, y: y - hold.dy }) }
}
function release(event) {
  if (event.pointerId !== drag.value?.pointer) return
  move(event)
  const piece = drag.value.preview
  drag.value = null
  if (piece.x !== current.value.x || piece.y !== current.value.y) edit(piece)
}
function cancel(event) {
  if (!event || event.pointerId === drag.value?.pointer) drag.value = null
}

let picture
let ticket = 0
function paint() {
  if (picture && canvas.value) background(canvas.value, picture, props.scene.title, props.caption, props.day)
}
async function load() {
  const mine = ++ticket
  drag.value = null
  picture = null
  ready.value = false
  issue.value = ''
  emit('ready', false)
  try {
    const image = new Image()
    image.src = props.scene.url
    await image.decode()
    if (mine !== ticket) return
    picture = image
    paint()
    ready.value = true
    emit('ready', true)
  } catch {
    if (mine === ticket) {
      picture = null
      issue.value = '风景没有载入，请检查网络后重试。'
    }
  }
}
onMounted(load)
watch(() => props.scene.url, load)
watch(() => [props.caption, props.day], paint)
onBeforeUnmount(() => { ticket++; picture = null })
function print() {
  if (drag.value) throw new Error('请先放下正在移动的印章。')
  if (!ready.value) throw new Error('风景还在载入。')
  return compose(canvas.value, placed.value.map(stamp => ({ stamp, image: images[stamp.id] })))
}
defineExpose({ print, choose })
</script>

<style scoped>
.print-desk { min-width: 0; container-type: inline-size; }
.postcard {
  width: 100%; position: relative; aspect-ratio: 3/2; isolation: isolate;
  background: #fff8e7; box-shadow: 0 2px 3px #28190015, 0 13px 30px -13px #47240050;
  user-select: none; -webkit-user-select: none; border-radius: 3px; cursor: crosshair;
}
canvas { display: block; width: 100%; height: 100%; pointer-events: none; border-radius: inherit; }
.pending { opacity: 0; }
.waiting {
  position: absolute; z-index: 10; inset: 0; color: #284752; background: #fff8e7; display: grid;
  place-items: center; align-content: center; gap: 16px; cursor: auto;
}
.sticker {
  position: absolute; padding: 0; border: none; background: transparent; cursor: grab;
  display: block; aspect-ratio: 1; touch-action: none; outline-offset: 3px; border-radius: 8px;
}
.sticker img { display: block; width: 100%; height: 100%; pointer-events: none; filter: drop-shadow(0 2px 2px #44261155); }
.sticker.held { cursor: grabbing; }
.sticker:is(:hover,:focus-visible), .sticker.selected:focus { outline: 2px dashed white; box-shadow: 0 0 0 5px #0e3b4666; }
.tools { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding-top: 20px; }
.tools button, select {
  min-height: 40px; color: var(--desk-text); background: transparent; font: inherit;
  border-radius: 10px; font-size: 14px; cursor: pointer; border: none;
}
.tools button { min-width: 40px; padding: 4px; display: grid; place-content: center; }
.tools button:not(:disabled):hover { color: var(--station-teal); background: var(--station-teal-soft); }
.tools button:disabled { color: var(--desk-subtle); cursor: default; }
.tools select { padding: 4px 8px; min-width: 105px; background: var(--desk-surface); border: 1px solid var(--desk-border); margin-right: 6px; }
.n-icon { font-size: 20px; }
.ccw { transform: scaleX(-1); }
.undo { margin-left: auto; }
.tip { margin-top: 6px; font-size: 13px; color: var(--desk-muted); line-height: 1.65; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@container (max-width: 485px) {
  .tools { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); padding-top: 13px; gap: 4px 0; }
  .tools select { grid-column: span 4; min-width: 0; padding: 4px 8px; margin-right: 0; }
  .tools button { grid-column: span 2; min-width: 0; min-height: 44px; }
  .tools .undo { grid-column: 6 / 8; grid-row: 1; margin: 0; }
  .tools .restore { grid-column: 8 / -1; grid-row: 1; }
}
</style>
