import { computed, reactive } from 'vue'
import { requestChannel } from '../../utils/requestChannel.js'
import { localResource, messageFor, size } from './catalogue.js'

export function remoteSeries(item, preview) {
  const info = preview?.video
  const prefix = '/api/media/discover/videos/' + item.videoId + '/stream'
  const url = localResource(preview?.streamUrl, prefix)
  if (!url || !info || !/^[0-9a-f-]{36}$/.test(item.videoId) || !/^[0-9a-f]{64}$/.test(info.revision)
      || url !== prefix + '?compact=' + !!info.compact + '&v=' + info.revision
      || info.sourceId !== item.id || !['video/mp4', 'video/webm'].includes(info.mime)
      || !Number.isSafeInteger(info.bytes) || info.bytes <= 0) throw new Error('视频信息不完整，请重新搜索。')
  return {
    id: 'remote-' + item.videoId, remote: true, title: info.title, tags: [],
    item, source: { ...info }, description: [info.credit, info.license].filter(Boolean).join(' · '),
    episodes: [{ id: item.videoId, order: 1, bytes: info.bytes, duration: info.duration, mime: info.mime,
      title: [info.name, info.quality, size(info.bytes)].join(' · '), streamUrl: url, description: '' }]
  }
}

function delay(signal, ms) {
  return new Promise(resolve => {
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    if (signal.aborted) done()
    else signal.addEventListener('abort', done, { once: true })
  })
}

