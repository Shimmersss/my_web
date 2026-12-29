<template>
  <component v-if="practice.view.value" :is="practice.view.value" :seed="practice.seed.value" @return="practice.back" />
  <div v-else class="station-width excerpt">
    <header class="intro">
      <div>
        <h1 class="station-title">摘录整理</h1>
        <p>粘贴文字，或从 PDF 中摘取几段。自动接回断行，保留段落与列表。</p>
      </div>
      <span class="privacy"><n-icon aria-hidden="true" size="18"><ShieldCheckmarkOutline /></n-icon>原文只在本页处理，复习卡需手动保存</span>
    </header>
    <div class="reader-entry" :class="{ dragging }" @dragover.prevent="dragging = true"
      @dragleave="dragging = false" @drop.prevent="dropFile">
      <div class="book" aria-hidden="true">
        <svg viewBox="0 0 88 84" fill="none" stroke="#284e52" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
          <g class="cover">
            <rect x="23" y="12" width="48" height="63" rx="4" fill="#e8b574" />
            <rect x="20" y="9" width="47" height="63" rx="4" fill="#fffbef"/>
            <path fill="#9ecbc4" d="M20 33h47v37H20z" stroke="none" />
            <path fill="#4f929b" d="m20 53 12-6 11 7 24-3v18H20Z" stroke="none" />
            <circle cx="52" cy="41" r="6" stroke="none" fill="#d37648"/>
            <path d="m42 61 8 0-1-10Z" fill="#fff9ed" stroke="none" />
            <path d="M20 65v3q0 4 4 4h39q4 0 4-4V33M29 20h26m-26 6h16"/>
          </g>
          <path d="m17 52-5 2m3-9-6-2m64-13 6-4" />
        </svg>
      </div>
      <div>
        <h2>{{ dragging ? '松开以打开 PDF' : '从 PDF 摘录' }}</h2>
        <p>选择或拖入一份带文字层的 PDF，最大 50 MB。</p>
      </div>
      <div class="reader-buttons">
        <button type="button" :disabled="opening" class="station-action primary" @click="picker.click()">
          <n-icon aria-hidden="true" size="19"><FolderOpenOutline /></n-icon>打开本地 PDF
        </button>
        <button type="button" :disabled="opening" class="station-action" @click="open()">试读手册</button>
      </div>
      <input ref="picker" type="file" hidden accept=".pdf,application/pdf" aria-label="选择本地 PDF" @change="picked" />
    </div>
    <p v-if="readerError || opening" class="reader-state" role="status">{{ readerError || '正在打开阅读器…' }}</p>
    <component v-if="file && reader" :is="reader" :file="file" :initial="initial" @close="closeReader" @update="append" />
    <section class="settings" aria-label="整理规则">
      <label><input v-model="options.join" type="checkbox"> 合并段内断行</label>
      <label><input v-model="options.spaces" type="checkbox"> 压缩多余空格</label>
      <label><input v-model="options.hyphens" :disabled="!options.join" type="checkbox"> 拼接英文断词</label>
      <p v-if="options.hyphens && options.join">会删除跨行英文单词之间的短横线，请留意原本带连字符的复合词。</p>
    </section>
    <div class="panes">
      <section>
        <header><label for="excerpt-source">原文</label>
          <button v-if="raw" type="button" @click="clear">清空</button>
          <button v-else-if="undo" type="button" @click="raw = undo; undo = ''">撤销清空</button>
          <button v-else type="button" @click="raw = sample">试用示例</button>
        </header>
        <textarea id="excerpt-source" ref="source" v-model="raw" @input="undo = ''" spellcheck="false" maxlength="150000"
          placeholder="在这里粘贴一段论文或笔记…" />
        <footer>{{ raw.length.toLocaleString() }} / 150,000 字符</footer>
      </section>
      <section>
        <header><label for="excerpt-output">整理结果</label>
          <button v-if="result.text" ref="reviewButton" type="button" class="make-card" :disabled="practice.opening.value" @click="toCards">
            <n-icon aria-hidden="true" size="17"><FileTrayStackedOutline /></n-icon>做复习卡
          </button>
          <button type="button" :disabled="!result.text" @click="copy"><n-icon aria-hidden="true" size="17"><CopyOutline /></n-icon>复制结果</button>
        </header>
        <textarea id="excerpt-output" ref="output" readonly spellcheck="false" :value="result.text" placeholder="整理后的内容会出现在这里。" />
        <footer role="status">{{ notice || ('已合并 ' + result.joined + ' 处断行，修复 ' + result.repaired + ' 处断词') }}</footer>
      </section>
    </div>
    <p v-if="raw.length >= 150000" class="limit" role="alert">已达单次字符上限，请核对末尾并分段整理。</p>
  </div>
