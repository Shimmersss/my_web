import { computed, reactive, ref, watch } from 'vue'
import { isShimmerAndroid } from '../../utils/androidBridge.js'
import { cleanTitle, messageFor } from './catalogue.js'
import { inspectFile, verifyResumeFile } from './mediaFile.js'
import { transferPlan } from './transferPlan.js'

// Older embedded browsers may expose getRandomValues before randomUUID.
function requestId() {
  const random = globalThis.crypto
  if (random?.randomUUID) return random.randomUUID()
  if (!random?.getRandomValues) return undefined
  const bytes = random.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function useTransfers(shelf, announce) {
  const { media, library, signal, reserveUpload, commitUpload, refresh } = shelf
  const rows = reactive([])
  // The native picker clears its preceding file-prompt cache on every open.
  const nativeLocked = computed(() => isShimmerAndroid() && rows.some(row => !!row.file))
  // On Android, attaching more files to this series would lock the picker
  // needed by the very first item. Other series can still run independently.
  function needsOriginal(seriesId) {
    return isShimmerAndroid() && rows.some(row => row.seriesId === seriesId && !row.file)
  }
  const expanded = ref(false)
  let serial = 0
  let running = false
  let checking
  const plan = computed(() => transferPlan(rows))
  const blocked = computed(() => plan.value.blocked)
  const busy = computed(() => !!plan.value.next || rows.some(job => ['sending', 'starting', 'checking', 'finishing', 'probing', 'reconciling'].includes(job.status)))
  const available = computed(() => {
    const quota = library.quota
    if (!quota) return 0
    const reserved = new Set(library.uploads.map(item => item.id))
    const pending = rows.reduce((n, row) => n + (reserved.has(row.id) ? 0 : row.bytes), 0)
    return Math.max(0, quota.maxBytes - quota.usedBytes - quota.reservedBytes - pending)
  })

  signal.addEventListener('abort', () => {
    checking?.abort()
    for (const row of rows) row.file = null
    rows.splice(0)
  }, { once: true })

  watch(() => library.uploads, uploads => {
    if (signal.aborted) return
    for (const item of uploads) {
      const reserved = rows.find(row => item.requestId && row.request?.requestId === item.requestId && row.seriesId === item.seriesId)
      if (reserved && !reserved.id) {
        reserved.id = item.id
        reserved.offset = item.offset
      } else if (!rows.some(row => row.id === item.id)) {
        rows.push({ ...item, key: ++serial, status: 'paused', file: null, error: '' })
      }
    }
    for (const row of [...rows]) {
      if (!row.id || !['paused', 'failed', 'queued'].includes(row.status)) continue
      const active = uploads.find(item => item.id === row.id)
      if (active) row.offset = active.offset
      else if (isComplete(row) || (!row.file && !rows.some(other => other !== row && other.seriesId === row.seriesId))) remove(row)
      else expired(row)
    }
    if (plan.value.next) pump()
  })

  function remove(row) {
    row.file = null
    const i = rows.indexOf(row)
    if (i !== -1) rows.splice(i, 1)
  }

  function enqueue(seriesId, files) {
    for (const file of files) {
      rows.push({
        key: ++serial, file, filename: file.name, bytes: file.size, offset: 0, seriesId,
        title: cleanTitle(file.name), status: 'queued', error: ''
      })
    }
    expanded.value = true
    pump()
  }

  function resume(job, file) {
    if (!['failed', 'paused'].includes(job.status)) return
    if (file && (file.size !== job.bytes || file.name !== job.filename)) {
      job.error = '文件名或大小不一致，请选择同一份原文件。'
      return
    }
    if (file) job.file = file
    if (!job.file) return
    job.error = ''
    job.pause = false
    job.status = 'queued'
    pump()
  }

  function pause(job) {
    if (job.status === 'queued') job.status = 'paused'
    else {
      job.pause = true
      if (job.status === 'checking') checking?.abort()
    }
  }

  async function cancel(job) {
    if (!['paused', 'failed', 'queued'].includes(job.status)) return
    job.status = 'cancelling'
    try {
      if (!job.id && job.reservationUnknown) {
        // Both the reservation acknowledgement and the first lookup were lost.
        // Reconcile the request before removing it from this tab's queue.
        const loaded = await refresh()
        if (signal.aborted) return
        if (!loaded) throw new Error('暂时无法核对暂存状态，请恢复网络后再移除。')
        const pending = library.uploads.find(item =>
          item.requestId === job.request?.requestId && item.seriesId === job.seriesId)
        if (pending) job.id = pending.id
      }
      if (job.id) await media.cancelUpload(job.id, signal)
      remove(job)
      if (job.id) await refresh()
    } catch (error) {
      if (signal.aborted) return
      if (error.status === 404) {
        remove(job)
        await refresh()
      } else {
        job.status = 'failed'
        job.error = messageFor(error)
      }
    } finally {
      if (!signal.aborted) pump()
    }
  }

  function isComplete(job) {
    return job.id && library.series.some(s => s.id === job.seriesId && s.episodes.some(e => e.id === job.id))
  }
  function expired(job) {
    job.status = 'failed'
    job.id = null
    job.request = null
    job.offset = 0
    job.error = '暂存已失效，重试将从头上传。'
  }

  async function pump() {
    if (running || signal.aborted) return
    running = true
    const completed = []
    let needsRead = false
    try {
      while (!signal.aborted) {
        const job = plan.value.next
        if (!job) break
        try {
          await send(job)
          needsRead = true
          if (job.status === 'done') completed.push(job.title)
        } catch (error) {
          if (signal.aborted) return
          if (job.pause && error.name === 'AbortError') {
            job.status = 'paused'
            continue
          }
          const uncertain = ['starting', 'finishing'].includes(job.status) || error.status === 404
          // Prevent retry and removal from racing an in-flight reconciliation.
          if (uncertain) {
            if (job.status === 'starting' && !job.id && job.request?.requestId) job.reservationUnknown = true
            job.status = 'reconciling'
            const loaded = await refresh()
            if (signal.aborted) return
            if (loaded) {
              needsRead = false
              job.reservationUnknown = false
              if (isComplete(job)) {
                remove(job)
                completed.push(job.title)
                continue
              }
              if (job.id && !library.uploads.some(u => u.id === job.id)) {
                expired(job)
                continue
              }
            }
          }
          job.status = 'failed'
          job.error = messageFor(error)
        }
      }
    } finally {
      running = false
      if (!signal.aborted && completed.length) announce(completed.length === 1
        ? completed[0] + ' 已入库' : completed.length + ' 集已入库')
      if (needsRead && !signal.aborted) refresh()
    }
  }

  async function verifiedOffset(job) {
    if (signal.aborted || job.pause) throw new DOMException('已暂停核对', 'AbortError')
    job.status = 'checking'
    job.checked = 0
    job.checkBytes = 0
    const controller = new AbortController()
    checking = controller
    try {
      const state = await media.uploadState(job.id, controller.signal)
      if (controller.signal.aborted) throw new DOMException('已暂停核对', 'AbortError')
      try {
        await verifyResumeFile(job.file, state, {
          signal: controller.signal,
          onProgress(checked, total) { job.checked = checked; job.checkBytes = total }
        })
      } catch (error) {
        if (!controller.signal.aborted) job.file = null
        throw error
      }
      return state.offset
    } finally {
      checking = undefined
    }
  }

  async function send(job) {
    const chunkBytes = library.quota.chunkBytes
    if (!Number.isInteger(chunkBytes) || chunkBytes <= 0) throw new Error('未能读取分块大小，请刷新。')
    if (!job.id) {
      if (!job.request) {
        job.status = 'probing'
        const { duration } = await inspectFile(job.file, signal)
        if (signal.aborted) return
        if (job.pause) { job.status = 'paused'; return }
        job.request = {
          requestId: requestId(), filename: job.filename,
          title: job.title, description: '', bytes: job.bytes, duration
        }
      }
      job.status = 'starting'
      const reserve = () => media.createUpload(job.seriesId, job.request, signal)
      let upload
      try { upload = await reserve() }
      catch (error) {
        if (signal.aborted || !job.request.requestId || (error.status && error.status < 500)) throw error
        upload = await reserve()
      }
      if (signal.aborted) return
      job.id = upload.id
      reserveUpload(upload)
      job.offset = upload.offset > 0 ? await verifiedOffset(job) : upload.offset
    } else {
      job.offset = await verifiedOffset(job)
    }
    if (!Number.isSafeInteger(job.offset) || job.offset < 0 || job.offset > job.bytes) throw new Error('暂存位置异常，请取消后重新上传。')
    while (!signal.aborted && !job.pause && job.offset < job.bytes) {
      // Pause only after acknowledgement. A matching offset alone is not
      // enough on retry: another tab may have written different bytes.
      job.status = 'sending'
      const offset = job.offset
      const chunk = job.file.slice(offset, Math.min(job.bytes, offset + chunkBytes))
      try {
        const state = await media.uploadChunk(job.id, offset, chunk, signal)
        if (state.offset !== offset + chunk.size) throw new Error('分块写入不完整，请续传。')
        job.offset = state.offset
      } catch (error) {
        if (signal.aborted) return
        if (error.status && error.status !== 409 && error.status < 500) throw error
        const latest = await verifiedOffset(job)
        if (latest !== offset + chunk.size) throw error
        job.offset = latest
      }
    }
    if (signal.aborted) return
    if (job.pause) { job.status = 'paused'; return }
    job.status = 'finishing'
    const saved = await media.completeUpload(job.id, signal)
    if (signal.aborted) return
    commitUpload(saved, job.id)
    job.status = 'done'
    remove(job)
  }

  return { rows, busy, blocked, available, expanded, nativeLocked, needsOriginal, enqueue, cancel, pause, resume }
}
