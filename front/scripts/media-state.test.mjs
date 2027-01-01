import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { playbackExit } from '../src/views/Media/playbackExit.js'
import { useLibrary } from '../src/views/Media/useLibrary.js'
import { remoteSeries, useVideoCache } from '../src/views/Media/useVideoCache.js'
import { useTransfers } from '../src/views/Media/useTransfers.js'
import { bufferedParts } from '../src/views/Media/usePlayerTrack.js'
import { prefixSize } from '../src/views/Media/usePlayerNetwork.js'

test('buffered islands stay separate after a seek and never extend past the duration', () => {
  const ranges = { length: 3, start: i => [-.01, 65, 90][i], end: i => [2.75, 75, 109][i] }
  assert.deepEqual(bufferedParts(ranges, 108), [
    { start: 0, end: 2.75 }, { start: 65, end: 75 }, { start: 90, end: 108 }
  ])
  assert.deepEqual(bufferedParts(ranges, 3), [{ start: 0, end: 2.75 }])
  assert.deepEqual(bufferedParts(ranges, NaN), [])
  assert.deepEqual(bufferedParts(null, 108), [])
})

test('a next-episode hint respects the connection, file size and resume point', () => {
  const episode = { bytes: 1024 ** 3 }
  assert.equal(prefixSize(episode), 512 * 1024)
  assert.equal(prefixSize({ bytes: 256 * 1024 }), 64 * 1024)
  assert.equal(prefixSize(null), 0)
  assert.equal(prefixSize({ bytes: 65536 }), 0)
  assert.equal(prefixSize({ ...episode, progress: { position: 7 } }), 0)
  assert.equal(prefixSize({ ...episode, progress: { position: 7, finished: true } }), 512 * 1024)
  for (const connection of [{ saveData: true }, { type: 'cellular' }, { effectiveType: '3g' }, { downlink: 1 }]) {
    assert.equal(prefixSize(episode, connection), 0)
  }
})

const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const frame = (position, updatedAt = 1) => ({ position, duration: 100, finished: position === 100, updatedAt })
const series = (updatedAt = 1, ids = ['a', 'b']) => ({
  id: 'film', title: '短片', updatedAt,
  episodes: ids.map((id, i) => ({ id, order: i + 1, bytes: 5, progress: null }))
})
const reservation = { id: 'c', seriesId: 'film', offset: 0, bytes: 5, filename: 'c.mp4' }
const snapshot = (work = series(), uploads = []) => ({
  series: [work], uploads, bookmarks: [],
  quota: { usedBytes: 5 * work.episodes.length, reservedBytes: 5 * uploads.length, maxBytes: 100, chunkBytes: 5 }
})
function room(t, api) {
  const scope = effectScope()
  t.after(() => scope.stop())
  return scope.run(() => {
    const shelf = useLibrary(api)
    return { shelf, jobs: useTransfers(shelf, () => {}) }
  })
}

test('a pending save is visible immediately and an older acknowledgement cannot undo the last seek', async t => {
  const first = deferred(), second = deferred()
  const api = { library: async () => snapshot(), progress: (s, e, data) => data.position === 12 ? first.promise : second.promise }
  const { shelf } = room(t, api)
  await shelf.refresh()
  const work = shelf.library.series[0], ep = work.episodes[0]
  const operation = shelf.persist(work, ep, frame(12))
  assert.equal(ep.progress.position, 12)
  assert.equal(shelf.persist(work, ep, frame(82)), operation)
  await shelf.refresh()
  const current = shelf.library.series[0].episodes[0]
  assert.equal(current.progress.position, 82)
  first.resolve(frame(12, 8))
  await nextTick()
  assert.equal(current.progress.position, 82)
  assert.equal(await shelf.pending(5), false)
  second.resolve(frame(82, 9))
  assert.equal(await operation, true)
  assert.deepEqual(current.progress, frame(82, 9))
  assert.equal(await shelf.pending(), true)
})

