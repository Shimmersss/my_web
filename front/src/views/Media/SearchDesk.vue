<template>
  <section aria-labelledby="finder-title">
    <div class="finder" :class="{ desktop, compact: !!searched }">
      <div class="lead">
        <h2 id="finder-title">{{ desktop ? '本机片单' : '查找公开资源' }}</h2>
        <p>{{ desktop ? '仅查询管理员接入的本机目录，关键词不会发给公开来源。' : videoEnabled ? '搜索剧集、番剧和公开影像。带播放按钮的结果可以核验片源，在线试看或缓存到私人片库。' : '在所选的公开目录中搜索剧集、番剧和影像。收藏来源页，按原站授权获取内容。' }}</p>
      </div>
      <form role="search" @submit.prevent="submit">
        <div class="search-field">
          <CineIcon name="search" :size="24" />
          <input ref="field" type="search" v-model="term" @input="$event.target.setCustomValidity('')" maxlength="80" autocomplete="off" spellcheck="false" :aria-label="desktop ? '搜索本机片单' : '资源关键词'"
            :placeholder="desktop ? '查找本机条目' : '输入片名、主题或关键词'" />
          <button class="search" :disabled="!term.trim() || loading">{{ loading ? '查找中' : '搜索' }}</button>
        </div>
      </form>
      <div class="source-choices" role="group" aria-label="搜索来源">
        <button v-for="source in choices" :key="source.id" :aria-pressed="source.id === selected" @click="choose(source.id)">
          {{ source.name }}
        </button>
      </div>
      <div v-if="videoEnabled && !searched && !desktop" class="trails">
        <span>试试公开影像</span>
        <button v-for="pick in picks" :key="pick.id" @click="suggest(pick)">
          <CineIcon name="play" :size="13" />{{ pick.title }}
        </button>
      </div>
      <span class="orbit" aria-hidden="true"></span>
    </div>

    <nav v-if="hops.length" class="hops" aria-label="在站外继续搜索当前输入">
      <span>用输入框里的词去搜</span>
      <a v-for="link in hops" :key="link.name" :href="link.url" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
        {{ link.name }}<CineIcon name="external" :size="14" />
      </a>
    </nav>
    <p v-if="error" class="cine-error" role="alert"><CineIcon name="alert" /><span>{{ error }}</span><button @click="retry" :disabled="loading">重试</button></p>
    <div v-if="!searched && !loading && !desktop" class="catalogues">
      <h3 class="cine-h2">从这些目录开始</h3>
      <ul class="directory-list">
        <li v-for="(source, i) in directories" :key="source.id">
          <button @click="suggest(source)" :aria-label="'在' + source.name + '搜索' + source.term">
            <div class="number"><span>{{ pad(i + 1) }}</span><CineIcon name="forward" /></div>
            <h4>{{ source.name }}</h4>
            <p class="cine-caption">{{ source.text }}</p>
            <span class="query"><CineIcon name="search" :size="15" />{{ source.term }}</span>
          </button>
        </li>
      </ul>
    </div>
    <p v-if="!searched && desktop" class="cine-note">本机片单只向管理员显示。切换到公开目录时会清空输入和查询结果。</p>

    <div class="results" v-if="loading || searched" :aria-busy="loading">
      <div class="result-heading">
        <h3 ref="resultsTitle" tabindex="-1" class="cine-h2">{{ loading ? '正在检索' : '搜索结果' }}</h3>
        <p v-if="searched" role="status" class="cine-caption">“{{ searched.term }}” · {{ currentName }}<template v-if="!loading && !error"> · 本页 {{ items.length }} 条</template></p>
        <button v-if="loading" class="cine-bare" @click="reset()">停止</button>
        <button v-else class="cine-bare" @click="reset(true)"><CineIcon name="close" :size="16" />清除</button>
      </div>
      <ul v-if="sources.length" class="signals" aria-label="各来源状态">
        <li v-for="source in sources" :key="source.id" :class="source.state">
          <span>{{ source.name }} · {{ source.state === 'ok' ? source.count + ' 条' : source.state === 'disabled' ? '未启用' : '暂不可用' }}</span>
          <button v-if="source.state === 'failed'" :aria-label="'单独重试' + source.name" @click="lookup(searched.term,source.id,1)">重试</button>
        </li>
      </ul>
      <div v-if="loading" role="status" class="loading">
        <span></span>正在请求{{ currentName }}…
      </div>
      <p v-else-if="noItems" class="cine-note">
        {{ unavailable ? '所选来源暂时无法查询，请稍后重试。' : selected === 'video' ? '本页没有符合条件的公开视频，可以换个英文关键词或查看全部来源。' : '本页没有匹配的条目。可以试试更短的片名或英文关键词。' }}
        <button v-if="selected === 'video'" class="cine-bare" @click="lookup(searched.term, 'all', 1)">搜索全部来源</button>
      </p>
      <p v-if="videoEnabled && !desktop && items.length && !videoCount && !loading" class="cine-note">
        这页只有资料和来源链接。
        <button class="cine-bare" @click="lookup(searched.term, 'video', 1)">改搜公开视频</button>
      </p>
      <div v-if="videoCount" class="video-tools">
        <span><CineIcon name="film" :size="17" />本页 {{ videoCount }} 条候选片源</span>
        <button v-if="items.length > videoCount" class="cine-pill" :aria-pressed="order === 'videos'" @click="order = order === 'videos' ? 'source' : 'videos'">
          {{ order === 'videos' ? '显示全部' : '只看视频' }}
        </button>
        <label v-if="canReduce"><input type="checkbox" v-model="cache.state.compact" />省流优先</label>
      </div>
      <div v-if="items.length > 1" class="refine" role="group" aria-label="筛选本页结果">
        <label class="cine-query">
          <CineIcon name="search" />
          <input type="search" v-model="within" autocomplete="off" aria-label="在本页结果中查找" maxlength="80" placeholder="筛选本页的标题、年份或来源" />
        </label>
        <span class="cine-caption" role="status">{{ visibleItems.length }} / {{ items.length }} 条</span>
        <select class="cine-select" v-model="order" aria-label="本页排序与范围">
          <option value="source">来源顺序</option>
          <option v-if="videoCount" value="videos">只看视频</option>
          <option value="title">片名匹配优先</option>
          <option value="newest">年份从新到旧</option>
          <option value="oldest">年份从旧到新</option>
          <option v-if="!desktop" value="unsaved">仅看未收藏</option>
        </select>
        <button class="cine-action" :aria-pressed="compact" @click="compact=!compact">
          <CineIcon name="list" :size="17" />精简列表
        </button>
      </div>
      <p v-if="items.length && !visibleItems.length" class="cine-note">这页没有符合筛选条件的结果。
        <button class="cine-bare" @click="clearFilters">清除筛选</button>
      </p>
      <ul v-if="visibleItems.length" class="cards" :class="{ rows: compact }">
        <li v-for="item in visibleItems" :key="item.source + '/' + item.id">
          <SourceEntry :item="item" :cache="cache" :compact="compact" :allow-save="!desktop" :busy="busy.has(externalLink(item.url))"
            :saved="saved.has(externalLink(item.url))" @save="$emit('save', resultBookmark(item))" @build="$emit('build', $event)" />
        </li>
      </ul>
      <nav v-if="!loading && !error && searched && (searched.page > 1 || more)" aria-label="检索翻页" class="paging">
        <button class="cine-action" :disabled="searched.page <= 1" @click="move(-1)">上一页</button>
        <span>第 {{ searched.page }} 页</span>
        <button class="cine-action" :disabled="!more || searched.page >= 10" @click="move(1)">下一页</button>
      </nav>
    </div>

    <p v-if="!desktop" class="cine-caption note">
      {{ videoEnabled ? '视频按钮会在点击时核验许可和文件格式。部分结果仅提供资料或原站入口。' : '授权和可播放范围以来源页为准。' }}打开外部链接后将离开本站。
    </p>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { requestChannel } from '@/utils/requestChannel'
