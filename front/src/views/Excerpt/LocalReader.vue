<template>
  <dialog ref="dialog" aria-labelledby="reader-title" @cancel.prevent="close">
    <header>
      <h2 id="reader-title"><n-icon size="21"><BookOutline /></n-icon>{{ file.name }}</h2>
      <button autofocus type="button" class="close" aria-label="关闭阅读器" @click="close"><n-icon size="23"><CloseOutline /></n-icon></button>
    </header>
    <div class="columns">
      <section class="document" aria-label="原文预览">
        <PdfCanvasPreview :file="file" source @page="read" @unavailable="unavailable" />
      </section>
      <section class="words">
        <label for="page-words">{{ number ? '第 ' + number + ' 页文字' : '原文文字' }}</label>
        <p v-if="suspect" class="warn" role="alert">文字层中有大量重复或缺失的字，请对照原页核实，或重新导出 PDF。</p>
        <p v-else>拖选可以只摘一段。多栏排版请对照原页检查顺序。</p>
        <textarea id="page-words" ref="area" :value="text" readonly spellcheck="false" :aria-busy="busy"
          @select="onSelect" @keyup="onSelect" @pointerup="onSelect" @click="onSelect"
          :placeholder="hint" />
        <p role="status" :class="{ warn: tooLong }">{{ status }}</p>
        <div class="actions">
          <button class="station-action primary" :disabled="!excerpt || busy || tooLong || duplicate" @click="add">
            <n-icon size="19"><AddOutline /></n-icon>{{ selection ? '摘取选段' : '摘取本页' }}
          </button>
          <button class="undo" :disabled="!pieces.length" @click="remove">撤销上次</button>
        </div>
      </section>
    </div>
    <footer>
      <span aria-live="polite">{{ pieces.length ? '已加入原文 ' + pieces.length + ' 段' : '仅读取本地文字层' }}</span>
      <button type="button" class="station-action" @click="close">{{ pieces.length ? '返回整理' : '关闭' }}</button>
    </footer>
  </dialog>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { NIcon } from 'naive-ui'
import { AddOutline, BookOutline, CloseOutline } from '@vicons/ionicons5'
import PdfCanvasPreview from '@/components/PdfCanvasPreview.vue'
import { pdfTextLines } from '@/utils/pdfText'

const props = defineProps({ file: { type: File, required: true }, initial: { type: String, default: '' } })
const emit = defineEmits(['close', 'update'])
const dialog = ref()
const area = ref()
const number = ref(0)
const text = ref('')
const suspect = computed(() => /([\p{Script=Han}\uFFFD])\1{5,}|\uFFFD{3}/u.test(text.value))
const selection = ref('')
const hint = ref('正在打开文档…')
const busy = ref(true)
const pieces = ref([])
const excerpt = computed(() => (selection.value || text.value).trim())
const merged = computed(() => [props.initial, ...pieces.value.map(piece => piece.text)].filter(Boolean).join('\n\n'))
const tooLong = computed(() => merged.value.length + (merged.value ? 2 : 0) + excerpt.value.length > 150000)
const duplicate = computed(() => pieces.value.some(item => item.page === number.value && item.text === excerpt.value))
const status = computed(() => {
  if (busy.value || !text.value) return hint.value
  if (tooLong.value) return '加入后将超过 150,000 字符，请缩小选段。'
  if (duplicate.value) return '已加入原文，可翻页或选择其他段落。'
  return (selection.value ? '已选 ' : '本页 ') + excerpt.value.length.toLocaleString() + ' 字符'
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

function unavailable() {
  generation++
  busy.value = false
  text.value = selection.value = ''
  hint.value = '无法打开文档，请检查 PDF 是否损坏或已加密。'
}

async function read(page) {
  const current = ++generation
  number.value = page.number
  busy.value = true
  text.value = selection.value = ''
  hint.value = '正在读取这一页…'
  try {
    const content = await page.text()
    if (generation !== current) return
    text.value = pdfTextLines(content.items)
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
  onSelect()
  if (!excerpt.value || busy.value || tooLong.value || duplicate.value) return
  pieces.value.push({ text: excerpt.value, page: number.value })
  emit('update', merged.value)
}
function remove() {
  pieces.value.pop()
  emit('update', merged.value)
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
h2 { font-size: 18px; font-weight: 600; overflow-wrap: anywhere; line-height: 1.5; }
h2 i { flex-shrink: 0; }
.close, .undo { color: var(--desk-muted); border: 0; background: none; cursor: pointer; justify-content: center; min-height: 40px; }
.close { flex: 0 0 40px; border-radius: 50%; }
.close:hover { background: var(--desk-soft); }
.columns { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); border-block: 1px solid var(--desk-border); }
.document { background: var(--desk-soft); }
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
</style>