test('failed progress rolls back to the last acknowledgement and is independent of other episodes', async t => {
  const first = deferred()
  let fail = true
  const { shelf } = room(t, {
    progress: async (key, id, state) => {
      if (state?.position === 12) return first.promise
      if (id === 'a' && fail) throw new TypeError('offline')
      return state
    }
  })
  shelf.setSeries(series())
  const work = shelf.library.series[0], [a, b] = work.episodes
  const operation = shelf.persist(work, a, frame(12))
  shelf.persist(work, a, frame(80))
  first.resolve(frame(12, 12))
  assert.equal(await operation, false)
  assert.equal(a.progress.position, 12)
  assert.equal(await shelf.persist(work, b, frame(5)), true)
  assert.match(shelf.progressError.value, /第 1 集/)
  assert.equal(await shelf.persist(work, a, null), false)
  assert.equal(a.progress.position, 12)
  fail = false
  assert.equal(await shelf.persist(work, a, null), true)
  assert.equal(a.progress, null)
  assert.equal(shelf.progressError.value, '')
})

test('account disposal releases a held progress guard and ignores the eventual response', async t => {
  const save = deferred()
  const { shelf } = room(t, { progress: () => save.promise })
  shelf.setSeries(series())
  const work = shelf.library.series[0], ep = work.episodes[0]
  const operation = shelf.persist(work, ep, frame(12))
  const leaving = shelf.pending(5000)
  shelf.dispose()
  assert.equal(await leaving, true)
  save.resolve(frame(12, 10))
  assert.equal(await operation, false)
  assert.deepEqual(shelf.library.series, [])
  assert.equal(shelf.progressError.value, '')
})

test('a delayed upload acknowledgement cannot revert an edit or reorder, or undercount quota', async t => {
  const { shelf } = room(t, { library: async () => snapshot() })
  await shelf.refresh()
  shelf.reserveUpload(reservation)
  shelf.setSeries(series(4, ['c','b','a']))
  shelf.commitUpload(series(3, ['a','b','c']), 'c')
  assert.deepEqual(shelf.library.series[0].episodes.map(e => e.id), ['c','b','a'])
  assert.equal(shelf.library.quota.usedBytes, 15)
  assert.equal(shelf.library.quota.reservedBytes, 0)
  shelf.setSeries(series(6, ['c','b']))
  shelf.setSeries(series(5, ['b','a','c']))
  assert.deepEqual(shelf.library.series[0].episodes.map(e => e.id), ['c','b'])
})

test('a paused task completed in another tab releases its queue slot on refresh', async t => {
  let state = snapshot(series(), [reservation])
  const { shelf, jobs } = room(t, { library: async () => state })
  await shelf.refresh()
  await nextTick()
  assert.equal(jobs.rows.length, 1)
  jobs.rows[0].file = new Blob(['12345'])
  state = snapshot(series(2, ['a','b','c']))
  await shelf.refresh()
  await nextTick()
  assert.equal(jobs.rows.length, 0)
  assert.equal(jobs.available.value, 85)
})

test('discard reconciles a reservation with a lost reply before dropping the local file', async t => {
  const saved = { ...reservation, requestId: 'reservation' }
  let cancelled
  const { jobs } = room(t, {
    library: async () => snapshot(series(), cancelled ? [] : [saved]),
    cancelUpload: async id => { cancelled = id }
  })
  jobs.rows.push({ seriesId: 'film', request: { requestId: saved.requestId },
    status: 'failed', reservationUnknown: true, bytes: 5, file: new Blob(['12345']) })
  await jobs.cancel(jobs.rows[0])
  assert.equal(cancelled, 'c')
  assert.equal(jobs.rows.length, 0)
})

test('navigation cancellation, a failed route and a reused room all restore the same paused player', async t => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/refused', '/error', '/reuse'].map(path => ({ path, component: {} }))
  })
  await router.push('/')
  const { shelf } = room(t, {})
  const events = []
  const player = { quiesce: () => events.push('pause'), thaw: () => events.push('resume') }
  router.beforeEach(playbackExit(router, shelf, () => player, () => false))
  router.beforeResolve(to => {
    if (to.path === '/refused') return false
    if (to.path === '/error') throw new Error('view failed to load')
  })
  await router.push('/refused')
  assert.deepEqual(events.splice(0), ['pause', 'resume'])
  await assert.rejects(router.push('/error'), /view failed to load/)
  assert.deepEqual(events.splice(0), ['pause', 'resume'])
  await router.push('/reuse')
  await nextTick()
  assert.deepEqual(events.splice(0), ['pause', 'resume'])
})

