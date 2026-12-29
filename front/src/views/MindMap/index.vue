<template>
  <component v-if="view" :is="view" :seed="seed" @return="back" />
  <div v-else class="station-width mind" @keydown="shortcuts">
    <header class="heading">
      <div>
        <h1 class="station-title">思维导图</h1>
        <p>点选节点加分支，或粘贴整份大纲。导图只在本页，离开前记得保存。</p>
      </div>
      <div class="actions">
        <button class="station-action" type="button" @click="showForm('new')"><n-icon aria-hidden="true"><AddOutline /></n-icon>新建</button>
        <button class="station-action primary" type="button" @click="showForm('outline')"><n-icon aria-hidden="true"><ListOutline /></n-icon>编辑大纲</button>
      </div>
    </header>
    <section class="workshop" aria-label="导图编辑器">
      <div class="toolbar">
        <div class="actions">
          <button type="button" :disabled="!past.length" title="撤销" aria-label="撤销" @click="step(-1)"><n-icon aria-hidden="true"><ArrowUndoOutline /></n-icon></button>
          <button type="button" :disabled="!future.length" title="重做" aria-label="重做" @click="step(1)"><n-icon aria-hidden="true"><ArrowRedoOutline /></n-icon></button>
          <select v-model="right" aria-label="导图布局">
            <option :value="false">向两侧</option><option :value="true">向右侧</option>
          </select>
        </div>
        <div class="actions">
          <button type="button" @click="saveOutline"><n-icon aria-hidden="true"><DownloadOutline /></n-icon>保存大纲</button>
          <button v-if="!native" type="button" :disabled="!ready || drawing" @click="savePicture">
            <n-icon aria-hidden="true"><ImageOutline /></n-icon>{{ drawing ? '生成中' : '存为图片' }}
          </button>
        </div>
      </div>
      <div class="workspace">
        <MindBoard ref="board" :root="root" :right="right" :selection="selection"
          @change="commit" @select="choose" @action="edit" @ready="ready = true" />
        <aside>
          <div class="selection">
            <span class="selection-name" role="status">第 {{ current.ancestors.length + 1 }} 层，{{ current.node.topic }}</span>
            <div class="detail">
              <label for="map-node">当前节点</label><small>第 {{ current.ancestors.length + 1 }} 层 · 共 {{ rows.length }} 个节点</small>
            </div>
            <select id="map-node" :value="selection" @change="choose($event.target.value, true)">
              <option v-for="{node, ancestors} in rows" :key="node.id" :value="node.id">{{ '　'.repeat(ancestors.length) + node.topic }}</option>
            </select>
          </div>
          <div class="node-tools" role="group" aria-label="操作当前节点">
            <button type="button" class="add-node" @click="edit('add')" :disabled="!canAdd">
              <n-icon aria-hidden="true"><GitBranchOutline /></n-icon>加分支
            </button>
            <button type="button" :disabled="!current.parent || rows.length >= limits.count" @click="edit('sibling')">加同级</button>
            <button type="button" @click="edit('edit')"><n-icon aria-hidden="true"><CreateOutline /></n-icon>改名</button>
            <button type="button" :disabled="!current.parent" @click="edit('remove')"><n-icon aria-hidden="true"><TrashOutline /></n-icon>删除</button>
          </div>
          <div class="arrange" role="group" aria-label="调整节点位置">
            <button v-for="move in moves" :key="move.id" type="button" :disabled="move.disabled" @click="edit(move.id)">
              <n-icon aria-hidden="true"><component :is="move.icon" /></n-icon>{{ move.label }}
            </button>
          </div>
          <button v-if="current.parent && current.node.children.length" type="button" class="fold" @click="edit('toggle')">
            {{ current.node.expanded === false ? '展开' : '折叠' }}这条分支
          </button>
          <p class="guide">拖动节点能换位置。选中画布后，用方向键选节点，回车改名。折叠的分支仍会保存在大纲里。</p>
        </aside>
      </div>
    </section>
    <p class="hint" role="status" aria-live="polite">{{ notice || (dirty ? '大纲有改动。离开前请确认已保存到本机。' : '现在展示的是可编辑的示例。') }}</p>
    <section class="exercise">
      <div class="exercise-text">
        <h2>拿这张导图练一练</h2>
        <p>用上下级关系生成问答，或把每条主分支变成一段讲稿。结束后可以回到这里继续改。</p>
      </div>
      <div class="actions">
        <button ref="cardsButton" type="button" class="station-action" :disabled="!root.children.length || opening" @click="practice">
          <n-icon aria-hidden="true"><FileTrayStackedOutline /></n-icon>生成 {{ questionCount }} 张复习卡
        </button>
        <button ref="talkButton" type="button" class="station-action" :disabled="opening" @click="rehearse">
          <n-icon aria-hidden="true"><MicOutline /></n-icon>去排练
        </button>
      </div>
    </section>
    <OutlineDialog ref="dialog" @apply="apply" @draft="draft = $event" />
  </div>
