<template>
  <section class="table" :class="{ paused }" aria-label="拼图桌" @keydown.esc="cancel">
    <div class="easel">
      <header>
        <h2>{{ scene.title }}</h2>
        <span class="counter">{{ game.placed.length }} / {{ count }} 块</span>
        <div class="track" aria-hidden="true"><i :style="{width: (game.placed.length / count * 100) + '%'}" /></div>
        <span class="time" role="timer" aria-label="本局用时">
          <n-icon aria-hidden="true" size="18"><TimeOutline /></n-icon>{{ clockText(elapsed) }}
        </span>
        <button type="button" class="pause" :disabled="!started || solved" :aria-label="paused ? '继续计时' : '暂停计时'"
          :title="paused ? '继续计时' : '暂停计时'" @click="paused = !paused">
          <n-icon aria-hidden="true" size="17"><Play v-if="paused" /><Pause v-else /></n-icon>
        </button>
      </header>

      <div ref="surface" class="board" :class="{ preview, solved, plain: !guide }">
        <svg :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true" focusable="false">
          <defs>
            <pattern :id="art" patternUnits="userSpaceOnUse" :width="width" :height="height">
              <image :key="attempt" :href="scene.url" :width="width" :height="height"
                :preserveAspectRatio="scene.right ? 'xMaxYMid slice' : 'xMidYMid slice'"
                @load="ready = true" @error="failed = true" />
            </pattern>
          </defs>
          <rect class="underlay" :width="width" :height="height" :fill="paint" />
          <g class="cuts">
            <path v-for="p in board.pieces" :key="p.id" :d="p.path" class="cut" />
            <path v-for="id in game.placed" :key="'fixed'+id" :d="board.pieces[id].path" class="fixed"
              :class="{ pop: id === last }" :fill="paint" />
            <path v-if="target >= 0" :d="board.pieces[target].path" class="target" />
            <path v-if="wrong >= 0" :d="board.pieces[wrong].path" class="wrong" />
            <path v-if="hint >= 0" :d="board.pieces[hint].path" class="hint" />
          </g>
        </svg>
        <div v-if="failed" class="cover" role="alert">
          <p>暂时没能载入这幅图。</p>
          <button type="button" class="station-action" @click="failed = false; attempt++">重新载入</button>
        </div>
        <div v-else-if="!ready" class="cover" role="status">正在载入风景…</div>
        <div v-else-if="paused" class="cover">
          <p>已暂停</p>
          <button type="button" class="station-action primary" @click="paused = false">
            <n-icon aria-hidden="true" size="19"><Play /></n-icon>继续拼图
          </button>
        </div>
        <button v-else-if="preview" type="button" class="leave-preview" @click="preview = false">
          <span>点画面返回拼图</span>
        </button>
        <div v-else-if="!solved" class="places" role="group" aria-label="放置拼块，用方向键移动，回车确认"
          :style="{gridTemplateColumns: 'repeat(' + board.columns + ', 1fr)'}" @keydown="navigate">
          <button v-for="p in board.pieces" :key="p.id" type="button"
            :data-slot="p.id" :disabled="selected < 0"
            :tabindex="p.id === cursor ? 0 : -1"
            :aria-label="position(p.id) + (game.placed.includes(p.id) ? '，已拼好' : '，空位')"
            @focus="cursor = p.id" @click="trySlot($event.detail ? hit($event, p.id) : p.id, !$event.detail)"
            @pointermove="hover = hit($event, p.id)" @pointerleave="hover = -1" />
        </div>
      </div>
      <div v-if="!solved" class="tools" role="group" aria-label="拼图工具">
        <button type="button" :aria-pressed="guide" :disabled="paused || preview" @click="guide = !guide">
          <n-icon aria-hidden="true" size="18"><LayersOutline /></n-icon>底图
        </button>
        <button type="button" :aria-pressed="preview" :disabled="!ready || paused" @click="preview = !preview">
          <n-icon aria-hidden="true" size="19"><EyeOutline /></n-icon>{{ preview ? '返回' : '原图' }}
        </button>
        <button type="button" :disabled="!active" @click="showHint($event.detail === 0)">
          <n-icon aria-hidden="true" size="19"><BulbOutline /></n-icon>提示
        </button>
        <button type="button" :disabled="!ready || paused" @click="restart">
          <n-icon aria-hidden="true" size="18"><RefreshOutline /></n-icon>重来
        </button>
        <span v-if="game.best" class="best"><n-icon aria-hidden="true" size="16"><TrophyOutline /></n-icon>最快 {{ clockText(game.best) }}</span>
      </div>
      <div v-else class="caption">「 {{ scene.title }} 」</div>
    </div>

    <section v-if="solved" class="result" aria-label="拼图成绩">
      <div class="seal" aria-hidden="true">
        <svg viewBox="0 0 108 108" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="54" cy="54" r="51" stroke-width="3" stroke-dasharray="2 4.15" />
          <circle cx="54" cy="54" r="46" /><circle cx="54" cy="54" r="37" />
          <path d="M21 70Q31 65 43 70T65 70T87 70M26 77Q35 74 44 78T65 78T81 77M42 65L61 33L60 65Z" />
          <path d="M57 64V44L45 64ZM65 45L76 64H65ZM28 51L35 54L41 49" fill="currentColor" />
          <circle cx="42" cy="36" r="7" fill="currentColor" />
        </svg>
      </div>
      <h3 ref="congratulations" tabindex="-1">{{ record ? '刷新了最快纪录！' : '拼好啦！' }}</h3>
      <p>{{ count }} 块 · {{ clockText(elapsed) }} · 提示 {{ game.hints }} 次</p>
      <p class="small">{{ game.misses ? '试错 ' + game.misses + ' 次' : '一次都没放错' }} · 最快 {{ clockText(game.best) }}</p>
      <button type="button" class="station-action primary" @click="emit('album')">换一幅拼</button>
      <button type="button" class="station-action" @click="restart">再来一局</button>
    </section>
    <PieceTray v-else ref="tray" :board="board" :game="game" :paint="paint" :active="active"
      :selected="selected" :surface="surface" @select="selectPiece" @shuffle="shuffle"
      @aim="hover = $event" @drop="trySlot" @deselect="cancel" />
    <p v-if="stale" class="conflict" role="alert">
      其他标签页已更新这局，当前进度暂不保存。
      <button type="button" @click="load()">载入最新进度</button>
    </p>
    <p class="notice" role="status" :class="{ warning: wrong >= 0 }">{{ notice }}</p>
  </section>
