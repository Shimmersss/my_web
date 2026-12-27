<template>
  <div class="columns">
    <section class="paper composer">
      <h2 v-if="editIndex >= 0">编辑第 {{ editIndex + 1 }} 张</h2>
      <div v-else class="tabs" role="group" aria-label="制卡方式">
        <button v-for="item in modes" :key="item.id" :aria-pressed="mode === item.id"
          type="button" @click="mode = item.id">{{ item.title }}</button>
      </div>
      <p v-if="pending" class="help">「{{ pending }}」还有草稿。切回后可加入卡组或清空草稿。</p>
      <form @submit.prevent="apply">
        <template v-if="mode === 'manual'">
          <label for="recall-q">问题</label>
          <textarea id="recall-q" ref="question" v-model="front" :maxlength="limits.front" rows="3"
            placeholder="例如，观察潮水时怎样选参照物？" />
          <label for="recall-a">答案</label>
          <textarea id="recall-a" v-model="back" :maxlength="limits.back" rows="5"
            placeholder="用自己的话写下答案" />
          <p v-if="editIndex >= 0 && original.plan" class="help">改变题意或答案后，这一张将作为新卡重新安排。</p>
        </template>
        <template v-else-if="mode === 'cloze'">
          <label for="cloze-passage">从段落里选中答案</label>
          <p class="help">拖选或长按一个词，所选部分会变成空格。只制成当前段落，前后段落用空行隔开。</p>
          <textarea id="cloze-passage" ref="text" v-model="passage" maxlength="150000" rows="6"
            placeholder="粘贴一段文字，再选中想要记住的词句…" spellcheck="false"
            @input="range = null" @select="capture" @keyup="capture" @pointerup="capture" />
          <div v-if="cloze" class="cloze" role="status">
            <p>{{ cloze.front }}</p>
            <p><strong>答案</strong> {{ cloze.back }}</p>
          </div>
          <p v-else class="help" role="status">选中同一段落中的一部分，便能在这里预览。</p>
        </template>
        <template v-else>
          <label for="card-batch">一行一组问答</label>
          <p class="help">用 =&gt; 分开问题与答案，也可粘贴表格中的两列。遇到重复或格式错误会整批保留，方便修正。</p>
          <textarea id="card-batch" v-model="batch" maxlength="124000" rows="8" spellcheck="false"
            :placeholder="'日出方向 => 东方\n日落方向 => 西方'" />
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="submit" class="station-action primary" :disabled="!ready">
            <n-icon aria-hidden="true" :size="19"><CheckmarkOutline v-if="editIndex >= 0"/><AddOutline v-else /></n-icon>
            {{ editIndex >= 0 ? '完成修改' : mode === 'pairs' ? '批量添加' : '加入卡组' }}
          </button>
          <button v-if="mode === 'pairs' ? batch : mode === 'manual' && (front || back || editIndex >= 0)" class="plain" type="button" @click="reset">
            {{ editIndex >= 0 ? '取消编辑' : '清空草稿' }}
          </button>
          <button v-if="mode === 'cloze' && !passage" type="button" class="plain"
            @click="passage = '暮色落在远山，白帆在水面留下一道银线。'">填入示例</button>
          <button v-if="mode === 'cloze' && passage && passage !== source" class="plain" type="button"
            @click="passage = source || ''; range = initialRange || null">{{ source ? '恢复摘录' : '清空原文' }}</button>
        </div>
      </form>
    </section>
    <section class="paper collection">
      <header>
        <h2>卡片 <small>{{ cards.length }} / {{ limits.count }}</small></h2>
        <button v-if="removed" class="plain" type="button" @click="restore">撤销移除</button>
      </header>
      <label v-if="cards.length > 5 || query" class="filter">
        <n-icon aria-hidden="true" :size="18"><SearchOutline /></n-icon>
        <input v-model="query" aria-label="查找卡片" type="search" placeholder="查找问题或答案" />
      </label>
      <p class="empty" v-if="!filtered.length">{{ cards.length ? '没找到对应的卡片。' : '先写一组问答，或从一段文字里选出答案。' }}</p>
      <ol v-else>
        <li v-for="{ card, i } in filtered" :key="i" :class="{ current: i === editIndex }">
          <details>
            <summary><span>{{ card.front }}</span></summary>
            <div class="answer">{{ card.back }}</div>
          </details>
          <div class="tools">
            <span>{{ i + 1 }} · {{ dueLabel(card.plan, now) }}</span>
            <button type="button" class="plain" :disabled="dirty || editIndex >= 0" :aria-label="'编辑第 ' + (i + 1) + ' 张卡'" @click="beginEdit(i)">
              <n-icon aria-hidden="true" :size="17"><CreateOutline /></n-icon>编辑
            </button>
            <button type="button" class="plain" :disabled="editIndex >= 0" :aria-label="'移除第 ' + (i + 1) + ' 张卡'" @click="remove(i)">
              <n-icon aria-hidden="true" :size="17"><TrashOutline /></n-icon>
            </button>
          </div>
        </li>
      </ol>
      <p role="status" class="help">{{ status }}</p>
    </section>
  </div>
