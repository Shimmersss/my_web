<template>
  <div ref="shellRef" class="pdf-canvas-preview" :class="{ source, presentation }">
    <div v-if="loading" class="preview-state">正在渲染 PDF...</div>
    <n-alert v-else-if="error" type="warning" title="PDF 预览暂不可用">
      {{ error }}
    </n-alert>
    <template v-else>
      <div v-if="!presentation" class="preview-controls" role="group" aria-label="PDF 分页">
        <n-button size="small" :disabled="pageNumber <= 1" @click="showPage(pageNumber - 1)">上一页</n-button>
        <label>
          <input type="number" min="1" :max="pageCount" :value="pageNumber" inputmode="numeric"
            aria-label="跳转至 PDF 页码" @change="jump" @keydown.enter.prevent="$event.target.blur()" />
          / {{ pageCount }} 页
        </label>
        <n-button size="small" :disabled="pageNumber >= pageCount" @click="showPage(pageNumber + 1)">下一页</n-button>
      </div>
      <div ref="paneRef" class="canvas-shell" :aria-busy="rendering">
        <div class="paper-frame">
          <canvas ref="canvasRef" :aria-label="'PDF 第 ' + pageNumber + ' 页预览'"></canvas>
          <slot v-if="displayed" name="layer" v-bind="displayed" />
        </div>
      </div>
      <slot :page="pageNumber" :count="pageCount" :rendering="rendering"/>
    </template>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useSlots, watch } from 'vue'
import { getDocument, PDFWorker, version } from 'pdfjs-dist/legacy/build/pdf.mjs'
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'
import { createPdfRenderCoordinator } from '@/utils/pdfRenderCoordinator'

const pdfAssets = new URL(import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/assets/pdfjs-' + version + '/', location.origin)
const emit = defineEmits(['page', 'unavailable'])
const props = defineProps({
  source: Boolean,
  presentation: Boolean,
  zoom: { type: Number, default: 1 },
  file: {
    type: Blob,
    required: true
  }
})

const shellRef = ref(null)
const canvasRef = ref(null)
const paneRef = ref(null)
const slots = useSlots()
const displayed = shallowRef(null)
const loading = ref(true)
const error = ref('')
const rendering = ref(false)
const pageNumber = ref(1)
const pageCount = ref(0)

let pdfDocument = null
let resources = null
let loadGeneration = 0
let resizeObserver = null
let resizeTimer = null
const renderCoordinator = createPdfRenderCoordinator()

async function destroyDocument() {
  const previous = resources
  pdfDocument = resources = null
  try {
    await renderCoordinator.invalidate()
    await previous?.load?.destroy()
  } finally {
    previous?.worker?.destroy()
    previous?.port.terminate()
  }
}

async function renderPage(keepCenter = false) {
  if (!pdfDocument || !canvasRef.value || !shellRef.value) return
  displayed.value = null
  const document = pdfDocument
  const documentGeneration = loadGeneration
  const requestedPage = pageNumber.value
  const renderToken = await renderCoordinator.prepare()
  if (
    !renderCoordinator.isCurrent(renderToken) ||
    documentGeneration !== loadGeneration ||
    document !== pdfDocument
  ) return

  const page = await document.getPage(requestedPage)
  if (
    !renderCoordinator.isCurrent(renderToken) ||
    documentGeneration !== loadGeneration ||
    document !== pdfDocument
  ) return

  const baseViewport = page.getViewport({ scale: 1 })
  const zoom = Math.min(3, Math.max(1, props.zoom || 1))
  const fitWidth = props.presentation
    ? Math.min(1100, Math.max(160, window.innerHeight * .54) * baseViewport.width / baseViewport.height)
    : 1100
  const availableWidth = Math.round(Math.max(props.presentation ? 1 : 120, Math.min(shellRef.value.clientWidth - 24, fitWidth)) * zoom)
  const cssScale = availableWidth / baseViewport.width
  const height = baseViewport.height * cssScale
  const outputScale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(6000000 / (availableWidth * height)), 8192 / height)
  const viewport = page.getViewport({ scale: cssScale * outputScale })
  const canvas = canvasRef.value
  const context = canvas.getContext('2d', { alpha: false })
  const pane = paneRef.value
  const center = keepCenter && pane && canvas.clientWidth && canvas.clientHeight ? {
    x: (pane.scrollLeft + pane.clientWidth / 2 - canvas.parentElement.offsetLeft) / canvas.clientWidth,
    y: (pane.scrollTop + pane.clientHeight / 2 - canvas.parentElement.offsetTop) / canvas.clientHeight,
  } : null

  canvas.parentElement.classList.toggle('magnified', zoom > 1)
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  canvas.style.width = `${availableWidth}px`
  canvas.style.height = `${Math.ceil(height)}px`

  if (center) {
    pane.scrollLeft = center.x * canvas.clientWidth + canvas.parentElement.offsetLeft - pane.clientWidth / 2
    pane.scrollTop = center.y * canvas.clientHeight + canvas.parentElement.offsetTop - pane.clientHeight / 2
  }

  const task = page.render({ canvasContext: context, viewport })
  if (!renderCoordinator.attach(renderToken, task)) return
  await renderCoordinator.wait(renderToken, task)
  // Only a current, finished page can own an optional reader selection layer.
  // It uses CSS pixels, independent of the canvas backing resolution.
  if (slots.layer && renderCoordinator.isCurrent(renderToken) && document === pdfDocument &&
      requestedPage === pageNumber.value && canvas.clientWidth > 0) {
    displayed.value = { number: requestedPage, viewport: page.getViewport({ scale: canvas.clientWidth / baseViewport.width }) }
  }
}

