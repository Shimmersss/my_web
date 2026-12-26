<template>
  <dialog ref="windowView" class="window-view" aria-label="车窗漫游" @cancel.prevent="exit" @keydown.space.self.prevent="focus.toggle">
    <div class="view" :class="{ clear, rain }">
      <img ref="sky" :src="firstSky" @load="ready = true" @error="skyError = true" alt="" fetchpriority="high" draggable="false" />
      <img v-if="requested" ref="other" class="other" :class="{ visible: night !== initialNight }"
        :src="secondSky" alt="" draggable="false" />
      <canvas ref="canvas" aria-hidden="true" />
      <button type="button" class="glass" :aria-label="clear ? '显示计时与控制' : '只看风景'"
        @pointerdown="trail.begin($event, tracing)" @pointermove="trail.move" @pointerup="trail.end"
        @pointercancel="trail.end" @lostpointercapture="trail.end" @click="trail.tapped($event) && toggleClear()"></button>
      <div v-if="!clear" class="controls">
        <div class="bar">
          <span><n-icon size="21"><TrainOutline /></n-icon> 车窗漫游</span>
          <div>
            <button aria-label="拍明信片" title="把这一刻做成明信片" :disabled="!ready || switching" @click="snapshot">
              <n-icon size="21"><CameraOutline /></n-icon><b>拍明信片</b>
            </button>
            <button :aria-label="night ? '切换到黄昏' : '切换到星夜'" :title="night ? '切换到黄昏' : '切换到星夜'" :disabled="switching" @click="changeSky">
              <n-icon size="20"><SunnyOutline v-if="night" /><MoonOutline v-else /></n-icon>
            </button>
            <button :aria-label="aurora ? '关闭极光' : '开启极光'" :aria-pressed="aurora"
              :title="aurora ? '关闭极光' : '去星夜看极光'" :disabled="switching" @click="toggleAurora">
              <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6v11c5-9 10 1 18-12v10c-5 7-13 0-18 6v-4M8 3v7m5-4v4m4-7v4"/>
              </svg>
              <b>极光</b>
            </button>
            <button :aria-label="rain ? '停雨' : '开启雨景'" :aria-pressed="rain" :title="rain ? '停雨' : '开启雨景'" :disabled="switching" @click="toggleRain">
              <n-icon size="21"><RainyOutline /></n-icon>
            </button>
            <button class="motion" :aria-label="paused ? '播放风景动画' : '暂停风景动画'" :title="paused ? '播放风景动画' : '暂停风景动画'" @click="paused = !paused">
              <n-icon size="18"><Play v-if="paused" /><Pause v-else /></n-icon>
            </button>
            <button aria-label="隐藏计时与控制" title="只看风景，轻点画面恢复" @click="toggleClear">
              <n-icon size="20"><EyeOffOutline /></n-icon>
            </button>
            <button autofocus aria-label="退出沉浸模式" title="退出沉浸模式 (Esc)" @click="exit"><n-icon size="23"><CloseOutline /></n-icon></button>
          </div>
        </div>
        <div class="readout">
          <p role="status">{{ status }}</p>
          <div class="digits" role="timer" :aria-label="'剩余 ' + focus.label">{{ focus.label }}</div>
          <button class="start" @click="focus.toggle">
            <n-icon size="17"><Pause v-if="focus.clock.phase === 'running'" /><Play v-else /></n-icon>{{ action }}
          </button>
        </div>
        <Ambience :audio="audio" floating />
        <p v-if="captureError" role="alert" class="hint">暂时拍不下来，请稍后再试</p>
        <p v-else-if="skyError" role="alert" class="hint">风景暂时无法载入，请再试一次</p>
        <p v-else :key="hint" class="hint">{{ hint }}</p>
      </div>
    </div>
    <StationPostcard v-if="photo" :capture="photo" @close="photo = null" />
  </dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { useRoute } from 'vue-router'
