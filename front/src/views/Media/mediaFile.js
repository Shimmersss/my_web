import { localResource } from './catalogue.js'

// The server computes one SHA-256 digest for every 4 MiB logical block of
// the committed prefix. The browser keeps at most one block in JS memory.
export const proofBlockBytes = 4 * 1024 ** 2
export async function verifyResumeFile(file, state, { signal, onProgress } = {}) {
  if (state.filename !== file.name || state.bytes !== file.size) throw new Error('文件名或大小不一致，请选择原文件。')
  if (state.offset === 0) return
  if (!globalThis.crypto?.subtle) throw new Error('请使用 HTTPS 或本机访问放映馆，再选择原文件核对。')
  const { proof, offset } = state
  const valid = Number.isSafeInteger(offset) && offset > 0 && offset <= file.size
    && proof?.offset === offset && proof.blockBytes === proofBlockBytes && Array.isArray(proof.hashes)
    && proof.hashes.length === Math.ceil(offset / proofBlockBytes)
    && proof.hashes.every(hex => typeof hex === 'string' && /^[0-9a-f]{64}$/.test(hex))
  if (!valid) throw new Error('暂时无法核对已传内容，请刷新后重新选择原文件。')
  function check() {
    if (signal?.aborted) throw new DOMException('已暂停核对', 'AbortError')
  }
  check()
  onProgress?.(0, offset)
  for (let i = 0; i < proof.hashes.length; i++) {
    check()
    const start = i * proofBlockBytes
    const end = Math.min(start + proofBlockBytes, offset)
    const bytes = await file.slice(start, end).arrayBuffer()
    check()
    const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
    check()
    const hex = Array.from(hash, n => n.toString(16).padStart(2, '0')).join('')
    if (hex !== proof.hashes[i]) throw new Error('已传片段与所选文件不一致。请检查是否选错了同名文件。')
    onProgress?.(end, offset)
  }
}

// Some mobile decoders report seeked while the renderer still holds a blank
// surface. Inspect a small sample; ordinary monochrome scenes retain contrast.
function blankFrame(canvas) {
  const probe = document.createElement('canvas')
  probe.width = 32
  probe.height = 18
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, probe.width, probe.height)
  const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data
  for (let i = 0; i < pixels.length; i += 4) {
    if (Math.abs(pixels[i] - pixels[0]) > 3 || Math.abs(pixels[i] - pixels[i + 1]) > 3 ||
      Math.abs(pixels[i + 1] - pixels[i + 2]) > 3) return false
  }
  return true
}

// Probing metadata is optional. Frame extraction uses a visible muted video
// in the editor, so mobile engines can present a frame before canvas export.
export function inspectFile(file, signal, frame = false, host = null) {
  return new Promise(resolve => {
    if (signal.aborted) return resolve({})
    const video = document.createElement('video')
    const local = file instanceof Blob
    const url = local ? URL.createObjectURL(file) : localResource(file, '/api/media/series/')
    if (!local && !/^\/api\/media\/series\/[\w-]+\/episodes\/[\w-]+\/stream$/.test(url)) return resolve({})
    const capture = frame !== false
    const timer = window.setTimeout(finish, capture ? 12000 : 6000)
    let done = false
    let seekingComplete = false
    let pending = false
    let retries = 0
    let duration = 0
    let time = 0
    let presented
    let fallback
    let paint

    function clearPending() {
      if (presented != null) video.cancelVideoFrameCallback?.(presented)
      presented = null
      window.clearTimeout(fallback)
      cancelAnimationFrame(paint)
    }
    function finish(cover) {
      if (done) return
      done = true
      clearPending()
      window.clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      video.onloadedmetadata = video.onerror = video.onseeked = video.onloadeddata = video.oncanplay = null
      video.pause()
      video.removeAttribute('src')
      video.load()
      video.remove()
      if (local) URL.revokeObjectURL(url)
      resolve({ duration, time, cover: cover instanceof Blob ? cover : null })
    }
    function exportFrame() {
      if (done) return
      video.pause()
      try {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 1440 / Math.max(video.videoWidth, video.videoHeight))
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
        if (blankFrame(canvas)) {
          if (++retries > 2 || video.ended) return finish()
          pending = false
          // Give the compositor an actual presentation opportunity. Never
          // persist a uniform placeholder as the user's chosen cover.
          video.play().catch(() => {})
          schedule()
          return
        }
        canvas.toBlob(finish, 'image/jpeg', .87)
      } catch { finish() }
    }
    function afterPresentation() {
      if (done) return
      clearPending()
      paint = requestAnimationFrame(() => { paint = requestAnimationFrame(exportFrame) })
    }
    function schedule() {
      if (done || pending || !seekingComplete || video.seeking || video.readyState < 2) return
      pending = true
      presented = video.requestVideoFrameCallback?.(afterPresentation)
      // A paused video may have presented its final frame before seeked.
      fallback = window.setTimeout(afterPresentation, presented != null ? 200 : 80)
    }

    video.muted = true
    video.playsInline = true
    video.preload = 'metadata'
    video.onerror = finish
    signal.addEventListener('abort', finish, { once: true })
    video.onloadedmetadata = () => {
      duration = Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0
      if (!capture || !video.videoWidth || !duration) return finish()
      video.onseeked = () => { seekingComplete = true; schedule() }
      video.onloadeddata = video.oncanplay = schedule
      time = frame === true ? Math.min(duration * .25, 3) : Math.min(Math.max(0, duration - .05), Math.max(0, frame))
      try { video.currentTime = time || Math.min(.01, duration / 2) } catch { finish() }
    }
    if (capture && host) host.appendChild(video)
    video.src = url
  })
}
