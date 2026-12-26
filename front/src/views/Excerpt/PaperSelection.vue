<template>
  <div ref="layer" class="paper-selection" :style="{ '--scale-factor': viewport.scale * viewport.userUnit }"
    @pointerdown="clearSelection" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { passageBounds } from './passage'

const props = defineProps({
  viewport: { type: Object, required: true },
  content: { type: Object, required: true },
  quote: String
})
const emit = defineEmits(['select', 'notice'])
const layer = ref(null)
let rendered, highlight, stopped = false
const key = 'shimmer-passage'

function clearMark() {
  if (highlight && CSS.highlights.get(key) === highlight) CSS.highlights.delete(key)
  highlight = null
}

function clearSelection() {
  clearMark()
  emit('select', '')
}

// Clicking the add button collapses a native selection. Hold its exact text in
// memory until a new selection on the page, an explicit add or a page change.
function capture() {
  const selection = window.getSelection()
  if (!layer.value || !selection || selection.isCollapsed || selection.rangeCount !== 1) return
  const range = selection.getRangeAt(0)
  if (!layer.value.contains(range.startContainer) || !layer.value.contains(range.endContainer)) return
  const picked = selection.toString().trim()
  if (picked) {
    clearMark()
    emit('select', picked)
  }
}

function locate() {
  const spans = rendered.textDivs
  const bounds = passageBounds(spans.map(span => span.textContent), props.quote)
  if (!bounds) return false
  const { from, to } = bounds
  const range = document.createRange()
  range.setStart(spans[from.run].firstChild, from.offset)
  range.setEnd(spans[to.run].firstChild, to.offset)
  const pane = layer.value.closest('.canvas-shell')
  const first = range.getClientRects()[0]
  if (pane && first) {
    const box = pane.getBoundingClientRect()
    pane.scrollTop += first.top - box.top - pane.clientHeight * .25
    if (first.left < box.left || first.right > box.right) {
      pane.scrollLeft += first.left - box.left - pane.clientWidth * .08
    }
  }
  if (!window.CSS?.highlights || typeof Highlight !== 'function') return false
  highlight = new Highlight(range)
  CSS.highlights.set(key, highlight)
  return true
}

onMounted(async () => {
  try {
    // One selectable page at a time. Protect mobile browsers from huge DOM
    // layers. The canvas and plain text reader are independent of this layer.
    const items = props.content.items
    if (items.length > 12000 || items.reduce((length, item) => length + (item.str?.length || 0), 0) > 150000) {
      emit('notice', '本页排版较复杂，请返回文字区选段。')
      return
    }
    rendered = new TextLayer({ container: layer.value, textContentSource: props.content, viewport: props.viewport })
    await rendered.render()
    if (stopped) return
    document.addEventListener('selectionchange', capture)
    if (props.quote) emit('notice', locate() ? '已标出原文' : '已打开原页，请对照原文。')
    else emit('notice', '在原页拖选或长按文字。')
  } catch {
    if (!stopped) emit('notice', '本页无法直接选字，请返回文字区。')
  }
})
onBeforeUnmount(() => {
  stopped = true
  document.removeEventListener('selectionchange', capture)
  clearMark()
  rendered?.cancel()
})
</script>

<style scoped>
.paper-selection {
  position: absolute; left: 0; top: 0; overflow: clip; transform-origin: top left;
  line-height: 1; text-align: left; -webkit-text-size-adjust: none; text-size-adjust: none;
  -webkit-user-select: text; user-select: text; forced-color-adjust: none;
}
.paper-selection[data-main-rotation="90"] { transform: rotate(90deg) translateY(-100%); }
.paper-selection[data-main-rotation="180"] { transform: rotate(180deg) translate(-100%, -100%); }
.paper-selection[data-main-rotation="270"] { transform: rotate(270deg) translateX(-100%); }
.paper-selection :deep(:is(span, br)) {
  position: absolute; white-space: pre; color: transparent; cursor: text; transform-origin: 0 0;
}
.paper-selection :deep(span::selection) { color: transparent; background: #1e91ab52; }
.paper-selection :deep(span::highlight(shimmer-passage)) { color: transparent; background: #ffc13370; }
</style>
