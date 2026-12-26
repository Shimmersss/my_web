<template>
  <dialog ref="dialog" aria-labelledby="reader-title" :class="{ reading: original }" @cancel.prevent="original ? back() : close()">
    <header>
      <h2 id="reader-title"><n-icon size="21"><BookOutline /></n-icon><span :title="file.name">{{ file.name }}</span></h2>
      <div v-if="original" class="zoom" role="group" aria-label="原页缩放">
        <button type="button" aria-label="缩小原页" :disabled="zoomIndex === 0" @click="zoomIndex--"><n-icon size="18"><RemoveOutline /></n-icon></button>
        <button type="button" aria-label="适合宽度" title="恢复到适合宽度" @click="zoomIndex = 0">{{ levels[zoomIndex] * 100 }}%</button>
        <button type="button" aria-label="放大原页" :disabled="zoomIndex === levels.length - 1" @click="zoomIndex++"><n-icon size="18"><AddOutline /></n-icon></button>
      </div>
      <button ref="modeButton" type="button" class="mode" :aria-pressed="original" @click="original ? back() : openPage()">
        <n-icon size="16"><ArrowBackOutline v-if="original" /><ExpandOutline v-else /></n-icon>
        {{ original ? (reviewing ? '返回列表' : '返回选段') : '原页阅读' }}
      </button>
      <button autofocus type="button" class="close" aria-label="关闭阅读器" @click="close"><n-icon size="23"><CloseOutline /></n-icon></button>
    </header>
    <div class="columns">
      <section class="document" aria-label="原文预览">
        <PdfCanvasPreview ref="preview" :file="file" source :zoom="original ? levels[zoomIndex] : 1" @page="read" @unavailable="unavailable">
          <template #layer="{ viewport, number: rendered }">
            <PaperSelection v-if="original && rendered === number && content && text"
              :viewport="viewport" :content="content" :quote="picked || reference?.text" @select="selectOnPage" @notice="notice = $event" />
          </template>
        </PdfCanvasPreview>
      </section>
      <ExcerptList v-if="reviewing" v-show="!original" :pieces="pieces" :staged="staged" :can-undo="!!history.length"
        @edit="replace" @undo="undo" @locate="openPage" />
      <section v-show="!reviewing && !original" class="words">
        <label for="page-words">{{ number ? '第 ' + number + ' 页文字' : '原文文字' }}</label>
        <p v-if="suspect" class="warn" role="alert">文字层中有大量重复或缺失的字，请对照原页核实，或重新导出 PDF。</p>
        <p v-else>拖选可摘一段，多栏请核对顺序。</p>
        <textarea id="page-words" ref="area" :value="text" readonly spellcheck="false" :aria-busy="busy"
          @select="onSelect" @keyup="onSelect" @pointerup="onSelect" @click="onSelect"
          :placeholder="hint" />
        <p role="status" :class="{ warn: tooLong }">{{ status }}</p>
        <div class="actions">
          <button class="station-action primary" :disabled="!excerpt || busy || tooLong || duplicate" @click="add">
            <n-icon size="19"><AddOutline /></n-icon>{{ selection ? '摘取选段' : '摘取本页' }}
          </button>
          <button type="button" class="undo" :disabled="!history.length" @click="undo">撤销上次</button>
        </div>
      </section>
    </div>
    <footer v-if="original" class="reading-tools">
      <div role="status">
        <strong v-if="picked">{{ status }}</strong>
        <span v-else>{{ busy || !text ? hint : notice }}</span>
        <p v-if="picked">{{ picked }}</p>
      </div>
      <button type="button" class="station-action primary" :disabled="!picked || busy || tooLong || duplicate" @click="add">
        <n-icon size="18"><AddOutline /></n-icon>摘取选段
      </button>
    </footer>
    <footer v-else>
      <button v-if="pieces.length" type="button" class="review" :aria-pressed="reviewing" @click="reviewing = !reviewing">
        <n-icon size="17"><BookOutline v-if="reviewing" /><ListOutline v-else /></n-icon>
        <span aria-live="polite">{{ reviewing ? '继续摘取' : '已摘 ' + pieces.length + ' 段' }}</span>
      </button>
      <span v-else aria-live="polite">{{ staged ? '本地选段' : '仅读取本地文字层' }}</span>
      <template v-if="staged">
        <button type="button" class="undo cancel" @click="close">取消</button>
        <button type="button" class="station-action primary" :disabled="!pieces.length" @click="apply">使用摘录</button>
      </template>
      <button v-else type="button" class="station-action" @click="close">{{ pieces.length ? '返回整理' : '关闭' }}</button>
    </footer>
  </dialog>
