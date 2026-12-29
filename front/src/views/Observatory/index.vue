<template>
  <div class="station-width observatory">
    <header>
      <div>
        <h1 class="station-title">海边天文台</h1>
        <p>点一颗星看它的轨迹，拨动时间看星空流转。</p>
      </div>
      <div class="entrance">
        <a href="#star-book" class="collection" @click.prevent="showBook">
          <n-icon aria-hidden="true" size="19"><RibbonOutline /></n-icon>星印 {{ collected.length }} / {{ tours.length }}
        </a>
        <button type="button" class="station-action primary" @click="startTour(tours.find(t => !collected.includes(t.key)) || tours[0])">
          <n-icon aria-hidden="true" size="19"><SparklesOutline /></n-icon>连星挑战
        </button>
      </div>
    </header>
    <div ref="explorer" class="explorer">
      <SkyMap :sky="sky" :selected="selected" :playing="playing" :featured="featured" @choose="choose" />
      <div class="instrument">
        <TimeConsole :port="port" :ms="ms" :playing="playing" @site="setSite" @move="setTime" @toggle="toggle" @stop="stop" />
        <SkyDetails class="readout" :sky="sky" :selected="selected" :named="named" :clock="clock" :path="path"
          @choose="choose" @change="setTime(at(clock.day, $event))" />
      </div>
    </div>
    <p class="sky-hint">
      <n-icon aria-hidden="true" size="17"><CompassOutline /></n-icon>
      <span>{{ sky.status === '白昼' ? '白天也保留星点，方便推演位置。' : '' }}圆心是天顶，最外圈是地平线。{{ sky.status === '星夜' ? '星图未计入天气和光污染。' : '' }}</span>
    </p>

    <section id="star-book" ref="book" tabindex="-1" aria-labelledby="book-title">
      <div class="book-title">
        <h2 id="book-title">连星手册</h2>
        <p>{{ collected.length === tours.length ? '八枚星印已集齐，还可以再玩。' : '按小图依次点亮星星，收集八枚星印。' }}</p>
      </div>
      <div class="tours">
        <button v-for="t in tours" :key="t.key" type="button" class="tour" :class="{ collected: collected.includes(t.key) }"
          :aria-label="t.title + (collected.includes(t.key) ? '，已集印，再玩一次' : '，开始连星')" @click="startTour(t)">
          <PatternBadge :tour="t" />
          <div>
            <strong>{{ t.title }}</strong>
            <span>{{ t.city }} · {{ t.members.length }} 颗星</span>
          </div>
          <n-icon aria-hidden="true" v-if="collected.includes(t.key)" class="done" size="18"><CheckmarkCircle /></n-icon>
        </button>
      </div>
    </section>
    <p class="privacy" role="status">
      {{ storageOK ? '只在本浏览器保存星印，不记录观测地点。' : '浏览器无法保存新星印，本次游玩不受影响。' }}
    </p>

    <details>
      <summary>星图怎么读？</summary>
      <p>星盘按仰望天空的方向绘制，圆心高度 90°，两条内圈分别是 60° 和 30°。方位角从正北起算，向东递增。用键盘聚焦星盘后按左右方向键，可以逐个查看地平线上方的亮星和太阳系天体。</p>
      <p>默认显示今天 21 时。换地点后时间仍为 UTC+8，播放星移会带你走过一天。下方曲线每 15 分钟取样，虚线表示地平线。点曲线可跳转时刻，“看高点”跳至当日样本中最高的一刻。</p>
      <p>位置由 Astronomy Engine 计算，假设海拔为零，计入标准大气折射。恒星采用 J2000 星表，未修正自行。淡色光带标示银道附近，星群线仅用于辨识。月相为示意图，亮面比例按地心计算，图上大小、朝向与肉眼观感有差异。</p>
      <p>连星挑战在标注的城市与当年日期截取局部星空，不会更改正在浏览的星盘，除非选择“看完整星空”。返回星盘后，金色连线标出刚完成的星群，点星群名称可逐颗查看。</p>
      <p>
        星表取自 David Nash（Astronexus）的
        <a href="https://github.com/astronexus/HYG-Database/tree/c7f7f883fe678cc7680169a50ccd7dcc49b060ce/hyg/CURRENT" rel="noopener noreferrer" target="_blank">HYG 4.1</a>，
        保留有 HIP 编号且视星等不大于 5.5 的 {{ stars.length.toLocaleString() }} 颗恒星的部分字段。该数据子集沿用
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener noreferrer" target="_blank">CC BY-SA 4.0</a>。
        星群参考<a href="https://hk.space.museum/sc/web/spm/resources/observation-skills.html" rel="noopener noreferrer" target="_blank">香港太空馆观星指南</a>。
      </p>
    </details>
    <StarHunt v-if="tour" :tour="tour" :complete="collected.length === tours.length" :collected="collected.includes(tour.key)"
      @collect="collect" @next="nextTour" @close="tour = null" @visit="visit" />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { NIcon } from 'naive-ui'
