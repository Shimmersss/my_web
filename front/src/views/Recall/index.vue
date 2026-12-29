<template>
  <div class="station-width recall" :class="{ studying: round }">
    <template v-if="!cards">
      <StudyBanner :image="theme.isDark ? night : day" title="拾贝复习" intro="把摘录做成填空卡，或写一组问答。每次翻卡后，按记得有多牢安排下次复习。"
        privacy="仅在本机使用，按需保存">
        <button type="button" class="station-action primary" @click="openDeck()">
          <n-icon aria-hidden="true" :size="20"><AddOutline /></n-icon>新建卡组
        </button>
        <button type="button" class="station-action" @click="openDeck(sampleDeck); start()">
          <n-icon aria-hidden="true" :size="17"><PlayOutline /></n-icon>试练 6 张
        </button>
      </StudyBanner>
      <section class="shelf">
        <header>
          <h2>本机卡组</h2>
          <button class="plain" type="button" @click="picker.click()" :disabled="busy">
            <n-icon aria-hidden="true" :size="18"><FolderOpenOutline /></n-icon>打开备份
          </button>
          <input ref="picker" hidden type="file" accept=".json,.txt,application/json,text/plain"
            aria-label="选择卡组备份" @change="restore" />
        </header>
        <p class="muted">{{ owner === 'visitor' ? '游客卡组保存在此浏览器，共用设备时其他访客也能查看。' : '只列出当前账号在此浏览器保存的卡组，不会同步到其他设备。' }}清除浏览器数据前，请先导出备份。</p>
        <p v-if="libraryError" class="error" role="alert">{{ libraryError }}
          <button class="plain" type="button" @click="refresh">重试</button>
        </p>
        <p v-else-if="skipped" class="error" role="status">有 {{ skipped }} 组本机卡组无法读取，原记录已保留。如有备份，可点「打开备份」恢复。</p>
        <p role="status" class="status">{{ notice }}</p>
        <ul v-if="library.length" class="decks">
          <li v-for="row in library" :key="row.id">
            <button type="button" class="open" @click="openDeck(row, row)" :disabled="busy">
              <ShellStamp class="shell" />
              <span class="name">{{ row.name }}</span>
              <span class="muted">{{ row.cards.length }} 张 · {{ queueFor(row.cards, now).length }} 张待复习</span>
            </button>
            <button type="button" class="plain trash" :disabled="busy" :aria-label="'删除本机卡组 ' + row.name" @click="remove(row)">
              <n-icon aria-hidden="true" :size="19"><TrashOutline /></n-icon>
            </button>
          </li>
        </ul>
        <div v-else-if="!loading && !libraryError && !skipped" class="start">
          <div class="stack"><ShellStamp class="emblem"/></div>
          <div>
            <h3>这里会收好你保存的卡组</h3>
            <p class="muted">先从一张卡开始，也可以用整理好的摘录或导图制卡。</p>
          </div>
          <div class="links">
            <router-link to="/excerpt">摘录整理<n-icon aria-hidden="true" :size="17"><ArrowForwardOutline /></n-icon></router-link>
            <router-link to="/mind-map">思维导图<n-icon aria-hidden="true" :size="17"><ArrowForwardOutline /></n-icon></router-link>
          </div>
        </div>
      </section>
    </template>
    <template v-else>
      <header class="heading">
        <div>
          <h1 class="station-title">拾贝复习</h1>
          <span v-if="round" class="name">{{ name }}</span>
          <p class="muted" v-else>{{ existing ? '卡组已有本机副本。修改和复习后，点「更新本机」保存进度。' : '当前为临时卡组。保存时只写入卡面、名称与复习进度。' }}</p>
        </div>
        <div class="heading-actions">
          <button v-if="!round" type="button" class="plain" @click="closeDeck" :disabled="busy">
            <n-icon aria-hidden="true" :size="18"><ArrowBackOutline /></n-icon>{{ seed ? '返回' + seed.origin : '所有卡组' }}
          </button>
          <button type="button" class="plain" :disabled="!cards.length || busy" @click="backup">
            <n-icon aria-hidden="true" :size="18"><DownloadOutline /></n-icon>导出备份
          </button>
          <button type="button" class="station-action" :disabled="!cards.length || busy || (existing && !changed && !conflict)" @click="save">
            <n-icon aria-hidden="true" :size="18"><SaveOutline /></n-icon>{{ conflict ? '另存一份' : existing ? '更新本机' : '保存到本机' }}
          </button>
        </div>
      </header>
      <p role="status" class="status" :class="{ error: saveError }">{{ notice || (changed ? '尚未保存到本机' : '') }}</p>
      <ReviewSession v-if="round" :key="round.id" :cards="cards" :round="round" :now="now"
        @update="update" @retry="indices => start(true, indices)" @back="endRound" />
      <div v-show="!round">
        <div class="session-bar">
          <label for="deck-name">卡组名称</label>
          <input id="deck-name" v-model="name" :maxlength="limits.title" autocomplete="off"
            placeholder="给卡组起个名字" :disabled="busy" @input="notice = ''; saveError = false" />
          <div class="practice">
            <button type="button" class="plain" :disabled="!cards.length || busy" @click="start(true)">自由练习</button>
            <button type="button" class="station-action primary" :disabled="!due.length || busy" @click="start()">
              <n-icon aria-hidden="true" :size="17"><PlayOutline /></n-icon>{{ due.length ? '复习 ' + due.length + ' 张' : '暂时没有待复习卡' }}
            </button>
          </div>
        </div>
        <CardEditor :cards="cards" :source="seed?.passage" :initial-range="seed?.range" :now="now"
          @update="update" @draft="draft = $event" @text-edit="textEdit = $event" />
      </div>
      <p class="muted footnote">
        {{ round ? '本轮评分不会自动保存。' : '自由练习不会改变复习计划。' }}FSRS 按自评推算间隔，时间为本地时间。备份文件包含卡面明文。
      </p>
    </template>
  </div>