</template>
<script setup>
import { computed, shallowRef, ref, nextTick, watch } from 'vue'
import { NIcon, useMessage } from 'naive-ui'
import {
  AddOutline, CreateOutline, ArrowUndoOutline, ArrowRedoOutline, ListOutline, DownloadOutline,
  GitBranchOutline, MicOutline, FileTrayStackedOutline, ImageOutline, TrashOutline,
  ArrowUpOutline, ArrowDownOutline, ArrowBackOutline, ArrowForwardOutline
} from '@vicons/ionicons5'
import { useConfirmation } from '@/composables/useConfirmation'
import { useLocalExport } from '@/components/study/useLocalExport'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import { useStudyView } from '@/components/study/useStudyView'
import { isShimmerAndroid } from '@/utils/androidBridge'
import MindBoard from './MindBoard.vue'
import OutlineDialog from './OutlineDialog.vue'
import { example, parseOutline, outlineText, entries, modify, limits, cardSeed, talkSeed } from './outline'

const { view, seed, opening, launch, back } = useStudyView()
const message = useMessage()
const confirm = useConfirmation()
const saveFile = useLocalExport()
const native = isShimmerAndroid()
const board = ref()
const dialog = ref()
const cardsButton = ref()
const talkButton = ref()
const ready = ref(false)
const drawing = ref(false)
const draft = ref(false)
const right = ref(window.matchMedia('(max-width: 740px)').matches)
const root = shallowRef(parseOutline(example))
const selection = ref(root.value.id)
const rows = computed(() => entries(root.value))
const current = computed(() => rows.value.find(row => row.node.id === selection.value) || rows.value[0])
const questionCount = computed(() => root.value.children.length ? cardSeed(root.value).cards.length : 0)
const canAdd = computed(() => current.value.ancestors.length + 1 < limits.depth && rows.value.length < limits.count)
const moves = computed(() => {
  const { parent, index, ancestors } = current.value
  return [
    { id: 'up', label: '上移', icon: ArrowUpOutline, disabled: !index },
    { id: 'down', label: '下移', icon: ArrowDownOutline, disabled: !parent?.children[index + 1] },
    { id: 'outdent', label: '升一级', icon: ArrowBackOutline, disabled: ancestors.length <= 1 },
    { id: 'indent', label: '降一级', icon: ArrowForwardOutline, disabled: !index || ancestors.length >= limits.depth - 1 }
  ]
})
const past = shallowRef([])
const future = shallowRef([])
const notice = ref('')
const outline = computed(() => outlineText(root.value))
// Browsers and the Android save sheet can be cancelled after dispatch.
const dirty = computed(() => outline.value !== example)
useLeaveCheck(() => dirty.value || draft.value, '页面中的导图修改会丢失。离开前请确认文字大纲已保存到本机。')
watch(view, () => { ready.value = false })

