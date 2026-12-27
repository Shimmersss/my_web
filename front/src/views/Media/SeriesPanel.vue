<template>
  <DialogFrame :busy="busy" labelledby="series-panel-title" @close="close">
    <div class="panel" ref="panel">
      <header>
        <h2 class="cine-h2" tabindex="-1" ref="heading" id="series-panel-title">{{ headingText }}</h2>
        <button class="cine-icon-button" :disabled="busy" aria-label="关闭剧集窗口" @click="close"><CineIcon name="close" :size="22" /></button>
      </header>
      <p v-if="problem" role="alert" class="cine-error" ref="alert">{{ problem }}</p>

      <form v-if="mode === 'new' || mode === 'edit'" @submit.prevent="commitSeries">
        <fieldset :disabled="busy">
          <SourceCredit v-if="reference" :source="reference" :creating="mode === 'new'" />
          <div class="metadata">
            <div class="fields">
              <label class="cine-field">名称
                <input v-model="draft.title" ref="titleInput" required maxlength="100" placeholder="输入片名或剧名" />
              </label>
              <p v-if="duplicate" class="cine-note" role="status">片库已有同名作品《{{ duplicate.title }}》。{{ mode === 'new' ? '继续保存会另建一部。' : '可以另选名称以便区分。' }}</p>
              <label class="cine-field">分类
                <select v-model="draft.kind">
                  <option v-for="(value, key) in kinds" :key="key" :value="key">{{ value }}</option>
                </select>
              </label>
            </div>
            <CoverPicker :key="mode" ref="coverPicker" :series="mode === 'edit' ? series : undefined"
              :files="files" :native-locked="nativeLocked" :quota="quota" @change="selectedCover = $event" />
          </div>
          <label class="cine-field">{{ reference ? '备注' : '简介' }}
            <textarea v-model="draft.description" maxlength="2000" rows="2"
              :placeholder="reference ? '写下自己的观看计划或说明（选填）' : '简要介绍这部作品（选填）'"></textarea>
          </label>
          <label class="cine-field">标签
            <input v-model="draft.tags" maxlength="240" placeholder="用逗号分隔，最多 8 个（选填）" />
          </label>
          <label v-if="root && !(reference && mode === 'new')" class="share">
            <input type="checkbox" v-model="draft.shared" @change="accepted = false" />
            <span>站内分享<small class="cine-caption">其他普通登录用户可以播放和查看整部剧集，不能修改。</small></span>
          </label>
          <p v-else class="private cine-caption"><CineIcon name="lock" :size="15" />仅自己可见</p>
          <BatchInput v-if="mode === 'new'" v-model="files" :initial="initialFiles" ref="picker" :native-locked="nativeLocked || coverPicker?.reading" :quota="quota" :available="available" :remaining="remaining" />
          <p v-if="draft.shared" class="cine-note">请确认拥有站内分享权限。分享后登录用户可以访问原媒体。</p>
          <label v-if="confirmShare" class="share">
            <input type="checkbox" required v-model="accepted" />
            <span>我有权分享本作品，并同意展示来源名称、原名和许可
              <small class="cine-caption">请核对原名、备注、封面和媒体。已识别的公开目录原页会一并展示，其他手填地址仅自己可见。</small>
            </span>
          </label>
        </fieldset>
        <div class="actions">
          <button v-if="mode === 'edit'" type="button" class="cine-bare danger" :disabled="busy || transferring" @click="change('removeSeries')">
            <CineIcon name="trash" :size="16" />删除剧集
          </button>
          <button type="button" class="cine-action back" :disabled="busy" @click="back">取消</button>
          <button type="submit" class="cine-action primary" :disabled="busy || coverPicker?.reading || !!picker?.problem || (confirmShare && !accepted)">
            {{ busy ? '处理中…' : mode === 'edit' ? '保存修改' : files.length ? '保存并上传 ' + files.length + ' 集' : reference ? '保存私有剧集' : '保存剧集' }}
          </button>
        </div>
      </form>

      <template v-else-if="mode === 'view' && series">
        <div v-if="!arranging" class="metadata overview">
          <CoverArt :series="series" />
          <div class="details">
            <p class="cine-caption">{{ kindTitle(series.kind) }} · {{ series.episodes.length }} 集 · {{ series.shared ? '站内分享' : '仅自己可见' }}</p>
            <div v-if="series.tags.length" class="tags"><span v-for="tag in series.tags" :key="tag">{{ tag }}</span></div>
            <div class="cine-actions">
              <button v-if="series.episodes.length" class="cine-action primary" :disabled="busy" @click="play(resume || series.episodes[0])">
                <CineIcon name="play" :size="15" />{{ resume ? '继续观看' : '开始播放' }}
              </button>
              <button v-if="series.mine" class="cine-action" :disabled="busy || transfers.needsOriginal(key)" @click="change('upload')"><CineIcon name="upload" />上传分集</button>
              <button v-if="series.mine" class="cine-bare" :disabled="busy" @click="change('edit')"><CineIcon name="edit" :size="16" />编辑</button>
            </div>
            <p v-if="series.mine && transfers.needsOriginal(key)" class="cine-note">请先到上传列表续传或移除本剧待核对的文件。</p>
          </div>
        </div>
        <p v-if="series.description && !arranging" class="summary">{{ series.description }}</p>
        <SourceCredit v-if="reference && !arranging" :source="reference" class="work-source" />
        <EpisodeGuide v-if="guide && !arranging" :key="reference.url" :url="reference.url" :source="guide"
          :index="seasons" :client="media" @play="play" />
        <div class="episode-label">
          <h3>分集<span v-if="arranging || windowed.pages > 1"> · {{ episodes.length }}</span></h3>
          <button v-if="series.mine && series.episodes.length > 1" class="cine-bare" :aria-pressed="arranging" :disabled="busy" @click="toggleOrdering">
            <CineIcon name="list" />{{ arranging ? '完成调序' : '调整顺序' }}
          </button>
        </div>
        <p v-if="transferring" class="cine-note">有文件在上传列表中，完成或取消后可删除剧集。</p>
        <div v-if="arranging" class="ordering">
          <form v-if="series.episodes.length > 2" class="quick-move" @submit.prevent="move(origin - 1, target - origin)">
            <label>将第
              <input type="number" v-model.number="origin" aria-label="原集数" min="1" :max="series.episodes.length" required />
              集
            </label>
            <label>移到第
              <input type="number" v-model.number="target" aria-label="目标集数" min="1" :max="series.episodes.length" required />
              集
            </label>
            <button class="cine-action" :disabled="busy || origin === target">移动</button>
          </form>
          <p class="cine-caption">拖动分集或用箭头调整顺序，每次移动自动保存。<template v-if="windowed.pages > 1">输入集数可以跨组移动。</template></p>
        </div>
        <template v-else>
          <SeasonSummary :index="seasons" />
          <div class="local-filter">
            <SeasonSelect v-model="season" :index="seasons" class="cine-select" />
            <label v-if="series.episodes.length > 8" class="cine-query">
              <CineIcon name="search" />
              <input type="search" aria-label="筛选分集" :placeholder="season && season !== 'unknown' ? '本季集号、标题或简介' : '集数、标题或简介'"
                v-model="episodeQuery" maxlength="100" />
            </label>
          </div>
          <p v-if="season" role="status" class="cine-hidden">已筛选 {{ episodes.length }} 集，播放仍按片库顺序。</p>
        </template>
        <EpisodePages ref="pages" :windowed="windowed" :count="episodes.length" :busy="busy" @turn="turnPage" />
        <p v-if="!series.episodes.length" class="cine-note">{{ series.mine ? '选择「上传分集」添加视频或音频。' : '还未添加分集。' }}</p>
        <p v-else-if="!episodes.length" class="cine-note" role="status">没有匹配的分集。</p>
        <ol v-else class="episodes" :start="windowed.start + 1">
          <li v-for="item in windowed.items" :key="item.id" :data-ep="item.id"
            :draggable="arranging && !busy" :class="{ moving: dragged === item.id, destination: over === item.id }"
            @dragstart="drag($event, item)" @dragover="hover($event, item)" @drop.prevent="drop(item)" @dragend="endDrag">
            <button class="ep" :disabled="busy" @click="play(item)" :aria-label="'播放' + episodeTitle(item)">
              <span class="order">{{ pad(item.order) }}</span>
              <span class="ep-caption">
                <strong>{{ item.title }}</strong>
                <span v-if="item.description" class="cine-caption">{{ item.description }}</span>
                <span class="cine-caption facts">
                  <span v-if="seasons.marks.has(item)" class="episode-code" :class="{ duplicate: seasons.marks.get(item).duplicate }">
                    {{ seasons.marks.get(item).code }}{{ seasons.marks.get(item).duplicate ? ' · 重号' : '' }}
                  </span>
                  <span class="format">
                    <CineIcon :name="item.mime.startsWith('audio/') ? 'audio' : 'film'" :size="14" />
                    <template v-if="duration(item)">{{ elapsed(duration(item)) }}</template>
                  </span>
                  <span>{{ size(item.bytes) }}</span>
                  <span v-if="item.progress" class="progress">{{ item.progress.finished ? '已看完' : '看到 ' + elapsed(position(item)) }}</span>
                </span>
              </span>
            </button>
            <div v-if="arranging" class="tools">
              <button class="cine-icon-button" :disabled="busy || item.order === 1" :aria-label="'上移第 ' + item.order + ' 集'" @click="move(item.order - 1,-1)"><CineIcon name="up" /></button>
              <button class="cine-icon-button" :disabled="busy || item.order === series.episodes.length" :aria-label="'下移第 ' + item.order + ' 集'" @click="move(item.order - 1,1)"><CineIcon name="down" /></button>
            </div>
            <div v-else class="tools">
              <button v-if="item.progress" class="cine-icon-button" title="清除观看记录" :disabled="busy" :aria-label="'清除第 ' + item.order + ' 集观看记录'" @click="change('clear', item)">
                <CineIcon name="refresh" :size="16" />
              </button>
              <button v-if="series.mine" class="cine-icon-button" :aria-label="'编辑第 ' + item.order + ' 集'" :disabled="busy" @click="change('episode', item)">
                <CineIcon name="edit" :size="17" />
              </button>
            </div>
          </li>
        </ol>
        <button v-if="windowed.pages > 1" type="button" class="cine-action more" :disabled="busy"
          @click="nextGroup">{{ windowed.current === windowed.pages ? '返回分集导航' : '查看下一组' }}</button>
        <p class="cine-hidden" role="status">{{ status }}</p>
      </template>

      <form v-else-if="mode === 'upload' && series" @submit.prevent="addEpisodes">
        <p>添加到《{{ series.title }}》</p>
        <p v-if="transfers.needsOriginal(key)" class="cine-note">请先到上传列表续传或移除本剧待核对的文件。</p>
        <BatchInput v-model="files" ref="picker" :existing="series.episodes" :native-locked="nativeLocked || transfers.needsOriginal(key)" :remaining="remaining" :quota="quota" :available="available" />
        <div class="actions">
          <button type="button" class="cine-action back" @click="back">返回</button>
          <button type="submit" class="cine-action primary" :disabled="!files.length || !!picker?.problem || transfers.needsOriginal(key)">上传 {{ files.length || '' }} 集</button>
        </div>
      </form>

      <form v-else-if="mode === 'episode'" @submit.prevent="commitEpisode">
        <fieldset :disabled="busy">
          <label class="cine-field">单集标题<input v-model="draft.title" maxlength="100" ref="titleInput" required aria-describedby="episode-naming" /></label>
          <p class="cine-caption" id="episode-naming">在标题里写上 S02E03 或第二季第三集，即可按季筛选。播放顺序保持不变。</p>
          <label class="cine-field">单集简介<textarea v-model="draft.description" maxlength="2000" rows="5" aria-describedby="chapter-tip"></textarea></label>
          <p class="cine-caption" id="chapter-tip">可写入章节，每行一个时间和标题，如「00:00 序幕」「01:08:30 尾声」。播放时可按章节跳转或循环。</p>
          <p v-if="preview.chapters.length || preview.excluded" class="cine-caption" role="status">
            已识别 {{ preview.chapters.length }} 个章节<span v-if="preview.excluded">，{{ preview.excluded }} 处时间重复或超出时长，保留为文字</span>。
          </p>
        </fieldset>
        <div class="actions">
          <button type="button" class="cine-bare danger" :disabled="busy" @click="change('removeEpisode', editing)">删除本集</button>
          <button type="button" class="cine-action back" :disabled="busy" @click="back">取消</button>
          <button type="submit" class="cine-action primary" :disabled="busy">保存修改</button>
        </div>
      </form>

      <div v-else-if="series" class="verify">
        <p v-if="mode === 'removeSeries'">将永久删除《{{ series.title }}》及其中的 {{ series.episodes.length }} 集、封面和观看记录。此操作无法撤销。</p>
        <p v-else-if="mode === 'clear'">清除自己在《{{ editing.title }}》的观看进度？下次将从头开始。</p>
        <p v-else>将永久删除《{{ editing.title }}》的媒体文件和观看记录。其余分集将自动调序。</p>
        <div class="actions">
          <button class="cine-action back" :disabled="busy" @click="back">取消</button>
          <button class="cine-action danger" :disabled="busy" @click="confirmRemoval">{{ mode === 'clear' ? '确认清除' : '确认删除' }}</button>
        </div>
      </div>
    </div>
  </DialogFrame>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cleanTitle, duration, elapsed, episodeTitle, kinds, kindTitle, messageFor, pad, parseTags, position, resumeFor, size } from './catalogue'
