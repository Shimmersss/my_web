<template>
  <input ref="pick" type="file" :accept="mediaTypes" hidden multiple aria-label="导入作品" @change="importFiles" />
  <section v-if="continued.length" class="shelf" aria-labelledby="resume-title">
    <div class="line">
      <h2 id="resume-title" class="cine-h2">其他在看</h2>
      <button v-if="continued.length > 3" class="cine-bare" @click="showAll = !showAll">
        {{ showAll ? '收起' : '全部 ' + continued.length + ' 部' }}<CineIcon :name="showAll ? 'collapse' : 'more'" />
      </button>
    </div>
    <div class="catch-up">
      <button v-for="{ series, ep } in continued.slice(0, showAll ? undefined : 3)" :key="series.id" class="resume"
        :aria-label="'继续观看' + series.title + '第' + ep.order + '集'" @click="$emit('play', series, ep)">
        <span class="still"><CoverArt :series="series" /><CineIcon name="play" :size="17" /></span>
        <span class="resume-text">
          <strong class="cine-trim">{{ series.title }}</strong>
          <span class="cine-caption cine-trim">第 {{ ep.order }} 集 · {{ position(ep) ? elapsed(position(ep)) : '接着看' }}</span>
          <span class="cine-meter"><i :style="{ width: watched(ep) + '%' }"></i></span>
        </span>
      </button>
    </div>
  </section>

  <section class="shelf" aria-labelledby="library-title" :aria-busy="loading">
    <div class="line">
      <div class="label">
        <h2 class="cine-h2" id="library-title">剧集与影片</h2>
        <span v-if="series.length" class="cine-caption">{{ series.length }} 部</span>
      </div>
      <div class="usage">
        <span v-if="quota" class="cine-caption">已用 {{ size(quota.usedBytes) }}<template v-if="quota.reservedBytes"> · 暂存 {{ size(quota.reservedBytes) }}</template> / {{ size(quota.maxBytes) }}</span>
        <span v-if="quota" class="cine-meter" aria-hidden="true"><i :style="{width: percent(quota.usedBytes+quota.reservedBytes,quota.maxBytes) + '%'}"></i></span>
        <button :disabled="loading" class="cine-icon-button" aria-label="刷新片库" @click="$emit('refresh')"><CineIcon name="refresh" /></button>
      </div>
    </div>
    <div v-if="series.length" class="filters">
      <div class="scope" role="group" aria-label="片库范围">
        <button v-for="item in scopes" :key="item.key" class="cine-pill" :aria-pressed="scope === item.key" @click="scope = item.key">{{ item.title }}</button>
      </div>
      <div class="selectors">
        <label class="cine-query"><CineIcon name="search" /><input type="search" v-model="term" aria-label="搜索片库" placeholder="片名、集名或标签" /></label>
        <select v-model="kind" aria-label="筛选分类" class="cine-select">
          <option value="">全部分类</option><option v-for="(value, key) in kinds" :key="key" :value="key">{{ value }}</option>
        </select>
        <select v-model="order" aria-label="排序方式" class="cine-select">
          <option value="recent">最近更新</option><option value="title">按名称</option><option value="progress">最近观看</option>
        </select>
      </div>
    </div>

    <ul v-if="visible.length" class="posters">
      <li v-for="{ series: item, resume, time, done } in visible" :key="item.id">
        <button class="cover" :aria-label="(time ? '播放' : item.mine ? '管理' : '查看') + item.title" @click="time ? $emit('play', item, resume) : $emit('open', item)">
          <CoverArt :series="item" />
          <span class="owner"><CineIcon :name="item.shared ? 'globe' : 'lock'" :size="13" />{{ item.shared ? '站内' : '私有' }}</span>
          <span class="hint"><CineIcon :name="time ? 'play' : item.mine ? 'upload' : 'list'" :size="20" /></span>
          <span v-if="time" class="length">{{ time }}</span>
          <span v-if="done" class="done">已看完</span>
        </button>
        <div class="poster-detail">
          <button class="caption" @click="$emit('open', item)">
            <strong class="cine-trim">{{ item.title }}</strong>
            <span class="cine-caption cine-trim">{{ kindTitle(item.kind) }} · {{ item.episodes.length ? item.episodes.length + ' 集' : '等待上传' }}<template v-if="item.tags.length"> · {{ item.tags[0] }}</template></span>
          </button>
          <button class="cine-icon-button" :aria-label="(item.mine ? '管理剧集' : '查看剧集') + item.title" @click="$emit('open', item)">
            <CineIcon :name="item.mine ? 'edit' : 'list'" />
          </button>
        </div>
      </li>
    </ul>
    <div v-else-if="series.length" class="no-match">
      <p>没有找到符合条件的作品。</p><button class="cine-action" @click="reset">清除筛选</button>
    </div>
    <p v-else-if="loading" class="cine-note" role="status">正在读取片库…</p>
    <div v-else-if="quota" class="first-shelf">
      <button class="drop" :class="{ dragging }" @click="pick.click()" @dragover.prevent="dragging=true"
        @dragleave.prevent.self="dragging = false" @drop.prevent="drop">
        <span class="celluloid"><CineIcon name="film" :size="35" /></span>
        <span class="copy"><strong>导入第一部作品</strong><span class="cine-caption">{{ isShimmerAndroid() ? '安卓应用单个文件上限 256 MiB，请一次选好多集。' : '拖入视频或音频，也可以一次选择多集。默认仅自己可见。' }}</span></span>
        <span class="cine-action"><CineIcon name="upload" />选择文件</span>
      </button>
      <button class="find" @click="$emit('discover')">
        <CineIcon name="explore" :size="26" />
        <span class="copy"><strong>找公开资源</strong><span class="cine-caption">跨站检索电影、番剧和影像档案</span></span>
        <CineIcon name="forward" />
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { duration, elapsed, kinds, kindTitle, matches, mediaTypes, percent, position, resumeFor, size, sortTitle, watched } from './catalogue'
import CoverArt from './CoverArt.vue'
import CineIcon from './CineIcon.vue'

