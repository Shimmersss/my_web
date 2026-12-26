import { onMounted, onBeforeUnmount, watch } from 'vue'

// Draw only while visible. Sleeping stops simulated time too, avoiding a jump on return.
export function useScene(canvas, draw, paused, fps = 30) {
  let frame = 0
  let observer, resizer, motion, context
  let width = 0, height = 0, elapsed = 0, previous = 0
  let visible = false
  const area = 2_300_000

  function running() {
    return visible && !document.hidden && !paused.value && !motion.matches
  }

  function render() {
    if (context && width && height) draw(context, width, height, elapsed / 1000)
  }

  function loop(now) {
    if (!running()) return
    const delta = now - previous
    if (delta >= 1000 / fps - 1) {
      elapsed += Math.min(delta, 80)
      previous = now
      render()
    }
    frame = requestAnimationFrame(loop)
  }

  function update() {
    if (!context) return
    cancelAnimationFrame(frame)
    if (!visible || document.hidden) return
    render()
    previous = performance.now()
    if (running()) frame = requestAnimationFrame(loop)
  }

  function resize() {
    const el = canvas.value
    if (!el) return
    width = el.clientWidth
    height = el.clientHeight
    if (!width || !height) return
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(area / (width * height)))
    el.width = Math.round(width * scale)
    el.height = Math.round(height * scale)
    context.setTransform(el.width / width, 0, 0, el.height / height, 0, 0)
    update()
  }

  onMounted(() => {
    context = canvas.value.getContext('2d')
    if (!context) return
    motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    observer = new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; update() })
    observer.observe(canvas.value)
    resizer = new ResizeObserver(resize)
    resizer.observe(canvas.value)
    resize()
  })
  watch(paused, update)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    resizer?.disconnect()
    observer?.disconnect()
    motion?.removeEventListener('change', update)
    document.removeEventListener('visibilitychange', update)
    context = null
  })
  return update
}