import { seasonEpisodes, seasonIndex } from './seasons'
import { episodeWindow, pageSize } from './episodeWindow'
import EpisodePages from './EpisodePages.vue'
import { guideSource } from './episodeGuide'
import { chapterSheet } from './chapters'
import SeasonSelect from './SeasonSelect.vue'
import SeasonSummary from './SeasonSummary.vue'
import EpisodeGuide from './EpisodeGuide.vue'
import CoverPicker from './CoverPicker.vue'
import SourceCredit from './SourceCredit.vue'
import { sameTitle, trimInput } from './discovery'
import BatchInput from './BatchInput.vue'
import CineIcon from './CineIcon.vue'
import CoverArt from './CoverArt.vue'
import DialogFrame from './DialogFrame.vue'

const props = defineProps({
  initialId: String, initialFiles: Array, initialSource: Object, root: Boolean,
  shelf: { type: Object, required: true }, transfers: { type: Object, required: true }
})
const emit = defineEmits(['close','play','notice','created'])
const { media, library, refresh, setSeries, deleteLocal, persist } = props.shelf
const { available, rows, enqueue, nativeLocked } = props.transfers
const lifetime = new AbortController()
const { signal } = lifetime
const quota = computed(() => library.quota)
const key = ref(props.initialId)
const series = computed(() => library.series.find(item => item.id === key.value))
const transferring = computed(() => rows.some(job => job.seriesId === key.value))
const remaining = computed(() => {
  const total = library.series.reduce((n,s) => n + (s.mine ? s.episodes.length : 0), rows.length)
  const siblings = (series.value?.episodes.length || 0) + rows.filter(job => job.seriesId === key.value).length
  return Math.max(0, Math.min(500 - siblings, 1200 - total))
})
const resume = computed(() => resumeFor(series.value)?.ep)
const mode = ref(key.value ? 'view' : 'new')
const editing = ref()
const files = ref([])
const blank = () => ({ title: '', kind: 'series', tags: '', description: '', shared: false })
const draft = ref(blank())
const preview = computed(() => chapterSheet(draft.value.description, duration(editing.value || {})))
if (props.initialSource) draft.value.title = trimInput(props.initialSource.title, 100)
const duplicate = computed(() => sameTitle(library.series, draft.value.title, key.value))
const reference = computed(() => series.value?.source || props.initialSource)
const guide = computed(() => guideSource(reference.value?.url))
const accepted = ref(false)
const confirmShare = computed(() => props.root && reference.value && mode.value === 'edit' && !series.value?.shared && draft.value.shared)
const busy = ref(false)
const arranging = ref(false)
const episodeQuery = ref('')
const season = ref('')
const seasons = computed(() => seasonIndex(series.value?.episodes || []))
const allEpisodes = computed(() => series.value?.episodes || [])
const filtered = computed(() => seasonEpisodes(seasons.value, season.value, allEpisodes.value.length > 8 ? episodeQuery.value : ''))
const episodes = computed(() => arranging.value ? allEpisodes.value : filtered.value)
const page = ref(1)
const pages = ref()
const windowed = computed(() => episodeWindow(episodes.value, page.value))
const origin = ref(1)
const target = ref(2)
const dragged = ref(null)
const over = ref(null)
const problem = ref('')
const status = ref('')
const panel = ref()
const heading = ref()
const titleInput = ref()
const alert = ref()
const coverPicker = ref()
const picker = ref()
const selectedCover = ref()
const headingText = computed(() => ({
  new: key.value ? '完善剧集' : props.initialSource ? '用资料建剧集' : '新建剧集', edit: '编辑剧集', view: series.value?.title,
  episode: '编辑第 ' + editing.value?.order + ' 集', upload: '上传分集', clear: '清除观看记录',
  removeSeries: '删除整部剧集', removeEpisode: '删除分集'
})[mode.value])
watch(files, batch => {
  if (mode.value !== 'new' || !batch.length || draft.value.title) return
  draft.value.title = cleanTitle(batch[0].name)
  if (batch.every(f => /\.(mp3|m4a|wav|ogg)$/i.test(f.name))) draft.value.kind = 'audio'
})
watch(series, item => { if (key.value && !item && !busy.value) emit('close') })
watch(season, () => { episodeQuery.value = '' })
watch([episodeQuery, season], () => { page.value = 1 })
watch(() => windowed.value.pages, count => { page.value = Math.min(page.value, count) })
onMounted(() => { if (mode.value === 'new' && !props.initialSource) titleInput.value?.focus({ preventScroll: true }) })
onBeforeUnmount(() => lifetime.abort())

