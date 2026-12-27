<template>
  <section class="playfield" aria-label="国际象棋棋盘">
    <div v-for="(color, i) in players" :key="color" class="player" :class="{ bottom: i, current: color === board.turn() && !ended }">
      <span class="stone" :class="color" />
      <strong>{{ colorName(color) }}方</strong>
      <span v-if="mode === 'coach'">{{ human === color ? '你' : '陪练' }}</span>
      <div class="captures" v-if="captures[color].length" :aria-label="captureText(color)">
        <ChessPiece v-for="(type, j) of captures[color]" :key="j" :type="type" :color="other(color)" />
      </div>
      <span class="player-state" v-if="color === board.turn() && !ended">
        <i />{{ board.isCheck() ? '被将军' : '走棋' }}
      </span>
    </div>

    <div class="frame">
      <!-- Pointer-up handles touch. Suppress the compatibility click, which
           could otherwise choose a piece in a newly opened promotion dialog. -->
      <div ref="surface" @touchend="$event.cancelable && $event.preventDefault()" class="squares" role="group" aria-label="方向键移动，回车选子和落子，Esc 取消" @keydown="keys">
        <button v-for="(tile, index) in ordered" :key="tile.square" type="button"
          class="square" :class="{
            sea: tile.dark, picked: selected === tile.square, playable: enabled && tile.canPick,
            previous: last?.from === tile.square || last?.to === tile.square, checked: tile.checked,
            landing: hover === tile.square, suggested: hint?.to === tile.square
          }"
          :data-square="tile.square" :data-side="tile.piece?.color"
          :aria-label="tile.label" :aria-pressed="selected === tile.square" :aria-disabled="!enabled"
          :tabindex="cursor === tile.square ? 0 : -1" @focus="cursor = tile.square"
          @pointerdown="press($event, tile)" @pointermove="move" @pointerup="release" @pointercancel="cancel"
          @lostpointercapture="cancel" @click="event => !event.detail && emit('choose', tile.square)">
          <span v-if="index % 8 === 0" class="rank" aria-hidden="true">{{ tile.square[1] }}</span>
          <span v-if="index >= 56" class="file" aria-hidden="true">{{ tile.square[0] }}</span>
          <span v-if="tile.piece && ghost?.square !== tile.square" class="man"
            :class="{ sliding: tile.arrival }" :style="tile.arrival" :key="tile.arrival ? last.after : tile.square">
            <ChessPiece :type="tile.piece.type" :color="tile.piece.color" />
          </span>
          <span v-if="tile.legal" class="dot" :class="{ capture: tile.piece || tile.enPassant }" aria-hidden="true" />
        </button>
        <svg v-if="arrow" class="arrow" viewBox="0 0 800 800" aria-hidden="true">
          <g :transform="arrow">
            <path :d="arrowPath" fill="#ffd16d" stroke="#663813" stroke-width="3" stroke-linejoin="round" />
          </g>
        </svg>
        <div v-if="ghost" class="ghost" :style="{left: ghost.x + 'px', top: ghost.y + 'px'}">
          <ChessPiece :type="ghost.piece.type" :color="ghost.piece.color" />
        </div>
      </div>
    </div>
  </section>
</template>
<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { SQUARES } from 'chess.js'
import ChessPiece from './ChessPiece.vue'
import { colorName, pieceName, other, pieces } from './chess'