test('staying after a timeout restores playback, switching accounts never resumes an old player', async t => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const { shelf } = room(t, {})
  const player = { pauses: 0, resumptions: 0, quiesce() { this.pauses++ }, thaw() { this.resumptions++ } }
  const leave = playbackExit(router, { signal: shelf.signal, pending: async () => false }, () => player, () => false)
  assert.equal(await leave({}), false)
  assert.equal(player.resumptions, 1)
  const leaving = leave({})
  shelf.dispose()
  await leaving
  assert.equal(player.pauses, 2)
  assert.equal(player.resumptions, 1)
})

test('an 8-second playback checkpoint does not force a slow library read to start again', async t => {
  const late = deferred()
  let requests = 0
  const { shelf } = room(t, {
    library: async () => { requests++; return late.promise },
    progress: async (s, id, state) => ({ ...state, updatedAt: 10 })
  })
  shelf.setSeries(series())
  const work = shelf.library.series[0]
  const reading = shelf.refresh()
  assert.equal(await shelf.persist(work, work.episodes[0], frame(64)), true)
  late.resolve(snapshot(series(2, ['b', 'a', 'c'])))
  assert.equal(await reading, true)
  assert.equal(requests, 1)
  assert.deepEqual(shelf.library.series[0].episodes.map(e => e.id), ['b','a','c'])
  assert.equal(shelf.library.series[0].episodes[1].progress.position, 64)
})

test('losing an upload completion reply reconciles the series before allowing another write', async t => {
  const lookup = deferred(), entered = deferred()
  let reading = 0, completions = 0, cancellations = 0
  const { shelf, jobs } = room(t, {
    library: async () => {
      if (!reading++) return snapshot(series(), [reservation])
      entered.resolve()
      return lookup.promise
    },
    uploadState: async () => reservation,
    uploadChunk: async (id, offset, block) => ({ offset: offset + block.size }),
    completeUpload: async () => { completions++; throw new TypeError('lost response') },
    cancelUpload: async () => { cancellations++ }
  })
  await shelf.refresh()
  const job = jobs.rows[0]
  jobs.resume(job, Object.assign(new Blob(['12345']), { name: 'c.mp4' }))
  await entered.promise
  assert.equal(job.status, 'reconciling')
  jobs.resume(job)
  await jobs.cancel(job)
  assert.equal(cancellations, 0)
  lookup.resolve(snapshot(series(2, ['a','b','c'])))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(completions, 1)
  assert.equal(jobs.rows.length, 0)
  assert.equal(shelf.library.series[0].episodes.length, 3)
  assert.equal(jobs.available.value, 85)
})

const videoItem = { id: 'archive:River', title: '山溪', videoId: 'b6f5a2ba-c979-4c34-bd72-4bb933ea1287' }
const videoPreview = {
  video: { sourceId: videoItem.id, title: videoItem.title, bytes: 50, mime: 'video/mp4', duration: 30,
    name: 'Internet Archive', quality: '720p', revision: 'a'.repeat(64), compact: false, license: 'CC0' },
  streamUrl: '/api/media/discover/videos/' + videoItem.videoId + '/stream?compact=false&v=' + 'a'.repeat(64)
}
const copy = { id: 'cached', bytes: 50, offset: 0, title: videoItem.title, sourceId: videoItem.id, seriesId: null }

test('online playback is scoped to its search hit, local stream path and verified version', () => {
  const film = remoteSeries(videoItem, videoPreview)
  assert.equal(film.remote, true)
  assert.equal(film.episodes[0].streamUrl, videoPreview.streamUrl)
  assert.equal(film.description, 'CC0')
  for (const streamUrl of ['https://example.org/movie.mp4', '/api/media/series/x/stream',
    videoPreview.streamUrl.replace('false','true'), videoPreview.streamUrl.replace('stream?', 'stream/other?')]) {
    assert.throws(() => remoteSeries(videoItem, { ...videoPreview, streamUrl }))
  }
  assert.throws(() => remoteSeries({ ...videoItem, id: 'archive:Other' }, videoPreview))
})

test('dismissing a delayed video lookup never starts a player or a reservation', async t => {
  const deferredPreview = deferred()
  const { shelf } = room(t, { previewVideo: () => deferredPreview.promise })
  const cache = useVideoCache(shelf, assert.fail, assert.fail)
  const result = cache.choose(videoItem)
  cache.dismiss()
  deferredPreview.resolve(videoPreview)
  await result
  assert.equal(cache.state.dialog, null)
  assert.equal(cache.pending.length, 0)
})

