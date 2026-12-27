<template>
  <section ref="tray" class="tray" aria-label="待拼区">
    <header>
      <h3>待拼区<span>{{ edges ? '边缘 ' + edgeCount : '剩 ' + remaining.length }} 块</span></h3>
      <button v-if="board.pieces.length > 6" type="button" :aria-pressed="edges" :disabled="!active || !edgeCount"
        @click="toggleEdges">只看边缘</button>
      <button type="button" :disabled="!active || (edges ? edgeCount : remaining.length) < 2" title="重新排列剩余拼块" aria-label="重新排列剩余拼块"
        @click="shuffle"><n-icon aria-hidden="true" size="20"><ShuffleOutline /></n-icon></button>
    </header>
    <div class="bins" :class="{ small: board.pieces.length === 6 }">
      <template v-for="(id, index) in visible" :key="id">
        <button v-if="!game.placed.includes(id)" class="piece" type="button" :disabled="!active"
          :aria-pressed="selected === id" :data-piece="id" :aria-label="'拼块 ' + (index + page * pageSize + 1)"
          :style="{ '--angle': angles[id % angles.length] + 'deg' }"
          @pointerdown="press($event, id)" @pointermove="move" @pointerup="release"
          @pointercancel="cancel" @lostpointercapture="cancel"
          @click="event => event.detail === 0 && emit('select', id, true)">
          <svg :viewBox="board.pieces[id].viewBox" aria-hidden="true" focusable="false">
            <path :d="board.pieces[id].path" :fill="paint" />
          </svg>
        </button>
        <div v-else class="socket" aria-hidden="true">
          <svg :viewBox="board.pieces[id].viewBox"><path :d="board.pieces[id].path" /></svg>
        </div>
      </template>
    </div>
    <footer v-if="board.pieces.length > pageSize">
      <button type="button" aria-label="上一盘" :disabled="!active || pages.length < 2" @click="turn(-1)"><n-icon aria-hidden="true" size="17"><ChevronBack /></n-icon></button>
      <span aria-live="polite">第 {{ pages.indexOf(page) + 1 }} / {{ pages.length }} 盘</span>
      <button type="button" aria-label="下一盘" :disabled="!active || pages.length < 2" @click="turn(1)"><n-icon aria-hidden="true" size="17"><ChevronForward /></n-icon></button>
    </footer>
    <svg v-if="ghost" class="ghost" :viewBox="ghost.piece.viewBox" aria-hidden="true"
      :style="{ left: ghost.x + 'px', top: ghost.y + 'px', width: ghost.width + 'px' }">
      <path :d="ghost.piece.path" :fill="paint" />
    </svg>
  </section>
</template>

<script setup>
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronBack, ChevronForward, ShuffleOutline } from '@vicons/ionicons5'
import { slotAt } from './puzzle'

const props = defineProps({
  board: Object, game: Object, surface: HTMLElement, paint: String, active: Boolean, selected: Number
})
const emit = defineEmits(['select', 'drop', 'aim', 'deselect', 'shuffle'])
const tray = ref(null)
const page = ref(0)
const pageSize = 12
const edges = ref(false)
const ghost = shallowRef(null)
const angles = [-4, 5, -2, 3, -6, 2]
const remaining = computed(() => props.game.order.filter(id => !props.game.placed.includes(id)))
const edgeCount = computed(() => remaining.value.filter(id => props.board.pieces[id].edge).length)
const ids = computed(() => props.game.order.filter(id => !edges.value || props.board.pieces[id].edge))
const pages = computed(() => {
  const active = ids.value.flatMap((id, index) => props.game.placed.includes(id) ? [] : [Math.floor(index / pageSize)])
  return [...new Set(active)]
})
const visible = computed(() => ids.value.slice(page.value * pageSize, (page.value + 1) * pageSize))

function firstPiece() {
  return visible.value.find(id => !props.game.placed.includes(id))
}
function focusPiece(id = firstPiece()) {
  tray.value?.querySelector('[data-piece="' + id + '"]')?.focus()
}
defineExpose({ firstPiece, focusPiece })

function toggleEdges() {
  emit('deselect')
  edges.value = !edges.value
  page.value = pages.value[0] ?? 0
}
function shuffle() {
  page.value = 0
  emit('shuffle', edges.value)
}
function turn(direction) {
  emit('deselect')
  const available = pages.value
  page.value = available[(available.indexOf(page.value) + direction + available.length) % available.length]
}

watch(() => props.board, () => { edges.value = false; page.value = 0 })
watch(remaining, () => {
  if (!edgeCount.value) edges.value = false
  if (!pages.value.includes(page.value)) page.value = pages.value[0] ?? 0
}, { immediate: true })

// Pointer capture keeps drag/release local to the tile, even across the gap
// between the tray and the board. A tap leaves the tile selected instead.
let gesture
let scrollFrame
function press(e, id) {
  if (!props.active || !e.isPrimary || e.button !== 0 || gesture) return
  gesture = { pointer: e.pointerId, x: e.clientX, y: e.clientY, id }
  e.currentTarget.setPointerCapture(e.pointerId)
}
function slot(x, y) {
  return slotAt(x, y, props.surface.getBoundingClientRect(), props.board.columns, props.board.rows)
}

