import { apiUrl, requestWithOptions } from '@/utils/request'

const id = encodeURIComponent
const videoPath = key => '/discover/videos/' + id(key)
const seriesPath = key => '/series/' + id(key)
const episodePath = (series, episode) => seriesPath(series) + '/episodes/' + id(episode)

async function request(owner, path, signal, method = 'GET', data, type = 'application/json', options = {}) {
  const result = await requestWithOptions('/media' + path, {
    method,
    signal,
    cache: 'no-store',
    timeoutMs: 20000,
    headers: { 'Content-Type': type, 'X-Media-Owner': owner },
    ...(data === undefined ? {} : { body: type === 'application/json' ? JSON.stringify(data) : data }),
    ...options
  })
  if (result?.code !== 200 || result.data === undefined) {
    const error = new Error(result?.message || '放映馆暂时没有返回结果，请重试。')
    error.status = result?.code
    throw error
  }
  return result.data
}

// Bind this client to the owner at mount time. Never resolve identity from
// current cookies or reactive state when a queued upload is finally sent.
export function mediaFor(userId, recheck) {
  if (!userId) throw new Error('登录后才能打开放映馆。')
  const owner = String(userId)
  async function call(path, signal, ...args) {
    try { return await request(owner, path, signal, ...args) }
    catch (error) {
      if (!signal?.aborted && (error.status === 401 ||
        (error.status === 403 && error.message?.includes('账号已切换')))) recheck()
      throw error
    }
  }
  // Binary reads use the same owner binding as the JSON client. Do not pass
  // arbitrary URLs or write authentication material to video element URLs.
  async function stream(series, episode, signal, bytes = 0) {
    const instance = document.documentElement.dataset.shimmerInstance
    const response = await fetch(apiUrl('/media' + episodePath(series, episode.id) + '/stream'), {
      method: bytes ? 'GET' : 'HEAD',
      signal, credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
      ...(bytes ? { priority: 'low' } : { cache: 'no-store' }),
      headers: {
        'X-Media-Owner': owner,
        ...(instance ? { 'X-Shimmer-Instance': instance } : {}),
        ...(bytes ? { Range: 'bytes=0-' + (bytes - 1) } : {})
      }
    })
    if (!signal.aborted && [401, 403].includes(response.status)) recheck()
    if (!bytes) return response.status
    // A proxy that ignores Range must not turn a hint into an entire download.
    if (response.status !== 206 || response.headers.get('Content-Length') !== String(bytes)
        || response.headers.get('Content-Range') !== 'bytes 0-' + (bytes - 1) + '/' + episode.bytes) {
      await response.body?.cancel()
      return
    }
    // Only the browser's private HTTP cache retains the validated prefix.
    await response.arrayBuffer()
  }
  return {
    playback: {
      check: (series, episode, signal) => stream(series, episode, signal),
      warm: (series, episode, signal, bytes) => stream(series, episode, signal, bytes)
    },
    library: signal => call('/library', signal),
    saveSeries: (key, fields, signal) => key
      ? call(seriesPath(key), signal, 'PUT', fields)
      : call('/series', signal, 'POST', fields),
    deleteSeries: (key, signal) => call(seriesPath(key), signal, 'DELETE'),
    saveCover: (key, file, signal) => file
      ? call(seriesPath(key) + '/cover', signal, 'PUT', file, file.type, { timeoutMs: 60000 })
      : call(seriesPath(key) + '/cover', signal, 'DELETE'),
    updateEpisode: (key, episode, fields, signal) => call(episodePath(key, episode), signal, 'PUT', fields),
    deleteEpisode: (key, episode, signal) => call(episodePath(key, episode), signal, 'DELETE'),
    reorder: (key, episodeIds, signal) => call(seriesPath(key) + '/order', signal, 'PUT', { episodeIds }),
    progress: (key, episode, state, signal) => {
      const path = episodePath(key, episode) + '/progress'
      return state
        ? call(path, signal, 'PUT', state, 'application/json', { timeoutMs: 10000, keepalive: true })
        : call(path, signal, 'DELETE')
    },
    createUpload: (key, fields, signal) => call(seriesPath(key) + '/uploads', signal, 'POST', fields),
    uploadState: (key, signal) => call('/uploads/' + id(key), signal, 'GET', undefined, 'application/json', { timeoutMs: 90000 }),
    uploadChunk: (key, offset, blob, signal) => call('/uploads/' + id(key) + '?offset=' + offset,
      signal, 'PUT', blob, 'application/octet-stream', { timeoutMs: 90000 }),
    completeUpload: (key, signal) => call('/uploads/' + id(key) + '/complete', signal, 'POST', {}, 'application/json', { timeoutMs: 90000 }),
    cancelUpload: (key, signal) => call('/uploads/' + id(key), signal, 'DELETE'),
    sources: signal => call('/discover/sources', signal),
    discover: (query, source, page, signal) => call('/discover?' + new URLSearchParams({ q: query, source, page }), signal),
    previewVideo: (key, compact, signal) => call(videoPath(key) + '?compact=' + !!compact, signal,
      'GET', undefined, 'application/json', { timeoutMs: 45000 }),
    cacheVideo: (key, video, signal) => call(videoPath(key) + '/cache?' +
      new URLSearchParams({ compact: video.compact, v: video.revision }), signal, 'POST', {}),
    cacheNext: (key, offset, signal) => call('/discover/videos/cache/' + id(key) + '/next?offset=' + offset,
      signal, 'POST', {}, 'application/json', { timeoutMs: 90000 }),
    cancelCache: (key, signal) => call('/discover/videos/cache/' + id(key), signal, 'DELETE'),
    episodeGuide: (source, showId, page, signal) => call('/discover/episodes?' + new URLSearchParams({ source, id: showId, page }), signal),
    bookmark: (fields, signal) => call('/bookmarks', signal, 'POST', fields),
    removeBookmark: (key, signal) => call('/bookmarks/' + id(key), signal, 'DELETE')
  }
}