</template>

<script setup>
import { ref, shallowRef, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { NIcon } from 'naive-ui'
import { AddOutline, ArrowBackOutline, BookOutline, CloseOutline, ExpandOutline, ListOutline, RemoveOutline } from '@vicons/ionicons5'
import ExcerptList from './ExcerptList.vue'
import PaperSelection from './PaperSelection.vue'
import PdfCanvasPreview from '@/components/PdfCanvasPreview.vue'
import { pdfTextLines } from '@/utils/pdfText'

const props = defineProps({
  file: { type: File, required: true },
  initial: { type: String, default: '' },
  staged: Boolean,
  selected: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'update', 'apply'])
const dialog = ref()
const area = ref()
const preview = ref(null)
const modeButton = ref(null)
const content = shallowRef(null)
const reference = shallowRef(null)
const original = ref(false)
const picked = ref('')
const notice = ref('')
const levels = [1, 1.25, 1.5, 2, 2.5, 3]
const zoomIndex = ref(0)
let trigger = null
const number = ref(0)
const text = ref('')
const suspect = computed(() => /([\p{Script=Han}\uFFFD])\1{5,}|\uFFFD{3}/u.test(text.value))
const selection = ref('')
const hint = ref('正在打开文档…')
const busy = ref(true)
let serial = 0
const pieces = shallowRef(props.selected.map(piece => ({ ...piece, id: ++serial })))
const reviewing = ref(pieces.value.length > 0)
const history = shallowRef([])
const excerpt = computed(() => (original.value ? picked.value : selection.value || text.value).trim())
const merged = computed(() => [props.initial, ...pieces.value.map(piece => piece.text)].filter(Boolean).join('\n\n'))
const tooLong = computed(() => merged.value.length + (merged.value ? 2 : 0) + excerpt.value.length > 150000)
const duplicate = computed(() => pieces.value.some(item => item.page === number.value && item.text === excerpt.value))
const status = computed(() => {
  if (busy.value || !text.value) return hint.value
  if (tooLong.value) return '加入后将超过 150,000 字符，请缩小选段。'
  if (duplicate.value) return '已摘取，可翻页或选择其他段落。'
  return (picked.value || selection.value ? '已选 ' : '本页 ') + excerpt.value.length.toLocaleString() + ' 字符'
})

let generation = 0
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => { generation++ })

// The native 'close' event is queued until the next paint. Release the parent
// right away so an immediate new selection cannot be dropped by the file guard.
function close() {
  dialog.value.close()
  emit('close')
}

function selectOnPage(value) {
  picked.value = value
  reference.value = null
  notice.value = '在原页拖选或长按文字。'
}

function openPage(piece) {
  trigger = document.activeElement
  zoomIndex.value = 0
  reference.value = piece || null
  original.value = true
  notice.value = '正在对照原页…'
  picked.value = ''
  if (piece && piece.page !== number.value) preview.value?.showPage(piece.page)
  nextTick(() => modeButton.value?.focus({ preventScroll: true }))
}
async function back() {
  original.value = false
  reference.value = null
  picked.value = ''
  await nextTick()
  const target = trigger?.isConnected && dialog.value?.contains(trigger) ? trigger : modeButton.value
  target?.focus({ preventScroll: true })
  trigger = null
}
function unavailable() {
  generation++
  content.value = null
  picked.value = ''
  busy.value = false
  text.value = selection.value = ''
  hint.value = '无法打开文档，请检查 PDF 是否损坏或已加密。'
}

