<template>
  <div class="station-width journey">
    <header>
      <div>
        <h1 class="station-title">专注列车</h1>
        <p>选好时长就出发。换页或刷新，计时继续。</p>
      </div>
      <div class="tally" aria-label="今日已完成的专注">
        <span>今日专注</span>
        <strong>{{ focus.today.minutes }} <small>分钟</small></strong>
        <span>{{ focus.today.count }} 趟</span>
      </div>
    </header>
    <TrainWindow v-if="immersive" :scene="sky" :audio="audio" :action="action" :status="status" @close="exitWindow" />
    <StationLandscape v-else ref="station" class="scene" @immerse="openWindow()">
      <div class="clock">
        <p role="status" class="route-label"><ToolSymbol name="Focus" :size="21" />{{ status }}</p>
        <div class="time" role="timer" :aria-label="modeLabel + '剩余 ' + focus.label">{{ focus.label }}</div>
        <div class="clock-actions">
          <button type="button" class="station-action primary" @click="focus.toggle">
            <n-icon size="18"><Pause v-if="running" /><Play v-else /></n-icon>{{ action }}
          </button>
          <button v-if="arrived" type="button" class="station-action" @click="nextRide">{{ rest ? '回到专注' : '休息 5 分钟' }}</button>
          <button type="button" class="station-action" :disabled="!focus.active && !arrived" @click="reset">{{ arrived ? '结束计时' : '重置' }}</button>
        </div>
      </div>
    </StationLandscape>

    <div class="ticket">
      <div class="journey-path" :style="{ '--progress': progress + '%' }">
        <div class="track" role="progressbar" aria-label="计时进度" :aria-valuenow="Math.floor(progress)" aria-valuemin="0" aria-valuemax="100">
          <span class="train"><ToolSymbol name="Focus" :size="20" /></span>
        </div>
        <div class="track-titles"><span>出发</span><strong>{{ Math.floor(progress) }}%</strong><span>到站</span></div>
      </div>
      <section aria-label="计时设置" class="duration">
        <div role="group" class="segments" aria-label="计时类型">
          <button v-for="item in modes" :key="item.key" :aria-pressed="clock.mode === item.key"
            @click="choose(item.minutes, item.key)">{{ item.label }}</button>
        </div>
        <div class="intervals" role="group" aria-label="预设时长">
          <button v-for="mins in (rest ? [5, 10, 15] : [25, 45, 60])" :key="mins"
            :aria-pressed="duration === mins" @click="choose(mins)">{{ mins }} 分钟</button>
        </div>
        <form @submit.prevent="choose(custom)">
          <label>自定 <input v-model.number="custom" type="number" min="1" max="120" step="1" required inputmode="numeric" aria-label="自定时长，1 至 120 分钟"> 分钟</label>
          <button class="station-action" type="submit">设置</button>
        </form>
      </section>
      <Ambience v-if="!immersive" :audio="audio" />
    </div>
    <p class="privacy">{{ focus.persistent ? '计时和今日统计只保存在此浏览器。完成一整趟专注后计入统计，休息时间单独计时。' : '当前浏览器无法保存计时，刷新页面后将丢失进度。' }}</p>
    <WindowGallery v-if="!immersive" ref="gallery" @visit="openWindow" />
  </div>
</template>
<script setup>
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NIcon, useDialog } from 'naive-ui'
import { Pause, Play } from '@vicons/ionicons5'
import { storeToRefs } from 'pinia'
import Ambience from './Ambience.vue'
import WindowGallery from './WindowGallery.vue'
import { useAmbience } from './ambience'
import { useFocus } from '@/stores/focus'
import StationLandscape from '@/components/common/StationLandscape.vue'
import ToolSymbol from '@/components/common/ToolSymbol.vue'

const TrainWindow = defineAsyncComponent(() => import('./TrainWindow.vue'))
const route = useRoute()
const router = useRouter()
const station = ref(null)
const gallery = ref(null)
// Direct links follow browser history. In-page buttons open a local dialog.
// A delayed route guard from closing a link must not dismiss a new local visit.
const chosen = ref(null)
const linked = ref(route.query.window === '1')
const immersive = computed(() => linked.value || chosen.value !== null)
const sky = computed(() => chosen.value ?? (typeof route.query.sky === 'string' ? route.query.sky : ''))
let returnPosition = 0
watch(() => route.query.window, value => { linked.value = value === '1' })

function openWindow(scene = '') {
  returnPosition = window.scrollY
  chosen.value = scene
}

async function exitWindow() {
  const scene = chosen.value
  chosen.value = null
  if (linked.value) {
    linked.value = false
    router.replace('/focus')
  }
  await nextTick()
  if (scene) {
    // WebKit finishes relayout one frame after the modal and its scroll lock
    // disappear. Returning during that frame lets scroll anchoring move the row.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (!gallery.value || immersive.value) return
    window.scrollTo({ top: returnPosition, behavior: 'instant' })
    gallery.value.restore(scene)
  } else {
    station.value?.focusEntry()
  }
}
const dialog = useDialog()
const focus = useFocus()
const audio = useAmbience()
focus.tick()
const { clock } = storeToRefs(focus)
const modes = [{ key: 'focus', label: '专注', minutes: 25 }, { key: 'break', label: '休息', minutes: 5 }]
const rest = computed(() => clock.value.mode === 'break')
const modeLabel = computed(() => rest.value ? '休息' : '专注')
const duration = computed(() => clock.value.duration / 60000)
const custom = ref(duration.value)
const running = computed(() => clock.value.phase === 'running')
const arrived = computed(() => clock.value.phase === 'arrived')
const progress = computed(() => 100 * (1 - focus.remaining / clock.value.duration))
const action = computed(() => ({ idle: '开始' + modeLabel.value, running: '暂停', paused: '继续', arrived: '再来一趟' })[clock.value.phase])
const status = computed(() => ({
  idle: '准备出发 · ' + modeLabel.value,
  running: modeLabel.value + '中',
  paused: '临时停靠 · 已暂停',
  arrived: rest.value ? '休息结束，准备出发' : '已到站，辛苦了！'
})[clock.value.phase])

