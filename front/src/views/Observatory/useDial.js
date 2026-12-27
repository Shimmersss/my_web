import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

// Both dials use a square CSS box. Render only on a real change or resize,
// and keep a local CSS-pixel hit test from the matching paint.
export function useDial(source, paint) {
  const canvas = ref(null)
  let observer
  let hit

  function draw() {
    const target = canvas.value
    // Layout can briefly pass through widths smaller than the rim on resize.
    const size = target?.clientWidth
    if (!size || size < 66) {
      hit = null
      return
    }
    const density = Math.min(2.5, Math.max(2, window.devicePixelRatio || 1))
    const pixels = Math.min(1800, Math.round(size * density))
    if (target.width !== pixels || target.height !== pixels) {
      target.width = target.height = pixels
    }
    const ctx = target.getContext('2d')
    ctx.setTransform(pixels / size, 0, 0, pixels / size, 0, 0)
    ctx.clearRect(0, 0, size, size)
    hit = paint(ctx, size)
  }

  function pick(event) {
    const box = canvas.value.getBoundingClientRect()
    const k = canvas.value.clientWidth / box.width
    return hit?.((event.clientX - box.left) * k, (event.clientY - box.top) * k)
  }

  watch(source, draw, { flush: 'post' })
  onMounted(() => {
    observer = new ResizeObserver(draw)
    observer.observe(canvas.value)
    draw()
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    hit = null
  })
  return { canvas, pick }
}