test('online lookup alone does not write to the library and sign-out discards late chunks', async t => {
  const next = deferred()
  const writes = []
  const { shelf } = room(t, {
    library: async () => snapshot(), previewVideo: async () => videoPreview,
    cacheVideo: async () => { writes.push('begin'); return copy },
    cacheNext: (id, offset, signal) => { writes.push(offset); next.signal = signal; return next.promise }
  })
  await shelf.refresh()
  const played = []
  const cache = useVideoCache(shelf, assert.fail, s => played.push(s.id))
  await cache.choose(videoItem)
  assert.deepEqual(played, ['remote-' + videoItem.videoId])
  await cache.choose(videoItem, 'cache')
  assert.deepEqual(writes, [])
  await Promise.all([cache.confirm(), cache.confirm()])
  assert.deepEqual(writes, ['begin', 0])
  assert.equal(shelf.library.quota.reservedBytes, 50)
  shelf.dispose()
  assert.equal(next.signal.aborted, true)
  next.resolve({ ...copy, offset: 50, seriesId: 'film' })
  await nextTick()
  assert.equal(cache.state.active, '')
  assert.deepEqual(shelf.library.copies, [])
  assert.equal(shelf.library.quota, null)
})

test('cache pauses at a committed offset, ignores stale listings and resumes without double counting', async t => {
  const chunk = deferred()
  const calls = []
  let current = copy
  const { shelf } = room(t, {
    library: async () => ({ ...snapshot(series(5, ['cached'])), copies: [current],
      quota: { usedBytes: current.seriesId ? 50 : 0, reservedBytes: current.seriesId ? 0 : 50 } }),
    cacheNext: async (id, position) => {
      calls.push(position)
      if (!position) return chunk.promise
      current = { ...copy, offset: 50, seriesId: 'film', reusedBytes: 25 }
      return current
    }
  })
  await shelf.refresh()
  const messages = []
  const cache = useVideoCache(shelf, message => messages.push(message), assert.fail)
  const transfer = cache.resume(copy)
  cache.pause()
  chunk.resolve({ ...copy, offset: 25 })
  await transfer
  await shelf.refresh()
  assert.equal(cache.pending[0].offset, 25)
  await cache.resume(cache.pending[0])
  assert.deepEqual(calls, [0, 25])
  assert.equal(cache.pending.length, 0)
  assert.equal(cache.find(copy.sourceId).seriesId, 'film')
  assert.equal(shelf.library.quota.usedBytes, 50)
  assert.equal(shelf.library.quota.reservedBytes, 0)
  assert.match(messages.at(-1), /25 B/)
  shelf.deleteLocal('film')
  assert.equal(cache.find(copy.sourceId), undefined)
})

test('cancelling a pending cache prevents a late response from resurrecting it', async t => {
  const chunk = deferred()
  const { shelf } = room(t, {
    library: async () => ({ ...snapshot(), copies: [copy], quota: { usedBytes: 0, reservedBytes: 50 } }),
    cacheNext: async () => chunk.promise, cancelCache: async id => assert.equal(id, copy.id)
  })
  await shelf.refresh()
  const cache = useVideoCache(shelf, () => {}, assert.fail)
  const inFlight = cache.resume(copy)
  await cache.cancel(copy)
  chunk.resolve({ ...copy, offset: 25 })
  await inFlight
  assert.equal(cache.pending.length, 0)
  assert.equal(shelf.library.quota.reservedBytes, 0)
})

const secondCopy = { ...copy, id: 'falls', sourceId: 'commons:456', title: '溪谷' }
const lastCopy = { ...copy, id: 'sun', sourceId: 'nasa:Sun', title: '太阳' }
const settleCache = () => new Promise(resolve => setImmediate(resolve))

async function cacheQueue(t, initial = [copy, secondCopy, lastCopy]) {
  let copies = initial
  const calls = []
  const { shelf } = room(t, {
    library: async () => ({ ...snapshot(), copies }),
    previewVideo: async () => videoPreview,
    cacheVideo: async () => { copies = [copy, ...copies]; return copy },
    cacheNext(id, offset, signal) {
      const task = deferred()
      calls.push({ id, offset, signal, ...task })
      return task.promise.then(next => {
        if (!signal.aborted) copies = copies.map(item => item.id === id ? next : item)
        return next
      })
    },
    cancelCache: async id => { copies = copies.filter(item => item.id !== id) }
  })
  await shelf.refresh()
  const cache = useVideoCache(shelf, () => {}, assert.fail)
  return { shelf, cache, calls, ids: () => calls.map(item => item.id) }
}