const props = defineProps({ series: { type: Array, required: true }, continued: { type: Array, required: true }, quota: Object, loading: Boolean })
const emit = defineEmits(['open', 'play', 'refresh', 'discover', 'import'])
const pick = ref()
const dragging = ref(false)
const showAll = ref(false)
const scope = ref('all')
const order = ref('recent')
const kind = ref('')
const term = ref('')
const scopes = [{key: 'all', title: '全部'}, {key: 'mine', title: '我的'}, {key: 'shared', title: '站内分享'}]
const lastSeen = series => series.episodes.reduce((last, ep) => Math.max(last, ep.progress?.updatedAt || 0), 0)
const visible = computed(() => {
  const filtered = props.series.filter(s => (!kind.value || s.kind === kind.value) && (scope.value === 'all' || s[scope.value]) && matches(s, term.value))
  filtered.sort((a, b) => {
    if (order.value === 'title') return sortTitle(a,b)
    if (order.value === 'progress') return lastSeen(b) - lastSeen(a)
    return b.updatedAt - a.updatedAt
  })
  return filtered.map(series => {
    const episodes = series.episodes
    const seconds = episodes.reduce((n, e) => n + duration(e), 0)
    const bytes = episodes.reduce((n, e) => n + e.bytes, 0)
    const time = seconds && episodes.every(e => duration(e)) ? elapsed(seconds) : bytes ? size(bytes) : ''
    return {
      series, time, resume: resumeFor(series)?.ep || episodes[0],
      done: !!episodes.length && episodes.every(e => e.progress?.finished)
    }
  })
})
function reset() { scope.value='all'; term.value=''; kind.value='' }
function importFiles(e) {
  if (e.target.files.length) emit('import', Array.from(e.target.files))
  e.target.value = ''
}
function drop(e) {
  dragging.value = false
  if (e.dataTransfer.files?.length) emit('import', Array.from(e.dataTransfer.files))
}
</script>