import { CheckmarkCircle, CompassOutline, RibbonOutline, SparklesOutline } from '@vicons/ionicons5'
import { at, catalogue, clockMinute, dailyPath, fields, lastMinute, makeTour, observe, ports } from './sky'
import { patterns, stampKey } from './patterns'
import data from './hyg.json'
import SkyMap from './SkyMap.vue'
import TimeConsole from './TimeConsole.vue'
import SkyDetails from './SkyDetails.vue'
import StarHunt from './StarHunt.vue'
import PatternBadge from './PatternBadge.vue'

const stars = catalogue(data.stars)
const named = stars.filter(star => star.named)
const explorer = ref()
const book = ref()
const playing = ref(false)
const port = shallowRef(ports[0])
const ms = ref(clockMinute(at(fields(Date.now()).day, 21 * 60)))
const clock = computed(() => fields(ms.value))
const day = computed(() => clock.value.day)
const year = computed(() => day.value.slice(0, 4))
const sky = computed(() => observe(stars, port.value, ms.value))
const selectedId = ref(sky.value.points.find(p => p.named && p.altitude > 15)?.id || 'Moon')
const selected = computed(() => sky.value.byId.get(selectedId.value))
// Recalculate a full day only when the date, the site or the target changes.
const path = computed(() => dailyPath(stars.find(s => s.id === selectedId.value) || { id: selectedId.value }, port.value, day.value))
const tours = computed(() => patterns.map(pattern => makeTour(stars, pattern, year.value)))
const tour = shallowRef(null)
const featured = shallowRef(null)
const collected = ref([])
const storageOK = ref(true)
let timer
let visibility

function setSite(site) {
  stop()
  port.value = site
}
function choose(id) {
  stop()
  if (!sky.value.byId.has(id)) return
  if (!featured.value?.members.includes(id)) featured.value = null
  selectedId.value = id
}
function setTime(instant) {
  stop()
  ms.value = clockMinute(instant)
}
function stop() {
  clearInterval(timer)
  playing.value = false
}
function toggle() {
  if (playing.value) return stop()
  if (ms.value === lastMinute) ms.value = at(day.value, 0)
  const until = Math.min(ms.value + 86400000, lastMinute)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  playing.value = true
  timer = setInterval(() => {
    ms.value = Math.min(until, ms.value + (reduced ? 30 : 3) * 60000)
    if (ms.value === until) stop()
  }, reduced ? 950 : 120)
}
function pauseHidden() {
  if (document.hidden) stop()
}
function showBook() {
  stop()
  book.value.focus({ preventScroll: true })
  book.value.scrollIntoView({ block: 'start' })
}
function startTour(item) {
  stop()
  tour.value = item
}
function nextTour() {
  tour.value = tours.value[(tours.value.indexOf(tour.value) + 1) % tours.value.length]
}
async function visit() {
  const scene = tour.value
  tour.value = null
  setSite(scene.port)
  setTime(scene.ms)
  featured.value = patterns.find(p => p.key === scene.key)
  choose(scene.members[0])
  await nextTick()
  explorer.value?.scrollIntoView({ block: 'start' })
  explorer.value?.querySelector('.dial')?.focus({ preventScroll: true })
}

function readStamps() {
  try {
    collected.value = patterns.map(p => p.key).filter(key => localStorage.getItem(stampKey(key)) === '1')
  } catch { storageOK.value = false }
}
function syncStamps(e) {
  if (storageOK.value && (e.key == null || patterns.some(p => stampKey(p.key) === e.key))) readStamps()
}
function collect(key) {
  if (collected.value.includes(key)) return
  collected.value.push(key)
  // Separate flags keep two tabs completing different figures independent.
  try { localStorage.setItem(stampKey(key), '1') }
  catch { storageOK.value = false }
}

onMounted(() => {
  readStamps()
  document.addEventListener('visibilitychange', pauseHidden)
  window.addEventListener('storage', syncStamps)
  window.addEventListener('pagehide', stop)
  visibility = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop() })
  visibility.observe(explorer.value)
})
onBeforeUnmount(() => {
  stop()
  visibility?.disconnect()
  document.removeEventListener('visibilitychange', pauseHidden)
  window.removeEventListener('storage', syncStamps)
  window.removeEventListener('pagehide', stop)
})
</script>

