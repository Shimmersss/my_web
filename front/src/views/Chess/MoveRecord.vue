<template>
  <section class="record" aria-label="棋谱">
    <header>
      <h2>棋谱</h2>
      <span v-if="line.length">{{ ply }} / {{ line.length }} 步</span>
      <button type="button" v-if="ply < line.length" class="resume" @click="emit('seek', line.length)">回到棋局</button>
    </header>
    <div v-if="line.length" ref="score" class="score">
      <div v-for="row in rows" :key="row.n" class="row">
        <span>{{ row.n }}.</span>
        <template v-for="side in ['w', 'b']" :key="side">
          <button v-if="row[side]" type="button" :aria-current="row[side].index === ply ? 'step' : null"
            :aria-label="'回看第 ' + row[side].index + ' 步，' + describe(row[side].move)"
            :title="describe(row[side].move)" @click="emit('seek', row[side].index)">
            <ChessPiece :type="row[side].move.piece" :color="side" />{{ row[side].move.san }}
          </button>
          <span v-else />
        </template>
      </div>
    </div>
    <div v-else class="opening">
      <svg viewBox="0 0 280 82" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="177" cy="32" r="17" fill="var(--desk-tint)" stroke="var(--desk-accent)" />
        <path d="M13 62Q32 53 51 62T90 62T129 62T168 62T207 62T246 62L265 58M40 70Q60 76 77 70T117 70M142 72Q160 65 177 72T216 72" />
        <path d="M66 28Q72 27 79 34Q82 27 89 27M111 14Q116 13 120 18Q125 12 131 12M217 27Q222 25 227 30Q231 25 236 25" />
        <path d="M151 53Q143 65 129 65Q110 65 105 53ZM125 22L108 49H125ZM130 28V49H146Z" fill="var(--desk-surface)" />
        <path d="M130 23V15L143 19Z" fill="var(--desk-accent)" stroke="var(--desk-accent)" />
        <path d="M20 46L34 43L47 48L59 46L85 56M198 51L217 45L229 47L243 42L259 46" opacity=".45" />
      </svg>
      <p>先占中心，尽早出马和象。</p>
    </div>
    <nav aria-label="回看棋谱">
      <button v-for="step in controls" :key="step.name" type="button" :title="step.name" :aria-label="step.name"
        :disabled="step.disabled" @click="emit('seek', step.to)"><n-icon aria-hidden="true" :component="step.icon" size="18" /></button>
    </nav>
  </section>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { PlayBackOutline, PlayForwardOutline, ChevronBack, ChevronForward } from '@vicons/ionicons5'
import ChessPiece from './ChessPiece.vue'
import { describe, recordRows } from './chess'

const props = defineProps({ line: Array, ply: Number })
const emit = defineEmits(['seek'])
const rows = computed(() => recordRows(props.line))
const score = ref(null)
const controls = computed(() => [
  { name: '回到开局', icon: PlayBackOutline, disabled: !props.ply, to: 0 },
  { name: '上一步', icon: ChevronBack, disabled: !props.ply, to: props.ply - 1 },
  { name: '下一步', icon: ChevronForward, disabled: props.ply === props.line.length, to: props.ply + 1 },
  { name: '当前局面', icon: PlayForwardOutline, disabled: props.ply === props.line.length, to: props.line.length }
])
function revealStep() {
  const container = score.value
  if (!container) return
  const focused = container.querySelector('[aria-current=step]')
  if (!focused) container.scrollTop = 0
  else if (focused.offsetTop < container.scrollTop) container.scrollTop = focused.offsetTop
  else if (focused.offsetTop + focused.offsetHeight > container.scrollTop + container.clientHeight) {
    container.scrollTop = focused.offsetTop + focused.offsetHeight - container.clientHeight
  }
}
watch(() => props.ply, revealStep, { flush: 'post' })
watch(score, (container, _, cleanup) => {
  if (!container) return
  const observer = new ResizeObserver(revealStep)
  observer.observe(container)
  cleanup(() => observer.disconnect())
}, { flush: 'post' })
</script>
<style scoped>
.record { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 9px; }
header, nav, button { display: flex; align-items: center; }
header { gap: 12px; min-height: 34px; }
h2 { font-size: 17px; font-weight: 650; }
header span, .row span, p { color: var(--desk-muted); font-size: 14px; }
.opening, .score { flex: 1; min-height: 0; }
.opening { display: grid; align-content: center; justify-items: center; gap: 8px; }
.opening svg { color: var(--station-teal); width: 90%; max-width: 290px; }
button { background: transparent; color: var(--desk-text); border: 0; border-radius: 9px; cursor: pointer; min-height: 36px; }
button:disabled { opacity: .38; cursor: default; }
button:enabled:hover { background: var(--desk-soft); }
button.resume { margin-left: auto; color: var(--station-teal); font-size: 14px; font-weight: 600; padding: 0 6px; }
.score { height: 0; position: relative; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.row { display: grid; align-items: center; grid-template-columns: 36px repeat(2,minmax(0,1fr)); gap: 4px; margin: 3px; }
.row button { font-size: 15px; font-weight: 600; padding-inline: 5px; gap: 5px; }
.row .figure { width: 25px; }
.row button[aria-current=step] { background: var(--station-teal-soft); color: var(--station-teal); }
nav { padding-top: 7px; border-top: 1px solid var(--desk-border); }
nav button { flex: 1; min-height: 40px; justify-content: center; }
@media(max-width: 410px) {
  .row { grid-template-columns: 32px repeat(2,minmax(0,1fr)); }
  .row .figure { width: 21px; }
  .row button { font-size: 14px; gap: 2px; }
}
</style>
