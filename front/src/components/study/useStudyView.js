import { ref, shallowRef, onBeforeUnmount, nextTick } from 'vue'
import { useMessage } from 'naive-ui'

// An in-page exercise owns a copy of just the chosen material. Returning
// restores the source workspace without storing any text in URL/history.
export function useStudyView() {
  const view = shallowRef(null)
  const seed = shallowRef(null)
  const opening = ref(false)
  const message = useMessage()
  let disposed = false
  let scroll, trigger
  onBeforeUnmount(() => { disposed = true })
  async function launch(load, value, sourceButton) {
    if (opening.value || disposed || view.value) return
    opening.value = true
    try {
      const component = await load()
      if (disposed) return
      scroll = window.scrollY
      trigger = sourceButton
      seed.value = value
      view.value = component.default
      await nextTick()
      if (disposed) return
      document.getElementById('main-content')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } catch {
      if (!disposed) message.error('暂时无法打开练习，请检查网络后重试。')
    } finally { opening.value = false }
  }
  async function back() {
    seed.value = view.value = null
    await nextTick()
    if (disposed) return
    window.scrollTo(0, scroll)
    trigger?.value?.focus({ preventScroll: true })
    trigger = null
  }
  return { view, seed, opening, launch, back }
}
