<template>
  <div class="scene" :class="[phase, { dragging: drag, night }]" :style="{ backgroundImage: 'url(' + sky + ')' }"
    tabindex="0" role="group" aria-label="海湾投递场" aria-describedby="steering"
    @keydown="keys" @pointerdown="startDrag" @pointermove="aimAt"
    @pointerup="release" @pointercancel="release" @lostpointercapture="release">
    <svg :viewBox="'0 0 ' + board.width + ' ' + board.height" fill="none" aria-hidden="true">
      <defs>
        <g id="post-star">
          <rect x="-22" y="-26" width="44" height="52" rx="3" fill="#fff8dc" stroke="#925132" stroke-width="2.5"/>
          <rect x="-20" y="-24" width="40" height="48" rx="2" stroke="#bb7744" stroke-width="3" stroke-dasharray="3 5"/>
          <rect x="-17" y="-20" width="34" height="40" rx="1.5" fill="#eeaa39"/>
          <path d="M0-15 5-5 16-4 8 4 10 15 0 10-10 15-8 4-16-4-5-5Z" fill="#fff6c7" stroke="#9f5a26" stroke-width="1.8" stroke-linejoin="round"/>
        </g>
        <path id="post-gleam" d="M0-14Q1-1 10 0Q1 1 0 14Q-1 1-10 0Q-1 -1 0-14Z" fill="#fffad2"/>
      </defs>
      <Harbour :level="level" :lit-rafts="litRafts"/>
      <Courier :happy="phase === 'sent'"/>
      <g v-if="line" class="line" stroke-linecap="round">
        <polyline :points="line" stroke="#fffbe6" stroke-width="9"/>
        <polyline :points="line" :stroke="lineColor" stroke-width="5"/>
      </g>
      <g v-for="(stamp, index) in level.stamps" :key="level.name + '-' + index"
        :transform="'translate(' + stamp.x + ' ' + stamp.y + ') rotate(' + (index ? 11 : -10) + ')'">
        <g v-if="collected(index)" class="caught">
          <circle r="22" stroke="#fff5c6" fill="#15715c" stroke-width="3"/>
          <path d="M-10 0l7 7 14-16" stroke="#fff9d7" stroke-width="5" stroke-linecap="round"/>
        </g>
        <g v-else>
          <circle r="58" stroke="none" fill="url(#post-halo)"/>
          <use href="#post-star"/>
          <use href="#post-gleam" x="28" y="-23"/>
          <use transform="translate(-30 12) scale(.65)" href="#post-gleam"/>
        </g>
      </g>
      <g v-if="phase === 'sent'" :transform="'translate(' + level.box.x + ' ' + (level.box.y-138) + ')'">
        <g class="arrived">
          <path d="M0-37C-5-57-47-52-32-20L0 9 32-20C47-52 5-57 0-37Z" stroke="#fff8d7" stroke-width="4" fill="#e95532"/>
          <use href="#post-gleam" x="51" y="-31"/><use href="#post-gleam" x="-45"/>
        </g>
      </g>
      <g v-else-if="phase !== 'missed'" :transform="'translate(' + letter.x + ' ' + letter.y + ')'">
        <circle v-if="phase === 'ready'" r="39" fill="#fff4c4" fill-opacity=".38" stroke="#fff6c6" stroke-width="2" stroke-dasharray="5 8"/>
        <g stroke="#6c4133" stroke-width="2.6" stroke-linejoin="round" :transform="'rotate(' + letter.angle * .48 + ')'">
          <rect x="-25" y="-17" width="50" height="36" rx="4" fill="#eed9ad"/>
          <path d="M-24 16L-2-3 24 16Z" fill="#fff5d6" stroke="#be9560" stroke-width="1.6"/>
          <path d="M-25-13Q-24-17-21-17H21Q25-17 25-13L2 4H-2Z" fill="#fffbed"/>
          <circle cy="4" r="6.5" fill="#ea4828" stroke="#be3926" stroke-width="1.5"/>
          <circle cx="-2" cy="2" r="2" fill="#ffaf85" stroke="none"/>
        </g>
      </g>
      <g v-else :transform="'translate(' + miss.x + ' ' + miss.y + ')'" stroke="#823427" stroke-width="4">
        <circle r="16" stroke="#ffe6b0" fill="#bd4931"/><path d="M-6-6 6 6M-6 6 6-6" stroke="#fff7e6" stroke-linecap="round"/>
      </g>
    </svg>
    <div class="wind">
      <svg viewBox="0 0 25 22" :class="{ reverse: level.wind < 0 }" aria-hidden="true"
        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="level.wind" d="M2 5h14M5 17h11M1 11h22l-5-5m5 5-5 5"/>
        <path v-else d="M1 8h12a3.5 3.5 0 1 0-3.5-3.5M4 12h16a3.5 3.5 0 1 0-3.5-3.5M8 16h5a2.5 2.5 0 1 1-2.5 2.5"/>
      </svg>{{ wind }}
    </div>
    <div v-if="phase === 'paused'" class="paused-note">已暂停</div>
    <div class="assistance" role="status" v-if="assist && phase === 'ready'">{{ prediction }}</div>
    <div v-else-if="phase === 'sent'" class="score">
      <n-icon aria-hidden="true" v-for="star in 3" :key="star"><Star v-if="star <= flight.score"/><StarOutline v-else/></n-icon>
    </div>
  </div>
</template>

