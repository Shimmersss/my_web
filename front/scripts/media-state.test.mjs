import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { playbackExit } from '../src/views/Media/playbackExit.js'
import { useLibrary } from '../src/views/Media/useLibrary.js'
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
