import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

// Use the same video element for all three display modes so that expanding on
// a phone never restarts playback, detaches captions or loses the current loop.
export function usePlayerDisplay({ surface, video, isAudio, flash }) {
  const native = ref(false)
  const windowed = ref(false)
  const fullscreen = computed(() => native.value || windowed.value)
  const nativeAvailable = computed(() => Boolean(document.fullscreenEnabled && surface.value?.requestFullscreen)
    || (!isAudio.value && Boolean(video.value?.webkitEnterFullscreen)))
  let requesting = false
  let gone = false
  let restoreScroll = 0

  function changed() {
    native.value = document.fullscreenElement === surface.value
    if (native.value) windowed.value = false
  }

  function setWindow(on) {
    const panel = surface.value?.closest('dialog')
    if (!panel || gone || windowed.value === on) return
    if (on) restoreScroll = panel.scrollTop
    windowed.value = on
    nextTick(() => {
      if (gone || windowed.value !== on) return
      panel.scrollTop = on ? 0 : restoreScroll
      // The toolbar changes and the button used to expand may no longer exist.
      if (!surface.value?.contains(document.activeElement)) surface.value?.focus({ preventScroll: true })
    })
  }

  async function expand(inPage = false) {
    if (gone || requesting) return
    if (windowed.value) return setWindow(false)
    if (document.fullscreenElement) {
      if (document.fullscreenElement === surface.value) {
        try { await document.exitFullscreen() }
        catch { if (!gone) flash('可按 Esc 退出全屏') }
      }
      return
    }
    if (inPage || !nativeAvailable.value) return setWindow(true)

    // A browser can advertise fullscreen and still reject the trusted gesture.
    // A late rejection must never expand a different episode or a closed player.
    const original = video.value
    requesting = true
    try {
      if (document.fullscreenEnabled && surface.value?.requestFullscreen) {
        await surface.value.requestFullscreen()
      } else if (original?.webkitSupportsFullscreen !== false) {
        original.webkitEnterFullscreen()
      } else {
        setWindow(true)
      }
    } catch {
      if (gone || original !== video.value || document.fullscreenElement) return
      setWindow(true)
      flash('浏览器未允许系统全屏，已切换到网页全屏')
    } finally {
      requesting = false
    }
  }

  onMounted(() => document.addEventListener('fullscreenchange', changed))
  onBeforeUnmount(() => {
    gone = true
    document.removeEventListener('fullscreenchange', changed)
    if (document.fullscreenElement === surface.value) document.exitFullscreen().catch(() => {})
  })

  return { fullscreen, windowed, nativeAvailable, expand }
}