</template>
<script setup>
import { ref, reactive, computed, watch, shallowRef, onBeforeUnmount } from 'vue'
import { NIcon } from 'naive-ui'
import { CopyOutline, ShieldCheckmarkOutline, FolderOpenOutline, FileTrayStackedOutline } from '@vicons/ionicons5'
import { useStudyView } from '@/components/study/useStudyView'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import { cleanExcerpt } from '@/utils/excerpt'
import { passageSeed } from '@/utils/recallPassage'
import handbook from '@/assets/documents/coast-notes.pdf?url'

const raw = ref('')
const undo = ref('')
const notice = ref('')
const source = ref(null)
const output = ref(null)
const reviewButton = ref(null)
const practice = useStudyView()
function toCards() {
  const { selectionStart, selectionEnd } = output.value
  practice.launch(() => import('@/views/Recall/index.vue'), {
    origin: '摘录', name: '摘录复习', ...passageSeed(output.value.value, selectionStart, selectionEnd)
  }, reviewButton)
}
const sample = '从车窗望出去，海面上\n有两艘小小的白帆。\n\nLight reflects from the surface\nof the ocean. Try joining this sen-\ntence.\n\n• 保留段落\n• 保留列表'
const options = reactive({ join: true, hyphens: false, spaces: true })
const result = computed(() => cleanExcerpt(raw.value, options))
watch(result, () => { notice.value = '' })
const file = shallowRef(null)
useLeaveCheck(() => !!(raw.value || file.value), '摘录和整理结果只在本页保留。离开前可先复制结果。')
const reader = shallowRef(null)
const picker = ref(null)
const opening = ref(false)
const dragging = ref(false)
const readerError = ref('')
const lifetime = new AbortController()
let initial = ''

function picked(event) {
  const chosen = event.target.files[0]
  event.target.value = ''
  if (chosen) open(chosen)
}
function dropFile(event) {
  dragging.value = false
  const files = event.dataTransfer?.files
  if (files?.length === 1) open(files[0])
  else readerError.value = '请一次拖入一份 PDF。'
}
async function open(chosen) {
  if (opening.value || file.value) return
  readerError.value = ''
  if (chosen && !/\.pdf$/i.test(chosen.name) && chosen.type !== 'application/pdf') {
    readerError.value = '请使用 PDF 文件。'
    return
  }
  if (chosen && (chosen.size > 50 * 1024 * 1024 || !chosen.size)) {
    readerError.value = '文件内容为空或超过 50 MB，请重新选择。'
    return
  }
  opening.value = true
  try {
    // Only the bundled example is fetched. Local documents stay as File objects in this tab.
    if (!chosen) {
      const response = await fetch(handbook, { signal: lifetime.signal })
      if (!response.ok) throw new Error()
      chosen = new File([await response.blob()], '海岸观察手册.pdf', { type: 'application/pdf' })
    }
    reader.value = (await import('./LocalReader.vue')).default
    if (lifetime.signal.aborted) return
    initial = raw.value
    file.value = chosen
  } catch {
    if (!lifetime.signal.aborted) readerError.value = '阅读器暂时无法载入，请检查网络后重试。'
  } finally { opening.value = false }
}
function closeReader() {
  file.value = null
  initial = ''
}
function append(value) {
  raw.value = value
  undo.value = ''
}
onBeforeUnmount(() => lifetime.abort())

