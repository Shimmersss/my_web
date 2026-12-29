<template>
  <dialog ref="dialog" aria-labelledby="hunt-title" @cancel.prevent="emit('close')">
    <div class="hunt">
      <div class="heading">
        <div>
          <h2 id="hunt-title">{{ tour.title }}</h2>
          <p>{{ tour.city }} · {{ tour.year }}-{{ tour.night }} 21:00 · 局部星图</p>
        </div>
        <button type="button" class="close" autofocus aria-label="退出连星挑战" @click="emit('close')">
          <n-icon aria-hidden="true" size="24"><CloseOutline /></n-icon>
        </button>
      </div>
      <div class="board">
        <canvas ref="canvas" aria-hidden="true"></canvas>
        <button v-for="(p, index) in tour.choices" :key="p.id" type="button" class="star"
          :aria-label="'星点 ' + (index + 1) + '，' + p.name" :disabled="finished || found(p.id)"
          :style="{ left: offset(p.x), top: offset(p.y) }"
          :class="{ found: found(p.id), hinted: hint && p.id === next?.id, wrong: miss?.id === p.id }"
          @click="press(p)">
          <span v-if="found(p.id)">{{ tour.members.indexOf(p.id) + 1 }}</span>
        </button>
      </div>
      <div class="instructions" role="status" aria-live="polite">
        <template v-if="finished">
          <div class="stamp"><n-icon aria-hidden="true" size="26"><Checkmark /></n-icon></div>
          <div>
            <strong v-if="newStamp && complete">收下新星印 · 八枚集齐</strong>
            <strong v-else>{{ newStamp ? '收下新星印' : '再次连成' }} · {{ tour.title }}</strong>
            <p>{{ tour.note }}</p>
          </div>
        </template>
        <template v-else>
          <PatternBadge class="guide" :tour="tour" :count="count" />
          <div>
            <strong>{{ count + 1 }} / {{ tour.members.length }} · 找到{{ next.name }}</strong>
            <p v-if="hint">星点 {{ tour.choices.indexOf(next) + 1 }} 附近亮起了金环。</p>
            <p v-else-if="miss">那是{{ miss.name }}，换一颗试试。</p>
            <p v-else>对照小图，点亮金圈位置的星。</p>
          </div>
        </template>
      </div>
      <div class="actions">
        <template v-if="finished">
          <button type="button" @click="emit('visit')">看完整星空</button>
          <button ref="nextButton" type="button" class="fill" @click="emit('next')">下一组<n-icon aria-hidden="true" size="17"><ArrowForwardOutline /></n-icon></button>
        </template>
        <template v-else>
          <button type="button" @click="reset"><n-icon aria-hidden="true" size="17"><RefreshOutline /></n-icon>重新连</button>
          <button type="button" :aria-pressed="hint" @click="miss = null; hint = !hint">
            <n-icon aria-hidden="true" size="17"><BulbOutline /></n-icon>{{ hint ? '收起提示' : '给我提示' }}
          </button>
        </template>
      </div>
    </div>
  </dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowForwardOutline, BulbOutline, Checkmark, CloseOutline, RefreshOutline } from '@vicons/ionicons5'
import { drawTour } from './drawing'
import { useDial } from './useDial'
import PatternBadge from './PatternBadge.vue'

const props = defineProps({ tour: Object, collected: Boolean, complete: Boolean })
const emit = defineEmits(['close', 'collect', 'next', 'visit'])
const dialog = ref(null)
const nextButton = ref(null)
const count = ref(0)
const hint = ref(false)
const miss = ref(null)
const newStamp = ref(false)
const next = computed(() => props.tour.targets[count.value])
const finished = computed(() => count.value === props.tour.members.length)
const { canvas } = useDial([() => props.tour, count],
  (ctx, size) => drawTour(ctx, size, props.tour, count.value))