import { Play, Pause, CameraOutline, SunnyOutline, MoonOutline, RainyOutline, EyeOffOutline, TrainOutline, CloseOutline } from '@vicons/ionicons5'
import { useFocus } from '@/stores/focus'
import { useThemeStore } from '@/stores/theme'
import { windowMounted } from '@/utils/boardTrain'
import { useScene } from '@/composables/useScene'
import { trainRenderer } from './trainView'
import Ambience from './Ambience.vue'
import StationPostcard from './StationPostcard.vue'
import { windowFrame } from './postcard'
import { createWindowTrail } from './windowTrail'
import sunset from '@/assets/images/station/sunset.webp'
import midnight from '@/assets/images/station/midnight.webp'

defineProps({ status: String, action: String, audio: { type: Object, required: true } })
const emit = defineEmits(['close'])
const windowView = ref(null)
const canvas = ref(null)
const sky = ref(null)
const ready = ref(false)
const photo = shallowRef(null)
const captureError = ref(false)
const focus = useFocus()
const preset = useRoute().query.sky
const aurora = ref(preset === 'aurora')
const initialNight = preset === 'night' || aurora.value || (preset !== 'sunset' && useThemeStore().isDark)
const firstSky = initialNight ? midnight : sunset
const secondSky = initialNight ? sunset : midnight
const requested = ref(false)
const switching = ref(false)
const skyError = ref(false)
const other = ref(null)
const night = ref(initialNight)
const rain = ref(preset === 'rain')
const paused = ref(false)
const clear = ref(false)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const reduced = ref(motion.matches)
const tracing = computed(() => !reduced.value && !paused.value)
const trail = createWindowTrail()
const hint = computed(() => {
  if (!tracing.value) return '轻点风景隐藏计时，再次轻点恢复'
  const action = rain.value ? '擦开窗上的雾气' : night.value ? '划出星光' : '唤起萤火'
  return '拖动' + action + '，轻点隐藏计时'
})
const still = computed(() => paused.value || !!photo.value)
const draw = trainRenderer()
const redraw = useScene(canvas, (ctx, w, h, t) => draw(ctx, w, h, t, night.value, rain.value,
  trail, aurora.value, paused.value || reduced.value), still, 60)
watch([night, rain, aurora, reduced], () => { trail.reset(); redraw() }, { flush: 'post' })
watch(() => focus.clock.phase, phase => { if (phase === 'arrived') clear.value = false })
function onMotion() { reduced.value = motion.matches }
onMounted(() => {
  motion.addEventListener('change', onMotion)
  windowView.value.showModal()
  windowMounted(sky.value)
})
onBeforeUnmount(() => motion.removeEventListener('change', onMotion))

function toggleRain() {
  aurora.value = false
  rain.value = !rain.value
}

async function toggleAurora() {
  if (switching.value) return
  if (!night.value) await changeSky()
  if (!night.value || !windowView.value?.open) return
  rain.value = false
  aurora.value = !aurora.value
}

