import { computed, onScopeDispose, ref, watch } from 'vue'
import { elapsed } from './catalogue'
import { validLoop } from './chapters'

// One timer for the active range. A seek, a pause or a stalled clock always
// re-samples the media time before deciding to go back to A.
export function usePlayerLoop({ video, length, jump, play, flash }) {
  const from = ref(null)
  const until = ref(null)
  const active = computed(() => until.value != null)
  let clock

  function cancel() {
    clearTimeout(clock)
    clock = undefined
  }
  function clear(message) {
    cancel()
    from.value = until.value = null
    if (message) flash(message)
  }
  function schedule() {
    cancel()
    const el = video.value
    if (!active.value || !el || el.paused || el.seeking || el.readyState < 2) return
    const left = until.value - el.currentTime
    if (left <= 0) {
      jump(from.value)
      return
    }
    clock = setTimeout(schedule, Math.max(24, Math.min(30000, left * 1000 / (el.playbackRate || 1))))
  }
  function repeatAtEnd() {
    if (!active.value) return false
    cancel()
    jump(from.value)
    play()
    return true
  }
  function begin(a, b) {
    if (!validLoop(a, b, length.value)) {
      flash('请将终点设在起点至少一秒后')
      return
    }
    from.value = a
    until.value = b
    jump(a)
    play()
    flash('循环 ' + elapsed(a) + ' – ' + elapsed(b))
  }
  function mark() {
    const el = video.value
    if (active.value) return clear('已取消循环')
    if (!el || !length.value || !el.readyState || el.error) return flash('请先加载媒体')
    if (from.value != null) return begin(from.value, el.currentTime)
    if (length.value - el.currentTime < 1) return flash('起点和片尾之间需要留出一秒')
    from.value = el.currentTime
    flash('起点 ' + elapsed(from.value) + ' · 再按 R 设终点')
  }
  function seeking(t) {
    cancel()
    if (active.value && (t < from.value - .05 || t >= until.value)) clear('已离开循环区间')
  }
  watch(length, value => {
    if (from.value == null) return
    if (from.value >= value || (active.value && until.value > value)) clear()
  })
  onScopeDispose(cancel)
  return { from, until, active, mark, begin, clear, cancel, seeking, schedule, repeatAtEnd }
}