function jump(event) {
  const next = Number(event.target.value)
  if (Number.isInteger(next) && next > 0) showPage(next)
  event.target.value = String(pageNumber.value)
}

async function showPage(nextPage) {
  if (!pdfDocument || !Number.isInteger(nextPage)) return
  const requested = Math.min(Math.max(1, nextPage), pageCount.value)
  const generation = loadGeneration
  pageNumber.value = requested
  const document = pdfDocument
  emit('page', {
    number: requested,
    count: pageCount.value,
    text: async () => (await document.getPage(requested)).getTextContent()
  })
  rendering.value = true
  if (paneRef.value) paneRef.value.scrollTop = paneRef.value.scrollLeft = 0
  try {
    await renderPage()
  } catch {
    if (generation === loadGeneration && pageNumber.value === requested) {
      error.value = '当前页渲染失败，请重新打开预览。'
      if (props.presentation) emit('unavailable')
    }
  } finally {
    if (generation === loadGeneration && pageNumber.value === requested) rendering.value = false
  }
}

async function loadDocument(file) {
  const generation = ++loadGeneration
  displayed.value = null
  loading.value = true
  error.value = ''
  pageNumber.value = 1
  pageCount.value = 0
  await destroyDocument().catch(() => {})

  try {
    if (generation !== loadGeneration) return
    const data = new Uint8Array(await file.arrayBuffer())
    if (generation !== loadGeneration) return
    // A preview owns its PDF.js worker. Leaving the tool releases the original file and its worker.
    const current = { port: new PdfWorker() }
    resources = current
    current.worker = new PDFWorker({ port: current.port })
    current.load = getDocument({
      data,
      worker: current.worker,
      isEvalSupported: false,
      cMapUrl: new URL('cmaps/', pdfAssets).href,
      cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href
    })
    const document = await current.load.promise
    if (generation !== loadGeneration) return
    pdfDocument = document
    pageCount.value = document.numPages
    loading.value = false
    rendering.value = true
    await nextTick()
    if (generation === loadGeneration) await showPage(1)
  } catch {
    if (generation === loadGeneration) {
      error.value = props.source ? '当前设备无法预览原文，请确认文件完整且无需密码。' : 'PDF 无法在当前设备渲染，请刷新预览或直接下载 PDF。'
      emit('unavailable')
      await destroyDocument().catch(() => {})
    }
  } finally {
    if (generation === loadGeneration) loading.value = false
  }
}

defineExpose({ showPage })

watch(() => props.file, file => loadDocument(file), { immediate: true })
watch(() => props.zoom, () => {
  window.clearTimeout(resizeTimer)
  renderPage(true).catch(() => { error.value = '无法调整预览，请重新打开文档。' })
}, { flush: 'post' })

onMounted(() => {
  resizeObserver = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      const pane = paneRef.value
      const keepCenter = slots.layer && pane && (pane.scrollTop > 0 || pane.scrollLeft > 0)
      renderPage(keepCenter).catch(() => {})
    }, 120)
  })
  if (shellRef.value) resizeObserver.observe(shellRef.value)
})

onBeforeUnmount(() => {
  loadGeneration += 1
  resizeObserver?.disconnect()
  window.clearTimeout(resizeTimer)
  destroyDocument().catch(() => {})
})
</script>

<style scoped>
.pdf-canvas-preview {
  width: 100%;
  min-width: 0;
  background: var(--desk-soft);
}

.preview-state {
  min-height: 360px;
  display: grid;
  place-items: center;
  color: var(--desk-muted);
}

.preview-controls {
  min-height: 52px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--desk-border);
  background: var(--desk-surface);
}

.preview-controls label { white-space: nowrap; color: var(--desk-muted); font-size: 13px; }
.preview-controls input {
  width: 3.5em; padding: 4px 2px; text-align: center; font-size: 14px; font-variant-numeric: tabular-nums;
  border: 1px solid var(--desk-border); border-radius: 7px; color: var(--desk-text); background: var(--desk-bg);
  appearance: textfield;
}
.preview-controls input::-webkit-inner-spin-button { appearance: none; }
.source .canvas-shell { min-height: 0; max-height: min(58vh, 570px); }
.source .preview-state { min-height: 175px; }
.presentation .canvas-shell { min-height: 0; max-height: max(240px, 66svh); }
.presentation .paper-frame:not(.magnified) { width: 100%; }
.presentation .paper-frame:not(.magnified) canvas {
  width: auto !important; max-width: 100%; max-height: var(--slide-height, 54svh);
}
.presentation .preview-state { min-height: 140px; }
.canvas-shell[aria-busy="true"] canvas { opacity: .45; }
@media (max-width: 420px) {
  .preview-controls { padding-inline: 4px; }
  .preview-controls input { font-size: 16px; width: 2.9em; }
}

.canvas-shell {
  position: relative; width: 100%;
  min-height: 360px;
  max-height: 72vh;
  padding: 12px;
  overflow: auto;
  text-align: center;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.paper-frame { position: relative; width: max-content; max-width: 100%; margin: 0 auto; }
.paper-frame.magnified, .paper-frame.magnified canvas { max-width: none; }

canvas {
  display: block;
  max-width: 100%;
  height: auto !important;
  margin: 0 auto;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

@media (max-width: 480px) {
  .preview-controls {
    gap: 8px;
  }

  .canvas-shell {
    padding: 8px;
    max-height: 66vh;
  }
}
</style>
