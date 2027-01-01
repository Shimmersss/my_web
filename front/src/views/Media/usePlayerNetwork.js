import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { position } from './catalogue.js'

export function prefixSize(episode, connection) {
  if (connection?.saveData || connection?.type === 'cellular' ||
      ['slow-2g', '2g', '3g'].includes(connection?.effectiveType) ||
      (connection?.downlink != null && connection.downlink < 2.5)) return 0
  if (!Number.isSafeInteger(episode?.bytes) || episode.bytes < 128 * 1024 || position(episode) >= .5) return 0
  return Math.min(512 * 1024, Math.floor(episode.bytes / 4))
}

export function usePlayerNetwork({ props, ep, next, time, length, rate, playing, continuous,
  waiting, problem, looping, bufferedEnd, video, leaving }) {
  const verified = ref(null)
  const permitted = computed(() => props.series.sample || props.series.remote || props.series.mine || verified.value === ep.value.id)
  const online = ref(true)
  let checking
  function reset() {
    checking?.abort()
    checking = undefined
    verified.value = null
  }
  // A browser can reuse decoded frames in memory even with no-cache. Check
  // shared access before attaching a previously played URL to a new element.
  async function authorize() {
    const controller = new AbortController()
    checking = controller
    const timer = setTimeout(() => controller.abort(), 10000)
    let status
    try {
      status = await props.playback.check(props.series.id, ep.value, controller.signal)
    } catch { /* Fail closed, including offline and timeouts. */ }
    finally { clearTimeout(timer) }
    if (checking !== controller) return false
    checking = undefined
    if (status !== 200) {
      waiting.value = false
      problem.value = status === 404 ? '这一集已删除或分享已撤回，请刷新片库。' : '无法确认播放权限，请检查网络和登录状态。'
      return false
    }
    verified.value = ep.value.id
    await nextTick()
    return permitted.value
  }

  // Auto-play is opt-in. Only borrow bandwidth once this episode has a
  // contiguous buffer through its end, and at most once per next episode.
  const attempted = new Set()
  const available = ref(false)
  function update() {
    online.value = navigator.onLine !== false
    available.value = !document.hidden && online.value && !!prefixSize(next.value, navigator.connection)
  }
  document.addEventListener('visibilitychange', update)
  window.addEventListener('offline', update)
  window.addEventListener('online', update)
  navigator.connection?.addEventListener?.('change', update)
  onScopeDispose(() => {
    reset()
    document.removeEventListener('visibilitychange', update)
    window.removeEventListener('offline', update)
    window.removeEventListener('online', update)
    navigator.connection?.removeEventListener?.('change', update)
  })
  watch(next, update, { immediate: true })

  watch(() => {
    if (!continuous.value || !props.series.mine || !available.value || !next.value || !playing.value ||
        leaving.value || looping.value || waiting.value || video.value?.seeking ||
        !(bufferedEnd.value >= length.value - .1)) return null
    const remaining = (length.value - time.value) / rate.value
    return remaining > 0 && remaining <= 10 ? next.value : null
  }, (episode, previous, onCleanup) => {
    if (!episode || attempted.has(episode.id) || (length.value - time.value) / rate.value < 1.5) return
    const bytes = prefixSize(episode, navigator.connection)
    if (!bytes) return
    attempted.add(episode.id)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)
    onCleanup(() => { clearTimeout(timeout); controller.abort() })
    props.playback.warm(props.series.id, episode, controller.signal, bytes)
      .catch(() => { /* Optional hint. A miss falls back to normal online playback. */ })
      .finally(() => clearTimeout(timeout))
  })
  return { online, permitted, authorize, reset }
}