function offset(n) {
  // Keep native buttons on top of the same stars as the canvas, including
  // the 12px rim, without measuring or duplicating coordinates on resize.
  return 'calc(' + (50 + n * 50) + '% - ' + n * 12 + 'px)'
}
function found(id) {
  const i = props.tour.members.indexOf(id)
  return i >= 0 && i < count.value
}
function reset() {
  count.value = 0
  miss.value = null
  hint.value = false
  newStamp.value = false
}
function press(p) {
  if (finished.value || found(p.id)) return
  hint.value = false
  if (p.id !== next.value.id) {
    miss.value = p
    return
  }
  miss.value = null
  count.value++
  if (finished.value) {
    newStamp.value = !props.collected
    emit('collect', props.tour.key)
    nextTick(() => nextButton.value?.focus({ preventScroll: true }))
  }
}
watch(() => props.tour, () => {
  reset()
  dialog.value?.querySelector('.close')?.focus()
})
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>
<style scoped>
dialog {
  width: min(552px, calc(100vw - 20px)); max-width: none; max-height: 97vh; max-height: 97dvh;
  border: 1px solid #8facc653; border-radius: 24px; margin: auto; overflow-y: auto; overscroll-behavior: contain;
  color: #eef6ff; background: radial-gradient(ellipse at top, #1f3b58, #071a31 75%);
  box-shadow: 0 20px 90px #01112660;
}
dialog::backdrop { background: #031023c9; backdrop-filter: blur(6px); }
.hunt { padding: 19px 23px 22px; }
.heading, .instructions, .actions, button { display: flex; align-items: center; gap: 10px; }
.heading { justify-content: space-between; }
h2 { font: 600 24px/1.4 var(--station-serif); }
p { font-size: 13px; line-height: 1.6; color: #bfd3e9; margin-top: 3px; }
button {
  cursor: pointer; background: none; font: inherit; color: inherit; border: 0;
  justify-content: center; border-radius: 50%;
}
button:focus-visible { outline-color: #fff2ba; }
.close { flex: 0 0 44px; height: 44px; background: #ffffff0e; }
.close:hover { background: #ffffff23; }
.board {
  width: min(100%, max(266px, 95dvh - 284px)); margin: 13px auto; position: relative;
  aspect-ratio: 1; container-type: inline-size;
}
canvas { display: block; width: 100%; height: 100%; }
.star {
  width: clamp(26px, 9cqw, 44px); aspect-ratio: 1; position: absolute;
  transform: translate(-50%, -50%); -webkit-tap-highlight-color: transparent;
}
.star::before, .star::after {
  content: ''; position: absolute; width: 56%; height: 56%; border-radius: 50%; border: 1px solid #cceaff99;
  background: #acdbff17;
}
.star::after {
  width: 8px; height: 8px; background: #eff7fc; border: 0; box-shadow: 0 0 10px #ade6ffbb;
}
.star.found::after { display: none; }
.star.found::before { background: #ffd995; border-color: #fff4d3; box-shadow: 0 0 18px #e9ae57a6; }
.star span { position: relative; color: #382813; font-weight: 700; font-size: 12px; }
.star:disabled { cursor: default; }
.star.hinted::before { border: 2px solid #ffe4a5; box-shadow: 0 0 0 5px #f1ad373b, 0 0 25px 8px #ffac34ab; }
.star.wrong::before { background: #f06a5c40; border-color: #ff9981; }
@media (hover: hover) {
  .star:enabled:hover::before { background: #ffffff40; border-color: #fff; }
}
.instructions {
  border-radius: 14px; padding: 8px 14px; background: #ffffff09;
  border: 1px solid #b6cfe527; min-height: 96px;
}
.guide { flex: none; width: 78px; height: 78px; color: #adc8ec; }
.stamp { flex: 0 0 54px; height: 54px; display: grid; place-items: center; color: #ffdc97; border-radius: 50%; border: 3px double; transform: rotate(-10deg); }
strong { color: #ffe1a7; font-size: 17px; }
.actions { margin-top: 14px; }
.actions button {
  flex: 1; font-size: 15px; font-weight: 500; border: 1px solid #b6cfe545;
  min-height: 45px; border-radius: 13px;
}
.actions button:hover { background: #ffffff18; }
.actions button.fill, .actions button[aria-pressed=true] { background: #ffe2a1; color: #112239; }
@media(prefers-reduced-motion: no-preference) {
  .star.hinted::before { animation: call 1.3s ease-in-out infinite; }
  .star.found::before, .stamp { animation: pop .4s var(--desk-ease); }
  @keyframes call { 50% { transform: scale(1.24); } }
  @keyframes pop { 0% { scale: .5; } 45% { scale: 1.25; } }
}
@media(max-width: 470px) {
  .hunt { padding: 13px; }
  h2 { font-size: 21px; }
  p { font-size: 12px; }
  .instructions { min-height: 84px; padding: 8px; gap: 7px; }
  .actions button { font-size: 14px; }
  .guide { width: 58px; height: 58px; }
  .stamp { flex-basis: 42px; height: 42px; }
  strong { font-size: 15px; }
  .board { margin: 8px auto; }
}
</style>