// The server persists offsets and media bytes. This controller holds only the active view and transfer.
export function useVideoCache(shelf, announce, play) {
  const { media, library, signal } = shelf
  const probes = requestChannel(signal)
  const transfers = requestChannel(signal)
  const held = reactive([])
  const state = reactive({
    dialog: null, active: '', waiting: [], pausing: false, cancelling: '', retrying: false, errors: {}, speed: 0,
    compact: !!globalThis.navigator?.connection?.saveData || ['slow-2g','2g','3g'].includes(globalThis.navigator?.connection?.effectiveType)
  })
  signal.addEventListener('abort', () => {
    state.dialog = null
    state.active = state.cancelling = ''
    state.waiting = []
    state.speed = 0
    held.length = 0
    state.errors = {}
  }, { once: true })
  function position(row) { return state.waiting.indexOf(row.id) + 1 }
  function rank(row) {
    if (row.id === state.active) return 0
    const paused = held.indexOf(row.id)
    return position(row) || state.waiting.length + 1 + (paused < 0 ? held.length : paused)
  }
  const pending = computed(() => library.copies.filter(row => !row.seriesId)
    .sort((left, right) => rank(left) - rank(right)))
  function find(sourceId) {
    return library.copies.find(row => row.sourceId === sourceId)
  }
  function dismiss() {
    if (state.dialog?.saving) return
    probes.cancel()
    state.dialog = null
  }
  async function local(row) {
    const match = () => library.series.find(series => series.id === row.seriesId)
    if (!match()) await shelf.refresh()
    if (signal.aborted) return
    const series = match()
    const episode = series?.episodes.find(ep => ep.id === row.id)
    if (episode) play(series, episode)
    else announce('本地副本已移除，请刷新片库。')
  }
  async function choose(item, action = 'play', compact = state.compact) {
    if (!item?.videoId || signal.aborted || state.dialog?.saving) return
    const copy = find(item.id)
    if (action === 'local' && copy?.seriesId) return local(copy)
    if (action === 'cache' && copy) {
      dismiss()
      return copy.seriesId ? local(copy) : resume(copy)
    }
    const read = probes.begin()
    state.dialog = { item, action, compact, loading: true, error: '', preview: null, saving: false }
    try {
      const preview = await media.previewVideo(item.videoId, compact, read)
      if (read.aborted) return
      const series = remoteSeries(item, preview)
      if (action === 'play') {
        dismiss()
        play(series, series.episodes[0])
      } else {
        state.dialog.preview = preview
        state.dialog.loading = false
      }
    } catch (error) {
      if (read.aborted) return
      state.dialog.error = messageFor(error)
      state.dialog.loading = false
    }
  }
  async function confirm() {
    const dialog = state.dialog
    if (!dialog?.preview || dialog.saving || signal.aborted) return
    dialog.saving = true
    try {
      const copy = await media.cacheVideo(dialog.item.videoId, dialog.preview.video, signal)
      if (signal.aborted) return
      shelf.updateCopy(copy)
      state.dialog = null
      if (copy.seriesId) {
        await shelf.refresh()
        announce('这个视频已在片库中。')
      } else resume(copy)
    } catch (error) {
      if (signal.aborted) return
      dialog.error = error.status === 413 ? '可用空间不足或文件超过单集上限，请尝试省流版。' : messageFor(error)
      dialog.saving = false
      await shelf.refresh()
    }
  }
  // The database only holds reservations. Restarting the app or signing in never
  // starts network traffic. Only explicit choices on this page enter this FIFO.
  function pause(row) {
    if (row && row.id !== state.active) {
      state.waiting = state.waiting.filter(id => id !== row.id)
    } else if (state.active) state.pausing = true
  }
  function pauseAll() {
    held.splice(0, held.length, ...pending.value.map(row => row.id))
    state.waiting = []
    pause()
  }
  function advance() {
    if (signal.aborted || state.cancelling || state.active) return
    while (state.waiting.length) {
      const id = state.waiting.shift()
      // Another tab may have completed, cancelled or advanced this reservation.
      const item = library.copies.find(row => row.id === id && !row.seriesId)
      if (item) return transfer(item)
    }
  }
  function resume(item) {
    if (signal.aborted || item.seriesId || state.cancelling === item.id ||
        state.active === item.id || position(item)) return
    delete state.errors[item.id]
    state.waiting.push(item.id)
    return advance()
  }
  function resumeAll() {
    for (const item of pending.value) resume(item)
  }
  async function transfer(item) {
    const current = transfers.begin()
    let row = item
    state.active = row.id
    state.pausing = state.retrying = false
    state.speed = 0
    try {
      let reused = 0
      let retries = 0
      let received = 0
      const started = performance.now()
      while (!current.aborted && !state.pausing && !row.seriesId) {
        let next
        try {
          next = await media.cacheNext(row.id, row.offset, current)
        } catch (error) {
          if (current.aborted) return
          const transient = error instanceof TypeError || error.name === 'AbortError' || [502,503,504,429].includes(error.status)
          if (!transient || retries >= 2) throw error
          state.retrying = true
          state.speed = 0
          await delay(current, ++retries * 1400)
          continue
        }
        if (current.aborted) return
        if (next.id !== row.id || next.offset <= row.offset || next.offset > row.bytes) throw new Error('进度已变化，请刷新片库。')
        const count = next.offset - row.offset
        const warm = Number.isSafeInteger(next.reusedBytes) ? Math.max(0, Math.min(count, next.reusedBytes)) : 0
        reused += warm
        received += count - warm
        const elapsed = performance.now() - started
        if (elapsed > 250) state.speed = Math.round(received * 1000 / elapsed)
        row = next
        retries = 0
        state.retrying = false
        shelf.updateCopy(row)
      }
      if (current.aborted) return
      if (row.seriesId) {
        await shelf.refresh()
        if (!current.aborted) announce(reused > 0 ? '已缓存到私人片库，复用了 ' + size(reused) + ' 播放数据。' : '已缓存到私人片库，可在本机播放。')
      } else announce('已保留当前进度，24 小时内可以继续。')
    } catch (error) {
      if (current.aborted) return
      state.errors[row.id] = messageFor(error)
      await shelf.refresh()
    } finally {
      if (!current.aborted) {
        state.active = ''
        state.speed = 0
        state.pausing = state.retrying = false
        advance()
      }
    }
  }
  async function cancel(row) {
    if (signal.aborted || state.cancelling || row.seriesId) return
    state.cancelling = row.id
    if (state.active === row.id) {
      transfers.cancel()
      state.active = ''
      state.speed = 0
      state.pausing = state.retrying = false
    } else pause(row)
    try {
      await media.cancelCache(row.id, signal)
      if (signal.aborted) return
      shelf.updateCopy(row, true)
      delete state.errors[row.id]
      announce('已取消缓存并释放占用。')
    } catch (error) {
      if (signal.aborted) return
      await shelf.refresh()
      if (!signal.aborted) announce(messageFor(error))
    } finally {
      state.cancelling = ''
      advance()
    }
  }
  return reactive({ state, pending, position, find, choose, confirm, dismiss, pause, pauseAll, resume, resumeAll, cancel })
}