<script setup>
import { computed, shallowRef } from 'vue'
import { NIcon } from 'naive-ui'
import { Star, StarOutline } from '@vicons/ionicons5'
import Courier from './Courier.vue'
import Harbour from './Harbour.vue'
import { board } from './flight'
import day from '@/assets/images/post-game/day.webp'
import sunset from '@/assets/images/post-game/sunset.webp'
import midnight from '@/assets/images/post-game/night.webp'

const props = defineProps({
  level: Object, skyIndex: Number, aim: Object, flight: Object, frame: Number, phase: String, assist: Boolean
})
const emit = defineEmits(['aim', 'act'])
const drag = shallowRef(null)
const sky = computed(() => [day, sunset, midnight][props.skyIndex])
const night = computed(() => sky.value === midnight)
const wind = computed(() => props.level.wind
  ? (props.level.wind < 0 ? '逆风 ' : '顺风 ') + Math.abs(props.level.wind) + ' 级'
  : '无风')
const active = computed(() => ['flying', 'paused'].includes(props.phase))
const warnings = {
  pier: '会撞栈桥', stone: '会撞石堤', balloon: '会撞气球', high: '飞得太高',
  far: '会飞过头', back: '会飞回岸边', sea: '会落进海里'
}
const prediction = computed(() => props.flight.score
  ? '能送达 · ' + props.flight.score + ' 星'
  : warnings[props.flight.result])
const lineColor = computed(() => props.phase === 'missed' ? '#b8402a' : night.value ? '#eb923e' : '#196462')
const letter = computed(() => props.flight.frames[props.frame])
const miss = computed(() => ({
  x: Math.min(board.width - 22, Math.max(22, letter.value.x)),
  y: Math.max(22, letter.value.y)
}))
const litRafts = computed(() => props.flight.bounces
  .filter(event => props.frame >= event.frame && props.frame < event.frame + 30)
  .map(event => event.index))

function collected(index) {
  return props.flight.stamps[index] <= props.frame
}
const line = computed(() => {
  const points = props.flight.frames
  const end = props.phase === 'ready' ? (props.assist ? points.length - 1 : Math.min(65, points.length - 1)) : props.frame
  const start = active.value ? Math.max(end - 56, 0) : 0
  const pairs = []
  for (let i = start; i < end; i += 3) pairs.push(Math.round(points[i].x) + ',' + Math.round(points[i].y))
  pairs.push(Math.round(points[end].x) + ',' + Math.round(points[end].y))
  return pairs.join(' ')
})

function startDrag(event) {
  if (active.value || !event.isPrimary || event.button !== 0) return
  const stage = event.currentTarget
  stage.setPointerCapture(event.pointerId)
  stage.focus({ preventScroll: true })
  drag.value = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    width: stage.clientWidth, height: stage.clientHeight, ...props.aim
  }
}
function aimAt(event) {
  const from = drag.value
  if (from?.id !== event.pointerId || active.value) return
  emit('aim', {
    angle: from.angle + (from.y - event.clientY) / from.height * 68,
    power: from.power + (event.clientX - from.x) / from.width * 96
  })
}
function release(event) {
  if (event.pointerId === drag.value?.id) drag.value = null
}
function keys(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
  const { angle, power } = props.aim
  const actions = {
    ArrowUp: { angle: angle + 1 }, ArrowDown: { angle: angle - 1 },
    ArrowLeft: { power: power - 1 }, ArrowRight: { power: power + 1 }
  }
  if (Object.hasOwn(actions, event.key)) {
    event.preventDefault()
    if (!active.value) emit('aim', actions[event.key])
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    if (!event.repeat) emit('act')
  }
}
</script>

<style scoped>
.scene {
  position: relative; isolation: isolate; cursor: grab; overflow: clip; min-width: 0; width: 100%;
  touch-action: pinch-zoom; user-select: none; -webkit-user-select: none;
  background-color: #95c8da; background-size: 100% 100%; border-radius: 20px;
  border: 1px solid #66503025; align-self: center;
}
.scene.night { background-color: #152e51; }
.scene:focus-visible { outline-offset: 3px; }
.scene > svg { display: block; width: 100%; pointer-events: none; }
.flying, .paused { cursor: default; }
.dragging { cursor: grabbing; }
.line { stroke-dasharray: .6 19; }
.wind, .score, .assistance, .paused-note {
  display: inline-flex; align-items: center; gap: 7px; color: #fffdf2;
  background: #183e4bdb; border-radius: 32px; padding: 7px 15px;
  position: absolute; top: 15px; font-weight: 600; font-size: 14px;
  border: 1px solid #ffffff47; line-height: 1.4; pointer-events: none;
}
.wind { left: 15px; }
.wind svg { width: 21px; }
.reverse { transform: scaleX(-1); }
.assistance, .score { right: 15px; }
.score { font-size: 20px; color: #ffda6b; }
.paused-note { top: 50%; left: 50%; transform: translate(-50%, -50%); }
@media (max-width: 600px) {
  .scene { border-radius: 14px; }
  .wind, .score, .assistance { font-size: 12px; gap: 4px; padding: 4px 9px; top: 8px; }
  .score { font-size: 15px; }
  .wind { left: 8px; }
  .wind svg { width: 15px; }
  .assistance, .score { right: 8px; }
}
@media (prefers-reduced-motion: no-preference) {
  .caught, .arrived, .score { transform-origin: center; transform-box: fill-box; animation: collected .42s var(--desk-ease); }
  @keyframes collected { from { scale: .45; opacity: .15; } 60% { scale: 1.15; } }
}
</style>