<style scoped lang="scss">
.shelf { margin-top: clamp(26px, 3.4vw, 48px); }
.line, .label, .usage, .filters, .selectors, .scope, .drop, .find, .poster-detail, .resume { display: flex; align-items: center; }
.line, .filters { gap: 10px 16px; justify-content: space-between; flex-wrap: wrap; }
.line { margin-bottom: 16px; }
.label { gap: 10px; }
.usage { gap: 10px; color: var(--desk-muted); }
.usage .cine-meter { width: clamp(64px, 7vw, 112px); }
.filters { margin-bottom: 23px; }
.scope { gap: 5px; }
.selectors { flex-wrap: wrap; gap: 10px; }
.selectors .cine-query { width: clamp(180px, 22vw, 315px); background: var(--desk-surface); }
.cine-select { background: var(--desk-surface); }
.posters { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 263px), 1fr)); gap: 28px 20px; }
li { min-width: 0; }
.cover {
  display: block; position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 16px;
  overflow: hidden; color: #fff; background: #171d28;
}
.cover .sleeve { transition: transform .55s var(--desk-ease); }
.owner, .length, .done, .hint {
  position: absolute; display: flex; align-items: center; gap: 5px; padding: 5px 8px; background: #070d19a8;
  backdrop-filter: blur(8px); border-radius: 7px; color: #fff; line-height: 1.3; font-size: 12px;
}
.owner { left: 12px; top: 12px; }
.length { right: 12px; bottom: 12px; font-variant-numeric: tabular-nums; }
.done { right: 12px; top: 12px; }
.hint { width: 42px; height: 42px; border-radius: 50%; left: 50%; top: 50%; transform: translate(-50%,-50%); justify-content: center; }
.poster-detail { margin-top: 12px; gap: 8px; }
.caption, .copy, .resume-text { flex: 1; min-width: 0; display: grid; gap: 4px; text-align: left; }
.caption strong { font-size: 16px; font-weight: 600; }
.first-shelf { display: grid; grid-template-columns: 1.85fr 1fr; gap: 16px; }
.drop, .find {
  gap: clamp(13px, 1.7vw, 26px); padding: clamp(18px, 2vw, 30px);
  border-radius: var(--desk-radius); min-width: 0; min-height: 128px;
}
.drop { border: 1px dashed color-mix(in srgb, var(--desk-text) 32%, transparent); background: var(--desk-surface); }
.drop.dragging { border-color: var(--desk-accent); background: var(--desk-tint); }
.drop > * { pointer-events: none; }
.find { color: var(--station-teal); background: var(--station-teal-soft); }
.find .cine-caption { color: var(--station-teal); }
.copy { gap: 6px; }
.celluloid { display: grid; place-items: center; width: 62px; height: 62px; border-radius: 16px; color: var(--desk-accent); background: var(--desk-tint); transform: rotate(-6deg); }
.catch-up { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.resume { gap: 16px; border: 1px solid var(--desk-border); background: var(--desk-surface); padding: 11px; border-radius: 15px; }
.resume-text { gap: 5px; }
.resume-text .cine-meter { margin: 3px 14px 0 0; }
.still { width: min(35%, 122px); aspect-ratio: 1.55; position: relative; border-radius: 9px; overflow: hidden; }
.still .n-icon {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); color: white;
  border-radius: 50%; padding: 8px; width: 34px; height: 34px; background: #09121c8a;
}
.no-match { display: grid; justify-items: center; padding: 44px 12px; gap: 14px; color: var(--desk-muted); }
@media (hover:hover) {
  .hint { opacity: 0; transform: translate(-50%,-44%); transition: opacity .23s, transform .23s; }
  .cover:hover .hint, .cover:focus-visible .hint { opacity: 1; transform: translate(-50%,-50%); }
  .cover:hover .sleeve { transform: scale(1.045); }
  .caption:hover, .drop:hover .cine-action { color: var(--desk-accent); }
  .resume:hover, .drop:hover, .find:hover { transform: translateY(-3px); box-shadow: var(--desk-shadow-raised); }
  .resume:hover, .drop:hover { border-color: var(--desk-accent); }
}
@media (max-width: 960px) {
  .first-shelf { grid-template-columns: 1fr; }
  .drop, .find { min-height: 0; }
  .catch-up { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 720px) {
  .selectors { width: 100%; gap: 8px; }
  .selectors .cine-query { width: 100%; }
  .selectors .cine-select { flex: 1; }
  .filters { gap: 15px; }
  .usage .cine-meter { display: none; }
  .usage { gap: 4px; }
  .catch-up { grid-template-columns: 1fr; }
  .celluloid { width: 45px; height: 45px; }
  .drop { flex-wrap: wrap; }
  .drop .cine-action { width: 100%; }
  .line { gap: 4px; }
  .posters { gap: 20px; }
}
@media (max-width: 480px) {
  .line { margin-bottom: 12px; }
  .label { gap: 6px; }
  .usage .cine-caption { font-size: 12px; }
  .drop, .find { padding: 18px 15px; }
  .copy strong { font-size: 15px; }
  .usage { margin-left: auto; }
}
</style>
