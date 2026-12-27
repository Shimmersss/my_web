<template>
  <section class="guide" aria-label="分集核对">
    <div class="summary">
      <button type="button" class="cine-action" ref="toggle" :aria-expanded="open" aria-controls="guide-content" @click="open ? close() : load(1)">
        <CineIcon :name="open ? 'collapse' : 'list'" />{{ open ? '收起核对' : '核对分集' }}
      </button>
      <span class="cine-caption">{{ provider }} · 只查询公开条目编号，片库信息留在本页。</span>
    </div>
    <div v-show="open" id="guide-content">
      <div v-if="pending" class="status">
        <p role="status">正在读取第 {{ requested }} 页分集资料…</p>
        <button class="cine-action" type="button" @click="close">取消</button>
      </div>
      <div v-else-if="error" class="cine-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" @click="load(requested)">重试</button>
        <button v-if="data" type="button" @click="restore">返回第 {{ data.page }} 页</button>
      </div>
      <template v-else-if="data">
        <div class="credit">
          <h3 ref="heading" tabindex="-1">{{ provider }} · 第 {{ data.page }} 页</h3>
          <a :href="url" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
            {{ source.source === 'tvmaze' ? 'TVmaze · CC BY-SA' : '番组计划原页' }}<CineIcon name="external" :size="15" />
          </a>
        </div>
        <p class="cine-caption">
          按标题中的季集号核对，未标季号的 EP01 等按第 1 季计算。
          <template v-if="source.source === 'bangumi'">番组计划单个条目按第 1 季列出。</template>
          <template v-if="index.unknown.length">片库有 {{ index.unknown.length }} 集未识别，不参与核对。</template>
        </p>
        <div v-if="data.items.length" class="counts" role="group" aria-label="筛选本页核对结果">
          <button class="cine-pill" type="button" :aria-pressed="!filter" @click="filter = ''">本页 {{ data.items.length }}</button>
          <button v-for="(label, state) in labels" :key="state" class="cine-pill" type="button"
            :aria-pressed="filter === state" @click="filter = state">{{ label }} {{ result.counts[state] }}</button>
        </div>
        <p class="cine-hidden" role="status">第 {{ data.page }} 页，共 {{ data.items.length }} 条，当前显示 {{ rows.length }} 条。</p>
        <p v-if="!rows.length" role="status" class="cine-note">{{ filter ? '本页没有这一类分集。' : '来源暂未提供本页的正片分集资料。' }}</p>
        <ol v-else ref="entries" tabindex="0" aria-label="本页分集核对结果">
          <li v-for="row in rows" :key="row.code">
            <div class="description">
              <div class="number">
                <strong>{{ row.code }}</strong>
                <span v-if="row.airdate">首播 <time :datetime="row.airdate">{{ row.airdate }}</time></span>
                <span v-else>首播日待定</span>
              </div>
              <a v-if="row.link" :href="row.link" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer"
                :aria-label="provider + ' ' + row.code + ' ' + (row.title || '分集原页')">{{ row.title || '分集原页' }} <CineIcon name="external" :size="13" /></a>
              <p v-else>{{ row.title || '暂无集名' }}</p>
            </div>
            <button v-if="row.state === 'single'" type="button" class="play" :aria-label="'播放已入库的 ' + row.code + ' · ' + row.local[0].title"
              @click="$emit('play', row.local[0])"><CineIcon name="play" :size="14" />已入库 · 播放</button>
            <span v-else-if="!row.local.length" class="cine-caption">未匹配</span>
            <details v-else class="versions">
              <summary :aria-label="row.code + ' 重号，共 ' + row.local.length + ' 份，选择播放'">重号 · {{ row.local.length }} 份，选择播放</summary>
              <button v-for="ep in row.local" :key="ep.id" type="button" class="play" @click="$emit('play', ep)">
                <CineIcon name="play" :size="14" />片库第 {{ ep.order }} 集 · {{ ep.title }}
              </button>
            </details>
          </li>
        </ol>
        <nav v-if="data.hasMore || data.page > 1" aria-label="分集资料翻页">
          <button type="button" class="cine-action" :disabled="data.page <= 1" @click="load(data.page - 1)">上一页</button>
          <span>{{ data.page }}</span>
          <button type="button" class="cine-action" :disabled="!data.hasMore" @click="load(data.page + 1)">下一页</button>
        </nav>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { requestChannel } from '@/utils/requestChannel'