</template>
<script setup>
import { ref, computed, shallowRef, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { NIcon } from 'naive-ui'
import { AddOutline, ArrowForwardOutline, ArrowBackOutline, DownloadOutline, FolderOpenOutline, PlayOutline, SaveOutline, TrashOutline } from '@vicons/ionicons5'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { useConfirmation } from '@/composables/useConfirmation'
import StudyBanner from '@/components/study/StudyBanner.vue'
import { useLocalExport } from '@/components/study/useLocalExport'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import day from '@/assets/images/study/recall.webp'
import night from '@/assets/images/study/recall-night.webp'
import CardEditor from './CardEditor.vue'
import ReviewSession from './ReviewSession.vue'
import ShellStamp from './ShellStamp.vue'
import { decodeDeck, encodeDeck, limits, queueFor, readDeck, sampleDeck } from './cards'
import { deckOwner, deleteDeck, LibraryConflict, listDecks, saveDeck } from './library'

const props = defineProps({ seed: Object })
const emit = defineEmits(['return'])
const auth = useAuthStore()
const theme = useThemeStore()
const owner = deckOwner(auth.user?.id, document.documentElement.dataset.shimmerInstance)
const confirm = useConfirmation()
const saveFile = useLocalExport()
const existing = shallowRef(null)
const cards = shallowRef(null)
const name = ref('')
const round = shallowRef(null)
const base = ref('')
const draft = ref(false)
const textEdit = ref(false)
const now = ref(Date.now())
const due = computed(() => cards.value ? queueFor(cards.value, now.value) : [])
const library = shallowRef([])
const skipped = ref(0)
const libraryError = ref('')
const busy = ref(false)
const loading = ref(true)
const notice = ref('')
const saveError = ref(false)
const conflict = ref(false)
const picker = ref(null)
let stopped = false
let timer
let serial = 0
const snapshot = () => JSON.stringify([name.value, cards.value])
const changed = computed(() => !!cards.value && base.value !== snapshot())
const mayLeave = useLeaveCheck(() => changed.value || draft.value || textEdit.value,
  '未保存的卡片、草稿和复习进度会丢失。备份与本机卡组只记录已经加入的卡片。')

function syncTime() { now.value = Date.now() }
function moveTop() {
  nextTick(() => {
    document.querySelector('#main-content')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  })
}
async function refresh() {
  if (cards.value) return
  libraryError.value = ''
  loading.value = true
  try {
    const result = await listDecks(owner)
    library.value = result.decks
    skipped.value = result.skipped
  }
  catch { libraryError.value = '本机存储不可用，仍可临时学习和导出备份。' }
  finally { loading.value = false }
}

function openDeck(input, saved = null) {
  const deck = input?.cards?.length ? readDeck(input) : { name: input?.name || '我的复习卡', cards: [] }
  existing.value = saved
  name.value = deck.name
  cards.value = deck.cards
  base.value = snapshot()
  textEdit.value = draft.value = conflict.value = saveError.value = false
  notice.value = ''
  round.value = null
  syncTime()
  moveTop()
}
async function closeDeck() {
  if (!await mayLeave() || stopped) return
  if (props.seed) return emit('return')
  cards.value = existing.value = null
  textEdit.value = draft.value = false
  notice.value = ''
  refresh()
  moveTop()
}
function update(next) {
  cards.value = next
  syncTime()
  if (!conflict.value) { notice.value = ''; saveError.value = false }
}
function start(free = false, indices) {
  if (draft.value) {
    notice.value = '请先完成或清空正在编辑的问答、批量草稿。'
    saveError.value = true
    return
  }
  syncTime()
  const queue = indices ?? queueFor(cards.value, now.value, free)
  if (!queue.length) return
  round.value = { queue, free, id: ++serial }
  window.scrollTo(0, 0)
}
function endRound() { round.value = null; syncTime(); moveTop() }
function failure(text) { saveError.value = true; notice.value = text }

async function save() {
  if (busy.value) return
  busy.value = true
  try {
    const deck = readDeck({ name: name.value, cards: cards.value })
    const version = snapshot()
    const saved = await saveDeck(owner, conflict.value ? null : existing.value, deck)
    if (stopped) return
    existing.value = saved
    base.value = version
    saveError.value = conflict.value = false
    notice.value = version === snapshot() ? '已保存到此浏览器。' : '上个版本已保存，当前还有新进度。'
  } catch (reason) {
    if (reason instanceof LibraryConflict) conflict.value = true
    failure(reason instanceof DOMException || reason instanceof ReferenceError
      ? '本机保存失败，请检查存储权限或导出备份。' : reason.message)
  } finally { busy.value = false }
}
async function remove(row) {
  if (!await confirm('删除本机卡组？', '将移除「' + row.name + '」和本机复习进度，已导出的备份不受影响。', '删除卡组') || stopped) return
  busy.value = true
  try { await deleteDeck(owner, row); notice.value = '已删除本机卡组。' }
  catch { notice.value = '卡组发生变动或存储不可用，未能删除。' }
  finally { busy.value = false; refresh() }
}
function backup() {
  try {
    saveFile(encodeDeck({ name: name.value, cards: cards.value }), '拾贝复习.json', 'application/json')
  } catch (reason) { failure(reason.message) }
}
async function restore(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || busy.value) return
  busy.value = true
  try {
    if (!file.size || file.size > limits.bytes) throw new Error('请选择非空的卡组备份，最大 1 MB。')
    const decoded = decodeDeck(await file.text())
    if (!stopped && !cards.value) openDeck(decoded)
  } catch (reason) {
    notice.value = reason instanceof DOMException ? '备份读取失败，请重新选择。' : reason.message
  } finally { busy.value = false }
}