async function read(page) {
  const current = ++generation
  number.value = page.number
  content.value = null
  picked.value = ''
  if (reference.value?.page !== number.value) reference.value = null
  notice.value = '正在对照原页…'
  busy.value = true
  text.value = selection.value = ''
  hint.value = '正在读取这一页…'
  try {
    const data = await page.text()
    if (generation !== current) return
    text.value = pdfTextLines(data.items)
    content.value = data
    hint.value = text.value ? '' : '本页没有可提取的文字。扫描件和纯图片需要先做文字识别。'
    await nextTick()
    if (area.value && generation === current) {
      area.value.scrollTop = 0
      area.value.setSelectionRange(0, 0)
    }
  } catch {
    if (generation === current) hint.value = '本页文字层无法读取，试试其他页。'
  } finally {
    if (generation === current) busy.value = false
  }
}
function onSelect() {
  if (!area.value || busy.value) return
  const { selectionStart, selectionEnd } = area.value
  selection.value = text.value.slice(selectionStart, selectionEnd).trim()
}
function add() {
  if (!original.value) onSelect()
  if (!excerpt.value || busy.value || tooLong.value || duplicate.value) return
  replace([...pieces.value, { text: excerpt.value, page: number.value, id: ++serial }])
  if (original.value) {
    const range = window.getSelection()
    if (dialog.value?.contains(range?.anchorNode)) range?.removeAllRanges()
    picked.value = ''
    notice.value = '已摘取，共 ' + pieces.value.length + ' 段。'
  }
}
function update(next) {
  pieces.value = next
  if (!next.length) reviewing.value = false
  if (!props.staged) emit('update', merged.value)
}
function replace(next) {
  history.value = [...history.value.slice(-31), pieces.value]
  update(next)
}
function undo() {
  if (!history.value.length) return
  const previous = history.value.at(-1)
  history.value = history.value.slice(0, -1)
  update(previous)
}
function apply() {
  if (!props.staged || !pieces.value.length) return
  emit('apply', pieces.value)
  close()
}
</script>