async function changeSky() {
  if (switching.value) return
  switching.value = true
  skyError.value = false
  try {
    // Keep the first painting underneath and start fading only after the next
    // one is decoded. Entering the view never downloads both skies.
    if (!requested.value) {
      requested.value = true
      await nextTick()
      await other.value.decode()
    }
    if (windowView.value?.open) {
      aurora.value = false
      night.value = !night.value
    }
  } catch {
    requested.value = false
    skyError.value = true
  } finally { switching.value = false }
}
function snapshot() {
  captureError.value = false
  try {
    photo.value = windowFrame(canvas.value, sky.value, other.value, night.value, rain.value, aurora.value)
  } catch {
    captureError.value = true
  }
}
function exit() {
  windowView.value.close()
  emit('close')
}
function toggleClear() {
  clear.value = !clear.value
  if (clear.value) windowView.value.querySelector('.glass').focus({ preventScroll: true })
}
</script>
<style scoped>
.window-view {
  width: 100vw; max-width: none; max-height: none; height: 100vh; height: 100dvh; overscroll-behavior: none;
  border: none; padding: 0; margin: 0; background: #112b3e; color: #fffdf2;
}
.window-view::backdrop { background: #0a182c; }
.view, .view img, canvas, .glass, .controls { position: absolute; inset: 0; width: 100%; height: 100%; }
.view img { object-fit: cover; object-position: 67% 59%; }
.rain img { filter: saturate(.65) brightness(.84); }
.view .other { opacity: 0; }
.view .other.visible { opacity: 1; }
.view { isolation: isolate; }
button { border: 0; color: inherit; cursor: pointer; background: none; font: inherit; }
.glass { touch-action: pinch-zoom; user-select: none; -webkit-tap-highlight-color: transparent; background: linear-gradient(178deg, #00112a38 0%, transparent 60%, #04102028), radial-gradient(ellipse at center, transparent 58%, #000a1b5b); }
.glass:focus-visible { outline: 2px solid #ffefa9; outline-offset: -5px; }
.clear .glass { background: none; }
.controls { pointer-events: none; display: flex; flex-direction: column; align-items: center; background: linear-gradient(180deg, #07163142 0%, transparent 48%, transparent 75%, #0c182d38); }
.controls button { pointer-events: auto; }
.bar, .bar span, .bar div, .bar button, .start { display: flex; align-items: center; gap: 8px; }
.bar { padding: max(24px, env(safe-area-inset-top)) clamp(15px, 4.5vw, 78px) 0; width: 100%; justify-content: space-between; }
.bar span { font-size: 17px; letter-spacing: .06em; text-shadow: 0 2px 12px #02172f; }
.bar button, .start {
  justify-content: center; min-height: 44px; min-width: 44px; border: 1px solid #ffffff4d;
  border-radius: 50px; background: #0d233555; backdrop-filter: blur(14px);
}
.bar b { font-size: 14px; font-weight: 500; padding-right: 7px; }
.bar button:has(b) { padding-left: 12px; }
.bar button:disabled { cursor: wait; opacity: .65; }
.controls button:hover { background: #0c192fa8; }
.controls button[aria-pressed=true] { color: #182f44; background: #f5faffea; }
.controls button:focus-visible { outline-color: white; }
.readout { text-align: center; position: absolute; top: max(170px, 31%); transform: translateY(-50%); text-shadow: 0 2px 20px #09183177; }
.readout p { font-weight: 500; font-size: clamp(15px, 1.4vw, 20px); letter-spacing: .12em; }
.digits { font: 350 clamp(68px, min(19vw, 14vh), 148px)/1.1 system-ui,sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -.032em; margin: 6px 0 26px; }
.start { margin: auto; padding: 10px 25px; font-weight: 500; letter-spacing: .03em; background: #0d233580; }
.hint { position: absolute; bottom: calc(62px + max(24px, env(safe-area-inset-bottom))); font-size: 13px; letter-spacing: .04em; text-shadow: 0 1px 5px #080f1b; }
@media(max-width: 690px) {
  .bar b { display: none; }
  .bar button:has(b) { padding-left: 0; }
}
@media(max-width: 520px) {
  .bar { gap: 4px; padding-inline: 12px; }
  .bar div { gap: 5px; }
  .bar span { font-size: 14px; gap: 5px; }
  .bar button { min-width: 40px; min-height: 40px; }
  .readout { top: 32%; }
  .digits { font-size: 18vw; }
}
@media(max-width: 480px) {
  .bar span { display: none; }
  .bar { justify-content: center; }
  .bar div { gap: clamp(3px, 1vw, 6px); }
  .bar { padding-inline: 9px; }
}
@media(max-width: 340px) {
  .bar div { gap: 3px; }
  .bar button { min-width: 38px; min-height: 40px; }
}
@media(max-height: 480px) {
  .bar { padding-top: 9px; }
  .readout { top: 49%; }
  .digits { font-size: 58px; margin: 0 0 10px; }
  .hint { display: none; }
}
@media(max-height: 350px) {
  .digits { font-size: 42px; }
  .readout { top: 48%; }
  .readout p { display: none; }
  .bar button, .start { min-height: 36px; min-width: 36px; }
}
@media(prefers-reduced-motion: no-preference) {
  .view img { transition: opacity .9s ease-in-out, filter .8s; }
  .window-view[open], .controls { animation: arrive .54s ease both; }
  html.boarding-train .window-view[open] { animation: none; }
  html.boarding-train .controls { animation: arrive .34s .32s ease-out both; }
  .hint:not([role=alert]) { animation: fade-hint 6s 4s both; }
}
@media(prefers-reduced-motion: reduce) { .bar .motion { display: none; } }
@keyframes arrive { from { opacity: 0; } }
@keyframes fade-hint { to { opacity: 0; } }
</style>