// On a short screen a finger can start on a tile while the board is off
// screen. Scroll only toward hidden rows and only while dragging at an edge.
function aim() {
  const { x, y } = ghost.value
  const { top, bottom } = props.surface.getBoundingClientRect()
  const shift = y < 52 && top < -1 ? Math.max(-13, top)
    : y > innerHeight - 52 && bottom > innerHeight + 1 ? Math.min(13, bottom - innerHeight) : 0
  if (shift) {
    const before = window.scrollY
    window.scrollBy({ top: shift, behavior: 'instant' })
    if (window.scrollY !== before) scrollFrame = requestAnimationFrame(aim)
  }
  emit('aim', slot(x, y))
}
function move(e) {
  if (gesture?.pointer !== e.pointerId) return
  if (!ghost.value) {
    if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < 5) return
    emit('select', gesture.id)
  }
  const piece = props.board.pieces[gesture.id]
  const bounds = props.surface.getBoundingClientRect()
  ghost.value = { piece, x: e.clientX, y: e.clientY, width: bounds.width * piece.dragWidth }
  cancelAnimationFrame(scrollFrame)
  aim()
}
function release(e) {
  if (gesture?.pointer !== e.pointerId) return
  if (ghost.value) emit('drop', slot(e.clientX, e.clientY))
  else if (gesture.id === props.selected) emit('deselect')
  else emit('select', gesture.id)
  cancel()
}
function cancel() {
  if (!gesture) return
  cancelAnimationFrame(scrollFrame)
  ghost.value = null
  gesture = null
  emit('aim', -1)
}
watch(() => props.active, cancel)
watch(() => props.selected, id => { if (id < 0) cancel() })
onBeforeUnmount(cancel)
</script>

<style scoped>
.tray {
  min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 8px 13px 14px;
  border-radius: 15px; background: color-mix(in srgb, var(--desk-soft) 85%, var(--desk-surface));
}
header, h3, footer, button { display: flex; align-items: center; }
header { gap: 4px; margin-bottom: 6px; }
h3 { font-size: 17px; font-weight: 650; gap: 9px; margin-right: auto; white-space: nowrap; }
h3 span, footer { font-size: 13px; color: var(--desk-muted); font-weight: 400; }
button {
  border: 0; border-radius: 10px; min-width: 40px; min-height: 40px; justify-content: center;
  background: transparent; cursor: pointer; color: var(--desk-text); font-size: 14px; padding: 0 6px; white-space: nowrap;
}
button:disabled { opacity: .5; cursor: default; }
header [aria-pressed=true], footer button { color: var(--station-teal); background: var(--desk-surface); }
footer { margin-top: 10px; gap: 18px; justify-content: center; font-variant-numeric: tabular-nums; }
.bins {
  flex: 1; min-height: 0; display: grid; gap: 6px;
  grid-template-columns: repeat(3,minmax(0,1fr)); grid-template-rows: repeat(4,minmax(0,1fr));
}
.bins.small { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: repeat(3,minmax(0,1fr)); }
.piece, .socket { position: relative; min-width: 0; min-height: 0; padding: 0; }
.piece { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.piece:active { cursor: grabbing; }
.bins svg {
  position: absolute; inset: 3%; width: 94%; height: 94%; pointer-events: none; transform: rotate(var(--angle));
  transition: transform .25s var(--desk-ease);
}
.piece svg { filter: drop-shadow(0 2px 0 #c2a475) drop-shadow(0 3px 3px #251d1247); }
.piece path, .ghost path { stroke: #fff8dfa8; stroke-width: 1; vector-effect: non-scaling-stroke; }
.socket path { fill: color-mix(in srgb, var(--desk-border) 55%, transparent); }
.piece[aria-pressed=true] { outline: 2px solid var(--station-teal); outline-offset: -1px; background: var(--station-teal-soft); }
.piece[aria-pressed=true] svg { transform: scale(1.07); }
.ghost {
  position: fixed; z-index: 120; pointer-events: none; opacity: .9; transform: translate(-50%,-50%);
  filter: drop-shadow(0 3px 0 #c19c66) drop-shadow(0 10px 16px #251c1380);
}
@media(hover:hover) {
  .piece:enabled:hover svg { transform: translateY(-3px) scale(1.08); }
  :is(footer,header) button:enabled:hover { color: var(--desk-accent); background: var(--desk-surface); }
}
@media(max-width: 980px) {
  .tray { padding-inline: 8px; }
  header { gap: 2px; }
  h3 { font-size: 15px; }
  .bins { gap: 4px; }
}
@media(max-width: 820px) {
  .tray { padding: 5px 8px 9px; }
  .bins { aspect-ratio: 4 / 2.85; flex: none; grid-template-columns: repeat(4,minmax(0,1fr)); grid-template-rows: repeat(3,minmax(0,1fr)); }
  .bins.small { aspect-ratio: 3/1.85; grid-template-columns: repeat(3,minmax(0,1fr)); grid-template-rows: repeat(2,minmax(0,1fr)); }
  header { margin: 0 0 3px 3px; }
  .socket svg, .piece svg { inset: 1%; width: 98%; height: 98%; }
}
</style>
