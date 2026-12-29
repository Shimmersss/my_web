<template>
  <section class="time-panel" aria-label="设置星图时空">
    <div class="place-row">
      <label class="site">
        <n-icon size="20" aria-hidden="true"><LocationOutline /></n-icon>
        <select :value="port.name" aria-label="观测地点" @change="changeSite">
          <option v-for="p in ports" :key="p.name">{{ p.name }}</option>
          <option v-if="port.name === '自定坐标'">自定坐标</option>
        </select>
      </label>
      <button type="button" class="coordinate" aria-label="自定经纬度" title="自定经纬度" @click="editSite">
        {{ coords }}<n-icon aria-hidden="true" size="14"><CreateOutline /></n-icon>
      </button>
    </div>
    <div class="pickers">
      <input type="date" aria-label="观测日期" :min="firstDay" :max="lastDay" :value="clock.day"
        @focus="emit('stop')" @change="editClock('day', $event)" @blur="editClock('day', $event)">
      <input type="time" aria-label="观测时间（北京时间）" :value="clock.time"
        @focus="emit('stop')" @change="editClock('time', $event)" @blur="editClock('time', $event)">
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="timeline">
      <button type="button" aria-label="退后一小时" :disabled="ms === firstMinute" @click="emit('move', ms - 3600000)">
        <n-icon aria-hidden="true" size="17"><ChevronBack /></n-icon>
      </button>
      <label class="rail">
        <input class="slider" type="range" aria-label="拨动时间" :aria-valuetext="clock.time" min="0" max="1439"
          :value="clock.minutes" @input="emit('move', at(clock.day, Number($event.target.value)))">
        <span aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24 时</span></span>
      </label>
      <button type="button" aria-label="前进一小时" :disabled="ms === lastMinute" @click="emit('move', ms + 3600000)">
        <n-icon aria-hidden="true" size="17"><ChevronForward /></n-icon>
      </button>
    </div>
    <div class="play-row">
      <button type="button" class="motion" :aria-pressed="playing" @click="emit('toggle')">
        <n-icon aria-hidden="true" size="15"><Pause v-if="playing" /><Play v-else /></n-icon>{{ playing ? '暂停' : '播放星移' }}
      </button>
      <button type="button" @click="emit('move', Date.now())">此刻</button>
      <button type="button" @click="emit('move', at(clock.day, 1260))">夜间 21 时</button>
    </div>
    <p>统一采用北京时间（UTC+8）</p>
    <dialog ref="modal" aria-labelledby="coordinate-title">
      <form @submit.prevent="submitSite">
        <h2 id="coordinate-title">自定经纬度</h2>
        <p>只在本页计算。东经、北纬为正，西经、南纬为负。</p>
        <label>纬度（−90 至 90）<input v-model.number="lat" type="number" min="-90" max="90" step="any" required autofocus></label>
        <label>经度（−180 至 180）<input v-model.number="lon" type="number" min="-180" max="180" step="any" required></label>
        <div class="dialog-actions">
          <button type="button" class="station-action" @click="modal.close()">取消</button>
          <button type="submit" class="station-action primary">查看星空</button>
        </div>
      </form>
    </dialog>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronBack, ChevronForward, Play, Pause, CreateOutline, LocationOutline } from '@vicons/ionicons5'
import { at, fields, firstDay, firstMinute, lastDay, lastMinute, parseMoment, ports } from './sky'

const props = defineProps({ port: Object, ms: Number, playing: Boolean })
const emit = defineEmits(['site', 'move', 'toggle', 'stop'])
const modal = ref()
const lat = ref(0)
const lon = ref(0)
const error = ref('')
const clock = computed(() => fields(props.ms))
const coords = computed(() => {
  const { lat, lon } = props.port
  return Math.abs(lat).toFixed(2) + (lat < 0 ? '°S' : '°N') + '  ' +
    Math.abs(lon).toFixed(2) + (lon < 0 ? '°W' : '°E')
})

function changeSite(event) {
  const site = ports.find(p => p.name === event.target.value)
  if (site) emit('site', site)
}

function editClock(key, event) {
  if (event.target.value === clock.value[key]) return
  const updated = { ...clock.value, [key]: event.target.value }
  const next = parseMoment(updated.day, updated.time)
  if (next == null) {
    // Chrome can emit changes while the user is still typing a year.
    if (event.type === 'change' && event.target === document.activeElement) return
    event.target.value = clock.value[key]
    error.value = '请使用 2000 到 2100 年间的有效日期和时间。'
    return
  }
  error.value = ''
  emit('move', next)
}