<style scoped>
.observatory { padding: 24px 0 51px; }
header, .entrance, .collection, .book-title, .sky-hint { display: flex; align-items: center; gap: 12px; }
header { justify-content: space-between; flex-wrap: wrap; margin-bottom: 23px; }
header p { margin-top: 7px; color: var(--desk-muted); }
.entrance { gap: 20px; }
.collection {
  text-decoration: none; color: var(--station-teal); font-size: 15px; font-weight: 600;
  min-height: 44px; gap: 6px; font-variant-numeric: tabular-nums;
}
.collection:hover { text-decoration: underline; text-underline-offset: 4px; }
.explorer {
  display: grid; grid-template-columns: minmax(0, 1fr) clamp(320px, 28vw, 368px);
  gap: 20px; scroll-margin-top: 16px;
}
.instrument {
  display: flex; flex-direction: column; justify-content: space-between; min-width: 0; gap: 18px;
  background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 22px;
  padding: 17px clamp(15px, 1.7vw, 25px) 21px; box-shadow: var(--desk-shadow);
  font-variant-numeric: tabular-nums;
}
.readout { border-top: 1px solid var(--desk-border); padding-top: 14px; }
.sky-hint, .privacy, details { font-size: 13px; color: var(--desk-muted); }
.sky-hint { margin-top: 13px; gap: 6px; }
.sky-hint i { flex: none; }
#star-book { margin-top: 29px; scroll-margin-top: 18px; }
.book-title { flex-wrap: wrap; gap: 4px 15px; margin-bottom: 14px; }
h2 { font-size: 22px; }
.book-title p { color: var(--desk-muted); font-size: 14px; }
.tours { display: grid; gap: 12px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.tour {
  position: relative; display: flex; gap: 13px; align-items: center; text-align: left;
  padding: 12px 18px 12px 12px; cursor: pointer;
  color: var(--desk-text); background: var(--desk-surface); border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius); font: inherit; box-shadow: var(--desk-shadow);
}
.tour > svg {
  width: 69px; flex: none; border-radius: 50%; color: #fbdda5; border: 3px double #ab915b;
  background: radial-gradient(ellipse at top right, #345d79, #132742);
}
.tour:nth-child(2n) > svg { background: radial-gradient(ellipse at top right, #316e75, #123b49); }
.tour:nth-child(3n) > svg { background: radial-gradient(ellipse at top right, #6e5d84, #2f3158); }
.tour span { display: block; color: var(--desk-muted); font-size: 13px; margin-top: 5px; }
.tour strong { font-size: 16px; font-weight: 600; }
.tour.collected { border-color: color-mix(in srgb, var(--station-teal) 35%, var(--desk-border)); }
.done { position: absolute; right: 9px; top: 9px; color: var(--station-teal); }
.privacy { margin-top: 12px; }
details { border-top: 1px solid var(--desk-border); margin-top: 21px; padding-top: 16px; }
summary { font-size: 15px; font-weight: 600; color: var(--desk-text); cursor: pointer; padding: 6px 0; }
details p { margin-top: 10px; line-height: 1.85; max-width: 85ch; }
details a { color: var(--station-teal); text-underline-offset: 3px; }
@media(hover: hover) {
  .tour:hover { background: var(--desk-tint); border-color: var(--desk-accent); }
}
@media(prefers-reduced-motion: no-preference) {
  .tour { transition: transform .3s var(--desk-ease), background-color .25s; }
  .tour:hover { transform: translateY(-3px); }
}
@media(max-width: 960px) {
  .explorer { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .instrument { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 18px; }
  .readout { border: 0; border-left: 1px solid var(--desk-border); padding: 0 0 0 18px; }
  .tours { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media(max-width: 705px) {
  .observatory { padding: 10px 0 38px; }
  header { margin-bottom: 13px; gap: 5px; }
  header p, .book-title p { font-size: 14px; }
  .entrance { gap: 16px; width: 100%; justify-content: space-between; }
  .entrance button { padding: 7px 13px; min-height: 40px; font-size: 14px; }
  .instrument { grid-template-columns: minmax(0, 1fr); border-radius: 17px; gap: 14px; padding: 13px 16px 16px; }
  .readout { border-left: 0; border-top: 1px solid var(--desk-border); padding: 12px 0 0; }
  .sky-hint { align-items: flex-start; line-height: 1.6; }
  .sky-hint i { margin-top: 3px; }
  .tours { gap: 9px; }
  .tour { flex-direction: column; gap: 5px; text-align: center; padding: 13px 7px; }
  .tour strong { font-size: 15px; }
  .tour span { margin-top: 2px; font-size: 12px; }
}
@media(max-width: 365px) {
  .instrument { padding: 10px 12px 13px; }
  .entrance { gap: 10px; }
}
</style>
