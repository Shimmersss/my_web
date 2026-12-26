<template>
  <section class="shelf" aria-label="本地文献夹">
    <div class="inbox" :class="{ dragging, compact: records.length }"
      @dragover.prevent="dragging = true" @dragleave.self="dragging = false" @drop.prevent="addFiles">
      <div class="invite">
        <h2>{{ dragging ? '松开以整理题录' : records.length ? '继续添加题录' : '带上你的阅读清单' }}</h2>
        <p>拖入 BibTeX 或 RIS 文件，按 DOI 或完整的作者、年份和标题去重。</p>
        <div class="actions">
          <button class="station-action primary" type="button" :disabled="!!busy" @click="picker.click()">
            <n-icon size="19"><FolderOpenOutline /></n-icon>选择题录文件
          </button>
          <button class="station-action" type="button" :disabled="!!busy" :aria-expanded="pasting" aria-controls="paste-panel" @click="togglePaste">
            <n-icon size="18"><ClipboardOutline /></n-icon>{{ pasting ? '收起粘贴区' : '粘贴题录' }}
          </button>
          <button v-if="!records.length" class="text-action" type="button" :disabled="!!busy" @click="example">
            试用手册题录<n-icon size="16"><ArrowForwardOutline /></n-icon>
          </button>
        </div>
        <input ref="picker" type="file" multiple hidden accept=".bib,.ris,.bibtex,application/x-bibtex,application/x-research-info-systems"
          aria-label="本机题录文件" @change="addFiles" />
      </div>
      <ReadingDesk v-if="!records.length" />
    </div>

    <div v-show="pasting" id="paste-panel">
      <label for="bibliography-input">粘贴 BibTeX 或 RIS 内容</label>
      <textarea id="bibliography-input" ref="field" v-model="pasted" :disabled="!!busy" rows="5" maxlength="1048577"
        autocomplete="off" spellcheck="false" placeholder="@book{…}"></textarea>
      <button type="button" class="station-action primary" :disabled="!!busy || !pasted.trim()" @click="addText">加入文献夹</button>
    </div>

    <div class="feedback">
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else role="status">{{ busy || notice || '每批最多 1 MB，合计可放 500 条。仅在本页处理，离开文献库后清空。' }}</p>
      <button v-if="undo" class="text-action" type="button" :disabled="!!busy" @click="restore">
        <n-icon size="16"><ArrowUndoOutline /></n-icon>撤销上次整理
      </button>
    </div>
    <label v-if="fallback" class="fallback">请手动复制文献信息
      <textarea :value="fallback" @focus="$event.target.select()" readonly></textarea>
    </label>

    <div v-if="records.length" class="folder">
      <div class="tools">
        <h2>题录 <small>{{ visible.length }} / {{ records.length }}</small></h2>
        <input v-model="search" type="search" placeholder="搜索标题、作者、年份或 DOI" aria-label="在本地题录中查找" />
      </div>
      <div class="selection">
        <label><input type="checkbox" :checked="all" :disabled="!visible.length || !!busy"
          :indeterminate="!all && visible.some(item => checked.has(item.label))" @change="toggleAll" />全选{{ search ? '匹配项' : '' }}</label>
        <strong>已选 {{ checked.size }} 条</strong>
        <div class="actions">
          <button type="button" :disabled="!checked.size || !!busy" @click="copySelected">复制信息</button>
          <button type="button" :disabled="!checked.size || !!busy" @click="exportSelected('bibtex')">导出 BibTeX</button>
          <button type="button" :disabled="!checked.size || !!busy" @click="exportSelected('ris')">导出 RIS</button>
          <button type="button" :disabled="!checked.size || !!busy" @click="removeChosen">移除</button>
        </div>
      </div>
      <ul v-if="visible.length">
        <li v-for="item in visible.slice(0, cap)" :key="item.label" :class="{ chosen: checked.has(item.label) }">
          <label>
            <input v-model="checked" type="checkbox" :value="item.label" :disabled="!!busy" :aria-label="'选择 ' + item.title" />
            <span>
              <strong>{{ item.title }}</strong>
              <span v-if="item.byline || item.year || item.source">{{ [item.byline, item.byline !== item.source && item.source, item.year].filter(Boolean).join(' · ') }}</span>
              <code>{{ item.label }}</code><small v-if="item.doi"> DOI {{ item.doi }}</small>
            </span>
          </label>
          <button class="text-action" type="button" :aria-label="'复制 ' + item.title" title="复制文献信息" :disabled="!!busy" @click="copy([item])">
            <n-icon size="19"><CopyOutline /></n-icon>
          </button>
        </li>
      </ul>
      <p v-else class="none">没有匹配的题录。<button type="button" class="text-action" @click="search = ''">清除搜索</button></p>
      <button v-if="cap < visible.length" type="button" class="station-action more" @click="cap += pageSize">再看 {{ Math.min(pageSize, visible.length - cap) }} 条</button>
    </div>
    <aside>
      <p v-if="records.length">仅整理题录，不修改原文件。离开文献库前请导出，转换格式时请核对自定义字段。</p>
      <p v-else-if="disconnected">本站暂未连接 Zotero。本地整理和导出可以直接使用。</p>
      <router-link v-if="!records.length && desk.byKey.has('Excerpt')" to="/excerpt">从 PDF 摘录文字<n-icon size="16"><ArrowForwardOutline /></n-icon></router-link>
    </aside>
  </section>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowForwardOutline, ClipboardOutline, CopyOutline, FolderOpenOutline, ArrowUndoOutline } from '@vicons/ionicons5'