</template>

<script setup>
import { computed, ref, useId, watch, onBeforeUnmount, nextTick } from 'vue'
import { NIcon } from 'naive-ui'
import { TimeOutline, TrophyOutline, EyeOutline, Pause, Play, RefreshOutline, BulbOutline, LayersOutline } from '@vicons/ionicons5'
import { height, width, clockText, shuffled } from './puzzle'
import { useRound } from './useRound'
import PieceTray from './PieceTray.vue'

const props = defineProps({ scene: Object, count: Number, album: Boolean, shelf: Object })
const emit = defineEmits(['album'])
const { game, board, elapsed, started, paused, stale, solved, record, restart, save, place, load } = useRound(props)
const art = 'landscape-' + useId()
const paint = 'url(#' + art + ')'
const surface = ref(null)
const tray = ref(null)
const congratulations = ref(null)
const selected = ref(-1)
const last = ref(-1)
const hover = ref(-1)
const cursor = ref(0)
const hint = ref(-1)
const wrong = ref(-1)
const preview = ref(false)
const guide = ref(true)
const ready = ref(false)
const failed = ref(false)
const attempt = ref(0)
const active = computed(() => ready.value && !paused.value && !preview.value && !solved.value && !props.album)
const target = computed(() => selected.value >= 0 && !game.value.placed.includes(hover.value) ? hover.value : -1)
const notice = ref(game.value.placed.length && !solved.value ? '上次拼到这里，选一块就能继续。' : '')
let errorTimer

function position(id) {
  const cols = board.value.columns
  return '第 ' + (Math.floor(id / cols) + 1) + ' 行第 ' + (id % cols + 1) + ' 列'
}
function resetHint() {
  clearTimeout(errorTimer)
  hint.value = wrong.value = -1
  notice.value = ''
}
function cancel() {
  if (preview.value) {
    preview.value = false
    return
  }
  const id = selected.value
  if (id >= 0 && surface.value?.contains(document.activeElement)) tray.value?.focusPiece(id)
  selected.value = hover.value = -1
  resetHint()
}
watch([paused, () => props.album, board], () => {
  preview.value = false
  last.value = -1
  cancel()
})
onBeforeUnmount(() => clearTimeout(errorTimer))