function snapshot() {
  return { root: root.value, selection: selection.value }
}
function restore(data) {
  root.value = data.root
  selection.value = data.selection
  notice.value = ''
}
function commit(data) {
  if (JSON.stringify(root.value) !== JSON.stringify(data.root)) {
    past.value = [...past.value.slice(-39), snapshot()]
    future.value = []
  }
  restore(data)
}
function step(direction) {
  const [from, to] = direction < 0 ? [past, future] : [future, past]
  if (!from.value.length) return
  to.value = [...to.value, snapshot()]
  restore(from.value.at(-1))
  from.value = from.value.slice(0, -1)
}
function choose(id, center = false) {
  const row = rows.value.find(item => item.node.id === id)
  if (!row) return
  if (row.ancestors.some(node => node.expanded === false)) commit(modify(root.value, id, 'show'))
  else selection.value = id
  if (center) nextTick(() => board.value?.center())
}
function showForm(action) {
  const value = action === 'outline' ? outline.value : action === 'edit' ? current.value.node.topic : ''
  dialog.value?.show(action, value)
}
async function edit(action) {
  if (['edit', 'add', 'sibling'].includes(action)) {
    if (action === 'add' && !canAdd.value) return message.info('最多 8 层，160 个节点。')
    return showForm(action)
  }
  if (action === 'remove') {
    if (!current.value.parent) return message.info('中心主题不能删除，可改名或新建导图。')
    if (!await confirm('删除这条分支？', '选中的节点和它下面的所有要点都会删除。可以撤销。', '删除')) return
  }
  apply(action)
}
function apply(action, value) {
  try {
    if (['outline', 'new'].includes(action)) {
      commit({ root: value, selection: value.id })
      nextTick(() => board.value?.fit(true))
    } else commit(modify(root.value, selection.value, action, value))
  } catch (error) { message.warning(error.message) }
}
function shortcuts(event) {
  if (draft.value || event.isComposing || (!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 'z') return
  event.preventDefault()
  step(event.shiftKey ? 1 : -1)
}
function saveOutline() {
  if (saveFile(outline.value + '\n', '思维导图.txt')) {
    notice.value = '已请求保存，请核对本机文件。可在「编辑大纲」里重新打开文本文件。'
  }
}
async function savePicture() {
  drawing.value = true
  try {
    const image = await board.value.picture()
    if (image && saveFile(image, '思维导图.png')) notice.value = '图片包含展开的节点。需要继续编辑时，请另存文字大纲。'
  } catch (error) { message.error(error.message || '当前设备无法导出图片。') }
  finally { drawing.value = false }
}
function practice() {
  launch(() => import('@/views/Recall/index.vue'), cardSeed(root.value), cardsButton)
}
function rehearse() {
  launch(() => import('@/views/Rehearsal/index.vue'), talkSeed(root.value), talkButton)
}
</script>
<style scoped>
.selection-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.mind { padding: 8px 0 60px; }
.heading, .actions, .toolbar, .exercise, .detail, .arrange { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.heading, .exercise, .toolbar, .detail { justify-content: space-between; }
.heading { gap: 14px; margin-bottom: 21px; }
p { color: var(--desk-muted); line-height: 1.65; margin: 5px 0 0; }
button, select { font: inherit; cursor: pointer; }
button:disabled { opacity: .4; cursor: default; }
button:not(.station-action) {
  border: 0; background: transparent; color: var(--desk-text); font-size: 14px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px;
  padding: 7px 10px; border-radius: 9px;
}
button:not(.station-action):not(:disabled):hover { color: var(--desk-accent); background: var(--desk-tint); }
.n-icon { font-size: 18px; }
.workshop { overflow: clip; border-radius: 20px; border: 1px solid var(--desk-border); box-shadow: var(--desk-shadow); background: var(--desk-surface); }
.toolbar { padding: 8px 14px; border-bottom: 1px solid var(--desk-border); }
.toolbar .actions { gap: 3px; }
select {
  display: block; min-width: 0; max-width: 100%; padding: 8px 10px; color: var(--desk-text);
  border-radius: 10px; background: var(--desk-surface); border: 1px solid var(--desk-border); text-overflow: ellipsis;
}
.toolbar select { background: transparent; border-color: transparent; }
.workspace { display: grid; grid-template-columns: minmax(0, 1fr) 284px; min-height: clamp(440px, 54vh, 650px); }
aside { min-width: 0; border-left: 1px solid var(--desk-border); background: var(--desk-bg); padding: 22px 18px; }
.detail { color: var(--desk-muted); margin-bottom: 10px; font-size: 13px; }
.detail label { color: var(--desk-text); font-weight: 650; font-size: 16px; }
.detail small { font: inherit; }
.selection select { font-size: 16px; width: 100%; min-height: 45px; }
.node-tools, .arrange { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 14px; }
.node-tools button { border: 1px solid var(--desk-border); background: var(--desk-surface); font-weight: 550; }
.node-tools .add-node { color: var(--station-teal); background: var(--station-teal-soft); border-color: transparent; }
.arrange { margin: 12px 0 6px; gap: 2px; }
.arrange button, .fold { color: var(--desk-muted); }
button.fold { width: 100%; color: var(--station-teal); }
.guide { font-size: 13px; border-top: 1px solid var(--desk-border); margin-top: 12px; padding-top: 15px; }
.hint { font-size: 13px; margin: 10px 0 22px; }
.exercise { background: var(--station-teal-soft); padding: 19px 24px; border-radius: 16px; gap: 16px; }
.exercise-text { flex: 1 1 340px; }
.exercise h2 { font: 600 21px/1.5 var(--station-serif); }
.exercise p { font-size: 14px; color: var(--station-teal); }
.exercise button { color: var(--station-teal); border: none; }
@media(max-width: 900px) {
  .workspace { grid-template-columns: 100%; grid-template-rows: clamp(425px, 52svh, 490px) auto; }
  aside { border: none; border-top: 1px solid var(--desk-border); padding: 14px; }
  .selection { display: grid; grid-template-columns: auto minmax(0,1fr); gap: 10px; align-items: center; }
  .detail { margin-bottom: 0; display: grid; gap: 0; }
  .detail label { font-size: 14px; }
  .detail small { font-size: 12px; }
  .node-tools, .arrange { grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 10px; }
  .node-tools button, .arrange button { padding: 5px 2px; font-size: 14px; gap: 4px; }
  .guide { display: none; }
}
@media (max-width: 600px) {
  .heading { margin-bottom: 14px; gap: 9px; }
  .heading p { font-size: 14px; }
  .heading .actions { gap: 6px; }
  .station-action { padding: 8px 13px; font-size: 14px; gap: 6px; min-height: 41px; }
  .toolbar { gap: 4px; padding: 6px; }
  .toolbar select, .toolbar button { font-size: 14px; padding: 3px 6px; gap: 4px; border-radius: 8px; }
  .toolbar .actions:last-child .n-icon { display: none; }
  .exercise { padding: 17px 14px; }
  .exercise h2 { font-size: 19px; }
  .exercise .station-action { padding-inline: 9px; }
}
@media (max-width: 410px) {
  .node-tools .n-icon, .arrange .n-icon { display: none; }
  aside { padding: 12px 8px; }
  .toolbar select { padding-inline: 1px; }
  .toolbar .actions { gap: 0; }
}
</style>