test('confirmed videos wait in order without starting a second transfer or duplicating queued clicks', async t => {
  const { shelf, cache, calls, ids } = await cacheQueue(t, [secondCopy, lastCopy])
  assert.deepEqual(ids(), [])
  cache.resume(secondCopy)
  await cache.choose(videoItem, 'cache')
  await cache.confirm()
  cache.resume(lastCopy)
  cache.resume(copy)
  assert.deepEqual(ids(), ['falls'])
  assert.deepEqual(cache.pending.map(row => row.id), ['falls', 'cached', 'sun'])
  assert.equal(cache.position(copy), 1)
  assert.equal(cache.position(lastCopy), 2)
  calls[0].resolve({ ...secondCopy, offset: 50, seriesId: 'complete' })
  await settleCache()
  assert.deepEqual(ids(), ['falls','cached'])
  assert.equal(cache.position(lastCopy), 1)
  cache.pause(lastCopy)
  calls[1].resolve({ ...copy, offset: 50, seriesId: 'done' })
  await settleCache()
  assert.deepEqual(ids(), ['falls','cached'])
  assert.equal(cache.state.active, '')
  assert.equal(shelf.library.copies.filter(row => !row.seriesId).length, 1)
})

test('pause all retains the current block and order while a new page keeps all reservations idle', async t => {
  const { shelf, cache, calls, ids } = await cacheQueue(t, [lastCopy, secondCopy, copy])
  cache.resume(copy)
  cache.resume(secondCopy)
  cache.resume(lastCopy)
  cache.pauseAll()
  calls[0].resolve({ ...copy, offset: 24 })
  await settleCache()
  assert.deepEqual(ids(), ['cached'])
  assert.equal(cache.state.active, '')
  assert.deepEqual(cache.pending.map(row => row.id), ['cached', 'falls', 'sun'])
  cache.resumeAll()
  assert.equal(calls[1].offset, 24)
  assert.equal(cache.position(secondCopy), 1)
  assert.equal(cache.position(lastCopy), 2)
  const saved = shelf.library.copies.slice()
  shelf.dispose()
  assert.equal(calls[1].signal.aborted, true)
  assert.equal(cache.position(secondCopy), 0)
  calls[1].resolve({ ...copy, offset: 50, seriesId: 'stale' })
  await settleCache()
  assert.deepEqual(ids(), ['cached','cached'])
  const nextPage = await cacheQueue(t, saved)
  assert.equal(nextPage.cache.pending.length, 3)
  assert.deepEqual(nextPage.ids(), [])
})

test('a failed origin pauses that reservation only and cancelling a waiting video never starts it', async t => {
  const { cache, calls, ids } = await cacheQueue(t)
  cache.resumeAll()
  await cache.cancel(secondCopy)
  assert.equal(cache.position(lastCopy), 1)
  calls[0].reject(Object.assign(new Error('版本已变动'), { status: 409 }))
  await settleCache()
  assert.ok(cache.state.errors[copy.id])
  assert.deepEqual(ids(), ['cached', 'sun'])
  assert.equal(cache.find(secondCopy.sourceId), undefined)
  cache.pause(lastCopy)
  calls[1].resolve({ ...lastCopy, offset: 28 })
  await settleCache()
  assert.equal(cache.state.active, '')
})

test('cancelling the active video releases one slot and ignores its late result', async t => {
  const { cache, calls, ids } = await cacheQueue(t)
  cache.resumeAll()
  await cache.cancel(copy)
  assert.equal(calls[0].signal.aborted, true)
  assert.deepEqual(ids(), ['cached','falls'])
  calls[0].resolve({ ...copy, offset: 24 })
  await settleCache()
  assert.equal(cache.find(copy.sourceId), undefined)
  assert.equal(cache.state.active, secondCopy.id)
  assert.equal(cache.position(lastCopy), 1)
  assert.deepEqual(ids(), ['cached','falls'])
})