function focusSlot() {
  nextTick(() => surface.value?.querySelector('[data-slot="' + cursor.value + '"]')?.focus())
}
function selectPiece(id, keyboard = false) {
  if (!active.value) return
  started.value = true
  if (id !== selected.value) resetHint()
  selected.value = id
  if (game.value.placed.includes(cursor.value)) cursor.value = board.value.pieces.find(p => !game.value.placed.includes(p.id)).id
  if (keyboard) {
    notice.value = '方向键选择空位，回车放下，Esc 返回拼块。'
    focusSlot()
  }
}
function navigate(event) {
  const { columns, rows } = board.value
  const dx = cursor.value % columns
  const dy = Math.floor(cursor.value / columns)
  const positions = {
    ArrowLeft: dx > 0 ? -1 : 0,
    ArrowRight: dx < columns - 1 ? 1 : 0,
    ArrowUp: dy > 0 ? -columns : 0,
    ArrowDown: dy < rows - 1 ? columns : 0
  }
  if (Object.hasOwn(positions, event.key)) {
    event.preventDefault()
    cursor.value += positions[event.key]
    focusSlot()
  }
}
// A tap on a projecting tab belongs to its curved piece, even across a cell
// boundary. Keep the rectangular buttons as keyboard and older browser targets.
function hit(event, fallback) {
  const paths = surface.value.querySelectorAll('.cut')
  if (!paths[fallback]?.isPointInFill) return fallback
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(paths[fallback].getScreenCTM().inverse())
  if (paths[fallback].isPointInFill(point)) return fallback
  const index = Array.from(paths).findIndex(path => path.isPointInFill(point))
  return index < 0 ? fallback : index
}