function confirmChange(apply) {
  if (!focus.active) { apply(); return }
  dialog.warning({
    title: '结束本次计时？', content: '当前进度将清零，本次不计入今日专注。',
    positiveText: '结束并重置', negativeText: '保留计时', onPositiveClick: apply
  })
}

function choose(minutes, mode = clock.value.mode) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return
  if (mode === clock.value.mode && minutes === duration.value) return
  confirmChange(() => { focus.select(minutes, mode); custom.value = minutes })
}
function reset() {
  confirmChange(() => focus.select(duration.value, clock.value.mode))
}
function nextRide() {
  const minutes = rest.value ? 25 : 5
  focus.select(minutes, rest.value ? 'focus' : 'break')
  custom.value = minutes
  focus.toggle()
}
</script>
<style scoped lang="scss">
.journey { padding: 30px 0 65px; min-height: calc(100vh - 164px); }
header, .tally, .clock-actions, .duration, .intervals, form, .segments, label, .route-label, .track-titles { display: flex; align-items: center; gap: 12px; }
header { justify-content: space-between; flex-wrap: wrap; padding-bottom: 28px; }
header p { margin-top: 8px; color: var(--desk-muted); }
.tally { color: var(--desk-muted); font-size: 14px; }
.tally strong { color: var(--station-teal); font-size: 24px; }
.tally small { font-size: 15px; }
.scene { display: grid; align-items: center; min-height: clamp(320px, 29vw, 420px); }
.clock-actions { flex-wrap: wrap; }
.clock { padding: 42px 5.5%; }
.route-label { color: var(--desk-accent); font-size: 17px; font-weight: 600; }
.time { font: 560 clamp(70px, 7.5vw, 107px)/1.22 system-ui, sans-serif; font-variant-numeric: tabular-nums; margin: 10px 0 27px; letter-spacing: -.033em; }
.clock-actions .primary { min-width: 136px; }
.ticket { margin-top: 20px; padding: 35px 36px 28px; background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 20px; }
.journey-path { padding-inline: 5px; margin-bottom: 20px; }
.track { height: 4px; border-radius: 10px; position: relative; margin: 6px 15px 0;
  background: linear-gradient(to right, var(--station-teal) var(--progress), var(--desk-border) var(--progress));
  &::before, &::after { position: absolute; top: -4px; content: ''; border: 2px solid var(--station-teal); background: var(--desk-surface); width: 8px; height: 8px; border-radius: 50%; }
  &::before { left: -6px; }
  &::after { right: -6px; }
}
.train { color: var(--station-on-accent); background: var(--desk-accent); position: absolute; left: var(--progress); top: 50%; transform: translate(-50%,-50%); display: grid; width: 35px; height: 35px; place-items: center; z-index: 1; border-radius: 50%; }
.track-titles { justify-content: space-between; font-size: 13px; margin-top: 18px; color: var(--desk-muted); }
.duration { flex-wrap: wrap; gap: 18px 28px; border-top: 1px dashed var(--desk-border); padding-top: 23px; }
.segments { background: var(--desk-soft); padding: 4px; border-radius: 12px; gap: 3px; }
.segments button, .intervals button {
  appearance: none; border-radius: 9px; border: 1px solid transparent; cursor: pointer;
  color: var(--desk-muted); background: none; padding: 9px 16px; min-height: 42px; font-weight: 500;
  &:hover { color: var(--desk-accent); }
}
.segments button[aria-pressed=true] { color: var(--desk-text); background: var(--desk-surface); box-shadow: var(--desk-shadow); }
.intervals button { border-color: var(--desk-border); }
.intervals button[aria-pressed=true] { background: var(--desk-tint); color: var(--desk-accent); border-color: var(--desk-accent); }
form { margin-left: auto; color: var(--desk-muted); }
input { width: 76px; padding: 8px 10px; border-radius: 8px; background: var(--desk-bg); color: var(--desk-text); border: 1px solid var(--desk-border); }
.privacy { margin-top: 18px; font-size: 13px; color: var(--desk-muted); }
@media(max-width: 1000px) { form { margin: 0; } }
@media(max-width: 710px) {
  .journey { padding: 12px 0 40px; }
  header { padding-bottom: 14px; gap: 5px; }
  header p { font-size: 14px; }
  .tally strong { font-size: 19px; }
  .clock { padding: 22px 15px 0; text-align: center; }
  .time { font-size: clamp(58px, 15vw, 76px); margin: 6px 0 15px; }
  .route-label, .clock-actions { justify-content: center; }
  .clock-actions .primary { min-width: 110px; }
  .clock-actions .station-action { padding: 9px 10px; font-size: 14px; }
  .ticket { padding: 27px 15px 18px; }
  .duration { justify-content: center; gap: 14px; padding-top: 16px; }
  .segments, .intervals { width: 100%; }
  .segments button, .intervals button { flex: 1; font-size: 14px; padding: 7px 5px; }
  .journey-path { margin-bottom: 14px; }
  form { width: 100%; justify-content: space-between; gap: 6px; font-size: 14px; }
  label { gap: 6px; }
}
</style>
