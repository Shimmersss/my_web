<template>
  <div ref="station" class="station-landscape" :class="{ night: theme.isDark }">
    <img :key="theme.isDark" :sizes="home ? coastSizes : undefined"
      :srcset="home ? coast(theme.isDark).srcset : undefined" :src="coast(theme.isDark).src" :class="{ pending: !ready }"
      @load="ready = true" width="2172" height="724" fetchpriority="high" alt="" />
    <canvas ref="canvas" aria-hidden="true"></canvas>
    <div class="sky" aria-hidden="true"></div>
    <slot />
    <StationSkySwitch v-if="home" :night="theme.isDark" :still="paused" :fallback="!ready" />
    <StationCat v-if="home && ready" :night="theme.isDark" :still="paused" />
    <div class="scene-controls">
      <router-link v-if="home && desk.byKey.has('Focus')" v-slot="{ href, navigate }" custom to="/focus?window=1">
        <a :href="href" title="从车窗看风景" @click="seeWindow($event, navigate)">
          <n-icon size="17"><TelescopeOutline /></n-icon>看风景
        </a>
      </router-link>
      <button v-if="!home" ref="open" type="button" @click="boardTrain(station, () => emit('immerse'))">
        <n-icon size="17"><ExpandOutline /></n-icon>沉浸模式
      </button>
      <button type="button" class="motion" :aria-label="paused ? '播放风景动画' : '暂停风景动画'" @click="paused = !paused">
        <n-icon size="17"><Play v-if="paused" /><Pause v-else /></n-icon>
      </button>
    </div>
  </div>
</template>
<script setup>
import { ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { Play, Pause, ExpandOutline, TelescopeOutline } from '@vicons/ionicons5'
import { boardTrain } from '@/utils/boardTrain'
import { useScene } from '@/composables/useScene'
import StationCat from './StationCat.vue'
import StationSkySwitch from './StationSkySwitch.vue'
import { drawCoast } from '@/utils/coast'
import { useWorkbench } from '@/stores/workbench'
import { coast, coastSizes } from '@/utils/stationArtwork'
import { useThemeStore } from '@/stores/theme'
defineProps({ home: Boolean })
const emit = defineEmits(['immerse'])
const station = ref(null)
const open = ref(null)
defineExpose({ focusEntry: () => open.value?.focus({ preventScroll: true }) })

function seeWindow(event, navigate) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  boardTrain(station.value, () => navigate())
}
const desk = useWorkbench()
const theme = useThemeStore()
const canvas = ref(null)
const paused = ref(false)
const ready = ref(false)
watch(() => theme.isDark, () => { ready.value = false })
const redraw = useScene(canvas, (ctx, w, h, t) => drawCoast(ctx, w, h, t, theme.isDark, !ready.value), paused)
watch([ready, () => theme.isDark], redraw, { flush: 'post' })
</script>
<style scoped>
.station-landscape {
  position: relative; isolation: isolate; border-radius: 24px; overflow: clip;
  --sky: #ffedcf; background: var(--sky);
  color: #292f32;
}
.station-landscape.night { --sky: #071d35; color: #fff4e2; }
.station-landscape > img, canvas, .sky { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.station-landscape > img.pending { visibility: hidden; }
.station-landscape > img { object-fit: cover; object-position: right 52%; }
.sky { background: linear-gradient(90deg, color-mix(in srgb, var(--sky) 38%, transparent) 10%, transparent 49%); }
@media (max-width: 1020px) {
  .sky { background: linear-gradient(90deg, var(--sky) 2%, color-mix(in srgb, var(--sky) 90%, transparent) 28%, transparent 59%); }
}
@media (max-width: 710px) {
  .station-landscape { border-radius: 19px; --land-height: clamp(187px, 61vw, 330px); padding-bottom: clamp(169px, 54vw, 296px); }
  .station-landscape > img, canvas, .cat-plane, .sky-dial { top: auto; height: var(--land-height); object-position: right center; }
  .sky { background: linear-gradient(to top, transparent calc(var(--land-height) * .79), var(--sky) var(--land-height)); }
}
@media (max-width: 710px) and (max-height: 740px) {
  .station-landscape { --land-height: clamp(145px, 43vw, 210px); padding-bottom: calc(var(--land-height) * .88); }
}
.scene-controls {
  position: absolute; right: 18px; top: 18px; display: flex; align-items: center;
  gap: 3px; padding: 3px; background: #11242db3; border: 1px solid #ffffff40; border-radius: 24px; backdrop-filter: blur(10px);
}
.scene-controls :is(a, button) {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; font: inherit;
  font-size: 13px; color: white; text-decoration: none; background: transparent;
  cursor: pointer; border: 0; border-radius: 22px; min-height: 34px; padding: 0 11px;
}
.scene-controls .motion { width: 34px; padding: 0; }
.scene-controls :is(a, button):hover { background: #ffffff28; }
.scene-controls :focus-visible { outline-color: white; outline-offset: 0; }
@media(max-width: 710px) {
  .scene-controls { top: auto; bottom: 10px; right: auto; left: 10px; padding: 1px; }
}
@media(prefers-reduced-motion: reduce) { .scene-controls .motion { display: none; } .scene-controls:not(:has(a,button:not(.motion))) { display: none; } }
</style>
