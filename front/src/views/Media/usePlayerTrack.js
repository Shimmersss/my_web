import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { percent } from './catalogue.js'

// TimeRanges is a snapshot. A jump may leave several disjoint buffered islands.
export function bufferedParts(ranges, duration) {
  if (!ranges || !Number.isFinite(duration) || duration <= 0) return []
  const parts = []
  for (let i = 0; i < ranges.length; i++) {
    const start = Math.max(0, ranges.start(i))
    const end = Math.min(duration, ranges.end(i))
    if (end > start) parts.push({ start, end })
  }
  return parts
}

export function usePlayerTrack({ video, time, length, jump, save }) {
  const parts = shallowRef([])
  const hover = ref(null)
  const draft = ref(null)
  const displayTime = computed(() => draft.value ?? time.value)
  const point = computed(() => draft.value == null ? hover.value : percent(draft.value, length.value))
  const bufferedEnd = computed(() => parts.value.find(p => p.start <= time.value && time.value <= p.end)?.end)
  let pointer

  function buffer() {
    parts.value = bufferedParts(video.value?.buffered, length.value)
  }
  function preview(event) {
    if (pointer != null || event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    hover.value = percent(event.clientX - rect.left, rect.width)
  }
  function hide() { hover.value = null }
  function cancel() {
    if (pointer != null) {
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', finish, true)
      window.removeEventListener('blur', cancel)
    }
    pointer = undefined
    draft.value = null
    hide()
  }
  function begin(event) {
    if (!event.isPrimary || event.button !== 0) return
    cancel()
    pointer = event.pointerId
    // Keep the native range thumb, including releases outside the element.
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', finish, true)
    window.addEventListener('blur', cancel)
  }
  function input(event) {
    const desired = event.target.valueAsNumber
    if (!Number.isFinite(desired)) return
    // Keyboard and assistive technology input must remain immediate.
    if (pointer == null) jump(desired)
    else draft.value = desired
  }
  function finish(event) {
    if (event.pointerId !== pointer) return
    const target = draft.value
    cancel()
    if (event.type === 'pointerup' && target != null) {
      jump(target)
      save()
    }
  }
  function reset() {
    cancel()
    parts.value = []
  }
  onScopeDispose(cancel)
  return { displayTime, point, bufferedEnd, parts, buffer, preview, hide, begin, input, cancel, reset }
}