</template>
<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { AddOutline, CheckmarkOutline, CreateOutline, SearchOutline, TrashOutline } from '@vicons/ionicons5'
import { addCards, dueLabel, limits, makeCloze, parsePairs } from './cards'

const props = defineProps({ cards: Array, source: String, initialRange: Array, now: Number })
const emit = defineEmits(['update', 'draft', 'textEdit'])
const modes = [
  { id: 'manual', title: '问答' }, { id: 'cloze', title: '选词填空' }, { id: 'pairs', title: '批量制卡' }
]
const mode = ref(props.source ? 'cloze' : 'manual')
const front = ref('')
const back = ref('')
const batch = ref('')
const passage = ref(props.source || '')
const range = ref(props.initialRange || null)
const text = ref(null)
const question = ref(null)
const error = ref('')
const status = ref('')
const query = ref('')
const removed = ref(null)
const editIndex = ref(-1)
const original = computed(() => props.cards[editIndex.value])
const dirty = computed(() => !!(batch.value.trim() || front.value !== (original.value?.front || '') || back.value !== (original.value?.back || '')))
const pending = computed(() => {
  if (mode.value !== 'manual' && (front.value || back.value)) return '问答'
  if (mode.value !== 'pairs' && batch.value.trim()) return '批量制卡'
  return ''
})
const cloze = computed(() => range.value && makeCloze(passage.value, ...range.value))
const ready = computed(() => mode.value === 'cloze' ? !!cloze.value :
  mode.value === 'pairs' ? !!batch.value.trim() : !!(front.value.trim() && back.value.trim()))
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.cards.map((card, i) => ({ card, i })).filter(({ card }) => !q ||
    card.front.toLowerCase().includes(q) || card.back.toLowerCase().includes(q))
})
watch(dirty, value => emit('draft', value))
watch(passage, value => emit('textEdit', value !== (props.source || '')))
watch([front, back, batch, mode, passage, range], () => { error.value = '' })