function toggleOrdering() {
  // Anchor the group to the same episode when switching between a filtered
  // season and the complete order. Page numbers in the two lists differ.
  const id = windowed.value.items[0]?.id
  arranging.value = !arranging.value
  const index = episodes.value.findIndex(item => item.id === id)
  turnPage(Math.floor(Math.max(0, index) / pageSize) + 1)
  if (arranging.value) nextTick(() => { if (panel.value) panel.value.parentElement.scrollTop = 0 })
}
function turnPage(n) {
  page.value = n
  if (arranging.value) {
    origin.value = windowed.value.start + 1
    target.value = Math.min(origin.value + 1, episodes.value.length)
    if (target.value === origin.value) target.value = Math.max(1, origin.value - 1)
  }
}
async function nextGroup() {
  if (windowed.value.current === windowed.value.pages) return pages.value?.focus()
  turnPage(windowed.value.current + 1)
  await nextTick()
  const first = panel.value?.querySelector('.episodes .ep')
  first?.focus({ preventScroll: true })
  first?.scrollIntoView({ block: 'center' })
}

function close() { if (!busy.value) emit('close') }
function back() { if (mode.value === 'new') close(); else change('view') }
function play(item) { emit('play', series.value, item) }
function change(next, item) {
  mode.value = next
  editing.value = item
  problem.value = ''
  arranging.value = false
  files.value = []
  draft.value = blank()
  accepted.value = false
  selectedCover.value = undefined
  if (next === 'edit') {
    const { title, kind, tags, description, shared } = series.value
    draft.value = { title, kind, description, shared, tags: tags.join('，') }
  }
  if (next === 'episode') draft.value = { title: item.title, description: item.description }
  nextTick(() => {
    if (panel.value) panel.value.parentElement.scrollTop = 0
    const target = titleInput.value || heading.value
    target?.focus({ preventScroll: true })
  })
}
function complain(text) {
  problem.value = text
  nextTick(() => alert.value?.scrollIntoView({ block: 'nearest' }))
}
async function perform(action) {
  if (busy.value || signal.aborted) return
  busy.value = true
  problem.value = ''
  try { await action(); return !signal.aborted }
  catch (error) { if (!signal.aborted) complain(messageFor(error)) }
  finally { busy.value = false }
}
function commitSeries() {
  if (picker.value?.problem || coverPicker.value?.reading) return
  if (confirmShare.value && !accepted.value) return complain('请先核对并确认分享权限。')
  const tags = parseTags(draft.value.tags)
  if (!draft.value.title.trim()) return complain('请填写名称。')
  if (tags.length > 8 || tags.some(tag => tag.length > 20)) return complain('标签最多 8 个，每个标签不能超过 20 字。')
  perform(async () => {
    const fields = { ...draft.value, title: draft.value.title.trim(), tags }
    if (!key.value && props.initialSource) {
      fields.source = props.initialSource
      fields.shared = false
    }
    if (confirmShare.value) fields.confirmSourceShare = true
    if (fields.shared && key.value && !series.value?.shared && selectedCover.value !== undefined) {
      // Apply an intended cover change while private, before publishing.
      const privateSeries = await media.saveCover(key.value, selectedCover.value, signal)
      if (signal.aborted) return
      setSeries(privateSeries)
      selectedCover.value = undefined
    }
    let saved = await media.saveSeries(key.value, fields, signal)
    if (signal.aborted) return
    key.value = saved.id
    setSeries(saved)
    if (selectedCover.value || (selectedCover.value === null && saved.coverUrl)) {
      try {
        saved = await media.saveCover(key.value, selectedCover.value, signal)
        if (signal.aborted) return
        setSeries(saved)
      } catch (reason) {
        if (!signal.aborted) complain('剧集信息已保存，封面未更新。' + messageFor(reason))
        return
      }
    }
    if (mode.value === 'new' && props.initialSource) emit('created')
    if (files.value.length) addEpisodes()
    else {
      change('view')
      status.value = '剧集已保存'
      refresh()
    }
  })
}
function addEpisodes() {
  if (!files.value.length || picker.value?.problem) return
  enqueue(key.value, files.value)
  emit('close')
}
function commitEpisode() {
  if (!draft.value.title.trim()) return complain('请填写标题。')
  perform(async () => {
    setSeries(await media.updateEpisode(key.value, editing.value.id, draft.value, signal))
    if (!signal.aborted) change('view')
  })
}
function drag(e, item) {
  if (!arranging.value || busy.value) { e.preventDefault(); return }
  dragged.value = item.id
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('application/x-episode-order', String(item.order))
}
function hover(e, item) {
  if (!dragged.value) return
  e.preventDefault()
  over.value = item.id === dragged.value ? null : item.id
  e.dataTransfer.dropEffect = 'move'
}
function endDrag() { dragged.value = over.value = null }
function drop(item) {
  if (!dragged.value) return
  const from = series.value.episodes.findIndex(ep => ep.id === dragged.value)
  const to = series.value.episodes.findIndex(ep => ep.id === item.id)
  endDrag()
  if (from >= 0 && to >= 0) move(from, to - from)
}
async function move(index, direction) {
  const ids = series.value.episodes.map(item => item.id)
  if (!arranging.value || !Number.isInteger(direction) || !direction || !ids[index] || !ids[index + direction]) return
  const id = ids.splice(index, 1)[0]
  ids.splice(index + direction, 0, id)
  const moved = await perform(async () => {
    setSeries(await media.reorder(key.value, ids, signal))
    if (signal.aborted) return
    page.value = Math.floor((index + direction) / pageSize) + 1
    origin.value = index + direction + 1
    target.value = index + 1
    status.value = '已移动到第 ' + (index + direction + 1) + ' 集'
  })
  // perform() disables every action until the reorder settles. Restore focus only after reenabling them.
  if (!moved) return
  await nextTick()
  const row = Array.from(panel.value?.querySelectorAll('[data-ep]') || []).find(el => el.dataset.ep === id)
  const same = row?.querySelectorAll('.tools button')[direction > 0 ? 1 : 0]
  const focus = Math.abs(direction) > 1 || same?.disabled ? row?.querySelector('.ep') : same
  focus?.focus()
}
function confirmRemoval() {
  perform(async () => {
    if (mode.value === 'removeSeries') {
      if (transferring.value) return complain('请先完成或取消该剧集的待上传文件。')
      await media.deleteSeries(key.value, signal)
      if (signal.aborted) return
      deleteLocal(key.value)
      emit('notice', '已删除剧集')
      emit('close')
    } else if (mode.value === 'removeEpisode') {
      setSeries(await media.deleteEpisode(key.value, editing.value.id, signal))
      if (signal.aborted) return
      change('view')
    } else {
      const cleared = await persist(series.value, editing.value, null)
      if (signal.aborted) return
      if (cleared === false) return complain(props.shelf.progressError.value || '未能清除这集的观看记录。')
      change('view')
    }
    refresh()
  })
}
</script>

