<template>
  <section class="selection" aria-labelledby="excerpt-list-title">
    <header>
      <h3 id="excerpt-list-title" tabindex="-1" ref="title">已摘取 {{ pieces.length }} 段</h3>
      <button type="button" :disabled="!canUndo" @click="notice = ''; emit('undo')">
        <n-icon size="16"><ArrowUndoOutline /></n-icon>撤销上次
      </button>
    </header>
    <p role="status">{{ notice || (staged ? '按下方顺序附上页码。点页码看原文。' : '上下调整段落，点页码看原文。') }}</p>
    <TransitionGroup name="piece" tag="ol">
      <li v-for="(piece, index) in pieces" :key="piece.id" :data-piece="piece.id">
        <div class="tools">
          <button class="locate" type="button" :aria-label="'对照第 ' + (index + 1) + ' 段原文，第 ' + piece.page + ' 页'"
            title="在原页对照" @click="emit('locate', piece)">
            第 {{ piece.page }} 页<n-icon size="14"><OpenOutline /></n-icon>
          </button>
          <button v-if="long(piece)" type="button" :aria-expanded="piece.id === expanded"
            :aria-label="(expanded === piece.id ? '收起' : '展开') + '第 ' + (index + 1) + ' 段'"
            :title="expanded === piece.id ? '收起' : '展开全文'" @click="toggle(piece)">
            <n-icon size="17"><ChevronUpOutline v-if="expanded === piece.id" /><ChevronDownOutline v-else /></n-icon>
          </button>
          <button v-for="action in actions" :key="action.name" type="button"
            :aria-label="action.name + '第 ' + (index + 1) + ' 段'" :title="action.name"
            :disabled="(action.by < 0 && !index) || (action.by > 0 && index === pieces.length - 1)"
            @click="edit(piece, action.by)">
            <n-icon size="18" :component="action.icon" />
          </button>
        </div>
        <p :class="{ compact: long(piece) && expanded !== piece.id }">{{ piece.text }}</p>
      </li>
    </TransitionGroup>
  </section>
</template>

<script setup>
import { nextTick, ref } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowDownOutline, ArrowUndoOutline, ArrowUpOutline, ChevronDownOutline, ChevronUpOutline, OpenOutline, TrashOutline } from '@vicons/ionicons5'

const props = defineProps({ pieces: { type: Array, required: true }, staged: Boolean, canUndo: Boolean })
const emit = defineEmits(['edit', 'undo', 'locate'])
const title = ref(null)
const notice = ref('')
const expanded = ref(null)
const long = piece => piece.text.length > 36 || piece.text.includes('\n')
function reveal(piece) {
  const row = title.value?.closest('.selection').querySelector('[data-piece="' + piece.id + '"]')
  if (!row) return
  const list = row.parentElement
  if (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = row.offsetTop
  }
  if (document.activeElement === document.body) row.querySelector('.locate')?.focus({ preventScroll: true })
}
async function toggle(piece) {
  expanded.value = expanded.value === piece.id ? null : piece.id
  await nextTick()
  reveal(piece)
}
const actions = [
  { name: '上移', by: -1, icon: ArrowUpOutline },
  { name: '下移', by: 1, icon: ArrowDownOutline },
  { name: '移除', by: 0, icon: TrashOutline },
]
async function edit(piece, by) {
  const index = props.pieces.indexOf(piece)
  if (index < 0 || index + by < 0 || index + by >= props.pieces.length) return
  const pieces = props.pieces.slice()
  const [item] = pieces.splice(index, 1)
  if (by) pieces.splice(index + by, 0, item)
  emit('edit', pieces)
  notice.value = by ? '已移到第 ' + (index + by + 1) + ' 段' : '已移除第 ' + (index + 1) + ' 段'
  await nextTick()
  const active = by ? item : pieces[Math.min(index, pieces.length - 1)]
  if (active) reveal(active)
}
</script>

<style scoped>
.selection {
  display: flex; flex-direction: column; min-width: 0; padding: clamp(16px, 2.3vw, 32px); gap: 10px;
}
header, .tools, button { display: flex; align-items: center; gap: 5px; }
header { justify-content: space-between; }
h3 { font-size: 17px; font-weight: 600; }
button {
  background: none; border: none; border-radius: 12px; justify-content: center; min-height: 38px; min-width: 38px;
  color: var(--desk-text); cursor: pointer; font: inherit; font-size: 14px;
}
button:enabled:hover { color: var(--desk-accent); background: var(--desk-tint); }
button:disabled { cursor: default; opacity: .35; }
p[role=status] { font-size: 13px; color: var(--desk-muted); }
ol {
  position: relative; margin: 0; padding: 0 4px 0 0; list-style: none; max-height: clamp(230px, 50vh, 650px);
  overflow-y: auto; overscroll-behavior: contain; scrollbar-color: var(--desk-border) transparent;
}
li { background: var(--desk-bg); padding: 8px 14px 14px; border-radius: 14px; border: 1px solid var(--desk-border); }
li + li { margin-top: 10px; }
li p { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.75; }
.compact { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; overflow: hidden; }
.tools { position: sticky; top: 0; justify-content: end; background: var(--desk-bg); }
.tools .locate { margin-right: auto; gap: 3px; font-size: 13px; color: var(--station-teal); font-weight: 600; }
.tools .locate:hover { text-decoration: underline; text-underline-offset: 3px; }
@media (prefers-reduced-motion: no-preference) {
  .piece-move { transition: transform .28s var(--desk-ease); }
}
@media (max-width: 720px) {
  .selection { padding: 8px 14px; gap: 4px; }
  ol { max-height: clamp(148px, 28dvh, 300px); }
  li { padding: 6px 10px 10px; }
  .tools { gap: 1px; }
}
@media (min-width: 550px) and (max-height: 510px) {
  .selection { padding: 5px 12px; gap: 4px; }
  p[role=status] { font-size: 12px; line-height: 1.4; }
  ol { max-height: max(102px, 95dvh - 194px); }
}
</style>