function clear() {
  undo.value = raw.value
  raw.value = ''
  source.value.focus()
}
async function copy() {
  const text = result.value.text
  try {
    await navigator.clipboard.writeText(text)
    if (text === result.value.text) notice.value = '已复制整理结果'
  } catch {
    output.value?.focus()
    output.value?.select()
    notice.value = '浏览器不允许自动复制。已选中结果，请手动复制。'
  }
}
</script>
<style scoped>
.excerpt { padding: 30px 0 64px; min-height: calc(100vh - 180px); }
.intro, .settings, .settings label, .privacy, .panes header, button { display: flex; align-items: center; gap: 9px; }
.intro, .panes header { justify-content: space-between; flex-wrap: wrap; }
.intro p { color: var(--desk-muted); margin-top: 9px; }
.privacy { font-size: 14px; color: var(--station-teal); }
.reader-entry {
  margin-top: 25px; border: 1px dashed color-mix(in srgb, var(--station-teal) 43%, var(--desk-border));
  border-radius: var(--desk-radius); display: flex; align-items: center; gap: 17px; padding: 16px 24px 16px 16px;
  background: color-mix(in srgb, var(--station-teal-soft) 47%, var(--desk-surface));
  transition: background .28s;
}
.reader-entry.dragging { background: var(--station-teal-soft); }
.reader-entry.dragging > * { pointer-events: none; }
.reader-entry h2 { font-size: 18px; }
.reader-entry p, .reader-state { color: var(--desk-muted); font-size: 14px; margin-top: 4px; }
.reader-state { color: var(--desk-accent); }
.book { flex: 0 0 76px; }
.book svg { display: block; width: 100%; }
.cover { transform-origin: center; transform: rotate(-10deg); transition: transform .42s var(--desk-ease); }
.reader-entry:is(:hover,:focus-within,.dragging) .cover { transform: translateY(-4px) rotate(6deg); }
.reader-buttons { display: flex; align-items: center; gap: 12px; margin-left: auto; flex-wrap: wrap; }
.reader-buttons button { font-size: 14px; }
.settings { flex-wrap: wrap; gap: 6px 28px; margin: 16px 0; }
.settings label { cursor: pointer; min-height: 38px; }
.settings input { width: 18px; height: 18px; accent-color: var(--desk-accent); }
.settings label:has(:disabled) { opacity: .6; }
.settings p, .limit { flex: 1 0 100%; color: var(--desk-accent); font-size: 14px; margin-top: 8px; }
.panes { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 20px; }
.panes section { background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 20px; box-shadow: var(--desk-shadow); }
.panes header { padding: 12px 20px; border-bottom: 1px solid var(--desk-border); }
.panes label { font-weight: 600; font-size: 18px; }
.make-card { margin-left: auto; }
@media (max-width: 1010px) {
  .panes header button { font-size: 14px; gap: 4px; }
  .panes header label { font-size: 16px; }
}
button:not(.station-action) { background: none; color: var(--desk-accent); font: inherit; border: none; cursor: pointer; min-height: 40px; }
button:disabled { cursor: default; color: var(--desk-muted); }
textarea { display: block; width: 100%; height: clamp(320px, 46vh, 660px); background: transparent; color: inherit; padding: 20px; border: 0; resize: vertical; font-size: 16px; line-height: 1.95; }
textarea:focus { outline: 2px solid var(--station-teal); outline-offset: -2px; }
textarea::placeholder { color: var(--desk-subtle); }
footer { border-top: 1px solid var(--desk-border); font-size: 13px; color: var(--desk-muted); padding: 14px 20px; }
@media(max-width: 850px) {
  .reader-entry { display: grid; grid-template-columns: 55px minmax(0, 1fr); padding: 14px; margin-top: 15px; gap: 10px; }
  .reader-buttons { grid-column: 1/-1; justify-self: start; margin: 0; gap: 8px; }
  .reader-entry h2 { font-size: 16px; }
  .reader-entry p { font-size: 13px; }
  .reader-buttons button { padding: 8px 11px; gap: 5px; }
}
@media(max-width: 750px) {
  .excerpt { padding-top: 14px; }
  .intro p, .privacy, .settings { font-size: 14px; }
  .settings { gap: 4px 18px; margin: 14px 0; }
  .panes { grid-template-columns: minmax(0,1fr); gap: 14px; }
  .panes header { padding: 5px 15px; }
  textarea { height: 178px; padding: 14px; line-height: 1.7; }
  footer { padding: 10px 15px; }
}
</style>