const props = defineProps({
  board: Object, mode: String, human: String, enabled: Boolean, flipped: Boolean, targets: Array,
  selected: String, hint: Object, last: Object, history: Array, ended: Boolean, reviewing: Boolean
})
const emit = defineEmits(['choose', 'clear'])
const surface = ref(null)
const cursor = ref(props.flipped ? 'e7' : 'e2')
const players = computed(() => props.flipped ? ['w', 'b'] : ['b', 'w'])
const captures = computed(() => {
  const sides = { w: [], b: [] }
  for (const move of props.history) {
    if (move.captured) sides[move.color].push(move.captured)
  }
  return sides
})
const captureText = color => '已吃掉' + captures.value[color].map(type => pieces[type]).join('、')
const order = computed(() => props.flipped ? [...SQUARES].reverse() : SQUARES)
function center(square) {
  const n = order.value.indexOf(square)
  return { x: (n % 8) * 100 + 50, y: Math.floor(n / 8) * 100 + 50 }
}
function arrival(square) {
  const move = props.last
  if (!move || props.reviewing) return
  let from = square === move.to ? move.from : ''
  const rank = move.to[1]
  if (move.isKingsideCastle() && square === 'f' + rank) from = 'h' + rank
  if (move.isQueensideCastle() && square === 'd' + rank) from = 'a' + rank
  if (!from) return
  const a = center(from)
  const b = center(square)
  return { '--dx': a.x - b.x + '%', '--dy': a.y - b.y + '%' }
}
const ordered = computed(() => {
  const game = props.board
  const danger = game.isCheck()
  return order.value.map(square => {
    const piece = game.get(square)
    const canPick = piece?.color === game.turn()
    const legal = props.targets.includes(square)
    const checked = danger && canPick && piece.type === 'k'
    const enPassant = legal && !piece && game.get(props.selected)?.type === 'p' && props.selected[0] !== square[0]
    const label = square + '，' + (piece ? pieceName(piece) : '空格') + (checked ? '，被将军' : '') +
      (legal ? enPassant ? '，吃过路兵' : '，可落子' : '')
    return { square, piece, canPick, legal, enPassant, checked, label, dark: game.squareColor(square) === 'dark', arrival: arrival(square) }
  })
})

const vector = computed(() => {
  if (!props.hint) return
  const a = center(props.hint.from)
  const b = center(props.hint.to)
  return { a, length: Math.hypot(b.x - a.x, b.y - a.y), degrees: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }
})
const arrow = computed(() => {
  const v = vector.value
  return v && 'translate(' + v.a.x + ' ' + v.a.y + ') rotate(' + v.degrees + ')'
})
const arrowPath = computed(() => {
  const n = Math.round(vector.value.length) - 12
  return 'M27 -7H' + (n-28) + 'V-19L' + n + ' 0L' + (n-28) + ' 19V7H27Z'
})

function keys(event) {
  if (event.key === 'Escape') {
    cancel()
    emit('clear')
    return
  }
  const i = order.value.indexOf(cursor.value)
  const dirs = {
    ArrowUp: i >= 8 ? -8 : 0, ArrowDown: i < 56 ? 8 : 0,
    ArrowLeft: i % 8 > 0 ? -1 : 0, ArrowRight: i % 8 < 7 ? 1 : 0,
    Home: -(i % 8), End: 7 - (i % 8)
  }
  if (!Object.hasOwn(dirs, event.key)) return
  event.preventDefault()
  surface.value.querySelectorAll('.square')[i + dirs[event.key]].focus()
}