function trySlot(id, keyboard = false) {
  if (!active.value || selected.value < 0 || id < 0) return
  if (game.value.placed.includes(id)) {
    notice.value = '这里已经拼好了，试试空着的地方。'
    return
  }
  if (!place(selected.value, id)) {
    wrong.value = id
    notice.value = '这块不在这里，再试一格吧。'
    clearTimeout(errorTimer)
    errorTimer = setTimeout(() => { wrong.value = -1; notice.value = '' }, 1300)
    return
  }
  last.value = id
  selected.value = hover.value = -1
  resetHint()
  notice.value = solved.value ? '拼图完成！' : '已拼好 ' + game.value.placed.length + ' 块'
  nextTick(() => {
    if (solved.value) congratulations.value?.focus({ preventScroll: true })
    else if (keyboard) tray.value?.focusPiece()
  })
}
function showHint(keyboard) {
  clearTimeout(errorTimer)
  wrong.value = -1
  if (selected.value < 0) selectPiece(tray.value.firstPiece())
  if (hint.value !== selected.value) {
    game.value.hints++
    hint.value = selected.value
    save()
  }
  cursor.value = hint.value
  if (keyboard) focusSlot()
  notice.value = '试试' + position(hint.value) + '，亮边标出了它的位置。'
}
function shuffle(edgesOnly) {
  cancel()
  const loose = game.value.order.filter(id => !game.value.placed.includes(id))
  const eligible = id => !edgesOnly || board.value.pieces[id].edge
  const order = shuffled(loose.filter(eligible))
  game.value.order = order.concat(loose.filter(id => !eligible(id)), game.value.placed)
  save()
}
</script>
<style scoped>
.table {
  display: grid; position: relative; grid-template-columns: minmax(0, 1.92fr) minmax(0, 1fr);
  background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 23px;
  box-shadow: var(--desk-shadow); padding: clamp(14px, 1.65vw, 23px); gap: 16px 24px;
}
.easel { min-width: 0; }
header, .time, .tools, button:not(.station-action), .best, .result { display: flex; align-items: center; }
header { gap: 12px; font-size: 14px; height: 44px; margin: -5px 0 12px; }
h2 { font-size: 19px; font-weight: 650; white-space: nowrap; }
.counter, .time { white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 600; }
.counter { color: var(--station-teal); }
.time { font-size: 17px; margin-left: auto; gap: 6px; }
.track { flex: 1; background: var(--desk-soft); height: 5px; border-radius: 4px; max-width: 165px; margin-right: 12px; }
.track i { display: block; height: 100%; border-radius: inherit; background: var(--station-teal); transition: width .35s var(--desk-ease); }
button:not(.station-action) {
  gap: 6px; padding: 0 12px; min-height: 40px; justify-content: center; background: transparent;
  white-space: nowrap; border: 0; color: var(--desk-text); border-radius: 12px; cursor: pointer; font-size: 14px;
}
header .pause { width: 40px; margin-left: -6px; padding: 0; background: var(--desk-soft); border-radius: 50%; }
button:not(.station-action):disabled { opacity: .55; cursor: default; }
.board {
  aspect-ratio: 3/2; position: relative; box-shadow: inset 0 2px 6px #513a251c;
  border-radius: 11px; background: var(--desk-soft); user-select: none; -webkit-user-select: none;
}
.board svg { display: block; border-radius: inherit; }
.underlay { opacity: .36; transition: opacity .2s; }
.plain .underlay { opacity: 0; }
.cuts { transition: opacity .35s; }
.cuts path { vector-effect: non-scaling-stroke; }
.cut { fill: none; stroke: #37251862; stroke-width: 1; }
html.dark .cut { stroke: #f6f8f38c; }
.fixed { stroke: #fff9e5ab; stroke-width: 1.4; }
.target { fill: #fff9d434; stroke: #ffe998; stroke-width: 3; filter: drop-shadow(0 0 2px #3e251c); }
.hint { stroke: #fff293; fill: #fff29366; stroke-width: 4; filter: drop-shadow(0 0 3px #6b261c); }
.wrong { fill: #cc4b2b66; stroke: #bd4229; stroke-width: 3; }
:is(.solved,.preview) .underlay { opacity: 1; }
:is(.solved,.preview) .cuts { opacity: 0; }
.cover, .places, .board .leave-preview { position: absolute; inset: 0; border-radius: inherit; }
.cover { background: var(--desk-soft); display: grid; justify-items: center; place-content: center; gap: 12px; }
.places { display: grid; grid-auto-rows: 1fr; }
.places button { min-height: 0; padding: 0; }
.places button:focus-visible { outline: 3px dashed var(--desk-text); outline-offset: -6px; }
.board .leave-preview { align-items: flex-end; width: 100%; padding: 12px; }
.leave-preview span { background: #111c22c7; color: #fff; padding: 6px 16px; border-radius: 24px; }
.tools, .caption { margin-top: 14px; min-height: 40px; }
.tools { gap: 5px; }
.tools .best, .caption { color: var(--desk-muted); font-size: 14px; font-variant-numeric: tabular-nums; }
.tools .best { margin-left: auto; gap: 6px; }
.tools button[aria-pressed=true] { background: var(--station-teal-soft); color: var(--station-teal); font-weight: 600; }
@media(hover:hover) {
  .tools button:enabled:hover, .pause:enabled:hover { background: var(--desk-tint); color: var(--desk-accent); }
}
.caption { text-align: center; font-family: var(--station-serif); }
.result { justify-content: center; flex-direction: column; gap: 13px; background: var(--desk-soft); padding: 20px; border-radius: 15px; }
.result h3 { font: 650 26px/1.45 var(--station-serif); border-radius: 8px; outline-offset: 5px; }
.result p { font-variant-numeric: tabular-nums; }
.result .small { color: var(--desk-muted); font-size: 14px; margin: -5px 0 11px; }
.result button { width: min(220px, 100%); }
.seal { width: 100px; color: var(--desk-accent); transform: rotate(-12deg); }
.conflict { grid-column: 1/-1; text-align: center; color: var(--desk-accent); }
.conflict button { margin: auto; text-decoration: underline; }
.notice:not(.warning) {
  position: absolute; width: 1px; height: 1px; clip-path: inset(100%); overflow: hidden;
}
.notice.warning {
  position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%);
  z-index: 2; padding: 8px 14px; white-space: nowrap; font-size: 14px; border-radius: 16px;
  background: #652a17eb; color: #fff; pointer-events: none;
}
.table.paused :deep(.bins) { visibility: hidden; }
@media(prefers-reduced-motion:no-preference) {
  .fixed.pop { animation: fit .36s var(--desk-ease); transform-box: fill-box; transform-origin: center; }
  .seal { animation: stamp .5s var(--desk-ease); }
  .hint { animation: gleam 1.8s ease 2; }
  .wrong { animation: shake .3s ease; }
}
@keyframes fit { 0% { transform: scale(1.12); filter: brightness(1.35); } 64% { transform: scale(.98); } }
@keyframes stamp { from { opacity: 0; transform: rotate(8deg) scale(1.6); } 65% { transform: rotate(-14deg) scale(.94); } }
@keyframes gleam { 50% { fill-opacity: .35; stroke-width: 6; } }
@keyframes shake { 25%, 75% { transform: translateX(3px); } 50% { transform: translateX(-3px); } }
@media(max-width: 980px) {
  .table { gap: 12px; }
  .tools button { padding: 0 8px; }
  .track { margin: 0; }
}
@media(max-width: 820px) {
  .table { grid-template-columns: minmax(0,1fr); gap: 8px; padding: 12px; border-radius: 16px; }
  header { margin-bottom: 6px; gap: 8px; }
  .time { font-size: 16px; }
  h2 { font-size: 17px; }
  .tools, .caption { margin-top: 7px; justify-content: space-between; }
  .caption { min-height: auto; }
  .tools button { flex: 1; }
  .result { gap: 7px; padding: 13px; }
  .result .seal { width: 60px; }
  .result h3 { font-size: 21px; }
  .result .small { margin: 0; }
  .notice.warning { top: 29%; bottom: auto; }
}
@media(max-width: 510px) {
  .table { padding: 9px; }
  .track, .tools .best { display: none; }
  .tools { gap: 2px; }
  .tools button { padding: 0 3px; gap: 4px; }
}
@media(max-width: 365px) {
  .table { padding: 7px; border-radius: 14px; }
  header { gap: 5px; }
  h2 { font-size: 15px; }
  .counter { font-size: 12px; }
  .time { font-size: 15px; }
  .time .n-icon { display: none; }
  .tools button { font-size: 13px; }
}
</style>
