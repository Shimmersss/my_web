<template>
  <section class="report" aria-labelledby="result-title">
    <div class="result-head">
      <div>
        <p class="eyebrow">{{ result.single ? '单段排练' : '整场排练' }} · {{ spoken }} / {{ result.rows.length }} 段已讲</p>
        <h2 id="result-title" tabindex="-1">本次用时 {{ clock(result.time, Math.round) }}</h2>
        <p>计划 {{ clock(result.planned) }}，{{ relative(result.time - result.planned) }}。{{ advice }}</p>
        <p v-if="previous && !result.single" class="previous">上轮整场 {{ clock(previous.time, Math.round) }} · {{ difference(result.time - previous.time) }}</p>
      </div>
      <div class="actions">
        <button class="station-action" type="button" @click="saveFile(reportText(result), '排练用时.txt')">
          <n-icon aria-hidden="true" :size="18"><DownloadOutline /></n-icon>导出用时
        </button>
        <button class="station-action primary" type="button" @click="emit('retry', null)">
          <n-icon aria-hidden="true" :size="18"><RefreshOutline /></n-icon>再练整场
        </button>
      </div>
    </div>

    <AudioReview v-if="audio" :audio="audio" :visits="result.visits" />
    <div>
      <h3>每段用了多久</h3>
      <p class="note">回讲会累加到同一段，暂停时间不计入。进度条的竖线表示计划用时。</p>
    </div>
    <ol>
      <li v-for="row in result.rows" :key="row.index">
        <div class="title"><span>{{ row.index + 1 }}</span>{{ row.label }}</div>
        <div class="bar">
          <div class="times">
            <span>{{ row.actual ? '实际 ' + clock(row.actual, Math.round) : '未讲' }} / 计划 {{ clock(row.target) }}</span>
            <span v-if="row.actual > 0" :class="{ over: row.actual > row.target }">{{ relative(row.actual - row.target) }}</span>
          </div>
          <div class="measure" aria-hidden="true">
            <div :style="{ width: width(row.actual) }" :class="{ over: row.actual > row.target }"></div>
            <i :style="{ left: width(row.target) }" />
          </div>
          <small v-if="previous?.rows[row.index]">{{ previousLabel(row) }}</small>
        </div>
        <button type="button" class="station-action" @click="emit('retry', row.index)" :aria-label="'单练第 ' + (row.index + 1) + ' 段'">单练这段</button>
      </li>
    </ol>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import { NIcon } from 'naive-ui'
import { DownloadOutline, RefreshOutline } from '@vicons/ionicons5'
import { useLocalExport } from '@/components/study/useLocalExport'
import AudioReview from './AudioReview.vue'
import { clock, reportText, relative } from './timing'

const props = defineProps({ result: Object, previous: Object, audio: Blob })
const emit = defineEmits(['retry'])
const saveFile = useLocalExport()
const spoken = computed(() => props.result.rows.filter(row => row.actual > 0).length)
const longest = computed(() => Math.max(...props.result.rows.map(row => Math.max(row.actual, row.target))))
const width = seconds => 98 * seconds / longest.value + '%'
const advice = computed(() => {
  const skipped = props.result.rows.find(row => !row.actual)
  if (skipped) return '第 ' + (skipped.index + 1) + ' 段还没讲，可以单独练习。'
  const delta = row => row.actual - row.target
  const most = props.result.rows.reduce((a, b) => delta(a) > delta(b) ? a : b)
  return delta(most) >= 1 ? '第 ' + (most.index + 1) + ' 段多讲了 ' + clock(delta(most), Math.round) + '，可以试着精简。' : ''
})
function difference(delta) {
  if (!Math.round(delta)) return '与上轮相同'
  return '本轮' + (delta > 0 ? '多用 ' : '少用 ') + clock(Math.abs(delta), Math.round)
}
function previousLabel(row) {
  const before = props.previous.rows[row.index].actual
  if (!before) return '上轮整场未讲这段'
  return '上轮整场 ' + clock(before, Math.round) + (row.actual ? ' · ' + difference(row.actual - before) : '')
}
</script>

<style scoped>
.report { display: grid; gap: 23px; }
.result-head, .actions, .times { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; justify-content: space-between; }
.result-head { padding: clamp(18px, 3vw, 36px); border-radius: 20px; background: var(--station-teal-soft); gap: 18px; }
.actions { justify-content: flex-start; }
.actions button { border: none; }
.eyebrow, .previous { color: var(--station-teal); font-size: 15px; }
.previous { margin-top: 6px; }
h2 { font: 600 clamp(24px, 3vw, 38px)/1.45 var(--station-serif); margin: 8px 0; }
h3 { font: 600 22px/1.4 var(--station-serif); }
.note, small { font-size: 14px; color: var(--desk-muted); margin-top: 6px; }
ol { list-style: none; padding: 0; margin: 0; }
li {
  display: grid; gap: 16px 24px; align-items: center; padding: 18px 0; border-top: 1px solid var(--desk-border);
  grid-template-columns: minmax(100px, .75fr) minmax(260px, 1fr) auto;
}
.title { display: flex; align-items: baseline; font-size: 17px; font-weight: 550; overflow-wrap: anywhere; gap: 10px; }
.title span { color: var(--desk-muted); min-width: 1.3em; font-size: 14px; }
.bar { font-variant-numeric: tabular-nums; }
.times { font-size: 14px; gap: 5px 8px; }
.times span:nth-child(2) { color: var(--station-teal); }
.times span.over { color: var(--desk-accent); }
.measure { position: relative; background: var(--desk-soft); height: 9px; margin: 10px 0 5px; border-radius: 8px; }
.measure div { background: var(--station-teal); height: 100%; border-radius: inherit; }
.measure .over { background: var(--desk-accent); }
.measure i { display: block; position: absolute; width: 2px; top: -4px; bottom: -4px; background: var(--desk-text); }
@media (max-width: 660px) {
  li { grid-template-columns: minmax(0, 1fr) auto; gap: 9px; }
  .bar { grid-area: 2 / 1 / 3 / -1; }
  .times { font-size: 13px; }
  .station-action { padding: 7px 10px; font-size: 14px; min-height: 40px; gap: 5px; }
  .actions { gap: 7px; }
  .title { font-size: 16px; gap: 5px; }
}
</style>