import { externalLink, messageFor, pad } from './catalogue'
import { directories, destinationLinks, resultBookmark, selectResults } from './discovery'
import CineIcon from './CineIcon.vue'
import SourceEntry from './SourceEntry.vue'

const props = defineProps({ cache: { type: Object, required: true }, client: { type: Object, required: true }, root: Boolean, visible: Boolean, saved: Set, busy: Set })
defineEmits(['save', 'build'])
const lifetime = new AbortController()
const channel = requestChannel(lifetime.signal)
const configReads = requestChannel(lifetime.signal)
const field = ref()
const resultsTitle = ref()
const term = ref('')
const selected = ref('all')
const error = ref('')
const loading = ref(false)
const searched = ref(null)
const items = ref([])
const videoEnabled = ref(false)
const videoCount = computed(() => items.value.filter(item => item.videoId).length)
const canReduce = computed(() => items.value.some(item => item.videoId && item.source !== 'commons'))
const picks = [
  { id: 'nasa', title: '太阳耀斑', term: 'solar flare' },
  { id: 'archive', title: '溪谷瀑布', term: 'Fern Creek Falls' },
  { id: 'commons', title: '山间水流', term: 'waterfall' }
]
const compact = ref(false)
const within = ref('')
const order = ref('source')
const visibleItems = computed(() => selectResults(items.value, {
  query: searched.value?.term, within: within.value, order: order.value, saved: props.saved
}))
const sources = ref([])
const more = ref(false)
const local = ref(false)
let configured = false
const desktop = computed(() => selected.value === 'desktop')
const choices = computed(() => [
  { id: 'all', name: '全部公开来源' },
  ...(videoEnabled.value ? [{ id: 'video', name: '公开视频' }] : []), ...directories,
  ...(props.root && local.value ? [{ id: 'desktop', name: '本机片单' }] : [])
])
const currentName = computed(() => choices.value.find(c => c.id === searched.value?.source)?.name)
const noItems = computed(() => !loading.value && !items.value.length && !error.value)
const unavailable = computed(() => sources.value.length && !sources.value.some(s => s.state === 'ok'))
const hops = computed(() => desktop.value || searched.value?.source === 'desktop' || !/[\p{L}\p{N}]/u.test(term.value)
  ? [] : destinationLinks(term.value))