<style scoped>
dialog {
  width: min(1120px, 96vw); max-width: none; max-height: 95vh; max-height: 95dvh;
  border-radius: 22px; background: var(--desk-surface); color: var(--desk-text);
  border: 1px solid var(--desk-border); padding: 0; margin: auto; overscroll-behavior: contain;
  box-shadow: 0 20px 110px #0013264d;
}
dialog::backdrop { background: #07182296; backdrop-filter: blur(6px); }
header, footer, h2, .actions, button { display: flex; align-items: center; gap: 12px; }
header, footer { padding: 14px 22px; justify-content: space-between; }
h2 { font-size: 18px; font-weight: 600; min-width: 0; line-height: 1.5; }
h2 span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
h2 i { flex-shrink: 0; }
.review {
  font: inherit; font-size: 14px; gap: 6px; padding: 0 10px; color: var(--station-teal); background: var(--station-teal-soft);
  border: 0; min-height: 40px; border-radius: 12px; cursor: pointer;
}
.review[aria-pressed=true] { box-shadow: inset 0 0 0 1px currentColor; }
.cancel { margin-left: auto; padding: 0 6px; }
.close, .undo { color: var(--desk-muted); border: 0; background: none; cursor: pointer; justify-content: center; min-height: 40px; }
.mode {
  margin-left: auto; flex: none; padding: 6px 9px; font: inherit; gap: 5px; font-size: 14px; min-height: 40px;
  border: 0; border-radius: 10px; background: var(--station-teal-soft); color: var(--station-teal); cursor: pointer;
}
.mode:hover { text-decoration: underline; text-underline-offset: 3px; }
.zoom { display: flex; flex: none; border-radius: 11px; background: var(--desk-soft); margin-left: auto; }
.zoom + .mode { margin-left: 0; }
.zoom button {
  min-width: 40px; height: 40px; justify-content: center; color: var(--desk-text); cursor: pointer;
  background: transparent; border: 0; border-radius: 11px; font: 500 13px system-ui, sans-serif;
}
.zoom button:nth-child(2) { min-width: 48px; font-variant-numeric: tabular-nums; }
.zoom button:enabled:hover { background: var(--desk-tint); color: var(--desk-accent); }
.close { flex: 0 0 40px; border-radius: 50%; }
.close:hover { background: var(--desk-soft); }
.columns { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); border-block: 1px solid var(--desk-border); }
.document { background: var(--desk-soft); min-width: 0; }
.document :deep(.canvas-shell) { height: clamp(270px, 61vh, 720px); max-height: none; }
.words { display: flex; flex-direction: column; min-width: 0; padding: clamp(16px, 2.3vw, 32px); gap: 10px; }
label { font-size: 17px; font-weight: 600; }
p, footer span, button { font-size: 14px; }
p { color: var(--desk-muted); }
p[role=status], footer span { color: var(--station-teal); }
p.warn { color: var(--desk-accent); }
textarea {
  width: 100%; flex: 1; min-height: 165px; resize: none; padding: 15px; border-radius: 10px; font: inherit;
  border: 1px solid var(--desk-border); background: var(--desk-bg); color: inherit; line-height: 1.9;
}
textarea::placeholder { color: var(--desk-subtle); }
.actions { flex-wrap: wrap; }
button:disabled { cursor: default; opacity: .55; }
@media (prefers-reduced-motion: no-preference) {
  dialog[open] { animation: unfold .46s var(--desk-ease) both; }
}
@keyframes unfold { from { opacity: 0; transform: translateY(14px) scale(.98); } }
@media (max-width: 720px) {
  dialog { border-radius: 16px; }
  header, footer { padding: 7px 14px; }
  h2 { font-size: 16px; }
  footer { gap: 5px; padding-inline: 10px; flex-wrap: wrap; }
  footer .station-action { padding: 7px 12px; font-size: 14px; }
  .review { gap: 4px; padding-inline: 7px; }
  .columns { grid-template-columns: minmax(0, 1fr); }
  .document :deep(.canvas-shell) { height: clamp(125px, 27vh, 260px); }
  .words { padding: 12px 14px; gap: 6px; }
  p, footer span { font-size: 13px; line-height: 1.45; }
  textarea { min-height: 116px; flex: auto; height: 16vh; padding: 8px 12px; font-size: 16px; line-height: 1.65; }
}
@media (max-width: 720px) and (max-height: 740px) {
  .document :deep(.canvas-shell) { height: clamp(110px, 21dvh, 155px); }
  textarea { min-height: 94px; height: 15dvh; }
  .words { padding-block: 8px; }
}
@media (min-width: 550px) and (max-height: 510px) {
  header, footer { padding: 3px 12px; }
  h2, label { font-size: 15px; }
  .columns { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .document :deep(.canvas-shell) { height: max(125px, 95dvh - 154px); }
  .document :deep(.preview-controls) { min-height: 48px; gap: 5px; padding-inline: 2px; }
  .words { gap: 4px; padding: 7px 12px; }
  p { font-size: 12px; line-height: 1.4; }
  textarea { min-height: 58px; height: auto; flex: 1; font-size: 16px; padding: 6px 9px; line-height: 1.55; }
  .actions .station-action, .undo { padding-block: 4px; min-height: 38px; }
}
.reading .columns { grid-template-columns: minmax(0, 1fr); }
.reading .document :deep(.canvas-shell) { height: max(110px, 95dvh - 245px); }
.reading-tools { gap: 10px; flex-wrap: nowrap; }
.reading-tools button { flex: none; }
.reading-tools div { min-width: 0; display: grid; gap: 3px; }
.reading-tools strong { font-size: 14px; color: var(--station-teal); }
.reading-tools p { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
@media (max-width: 720px) {
  header { padding-right: 7px; gap: 4px; }
  .reading h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .zoom { margin-left: 0; margin-right: auto; }
  .mode { font-size: 13px; padding-inline: 8px; }
  .reading .document :deep(.canvas-shell) { height: max(115px, 95dvh - 204px); }
  .reading-tools .station-action { padding-inline: 9px; gap: 4px; }
}
@media (max-height: 510px) {
  .reading .document :deep(.canvas-shell) { height: max(110px, 95dvh - 160px); }
}
</style>
