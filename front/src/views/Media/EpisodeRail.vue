<template>
  <aside class="playlist" aria-label="选集">
    <div class="list-summary">
      <h3>选集 <small>{{ series.episodes.length }}</small></h3>
      <label v-if="series.episodes.length > 1"><input v-model="continuous" type="checkbox" /> 自动连播</label>
    </div>
    <SeasonSelect v-model="season" class="find-episode" :index="seasons" />
    <input v-if="series.episodes.length > 8" class="find-episode" type="search" aria-label="查找分集"
      :placeholder="season && season !== 'unknown' ? '本季集号或标题' : '集数或分集标题'" v-model="query" maxlength="100" />
    <p v-if="season" class="order-tip" role="status">选中 {{ playlist.length }} 集，连播仍按片库顺序。</p>
    <p role="status" v-if="!playlist.length" class="no-results">没有匹配的分集。</p>
    <EpisodePages player :windowed="windowed" :count="playlist.length" @turn="page = $event" />
    <ol ref="list" v-if="playlist.length" :start="windowed.start + 1">
      <li v-for="item in windowed.items" :key="item.id">
        <button :aria-current="item.id === selected ? 'true' : undefined" @click="$emit('select', item)">
          <span class="index">{{ pad(item.order) }}</span>
          <span>
            <strong>{{ item.title }}</strong>
            <small><template v-if="seasons.marks.has(item)">{{ seasons.marks.get(item).code }} · </template>{{ episodeInfo(item) }}</small>
          </span>
          <CineIcon v-if="item.id === selected" :name="playing ? 'pause' : 'play'" :size="15" />
          <CineIcon v-else-if="item.progress?.finished" name="check" :size="16" />
        </button>
      </li>
    </ol>
  </aside>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { duration, elapsed, pad, position, size } from './catalogue'
import { episodeWindow, pageSize } from './episodeWindow'
import { seasonEpisodes, seasonIndex } from './seasons'
import SeasonSelect from './SeasonSelect.vue'
import EpisodePages from './EpisodePages.vue'
import CineIcon from './CineIcon.vue'
const props = defineProps({ series: { type: Object, required: true }, selected: String, playing: Boolean, finished: Boolean })
defineEmits(['select'])
const continuous = defineModel('continuous', { type: Boolean })
const list = ref()
const query = ref('')
const season = ref('')
const seasons = computed(() => seasonIndex(props.series.episodes))
const playlist = computed(() => seasonEpisodes(seasons.value, season.value, props.series.episodes.length > 8 ? query.value : ''))
const activePage = computed(() => Math.floor(Math.max(0, playlist.value.findIndex(ep => ep.id === props.selected)) / pageSize) + 1)
const page = ref(activePage.value)
const windowed = computed(() => episodeWindow(playlist.value, page.value))

function episodeInfo(item) {
  if (item.id === props.selected) return props.finished ? '已播完' : props.playing ? '正在播放' : '当前集'
  const len = duration(item)
  if (position(item)) return '看到 ' + elapsed(position(item))
  return len ? elapsed(len) : size(item.bytes)
}
function focusCurrent() {
  const button = list.value?.querySelector('[aria-current=true]')
  if (button) list.value.scrollTop = Math.max(0, button.offsetTop - list.value.clientHeight / 2)
}
function resetPage() {
  page.value = query.value ? 1 : activePage.value
  nextTick(focusCurrent)
}
watch(() => props.selected, () => {
  query.value = ''
  if (season.value && !playlist.value.some(item => item.id === props.selected)) season.value = ''
  resetPage()
})
watch(season, () => { query.value = ''; resetPage() })
watch(query, resetPage)
watch(page, () => { if (list.value) list.value.scrollTop = 0 })
onMounted(focusCurrent)
</script>

<style scoped>
.list-summary, .list-summary label { display: flex; align-items: center; }
.list-summary { justify-content: space-between; }
.playlist :is(button, select, input) { scroll-margin-top: 70px; }
.playlist :focus-visible { outline: 2px solid var(--light); outline-offset: 2px; }
.playlist { border-left: 1px solid #ffffff20; min-width: 0; display: flex; flex-direction: column; background: #101925; }
.list-summary { padding: 21px 18px 14px; gap: 7px; font-size: 15px; }
.list-summary small { margin-left: 4px; font-weight: 400; color: var(--muted); }
.list-summary label { cursor: pointer; font-size: 13px; gap: 6px; min-height: 32px; color: var(--muted); }
.list-summary input { accent-color: #ffcca9; }
.find-episode {
  margin: 0 16px 12px; background: #09101a; color: white; border-radius: 9px;
  border: 1px solid #ffffff2c; min-height: 42px; min-width: 0; padding: 7px 12px; font-size: 16px;
}
.order-tip { margin: 0 16px 10px; font-size: 12px; line-height: 1.5; color: var(--muted); }
.no-results { padding: 9px 19px; color: var(--muted); font-size: 14px; }
ol { max-height: min(66dvh, 660px); overflow-y: auto; padding: 0 10px 14px; position: relative; }
li + li { margin-top: 3px; }
li button {
  border-radius: 12px; display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; gap: 8px;
  align-items: center; width: 100%; text-align: left; padding: 12px;
}
li button[aria-current] { background: #fff0dc14; color: var(--light); }
li button:focus-visible { outline-offset: -2px; }
li strong { font-size: 14px; font-weight: 500; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
li small { display: block; font-size: 12px; margin-top: 4px; color: var(--muted); }
.index { font-size: 13px; font-variant-numeric: tabular-nums; }
@media (hover: hover) { li button:hover { background: #ffffff14; } }
@media (max-width: 900px) {
  .playlist { border: 0; border-top: 1px solid #ffffff20; }
  ol { max-height: 40dvh; }
}
</style>