import { useWorkbench } from '@/stores/workbench'
import { useLocalShelf } from './useLocalShelf'
import ReadingDesk from './ReadingDesk.vue'

const props = defineProps({ active: Boolean, disconnected: Boolean })
const desk = useWorkbench()
const dragging = ref(false)
const picker = ref(null)
const field = ref(null)
const pasting = ref(false)
const pasted = ref('')
const pageSize = 40
const cap = ref(pageSize)
const {
  records, search, checked, undo, busy, notice, error, fallback, visible, all, add, toggleAll, removeChosen,
  restore, example, copy, copySelected, exportSelected
} = useLocalShelf(() => props.active)

function togglePaste() {
  pasting.value = !pasting.value
  if (pasting.value) nextTick(() => field.value?.focus())
}
function addFiles(event) {
  dragging.value = false
  const files = Array.from(event.dataTransfer?.files || event.target.files || [])
  picker.value.value = ''
  add(files)
}
async function addText() {
  if (await add([], pasted.value)) {
    pasted.value = ''
    pasting.value = false
  }
}
watch(search, () => { cap.value = pageSize })
</script>

<style scoped>
.shelf { color: var(--desk-text); }
.inbox, .actions, .feedback, .tools, .selection, .selection label, li, li label, .text-action, aside, aside a { display: flex; align-items: center; gap: 12px; }
.inbox, .feedback, .tools, aside { justify-content: space-between; }
.inbox {
  position: relative; background: linear-gradient(108deg, var(--desk-surface), color-mix(in srgb, var(--station-teal-soft) 76%, var(--desk-surface)));
  padding: clamp(24px, 4.8vw, 76px) 6%; border: 1px dashed color-mix(in srgb, var(--station-teal) 36%, var(--desk-border));
  border-radius: 24px; gap: 30px;
}
.inbox.compact { padding: 22px 28px; border-radius: var(--desk-radius); }
.compact .invite { display: grid; grid-template-columns: 1fr auto; align-items: center; width: 100%; column-gap: 12px; }
.compact .actions { grid-column: 2; grid-row: 1/3; margin: 0; }
.inbox.dragging { background: var(--station-teal-soft); border-color: var(--station-teal); }
.inbox.dragging > * { pointer-events: none; }
h2 { font: 600 clamp(23px, 2.4vw, 36px)/1.45 var(--station-serif); }
.compact h2, .tools h2 { font: 600 20px/1.4 var(--station-serif); }
.inbox p { color: var(--desk-muted); line-height: 1.8; margin-top: 10px; }
.compact p { font-size: 14px; margin-top: 5px; }
.reading-desk { flex: 0 0 35%; width: 35%; }
.actions, .tools, .selection, .feedback, aside { flex-wrap: wrap; }
.actions { margin-top: 26px; }
button { font: inherit; cursor: pointer; }
.text-action, aside a { min-height: 40px; border: none; font-size: 14px; font-weight: 600; gap: 5px; text-decoration: none; color: var(--desk-accent); background: none; padding: 3px 6px; }
button:disabled { opacity: .55; cursor: not-allowed; }
aside, .feedback, .fallback { color: var(--desk-muted); font-size: 14px; line-height: 1.7; }
aside { margin: 5px 0; padding-top: 12px; border-top: 1px solid var(--desk-border); }
.feedback { min-height: 62px; gap: 6px; padding: 14px 0; color: var(--station-teal); }
.feedback [role=alert] { color: var(--desk-accent); }
#paste-panel { padding-top: 18px; }
textarea, input[type=search] {
  background: var(--desk-surface); color: var(--desk-text); padding: 12px 15px; border-radius: 12px;
  border: 1px solid var(--desk-border); font: inherit; min-height: 44px; min-width: 0;
}
textarea { width: 100%; resize: vertical; margin: 8px 0; font-size: 16px; line-height: 1.6; }
input[type=search] { flex: 0 1 360px; font-size: 16px; }
input[type=checkbox] { width: 18px; height: 18px; accent-color: var(--station-teal); cursor: pointer; flex: none; }
.tools h2 small { margin-left: 6px; color: var(--desk-muted); font-size: 14px; font-weight: 500; }
.folder { margin: 6px 0 24px; }
.selection { padding: 12px 0; gap: 10px 16px; font-size: 14px; }
.selection label { min-height: 38px; cursor: pointer; gap: 8px; padding: 0 4px; }
.selection .actions { gap: 6px; margin: 0 0 0 auto; }
.selection strong { color: var(--station-teal); }
.selection button { padding: 7px 12px; min-height: 40px; border-radius: 10px; background: var(--desk-surface); border: 1px solid var(--desk-border); }
.selection button:not(:disabled):hover { background: var(--station-teal-soft); border-color: var(--station-teal); }
ul { list-style: none; padding: 0; margin: 0; border: 1px solid var(--desk-border); background: var(--desk-surface); border-radius: var(--desk-radius); }
li { align-items: flex-start; padding: 17px 14px 17px 20px; }
li:first-child { border-radius: 15px 15px 0 0; }
li:last-child { border-radius: 0 0 15px 15px; }
li:only-child { border-radius: 15px; }
li + li { border-top: 1px solid var(--desk-border); }
li.chosen { background: color-mix(in srgb, var(--station-teal-soft) 52%, var(--desk-surface)); }
li label { flex: 1; min-width: 0; cursor: pointer; align-items: flex-start; gap: 14px; }
li input { margin-top: 5px; }
li span { min-width: 0; display: block; overflow-wrap: anywhere; }
li span span { margin: 5px 0; color: var(--desk-muted); font-size: 14px; }
li strong { font-size: 17px; font-weight: 600; line-height: 1.6; }
li code, li small { font-size: 13px; color: var(--desk-muted); }
li code { background: var(--desk-soft); border-radius: 5px; padding: 2px 6px; }
li button { justify-content: center; width: 40px; flex: none; }
.none { margin: 16px 0; line-height: 1.75; }
.more { margin: 18px auto; display: flex; }
@media (max-width: 910px) {
  .reading-desk { flex-basis: 30%; }
  .inbox, .inbox.compact { padding: 26px; }
  .actions { margin-top: 16px; }
  .compact .invite { display: block; }
  .compact .actions { margin-top: 12px; }
}
@media (max-width: 740px) {
  .inbox { flex-direction: column-reverse; gap: 12px; align-items: flex-start; border-radius: 18px; }
  .inbox, .inbox.compact { padding: 16px; }
  .reading-desk { flex: none; width: min(75%, 248px); align-self: center; }
  .inbox p, .feedback, aside { font-size: 14px; }
  .actions { gap: 8px; }
  .actions button { font-size: 14px; padding: 8px 10px; }
  .selection .actions { margin: 0; gap: 5px; }
  .selection button { padding: 7px; font-size: 13px; }
  li { padding: 12px; gap: 3px; }
  li strong { font-size: 16px; }
  li label { gap: 8px; }
  input[type=search] { flex: 1 1 100%; }
}
@media (max-width: 370px) {
  .selection .actions { display: grid; grid-template-columns: 1fr 1fr; width: 100%; }
  .actions button { font-size: 13px; gap: 5px; padding-inline: 7px; }
}
@media (prefers-reduced-motion: no-preference) {
  li { transition: background-color .28s; }
  .inbox, #paste-panel { animation: lift .4s var(--desk-ease); }
  @keyframes lift { from { opacity: 0; transform: translateY(8px); } }
}
</style>