<style scoped lang="scss">
.panel { --inset: clamp(18px, 3vw, 34px); padding: 0 var(--inset) var(--inset); }
header, .tools, .episode-label, .share, .actions, .private, .facts, li, .ep, .tags { display: flex; align-items: center; gap: 10px; }
header, .episode-label { justify-content: space-between; }
header {
  position: sticky; top: 0; z-index: 3; background: var(--desk-surface);
  padding: 17px var(--inset) 14px; margin: 0 calc(-1 * var(--inset)) 10px; align-items: flex-start;
  border-bottom: 1px solid var(--desk-border);
}
header h2 { max-height: 22vh; overflow-y: auto; text-wrap: balance; }
.panel :is(input, textarea, .cine-error, .ep, .tools button) { scroll-margin-block: 100px 90px; }
h2 { min-width: 0; margin-top: 3px; }
h2:focus { outline: 0; }
h3 { font-size: 17px; }
fieldset, .fields, form { display: grid; gap: 17px; min-width: 0; border: 0; }
.metadata { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 22px; align-items: start; }
.metadata .fields { grid-area: 1 / 2; }
.overview .sleeve { width: 100%; aspect-ratio: 16 / 9; height: auto; border-radius: 14px; }
.share { font-size: 15px; cursor: pointer; }
.share small { display: block; }
input[type=checkbox] { width: 17px; height: 17px; flex: none; }
.actions { justify-content: flex-end; flex-wrap: wrap; border-top: 1px solid var(--desk-border); padding-top: 17px; gap: 8px; }
form .actions {
  position: sticky; bottom: 0; z-index: 2; padding: 13px var(--inset);
  margin: 0 calc(-1 * var(--inset)) calc(-1 * var(--inset)); background: var(--desk-surface);
}
.verify .actions { margin-top: 22px; }
.back { margin-left: auto; }
.cine-error { margin-bottom: 15px; }
.overview { align-items: center; }
.summary { font-size: 14px; color: var(--desk-muted); white-space: pre-line; margin-top: 20px; }
.work-source { margin-top: 16px; }
.tags { flex-wrap: wrap; margin-top: 10px; gap: 6px; }
.tags span { color: var(--station-teal); background: var(--station-teal-soft); border-radius: 6px; font-size: 12px; padding: 4px 8px; }
.details .cine-actions { margin-top: 16px; }
.episode-label { margin: 22px 0 8px; }
.ordering { padding: 12px 16px; border-radius: 12px; background: var(--desk-soft); margin-bottom: 14px; }
.quick-move, .quick-move label { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 14px; }
.quick-move { margin-bottom: 10px; }
.quick-move input {
  width: 68px; appearance: auto; min-height: 40px; border-radius: 7px; background: var(--desk-surface);
  color: var(--desk-text); border: 1px solid var(--desk-border); text-align: center; font-size: 16px;
}
.local-filter { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.local-filter .cine-query { flex: 1 1 200px; }
.local-filter > * { margin-bottom: 10px; }
.more { width: 100%; margin-top: 9px; }
.episode-code { font-variant-numeric: tabular-nums; color: var(--station-teal); }
.episode-code.duplicate { color: var(--desk-accent); }
li[draggable=true], li[draggable=true] .ep { cursor: grab; }
li.moving { opacity: .5; }
li.destination { background: var(--desk-tint); box-shadow: inset 3px 0 var(--desk-accent); }
li { justify-content: space-between; border-top: 1px solid var(--desk-border); padding: 11px 0; }
.ep { flex: 1; min-width: 0; gap: 16px; text-align: left; padding: 4px; }
.ep:hover strong { color: var(--desk-accent); }
.order { flex: none; white-space: nowrap; min-width: 31px; color: var(--desk-muted); font-variant-numeric: tabular-nums; font-size: 14px; }
.ep-caption { display: grid; gap: 3px; min-width: 0; }
.ep-caption strong { font-size: 15px; }
.facts { flex-wrap: wrap; gap: 5px; }
.format { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.progress { color: var(--station-teal); }
.tools { flex: none; gap: 1px; }
@media (max-width: 610px) {
  .metadata .fields { grid-area: 1 / 1; }
  .metadata { grid-template-columns: minmax(0, 1fr); gap: 15px; }
  .overview .sleeve { max-height: 190px; }
  .overview { display: flex; flex-wrap: wrap; }
  .fields, fieldset { gap: 13px; }
  .ep { gap: 5px; }
  .order { min-width: 3ch; }
  .tools .cine-icon-button { width: 36px; }
  li { gap: 2px; }
  .facts { font-size: 12px; }
  .actions .danger:not(.cine-action) { padding-inline: 1px; margin-right: auto; }
  .actions .back { margin-left: 0; }
  .actions .cine-action { padding-inline: 11px; }
}
@media (max-width: 450px) {
  .local-filter { gap: 0; }
  .local-filter .cine-select { width: 100%; }
  .ordering { padding: 11px; }
  .quick-move { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .quick-move label { font-size: 13px; gap: 4px; }
  .quick-move input { width: 52px; }
  .quick-move button { grid-column: 1 / -1; }
}
</style>
