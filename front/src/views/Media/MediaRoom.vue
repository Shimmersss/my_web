<template>
  <div class="station-width cine-room">
    <header class="room-heading">
      <h1 class="station-title">放映馆</h1>
      <nav class="room-tabs" aria-label="放映馆栏目">
        <button v-for="tab in tabs" :key="tab.id" :aria-current="active === tab.id ? 'page' : undefined" @click="active = tab.id">
          <CineIcon :name="tab.icon" />{{ tab.name }}
        </button>
      </nav>
      <button v-if="active === 'library'" class="cine-action primary create" :disabled="!library.quota" @click="open()">
        <CineIcon name="add" :size="21" />新建剧集
      </button>
    </header>
    <CachePanel :cache="cache" :quota="library.quota" />
    <TransferQueue :transfers="transfers" :series="library.series" />
    <p v-if="error" role="alert" class="cine-error"><span>{{ error }}</span><button @click="refresh">重试</button></p>
    <p v-if="progressError && !player" role="alert" class="cine-error"><span>{{ progressError }}</span><button @click="shelf.dismissProgressErrors">知道了</button></p>
    <div v-show="active === 'library'">
      <PremiereStage :resume="ongoing[0]" :compact="!!library.series.length" @play="start" />
      <LibraryShelf :series="library.series" :continued="ongoing.slice(1)" :loading="loading" :quota="library.quota"
        @open="open" @play="start" @refresh="refresh" @import="files => open(null, files)" @discover="active = 'discover'" />
    </div>
    <SearchDesk v-if="visited" :cache="cache" :client="media" v-show="active === 'discover'" :visible="active === 'discover'" :root="auth.isRoot"
      :busy="bookmarking" :saved="saved" @save="saveLink" @build="build" />
    <BookmarksShelf v-if="active === 'bookmarks'" :bookmarks="library.bookmarks" :busy="bookmarking" :loading="loading"
      @save="saveLink" @remove="removeLink" @refresh="refresh" @discover="active = 'discover'" @build="build" />
    <SeriesPanel v-if="panel" :initial-id="panel.id" :initial-files="panel.files" :initial-source="panel.source" @created="active = 'library'"
      :root="auth.isRoot" :shelf="shelf" :transfers="transfers" @close="panel = null" @play="start" @notice="announce" />
    <div role="status" class="messages"><p v-if="notice"><CineIcon name="check" />{{ notice }}</p></div>
    <PlayerDialog v-if="playingSeries" :cache="cache" ref="playerDialog" :series="playingSeries" :initial="player.episode" :playback="media.playback"
      :progress-error="progressError" :native-locked="transfers.nativeLocked.value" @close="player = null" @progress="shelf.persist" @change="player.episode = $event" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useLibrary } from './useLibrary'
import { playbackExit } from './playbackExit'
import CineIcon from './CineIcon.vue'
import PremiereStage from './PremiereStage.vue'
import PlayerDialog from './PlayerDialog.vue'
import LibraryShelf from './LibraryShelf.vue'
import SeriesPanel from './SeriesPanel.vue'
import TransferQueue from './TransferQueue.vue'
import CachePanel from './CachePanel.vue'
import { useVideoCache } from './useVideoCache'
import { useTransfers } from './useTransfers'
import SearchDesk from './SearchDesk.vue'
import BookmarksShelf from './BookmarksShelf.vue'
import { mediaFor } from '@/api/media'
import { externalLink, messageFor, reel, resumeFor } from './catalogue'

