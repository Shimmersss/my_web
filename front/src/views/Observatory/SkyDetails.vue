<template>
  <section aria-label="天体详情">
    <div class="detail-heading">
      <div>
        <select aria-label="选择天体" :value="selected.id" @change="choose">
          <optgroup label="太阳系">
            <option v-for="body in sky.bodies" :key="body.id" :value="body.id">{{ body.name }}</option>
          </optgroup>
          <optgroup label="亮星">
            <option v-if="selected.vector && !selected.named" :value="selected.id">{{ selected.name }}</option>
            <option v-for="star in named" :key="star.id" :value="star.id">{{ star.name }}</option>
          </optgroup>
        </select>
        <p>{{ selected.kind }} · {{ selected.altitude < 0 ? '地平线下' : '地平线上方' }}</p>
      </div>
      <div class="sky-reading">
        <strong>{{ direction(selected.azimuth) }}方 {{ selected.azimuth.toFixed(1) }}°</strong>
        <p>高度 {{ selected.altitude.toFixed(1) }}°</p>
      </div>
    </div>
    <div class="attributes">
      <span>视星等 {{ selected.magnitude.toFixed(2) }}</span>
      <span v-if="selected.lightYears">约 {{ lightYears }} 光年</span>
      <span v-else-if="selected.phase != null">亮面 {{ percent }}%</span>
      <span v-else-if="selected.vector">HIP {{ selected.id }}</span>
    </div>
    <div class="altitude">
      <div class="graph-header">
        <span>当日高度</span>
        <button type="button" @click="emit('change', peak)">看高点 · {{ peakClock }}</button>
      </div>
      <div class="curve">
        <svg viewBox="0 0 288 76" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 38 H288" stroke="var(--desk-subtle)" opacity=".75" stroke-dasharray="3 4" />
          <polyline :points="profile" fill="none" stroke="var(--station-teal)" stroke-width="2" />
          <path :d="'M' + x + ' 0V76'" stroke="var(--desk-accent)" opacity=".6" />
          <circle :cx="x" :cy="38 - selected.altitude * .36" r="4" fill="var(--desk-accent)" />
        </svg>
        <input type="range" min="0" max="1439" aria-label="沿高度曲线选择时间" :aria-valuetext="clock.time"
          :value="clock.minutes" @input="emit('change', Number($event.target.value))">
      </div>
      <div class="axes"><span>0 时</span><span>12 时</span><span>24 时</span></div>
    </div>
    <button class="lunar" type="button" aria-label="查看月亮" aria-describedby="moon-status" @click="emit('choose', 'Moon')">
      <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" fill="#31425c" stroke="#dba05b" />
        <path :d="moonShape" :transform="sky.moon.phase >= 180 ? 'translate(36,0) scale(-1,1)' : null" fill="#ffe0a1" />
      </svg>
      <span id="moon-status">{{ phaseName(sky.moon.phase) }} · 亮面 {{ percent }}%</span>
      <n-icon aria-hidden="true" size="16"><ChevronForward /></n-icon>
    </button>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronForward } from '@vicons/ionicons5'
import { at, direction, fields, phaseName } from './sky'

const props = defineProps({ sky: Object, selected: Object, path: Array, clock: Object, named: Array })
const emit = defineEmits(['choose', 'change'])
const percent = computed(() => Math.round(props.sky.moon.fraction * 100))
const moonShape = computed(() => {
  const width = 1 - 2 * props.sky.moon.fraction
  return 'M18 3a15 15 0 0 1 0 30A' + Math.abs(width * 15) + ' 15 0 0 ' + (width > 0 ? '0' : '1') + ' 18 3'
})
const lightYears = computed(() => Number(props.selected.lightYears.toPrecision(3)).toLocaleString('zh-CN'))
const profile = computed(() => props.path.map((angle, i) => (i * 3) + ',' + (38 - angle * .36).toFixed(1)).join(' '))
const peak = computed(() => Math.min(1439, props.path.indexOf(Math.max(...props.path)) * 15))
const peakClock = computed(() => fields(at(props.clock.day, peak.value)).time)
const x = computed(() => props.clock.minutes / 5)
function choose(event) {
  const value = event.target.value
  emit('choose', Number(value) || value)
}
</script>
<style scoped>
.detail-heading, .attributes, .lunar, .graph-header, .axes { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.detail-heading > div { min-width: 0; }
select {
  background: var(--desk-surface); color: var(--desk-text); font: 600 23px/1.5 var(--station-serif);
  border: 0; height: 40px; cursor: pointer; padding: 0 3px 0 0; max-width: 100%;
}
select option, select optgroup { font: 15px system-ui, sans-serif; }
p, .attributes, .graph-header, .axes { color: var(--desk-muted); font-size: 13px; }
.sky-reading { text-align: right; white-space: nowrap; }
.sky-reading strong { color: var(--station-teal); font-size: 16px; line-height: 40px; }
.attributes { margin-top: 8px; }
.altitude { margin-top: 10px; border-top: 1px dashed var(--desk-border); }
.graph-header button, .lunar {
  background: none; border: 0; cursor: pointer; font-size: 13px; min-height: 40px;
  color: var(--desk-accent); font-weight: 500;
}
.graph-header button:hover { text-decoration: underline; text-underline-offset: 3px; }
.curve { position: relative; }
.curve svg, .curve input { display: block; width: 100%; height: 68px; overflow: visible; }
.curve input {
  position: absolute; inset: 0; cursor: crosshair; opacity: 0;
}
.curve:focus-within { outline: 2px solid var(--desk-accent); border-radius: 4px; }
.axes { font-size: 11px; margin-top: -3px; }
.lunar {
  width: 100%; border-radius: 12px; background: var(--desk-soft);
  color: var(--desk-text); padding: 8px 12px; margin-top: 13px; font-size: 14px;
}
.lunar svg { flex: none; }
.lunar:hover { color: var(--desk-accent); }
.lunar i { margin-left: auto; }
@media(max-width: 380px) {
  select { font-size: 20px; }
  .lunar { padding: 7px 9px; font-size: 13px; }
}
</style>