function editSite() {
  emit('stop')
  lat.value = props.port.lat
  lon.value = props.port.lon
  modal.value.showModal()
}

function submitSite() {
  if (!Number.isFinite(lat.value) || !Number.isFinite(lon.value) || Math.abs(lat.value) > 90 || Math.abs(lon.value) > 180) return
  emit('site', { name: '自定坐标', lat: lat.value, lon: lon.value })
  modal.value.close()
}
</script>
<style scoped>
.time-panel { display: flex; flex-direction: column; gap: 11px; font-variant-numeric: tabular-nums; }
.place-row, .site, .timeline, .rail > span, .play-row, button, .dialog-actions { display: flex; align-items: center; }
.place-row, .rail > span { justify-content: space-between; }
.site { color: var(--station-teal); gap: 3px; flex: 1; min-width: 0; }
.site select {
  padding: 5px 0; border: 0; font: inherit; font-size: 17px; font-weight: 600; min-height: 40px;
  color: var(--desk-text); background: var(--desk-surface); cursor: pointer; max-width: calc(100% - 24px);
}
button:not(.station-action) {
  justify-content: center; gap: 5px; font: inherit; font-size: 14px; border: 0; cursor: pointer;
  color: var(--desk-text); background: none; min-height: 40px; border-radius: 10px;
}
button.coordinate { white-space: pre-wrap; color: var(--desk-muted); font-size: 12px; }
button:not(.station-action):hover { color: var(--desk-accent); }
.pickers { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 8px; }
input:not(.slider) {
  min-width: 0; width: 100%; min-height: 44px; padding: 7px 8px;
  border-radius: 10px; border: 1px solid var(--desk-border); font-size: 16px;
  color: var(--desk-text); background: var(--desk-bg);
}
input::-webkit-date-and-time-value { text-align: center; }
.timeline { gap: 11px; }
.timeline button { flex: 0 0 37px; border: 1px solid var(--desk-border); }
button:disabled { opacity: .5; cursor: default; }
.rail { flex: 1; min-width: 0; }
.rail > span { color: var(--desk-muted); font-size: 11px; line-height: 1.15; }
.slider {
  display: block; width: 100%; height: 35px; cursor: pointer; appearance: none;
  accent-color: var(--station-teal); background: transparent;
}
.slider::-webkit-slider-runnable-track { background: var(--desk-border); height: 5px; border-radius: 6px; }
.slider::-moz-range-track { background: var(--desk-border); height: 5px; border-radius: 6px; }
.slider::-webkit-slider-thumb {
  appearance: none; border: 3px solid var(--desk-surface); border-radius: 50%;
  background: var(--station-teal); width: 19px; height: 19px; margin-top: -7px;
  box-shadow: 0 0 0 1px var(--station-teal);
}
.slider::-moz-range-thumb {
  background: var(--station-teal); width: 15px; height: 15px;
  border-radius: 50%; border: 2px solid var(--desk-surface);
}
.play-row { gap: 7px; }
.play-row button { flex: 1; padding: 0 7px; white-space: nowrap; background: var(--desk-soft); }
.play-row button:nth-child(2) { flex: .55; }
.play-row .motion { background: var(--station-teal-soft); color: var(--station-teal); font-weight: 600; }
p { font-size: 12px; color: var(--desk-muted); margin-top: -2px; }
p[role=alert] { font-size: 14px; color: var(--desk-accent); }
dialog {
  padding: 23px; margin: auto; border-radius: 20px; color: var(--desk-text); width: min(380px, 94vw);
  background: var(--desk-surface); border: 1px solid var(--desk-border);
}
dialog::backdrop { background: #031120a8; }
dialog h2 { font-size: 20px; }
dialog p { font-size: 14px; margin: 8px 0 14px; }
dialog label { display: block; font-size: 14px; margin-bottom: 15px; }
dialog input { margin-top: 5px; }
.dialog-actions { justify-content: flex-end; gap: 10px; }
@media(max-width: 380px) {
  .play-row button { padding-inline: 6px; font-size: 13px; }
  .site select { font-size: 16px; }
  button.coordinate { font-size: 11px; }
  .pickers { gap: 5px; }
  .pickers input { padding: 7px 3px; }
}
</style>
