import { onScopeDispose, reactive, ref } from 'vue'
import { requestChannel } from '../../utils/requestChannel.js'
import { messageFor } from './catalogue.js'

/** Every workspace belongs to one signed-in account; no library or file URLs
 * are persisted in localStorage, including for the local preview. */
export function useLibrary(media) {
  const owner = new AbortController()
  const signal = owner.signal
  const reads = requestChannel(signal)
  const library = reactive({ series: [], bookmarks: [], uploads: [], copies: [], quota: null })
  const loading = ref(false)
  const error = ref('')
  const progressError = ref('')
  const writes = new Map()
  const failures = new Map()
  let version = 0
  let readProgress
  function dispose() {
    owner.abort()
    writes.clear()
    readProgress = undefined
    dismissProgressErrors()
    library.series = []
    library.bookmarks = []
    library.uploads = []
    library.copies = []
    library.quota = null
  }
  onScopeDispose(dispose)

  function invalidate() {
    version++
  }

  async function refresh() {
    if (signal.aborted) return false
    const before = version
    const read = reads.begin()
    const progressSinceRead = new Set()
    readProgress = progressSinceRead
    loading.value = true
    error.value = ''
    try {
      const latest = await media.library(read)
      if (read.aborted) return false
      // Structural changes need a new quota and queue. Playback checkpoints
      // only affect their own episode and must not starve a slow library read.
      if (version !== before) return refresh()
      const known = new Map(library.series.map(item => [item.id, item]))
      library.series = latest.series.map(series => mergeSeries(known.get(series.id), series, progressSinceRead))
      library.bookmarks = latest.bookmarks
      library.uploads = latest.uploads
      library.copies = (latest.copies || []).map(copy => {
        const current = library.copies.find(item => item.id === copy.id)
        return current?.offset > copy.offset ? current : copy
      })
      library.quota = latest.quota
      return true
    } catch (reason) {
      if (!read.aborted) error.value = messageFor(reason)
      return false
    } finally {
      if (readProgress === progressSinceRead) readProgress = undefined
      if (!read.aborted) loading.value = false
    }
  }

  function mergeSeries(current, next, progressSinceRead) {
    if (!current) return next
    // Upload completion and management requests can return in either order.
    // Never let an older mutation undo a newer episode edit, deletion or move.
    if (!progressSinceRead && next.updatedAt < current.updatedAt) return current
    const previous = new Map(current.episodes.map(item => [item.id, item]))
    for (const item of next.episodes) {
      const known = previous.get(item.id)
      if (!known) continue
      // A complete library read is authoritative once all local writes have
      // settled. A metadata response may predate the latest progress or clear.
      const local = writes.has(item.id) || progressSinceRead?.has(item.id)
      const newer = !known.progress || known.progress.updatedAt > (item.progress?.updatedAt || 0)
      if (local || (!progressSinceRead && newer)) {
        item.progress = known.progress
      }
    }
    return next
  }

  function setSeries(series) {
    if (signal.aborted) return
    invalidate()
    const i = library.series.findIndex(s => s.id === series.id)
    library.copies = library.copies.filter(item => item.seriesId !== series.id
      || series.episodes.some(episode => episode.id === item.id))
    if (i === -1) library.series.unshift(series)
    else library.series[i] = mergeSeries(library.series[i], series)
  }

  // The reservation and completion responses contain enough information
  // to keep the queue and quota current without a library GET per episode.
  function reserveUpload(upload) {
    if (signal.aborted || library.uploads.some(item => item.id === upload.id)) return
    invalidate()
    library.uploads.push(upload)
    if (library.quota) library.quota.reservedBytes += upload.bytes
  }

  function commitUpload(series, id) {
    if (signal.aborted) return
    const episode = series.episodes.find(ep => ep.id === id)
    if (!episode) throw new Error('未能核对已完成的分集，请重新读取片库。')
    const known = library.series.find(item => item.id === series.id)?.episodes.some(ep => ep.id === id)
    const index = library.uploads.findIndex(item => item.id === id)
    if (index !== -1) {
      const reservation = library.uploads.splice(index, 1)[0]
      if (library.quota) library.quota.reservedBytes = Math.max(0, library.quota.reservedBytes - reservation.bytes)
    }
    if ((!known || index !== -1) && library.quota) library.quota.usedBytes += episode.bytes
    setSeries(series)
  }

  function updateCopy(copy, removed = false) {
    if (signal.aborted) return
    const index = library.copies.findIndex(item => item.id === copy.id)
    const old = library.copies[index]
    if (!removed && old?.offset > copy.offset) return
    if (removed || !old || copy.seriesId) invalidate()
    if (old) library.copies.splice(index, 1)
    if (!removed) library.copies.unshift(copy)
    const quota = library.quota
    if (!quota) return
    if (!old && !removed && !copy.seriesId) quota.reservedBytes += copy.bytes
    if (old && !old.seriesId && (removed || copy.seriesId)) {
      quota.reservedBytes = Math.max(0, quota.reservedBytes - old.bytes)
      if (!removed) quota.usedBytes += copy.bytes
    }
  }

  function deleteLocal(key) {
    if (signal.aborted) return
    invalidate()
    library.series = library.series.filter(s => s.id !== key)
    library.copies = library.copies.filter(item => item.seriesId !== key)
  }

  function updateBookmark(item, deleted = false) {
    if (signal.aborted) return
    invalidate()
    library.bookmarks = library.bookmarks.filter(entry => entry.id !== item.id && entry.url !== item.url)
    if (!deleted) library.bookmarks.unshift(item)
  }

  function dismissProgressErrors() {
    failures.clear()
    progressError.value = ''
  }
  function updateError(id, text) {
    failures.delete(id)
    if (text) failures.set(id, text)
    progressError.value = [...failures.values()].at(-1) || ''
  }

  // Keep the in-flight seek available to a fast reopen or episode switch.
  // Only the latest acknowledged state can replace it or serve as rollback.
  function persist(series, ep, state) {
    if (series.sample || signal.aborted) return Promise.resolve(false)
    function current() {
      return library.series.find(s => s.id === series.id)?.episodes.find(e => e.id === ep.id)
    }
    const active = writes.get(ep.id)
    const entry = active || { confirmed: current()?.progress || null }
    entry.next = state
    if (state) {
      const item = current()
      if (item) item.progress = { ...state, updatedAt: Date.now() }
    }
    if (active) return active.running
    writes.set(ep.id, entry)
    entry.running = drain()
    return entry.running

    async function drain() {
      try {
        while (entry.next !== undefined && !signal.aborted) {
          const pending = entry.next
          entry.next = undefined
          try {
            const saved = await media.progress(series.id, ep.id, pending, signal)
            if (signal.aborted) return false
            entry.confirmed = pending ? saved : null
            updateError(ep.id)
          } catch (reason) {
            if (signal.aborted) return false
            if (entry.next !== undefined) continue
            updateError(ep.id, '《' + series.title + '》第 ' + ep.order + ' 集的观看记录未能同步。' + messageFor(reason))
          }
          if (entry.next === undefined) {
            readProgress?.add(ep.id)
            const item = current()
            if (item) item.progress = entry.confirmed
          }
        }
        return !signal.aborted && !failures.has(ep.id)
      } finally {
        writes.delete(ep.id)
      }
    }
  }

  // A slow or stalled connection must never trap the viewer on this route.
  // This bounds the wait only. Staying on the page lets the write finish.
  function pending(timeoutMs = 1500) {
    if (!writes.size || signal.aborted) return Promise.resolve(true)
    return new Promise(resolve => {
      const timer = setTimeout(() => finish(false), timeoutMs)
      const abort = () => finish(true)
      function finish(ok) {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
        resolve(ok)
      }
      signal.addEventListener('abort', abort, { once: true })
      Promise.all([...writes.values()].map(entry => entry.running))
        .then(results => finish(results.every(Boolean)), () => finish(false))
    })
  }
  return {
    media, library, loading, error, signal, refresh, setSeries, deleteLocal, reserveUpload,
    commitUpload, updateCopy, updateBookmark, persist, progressError, dismissProgressErrors, pending, dispose
  }
}