import { messageFor } from './catalogue'
import { compareGuide, guidePage } from './episodeGuide'
import CineIcon from './CineIcon.vue'

const props = defineProps({
  source: { type: Object, required: true }, url: { type: String, required: true },
  client: { type: Object, required: true }, index: { type: Object, required: true }
})
defineEmits(['play'])
const provider = computed(() => props.source.source === 'tvmaze' ? 'TVmaze' : '番组计划')
const labels = { single: '已入库', duplicate: '重号', unmatched: '未匹配' }
const life = new AbortController()
const channel = requestChannel(life.signal)
const toggle = ref()
const heading = ref()
const entries = ref()
const open = ref(false)
const pending = ref(false)
const data = shallowRef(null)
const requested = ref(1)
const error = ref('')
const filter = ref('')
const result = computed(() => compareGuide(data.value?.items || [], props.index))
const rows = computed(() => result.value.rows.filter(row => !filter.value || row.state === filter.value))
watch(filter, () => { if (entries.value) entries.value.scrollTop = 0 })
onBeforeUnmount(() => life.abort())

function close() {
  channel.cancel()
  data.value = null
  error.value = filter.value = ''
  pending.value = open.value = false
  toggle.value?.focus({ preventScroll: true })
}
function restore() {
  error.value = ''
  nextTick(() => {
    heading.value?.focus({ preventScroll: true })
    heading.value?.scrollIntoView({ block: 'nearest' })
  })
}
async function load(page) {
  if (pending.value || page < 1 || page > 100) return
  const signal = channel.begin()
  const { source, id } = props.source
  open.value = pending.value = true
  requested.value = page
  error.value = ''
  try {
    const reply = await props.client.episodeGuide(source, id, page, signal)
    if (signal.aborted) return
    data.value = guidePage(reply, props.source, page)
    filter.value = ''
    pending.value = false
    restore()
  } catch (reason) {
    if (!signal.aborted) error.value = reason.status === 429 ? '查询较多，请稍后重试。' : messageFor(reason)
  } finally {
    if (!signal.aborted) pending.value = false
  }
}
</script>

<style scoped>
.guide { margin-top: 12px; overflow-wrap: anywhere; }
.summary, .status, .credit, .counts, li, .number, nav, .play { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
.summary > span { flex: 1 1 200px; }
.summary .cine-action { color: var(--station-teal); }
#guide-content { font-size: 14px; padding: 12px 14px; margin-top: 10px; border: 1px solid var(--desk-border); border-radius: 14px; }
.status, .credit { justify-content: space-between; }
.credit { margin-bottom: 5px; }
.credit h3 { font-size: 15px; scroll-margin-top: 105px; }
.guide :is(button, a, summary, ol) { scroll-margin-top: 100px; }
.guide :focus-visible { outline: 2px solid var(--desk-accent); outline-offset: 2px; }
a { color: var(--desk-accent); }
a:hover { text-decoration: underline; text-underline-offset: 3px; }
.credit a { font-size: 13px; padding-block: 6px; }
.counts { margin-block: 10px; gap: 4px; }
.counts button { font-size: 13px; padding-inline: 10px; }
ol { max-height: min(46dvh, 460px); overflow-y: auto; padding-inline: 3px; }
li { border-top: 1px solid var(--desk-border); padding-block: 12px; }
.description { flex: 1 1 190px; min-width: 0; line-height: 1.6; }
.number { font-size: 12px; color: var(--desk-muted); margin-bottom: 2px; font-variant-numeric: tabular-nums; }
.number strong { color: var(--desk-text); font-size: 14px; }
.versions { flex-basis: 100%; }
.versions summary { cursor: pointer; padding: 8px 0; color: var(--desk-accent); }
.play { min-height: 40px; color: var(--station-teal); background: var(--station-teal-soft); padding: 8px 11px; gap: 5px; font-size: 13px; border-radius: 9px; text-align: left; }
.versions .play { margin-top: 4px; width: 100%; }
nav { justify-content: space-between; padding-top: 12px; }
@media (max-width: 440px) {
  #guide-content { padding-inline: 10px; }
  .counts { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .summary .cine-action { width: 100%; }
  nav { gap: 4px; }
  nav .cine-action { padding-inline: 9px; }
}
</style>