if (props.seed) openDeck(props.seed)
onMounted(() => {
  refresh()
  timer = setInterval(syncTime, 15000)
  window.addEventListener('focus', syncTime)
  document.addEventListener('visibilitychange', syncTime)
})
onBeforeUnmount(() => {
  stopped = true
  clearInterval(timer)
  window.removeEventListener('focus', syncTime)
  document.removeEventListener('visibilitychange', syncTime)
})
</script>
<style scoped>
.recall { padding: 12px 0 64px; min-height: calc(100vh - 175px); }
.studying { max-width: 790px; }
.studying .status { min-height: 25px; margin: 0; }
.studying .heading { margin: 7px 0 6px; }
.studying .footnote { text-align: center; }
header, .heading-actions, .plain, .session-bar, .practice, .links, .links a, .start { display: flex; align-items: center; }
header, .heading-actions, .session-bar, .practice, .links { gap: 12px; flex-wrap: wrap; }
header { justify-content: space-between; }
h2 { font-size: 23px; }
h3 { font-size: 18px; margin-bottom: 5px; }
.muted, .status { font-size: 14px; line-height: 1.75; color: var(--desk-muted); }
.status:not(:empty) { color: var(--station-teal); margin-block: 9px; }
.status.error:not(:empty), .error { color: var(--desk-accent); }
.heading { margin: 15px auto; }
.heading p, .name { margin-top: 5px; }
.name { overflow-wrap: anywhere; display: block; font-size: 17px; }
.plain, .links a { border: 0; background: none; color: var(--desk-accent); text-decoration: none; font-size: 14px; font-weight: 550; gap: 6px; min-height: 42px; cursor: pointer; }
.plain:disabled { color: var(--desk-subtle); cursor: default; }
.plain:hover:not(:disabled), .links a:hover { text-decoration: underline; text-underline-offset: 4px; }
.start { margin-top: 16px; gap: 25px; background: var(--desk-surface); border: 1px dashed var(--desk-border); border-radius: 18px; padding: 32px 30px; }
.stack { position: relative; margin: 0 8px; width: 80px; height: 70px; flex: none; }
.stack::after,.stack::before,.emblem {
  content: ''; position: absolute; width: 77%; height: 100%; top: 0; left: 12%; border: 1px solid #a46839; border-radius: 8px;
  transform: rotate(-18deg) translateX(-9px); background: #9bc4ba;
}
.stack::after { transform: rotate(0deg); background: #ffce86; }
.emblem { background: #ffefcd; z-index: 1; transform: rotate(14deg) translateX(9px); padding: 7px; }
.links { margin-left: auto; justify-content: flex-end; gap: 16px; }
.decks { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 275px), 1fr)); gap: 16px; margin-top: 22px; list-style: none; }
.decks li { position: relative; }
.open { width: 100%; height: 100%; text-align: left; color: inherit; background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: 18px; padding: 22px; cursor: pointer; }
.open:hover { border-color: var(--station-teal); box-shadow: var(--desk-shadow-raised); }
.open .name { font-weight: 600; margin: 12px 0 4px; }
.shell { width: 42px; transform: rotate(-15deg); }
.trash { position: absolute; right: 9px; top: 9px; width: 42px; justify-content: center; color: var(--desk-muted); }
.trash:hover { color: var(--desk-accent); }
.heading-actions { gap: 20px; }
.session-bar { padding: 16px 0 20px; }
.session-bar label { font-size: 14px; font-weight: 600; }
.session-bar input {
  width: min(100%,380px); min-width: 0; flex: 0 1 380px; border: 1px solid var(--desk-border); background: var(--desk-surface);
  color: inherit; min-height: 45px; border-radius: 12px; font-size: 16px; padding: 0 12px;
}
.practice { margin-left: auto; gap: 16px; }
.footnote { margin-top: 18px; }
@media(max-width: 780px) {
  .heading-actions { gap: 13px; }
  .heading-actions .station-action { padding-inline: 12px; font-size: 14px; }
  .session-bar { padding-top: 4px; }
  .session-bar input { flex: 1; }
  .practice { flex-basis: 100%; justify-content: space-between; }
  .start { display: grid; grid-template-columns: 55px 1fr; gap: 12px 18px; padding: 20px 15px 12px; }
  .stack { width: 50px; height: 49px; margin: 0; }
  .emblem { padding: 4px; }
  .links { grid-column: 1/-1; }
  h3 { font-size: 16px; }
  .heading { margin-top: 4px; }
  .recall { padding-top: 5px; }
}
@media(max-width: 390px) {
  .heading-actions { gap: 9px; }
  .heading-actions .station-action { padding-inline: 8px; }
  .heading-actions .plain { gap: 3px; font-size: 13px; }
}
</style>
