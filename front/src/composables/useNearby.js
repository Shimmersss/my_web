import { onBeforeUnmount, onMounted, ref } from 'vue'

// Start a little ahead of the viewport. Native lazy loading alone can download
// an entire card wall on a tall screen. Share one observer and retire each entry.
const pending = new Map()
let observer

export function useNearby(element, immediate = false) {
  const nearby = ref(false)
  let target
  function stop() {
    if (!target) return
    observer.unobserve(target)
    pending.delete(target)
    target = undefined
    if (!pending.size) {
      observer.disconnect()
      observer = undefined
    }
  }
  function reveal() {
    stop()
    nearby.value = true
  }
  onMounted(() => {
    if (nearby.value || immediate || !element.value || !window.IntersectionObserver) return reveal()
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) pending.get(entry.target)?.()
      }
    }, { rootMargin:'320px 0px' })
    target = element.value
    pending.set(target, reveal)
    observer.observe(target)
  })
  onBeforeUnmount(stop)
  return { nearby, reveal }
}