const emit = defineEmits(['recheck'])
const auth = useAuthStore()
const router = useRouter()
const owner = computed(() => auth.isLoggedIn && !auth.isMatchmakingTrial)
const tabs = [
  { id: 'library', name: '片库', icon: 'library' },
  { id: 'discover', name: '全网搜索', icon: 'explore' },
  { id: 'bookmarks', name: '收藏夹', icon: 'bookmark' }
]
const active = ref('library')
const player = ref(null)
const playerDialog = ref()
const panel = shallowRef(null)
const notice = ref('')
let noteTimer
function announce(text) {
  clearTimeout(noteTimer)
  notice.value = text
  noteTimer = setTimeout(() => { notice.value = '' }, 3800)
}
function open(series, files = []) {
  panel.value = { id: series?.id, files }
}
function build(source) {
  if (!source) return
  if (!library.quota) { announce('请先重新读取片库，再用资料建剧集。'); return }
  panel.value = { source, files: [] }
}
function start(series, episode) {
  panel.value = null
  player.value = { id: series.id, episode: episode.id, sample: series.sample, remote: series.remote ? series : null }
}
const media = mediaFor(auth.user.id, () => {
  if (!shelf.signal.aborted) {
    shelf.dispose()
    emit('recheck')
  }
})
const shelf = useLibrary(media)
const { error, loading, library, refresh, progressError } = shelf
const transfers = useTransfers(shelf, announce)
const cache = useVideoCache(shelf, announce, start)
const ongoing = computed(() => library.series.map(resumeFor).filter(Boolean).sort((a,b) => b.updated - a.updated))
const playingSeries = computed(() => {
  if (!player.value) return null
  if (player.value.sample) return reel
  if (player.value.remote) return player.value.remote
  const series = library.series.find(item => item.id === player.value.id)
  return series?.episodes.some(ep => ep.id === player.value.episode) ? series : null
})
watch(playingSeries, value => {
  if (!value && player.value && !shelf.signal.aborted) {
    player.value = null
    announce('分集已移除或分享已取消。')
  }
})
watch(() => auth.user?.id, () => shelf.dispose(), { flush: 'sync' })
const visited = ref(false)
watch(active, value => { if (value === 'discover') visited.value = true })
const bookmarking = reactive(new Set())
const saved = computed(() => new Set(library.bookmarks.map(b => externalLink(b.url))))
async function changeLink(item, remove, complete) {
  const link = externalLink(item.url)
  if (bookmarking.has(link)) { complete?.('该链接正在处理。'); return }
  bookmarking.add(link)
  try {
    const result = remove ? await media.removeBookmark(item.id, shelf.signal) : await media.bookmark(item, shelf.signal)
    if (shelf.signal.aborted) return
    shelf.updateBookmark(remove ? item : result, remove)
    announce(remove ? '已从收藏夹移除' : '已保存到收藏夹')
    complete?.()
  } catch (error) {
    if (shelf.signal.aborted) return
    if (complete) complete(messageFor(error))
    else announce(messageFor(error))
  } finally { bookmarking.delete(link) }
}
function saveLink(item, done) { return changeLink(item, false, done) }
function removeLink(item) { return changeLink(item, true) }
function stopLeaving(e) {
  if (!transfers.rows.some(row => row.file)) return
  e.preventDefault()
  e.returnValue = ''
}
const waitForPlayback = playbackExit(router, shelf, () => playerDialog.value, () =>
  window.confirm('尚未确认观看进度已同步，离开后可能无法从当前位置继续。仍要离开吗？'))
function leave(to) {
  if (!owner.value || shelf.signal.aborted) return
  if (transfers.rows.some(row => row.file)
    && !window.confirm('离开放映馆将中断上传。已传分块保留 24 小时，排队中的文件需要重新选择。确定离开吗？')) return false
  return waitForPlayback(to)
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate((to, from) => to.query.taskId !== from.query.taskId ? leave(to) : undefined)
onMounted(() => {
  if (owner.value) refresh()
  window.addEventListener('beforeunload', stopLeaving)
})
onBeforeUnmount(() => {
  clearTimeout(noteTimer)
  window.removeEventListener('beforeunload', stopLeaving)
})
</script>

<style scoped>
.room-heading, .room-tabs, .room-tabs button { display: flex; align-items: center; }
.room-heading { gap: clamp(20px, 4vw, 54px); margin-bottom: clamp(18px, 2.1vw, 28px); flex-wrap: wrap; }
.room-tabs { gap: clamp(4px, .9vw, 16px); }
.room-tabs button { gap: 7px; padding: 8px 14px; min-height: 43px; color: var(--desk-muted); font-size: 15px; border-radius: 12px; }
.room-tabs button[aria-current=page] { color: var(--desk-text); background: var(--desk-soft); font-weight: 600; }
.room-tabs button:hover { color: var(--desk-accent); }
.cine-error { margin-bottom: 16px; }
.create { margin-left: auto; }
.messages {
  position: fixed; bottom: max(22px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%);
  z-index: 100; pointer-events: none; width: max-content; max-width: calc(100vw - 30px);
}
.messages p {
  display: flex; align-items: center; gap: 10px; border: 1px solid var(--desk-border);
  background: var(--desk-surface); color: var(--desk-text); border-radius: 14px; padding: 13px 18px;
  box-shadow: var(--desk-shadow-raised); font-size: 14px;
}
@media (max-width: 720px) {
  .room-heading { gap: 12px; }
  .room-tabs { order: 3; width: 100%; }
  .room-tabs button { padding-inline: 8px; justify-content: center; flex: 1 1 auto; font-size: 14px; }
}
@media (max-width: 355px) {
  .room-tabs button { gap: 5px; padding-inline: 6px; }
}
</style>