watch(() => props.visible, async visible => {
  if (!visible) {
    configReads.cancel()
    if (loading.value || desktop.value) reset(desktop.value)
    return
  }
  if (!configured) {
    const signal = configReads.begin()
    try {
      const config = await props.client.sources(signal)
      if (signal.aborted) return
      configured = true
      videoEnabled.value = config.video === true
      local.value = props.root && config.desktop === true
    } catch { if (!signal.aborted) local.value = false }
  }
}, { immediate: true })
onBeforeUnmount(() => lifetime.abort())

function clearFilters() {
  within.value = ''
  order.value = 'source'
}
function reset(clearTerm = false) {
  channel.cancel()
  clearFilters()
  if (clearTerm) term.value = ''
  searched.value = null
  items.value = []
  sources.value = []
  more.value = loading.value = false
  error.value = ''
  field.value?.setCustomValidity('')
}
function choose(source) {
  if (source === selected.value) return
  reset(desktop.value || source === 'desktop')
  selected.value = source
  field.value?.setCustomValidity('')
  field.value?.focus({ preventScroll: true })
}
function suggest(item) {
  term.value = item.term
  lookup(item.term, item.id, 1)
}
function submit() {
  if (!term.value.trim() || loading.value) return
  if (!/[\p{L}\p{N}]/u.test(term.value)) { field.value?.setCustomValidity('关键词需包含文字或数字。'); field.value?.reportValidity(); return }
  lookup(term.value.trim(), selected.value, 1)
}
function retry() {
  if (searched.value) lookup(searched.value.term, searched.value.source, searched.value.page)
}
async function move(step) {
  const { term, source, page } = searched.value
  await lookup(term, source, page + step)
  await nextTick()
  if (!props.visible || searched.value?.term !== term || searched.value?.page !== page + step) return
  resultsTitle.value?.focus({ preventScroll: true })
  resultsTitle.value?.scrollIntoView({ block: 'start' })
}
async function lookup(query, source, page) {
  if (page < 1 || page > 10 || !choices.value.some(s => s.id === source)) return
  // No cross-over from private desktop queries to public network requests.
  if (desktop.value !== (source === 'desktop')) return
  reset()
  selected.value = source
  term.value = query
  searched.value = { term: query, source, page }
  const signal = channel.begin()
  loading.value = true
  try {
    const result = await props.client.discover(query, source, page, signal)
    if (signal.aborted) return
    items.value = result.items.filter(item => (item.source === 'desktop') === desktop.value)
    sources.value = result.sources.filter(entry => (entry.id === 'desktop') === desktop.value)
    more.value = result.hasMore && page < 10
  } catch (reason) {
    if (!signal.aborted) error.value = messageFor(reason)
  } finally {
    if (!signal.aborted) loading.value = false
  }
}
</script>