function capture() {
  const { selectionStart, selectionEnd } = text.value
  range.value = [selectionStart, selectionEnd]
}
function reset() {
  if (mode.value === 'pairs') batch.value = ''
  if (mode.value === 'manual') {
    editIndex.value = -1
    front.value = back.value = ''
  }
  error.value = ''
}
function apply() {
  if (!ready.value) return
  try {
    const additions = mode.value === 'cloze' ? [cloze.value] :
      mode.value === 'pairs' ? parsePairs(batch.value) : [{ front: front.value, back: back.value, plan: null }]
    if (editIndex.value >= 0 && !dirty.value) return reset()
    const next = addCards(props.cards, additions, editIndex.value)
    status.value = editIndex.value >= 0 ? '已修改这张卡。' : '已添加 ' + additions.length + ' 张卡。'
    emit('update', next)
    removed.value = null
    query.value = ''
    reset()
    range.value = null
    nextTick(() => (question.value || text.value)?.focus({ preventScroll: true }))
  } catch (reason) { error.value = reason.message }
}
function beginEdit(i) {
  mode.value = 'manual'
  editIndex.value = i
  front.value = props.cards[i].front
  back.value = props.cards[i].back
  nextTick(() => question.value?.focus())
}
function remove(i) {
  removed.value = { i, card: props.cards[i] }
  emit('update', props.cards.filter((_, index) => index !== i))
  status.value = '已移除第 ' + (i + 1) + ' 张卡。'
}
function restore() {
  if (!removed.value) return
  const cards = props.cards.slice()
  cards.splice(removed.value.i, 0, removed.value.card)
  // The draft stays attached to the same card as earlier rows reappear.
  if (removed.value.i <= editIndex.value) editIndex.value++
  emit('update', cards)
  removed.value = null
  status.value = '已放回卡片。'
}
</script>
<style scoped>
.columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 22px; }
.paper { background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 20px; padding: clamp(16px, 2.3vw, 30px); }
h2 { font-size: 19px; }
h2 small { color: var(--desk-muted); font-weight: 400; }
.tabs, .actions, header, .tools, .plain, .filter { display: flex; align-items: center; gap: 9px; }
header { justify-content: space-between; }
.tabs { background: var(--desk-soft); padding: 4px; border-radius: 13px; gap: 4px; }
.tabs button, .plain {
  font-size: 14px; border-radius: 10px; background: none; border: 0; color: var(--desk-muted); min-height: 40px; cursor: pointer;
}
.tabs button { flex: 1; font-weight: 550; }
.tabs button[aria-pressed=true] { color: var(--desk-accent); background: var(--desk-surface); box-shadow: var(--desk-shadow); }
.plain { gap: 4px; padding: 0 8px; }
.plain:hover:not(:disabled) { color: var(--desk-accent); background: var(--desk-soft); }
.plain:disabled { opacity: .45; cursor: default; }
form label { display: block; margin: 15px 0 6px; font-weight: 600; }
textarea, .filter {
  width: 100%; color: var(--desk-text); background: var(--desk-bg); border: 1px solid var(--desk-border);
  padding: 11px 14px; border-radius: 12px; line-height: 1.7; font-size: 16px;
}
textarea { resize: vertical; display: block; }
textarea::selection { background: #ffbd5966; }
.help, .error { font-size: 14px; color: var(--desk-muted); line-height: 1.72; }
label + .help { margin-bottom: 9px; }
textarea + .help, .error, .collection .help:not(:empty) { margin-top: 12px; }
.collection .help { color: var(--station-teal); }
.error { color: var(--desk-accent); }
.actions { margin-top: 16px; flex-wrap: wrap; }
.cloze { background: var(--station-teal-soft); padding: 15px; border-radius: 12px; margin-top: 12px; overflow-wrap: anywhere; max-height: 14rem; overflow: auto; }
.cloze p + p { color: var(--station-teal); margin-top: 7px; }
.filter { margin-top: 12px; padding-block: 8px; }
input { min-width: 0; flex: 1; border: 0; background: transparent; color: inherit; }
.empty { color: var(--desk-muted); padding: 50px 10px; text-align: center; line-height: 1.8; font-size: 15px; }
ol { margin: 12px -8px 0; max-height: min(58vh, 650px); overflow-y: auto; padding: 0 8px 6px; list-style: none; }
li { border-bottom: 1px solid var(--desk-border); padding: 13px 5px 4px; }
li.current { color: var(--desk-accent); }
summary { cursor: pointer; font-weight: 550; }
details { white-space: pre-wrap; overflow-wrap: anywhere; }
.answer { color: var(--station-teal); padding: 9px 0; font-size: 15px; }
.tools span { margin-right: auto; font-size: 13px; color: var(--desk-muted); }
@media(max-width: 790px) {
  .columns { grid-template-columns: minmax(0,1fr); gap: 15px; }
  .tabs button { font-size: 13px; }
}
</style>