let gesture
const ghost = shallowRef(null)
const hover = ref('')
function press(e, tile) {
  if (!props.enabled || !e.isPrimary || e.button !== 0 || gesture) return
  gesture = { id: e.pointerId, tile, x: e.clientX, y: e.clientY }
  e.currentTarget.setPointerCapture(e.pointerId)
}
function squareAt(e) {
  const r = surface.value.getBoundingClientRect()
  const x = Math.floor((e.clientX - r.left) * 8 / r.width)
  const y = Math.floor((e.clientY - r.top) * 8 / r.height)
  if (x >= 0 && x < 8 && y >= 0 && y < 8) return order.value[y * 8 + x]
  return ''
}
function move(e) {
  if (gesture?.id !== e.pointerId || !gesture.tile.canPick) return
  const { square, piece } = gesture.tile
  if (!ghost.value) {
    if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < 6) return
    if (props.selected !== square) emit('choose', square)
  }
  const rect = surface.value.getBoundingClientRect()
  ghost.value = { square, piece, x: e.clientX - rect.left, y: e.clientY - rect.top }
  hover.value = squareAt(e)
}
function release(e) {
  if (gesture?.id !== e.pointerId) return
  const dest = squareAt(e)
  if (dest && (ghost.value ? dest !== gesture.tile.square : dest === gesture.tile.square)) emit('choose', dest)
  cancel()
}
function cancel() {
  gesture = null
  ghost.value = null
  hover.value = ''
}
watch(() => props.flipped, () => { cursor.value = props.flipped ? 'e7' : 'e2' })
watch([() => props.board, () => props.enabled, () => props.flipped], cancel)
</script>
<style scoped>
.playfield { min-width: 0; display: grid; grid-template-rows: auto auto auto; align-content: center; }
.player {
  display: flex; align-items: center; gap: 8px; min-width: 0; padding-inline: 5px; min-height: 40px;
  color: var(--desk-muted); font-size: 14px;
}
.player.bottom { grid-row: 3; }
.player strong { color: var(--desk-text); font-weight: 650; font-size: 16px; }
.stone { width: 16px; height: 16px; border: 1px solid #6e6758; background: #fff2d7; border-radius: 50%; }
.stone.b { background: #20374a; border-color: #7490a4; }
.player-state { margin-left: auto; color: var(--station-teal); display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.player-state i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.captures { display: flex; flex: 1; min-width: 0; padding-left: 8px; }
.captures .figure { width: 25px; min-width: 0; margin-inline: -4px; }
.frame {
  --rim: clamp(17px, 1.6vw, 23px); position: relative; grid-row: 2; width: 100%; aspect-ratio: 1;
  background: linear-gradient(135deg,#33565a,#1a4145 40%,#183337);
  border-radius: 18px; padding: var(--rim);
  box-shadow: inset 0 0 0 2px #10282b, inset 0 0 0 4px #ffffff18, 0 5px 0 #102b30, 0 12px 21px #192f301f;
  margin-bottom: 5px; user-select: none; -webkit-user-select: none;
}
.squares { position: absolute; inset: var(--rim); display: grid; grid-template: repeat(8,1fr) / repeat(8,1fr); box-shadow: 0 0 0 2px #0d3033; }
.square {
  --sand: #f2e4c5; --glass: #77a59b;
  display: grid; position: relative; padding: 0; border: 0; min-width: 0; min-height: 0;
  border-radius: 0; background: var(--sand); cursor: pointer; touch-action: manipulation;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
}
html.dark .square { --sand: #dccca9; --glass: #598c86; }
.square.sea { background: var(--glass); }
.square.playable { cursor: grab; touch-action: none; }
.square[aria-disabled=true] { cursor: default; }
.square.previous { background: #f2d87e; }
.square.previous.sea { background: #b7bb61; }
.square.checked { background: radial-gradient(circle,#ffdfbf,#ef7752 74%); }
.square.landing, .square.suggested { background: #ffd874; }
.square.picked { background: #ffcd64; box-shadow: inset 0 0 0 3px #bd7635; }
.square:focus-visible { z-index: 4; outline: 3px solid #ae3424; outline-offset: -4px; }
.rank, .file {
  display: grid; place-items: center; position: absolute; color: #f3e1ba; font-size: clamp(11px,1vw,14px);
  line-height: 1; pointer-events: none;
}
.rank { right: 100%; height: 100%; width: var(--rim); }
.file { top: 100%; width: 100%; height: var(--rim); }
.man { display: grid; position: absolute; inset: 0; place-items: center; pointer-events: none; }
.man .figure { width: 94%; filter: drop-shadow(0 1.5px 1px #17232d38); transition: transform .15s; }
.ghost { position: absolute; width: 13%; transform: translate(-50%,-50%); z-index: 6; pointer-events: none; filter: drop-shadow(0 5px 6px #001b3c55); }
.dot { width: 25%; aspect-ratio: 1; border-radius: 50%; background: #155c54d9; position: absolute; place-self: center; pointer-events: none; }
.dot.capture { width: 93%; border: clamp(3px,.35vw,6px) solid #ab4629cf; background: transparent; }
.arrow { position: absolute; inset: 0; width: 100%; pointer-events: none; z-index: 3; filter: drop-shadow(1px 2px 2px #301e1a44); }
@media(hover:hover) {
  .playable:hover .figure { transform: translateY(-4%); }
  .square:not([aria-disabled=true]):hover { box-shadow: inset 0 0 0 3px #23534980; }
}
@media(prefers-reduced-motion:no-preference) {
  .man.sliding { animation: slide .22s var(--desk-ease); }
}
@keyframes slide { from { z-index: 4; transform: translate(var(--dx),var(--dy)); } to { z-index: 4; transform: none; } }
@media(max-width: 600px) {
  .frame { --rim: 15px; border-radius: 12px; }
  .player { gap: 5px; font-size: 13px; min-height: 34px; }
  .player strong { font-size: 14px; }
  .captures { padding-left: 5px; }
  .captures .figure { width: 19px; margin-inline: -4px; }
}
</style>