<style scoped lang="scss">
.finder {
  position: relative; isolation: isolate; overflow: hidden; padding: clamp(27px, 4.1vw, 58px);
  background: linear-gradient(95deg, #10182bf5 5%, #162039c9 55%, #141a2f42), url('/cinema/orbit.webp') right 43% / cover;
  border-radius: var(--frame-radius); color: #fff;
}
.finder.desktop { background: linear-gradient(105deg,#172e34, #17504e); }
.orbit {
  position: absolute; pointer-events: none; width: 107%; height: 38%; top: 26%; right: -50%;
  border: 1px solid #ffeacf46; border-radius: 100%; z-index: -1; transform: rotate(-30deg);
}
.lead h2 { font: 500 clamp(30px, 3vw, 46px)/1.35 var(--station-serif); }
.lead p { font-size: 15px; color: #f5f4ee; max-width: 42em; margin-top: 10px; }
form { margin-top: 28px; max-width: 720px; }
.search-field, .source-choices, .hops, .hops a, .result-heading, .paging, .signals, .signals li, .loading, .number, .query { display: flex; align-items: center; }
.search-field {
  border-radius: 15px; background: #fffefa; color: #24313a; padding: 7px 7px 7px 20px; gap: 13px;
  box-shadow: 0 7px 28px #050d1a35;
}
.search-field:focus-within { outline: 2px solid #f8edca; outline-offset: 4px; }
.search-field input { color: #172730; border: 0; background: none; min-width: 0; flex: 1; outline: none; font-size: 17px; color-scheme: light; }
.search { background: #ae3b29; color: white; font-weight: 600; font-size: 15px; min-height: 45px; min-width: 80px; padding-inline: 10px; border-radius: 10px; }
.source-choices { flex-wrap: wrap; gap: 6px; margin: 17px 0 -5px -7px; }
.source-choices button {
  display: block; color: #fff; font-size: 14px; line-height: 1.4; min-height: 39px;
  padding: 8px 12px; background: #03091833; border: 1px solid transparent; border-radius: 11px;
}
.source-choices button[aria-pressed=true] { border-color: #ffffff75; background: #ffffff21; }
.source-choices button:focus-visible { outline-color: #fff; }
.trails, .trails button, .video-tools, .video-tools span, .video-tools label { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.trails { margin-top: 18px; font-size: 14px; }
.trails > span { margin-right: 8px; color: #ebebf7; }
.trails button { min-height: 37px; border-radius: 30px; padding: 7px 14px; background: #ffffff1a; border: 1px solid #ffffff36; color: #fff; }
.trails button:hover, .trails button:focus-visible { background: #fff2db; color: #14223b; }
.video-tools { color: var(--station-teal); font-size: 14px; margin-bottom: 12px; }
.video-tools label { min-height: 38px; margin-left: auto; color: var(--desk-muted); cursor: pointer; }
.video-tools input { width: 17px; height: 17px; }
@media (max-width: 520px) {
  .trails > span { flex: 0 0 100%; }
  .trails button { font-size: 13px; padding-inline: 9px; }
}
.finder.compact {
  padding: clamp(18px, 2.5vw, 34px);
  display: grid; grid-template-columns: max-content minmax(0,1fr); align-items: center;
  gap: 14px clamp(16px,3.5vw,54px);
  .lead h2 { font-size: clamp(21px, 2.2vw, 31px); }
  .lead p { display: none; }
  form { margin: 0; }
  .source-choices { grid-column: 1 / -1; margin-top: 0; }
}
.finder.compact.desktop .lead p { display: block; font-size: 13px; max-width: 21em; }
h3.cine-h2 { margin-top: clamp(28px, 3vw, 42px); }
.directory-list { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; margin-top: 20px; }
.directory-list li button {
  width: 100%; height: 100%; min-width: 0; text-align: left; padding: clamp(16px, 1.6vw, 24px);
  border-radius: 16px; background: var(--desk-surface); border: 1px solid var(--desk-border);
}
.number { justify-content: space-between; font: 500 16px/1.5 var(--station-serif); color: var(--desk-accent); }
h4 { font-size: 17px; margin: 17px 0 5px; }
.query { margin-top: 18px; gap: 6px; color: var(--station-teal); font-size: 14px; }
.note { margin-top: 22px; }
.hops { margin-top: 12px; gap: 0 20px; flex-wrap: wrap; }
.hops span { font-size: 14px; color: var(--desk-muted); }
.hops a { min-height: 40px; gap: 6px; font-size: 14px; }
.refine { margin: 0 0 20px; display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.refine label { width: min(100%, 360px); }
.refine .cine-caption { font-variant-numeric: tabular-nums; margin-right: auto; }
.refine button[aria-pressed=true] { color:var(--desk-accent); background:var(--desk-tint); }
.cards.rows { grid-template-columns: minmax(0, 1fr); gap: 10px; }
@media (max-width: 820px) {
  .refine label { flex: 1; }
  .refine input { font-size: 16px; }
}
@media (max-width: 695px) {
  .hops { gap: 0 16px; }
  .hops span { flex: 0 0 100%; }
  .refine label { flex: 0 0 100%; }
  .refine { gap: 8px; }
  .refine select, .refine button { font-size:13px; padding-inline: 9px; }
}
@media (max-width: 380px) {
  .refine .cine-caption { flex-basis: 100%; }
  .refine button { margin-left:auto; }
}
.result-heading { flex-wrap: wrap; gap: 6px 12px; margin: 30px 0 18px; }
.result-heading h3 { margin: 0; scroll-margin-top: 84px; }
.result-heading button { margin-left: auto; }
.result-heading .cine-caption { font-size: 14px; }
.signals { flex-wrap: wrap; gap: 9px; margin-bottom: 22px; }
.signals li { border-radius: 9px; padding: 7px 10px; font-size: 13px; gap: 7px; background: var(--desk-soft); color: var(--desk-muted); }
.signals li.ok { color: var(--station-teal); background: var(--station-teal-soft); }
.signals li.failed { color: var(--desk-accent); background: var(--desk-tint); }
.signals button { text-decoration: underline; text-underline-offset: 3px; }
.paging, .loading { justify-content: center; gap: 16px; margin-top: 24px; font-size: 14px; }
.loading { padding: 40px 0; color: var(--desk-muted); }
.loading span { width: 24px; height: 24px; border: 2px solid var(--desk-border); border-top-color: var(--desk-accent); border-radius: 50%; }
.cine-error, .cine-note { margin-top: 18px; }
@media (prefers-reduced-motion: no-preference) {
  .loading span { animation: scanning 1s infinite linear; }
  .orbit { animation: glide 2s var(--desk-ease); }
  @keyframes scanning { to { transform: rotate(360deg); } }
  @keyframes glide { from { transform: rotate(-24deg) scaleX(.85); opacity: 0; } }
}
@media (hover: hover) {
  .search:hover:enabled { background: #8d3024; }
  .hops a:hover { color: var(--desk-accent); }
  .directory-list button:hover { box-shadow: var(--desk-shadow-raised); transform: translateY(-4px); border-color: var(--desk-accent); }
  .source-choices button:hover { background: #ffffff33; }
}
@media (max-width: 1000px) { .directory-list { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 770px) { .finder.compact { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 610px) {
  .finder { padding: 24px 18px; background-position: center; }
  .lead p { font-size: 14px; }
  .search-field { padding: 6px 6px 6px 13px; gap: 9px; border-radius: 12px; }
  .search-field input { font-size: 16px; }
  .search { min-width: 58px; min-height: 40px; font-size: 14px; }
  .source-choices { gap: 4px; margin-top: 13px; }
  .source-choices button { min-height: 35px; padding-inline: 8px; font-size: 13px; }
  .directory-list { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 11px; }
  .directory-list li button { padding: 14px; }
  .directory-list li:last-child { grid-column: 1/-1; }
  .result-heading h3 { width: 100%; }
  h4 { font-size: 16px; margin-top: 10px; }
  .query { margin-top: 11px; }
}
</style>
