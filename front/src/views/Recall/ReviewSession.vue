<template>
  <section class="session" aria-label="复习卡片">
    <div class="top">
      <button class="plain" type="button" @click="emit('back')">
        <n-icon aria-hidden="true" :size="18"><ArrowBackOutline /></n-icon>回到卡组
      </button>
      <span>{{ round.free ? '自由练习' : '按计划复习' }}</span>
      <button type="button" class="plain" :disabled="!history.length" @click="undo">
        <n-icon aria-hidden="true" :size="17"><ArrowUndoOutline /></n-icon>撤销上张
      </button>
    </div>
    <div class="track">
      <progress :max="round.queue.length" :value="history.length" aria-label="本轮完成张数"/>
      <span>{{ history.length }} / {{ round.queue.length }}</span>
    </div>
    <template v-if="card">
      <article ref="paper" class="paper" tabindex="-1" :class="{ opened }">
        <header><span>第 {{ history.length + 1 }} 张</span><ShellStamp class="shell" /></header>
        <h2 :key="index" aria-live="polite">{{ card.front }}</h2>
        <div v-if="opened" class="solution">
          <p v-if="draft.trim()" class="own">我的回答<br/>{{ draft }}</p>
          <p aria-live="polite"><small>参考答案</small>{{ card.back }}</p>
        </div>
        <details v-else>
          <summary>写下我的回答</summary>
          <textarea v-model="draft" aria-label="我的回答" rows="2" maxlength="1800" placeholder="仅用来对照，翻过这张卡后清空。"/>
        </details>
      </article>
      <div v-if="!opened" class="reveal">
        <button class="station-action primary" type="button" @click="reveal">
          <n-icon aria-hidden="true" :size="20"><RepeatOutline /></n-icon>查看答案
        </button>
      </div>
      <div v-else-if="round.free" class="scores free" role="group" aria-label="对照结果">
        <button @click="answer(1)">再练一次</button><button @click="answer(3)">记住了</button>
      </div>
      <p v-else-if="!options.length" role="alert">无法计算这张卡的复习时间。请回到卡组，仍可使用自由练习。</p>
      <div v-else class="scores" role="group" aria-label="自评与下次复习间隔">
        <button v-for="item in options" :key="item.value" type="button" @click="answer(item.value)">
          {{ item.title }}<small>{{ item.interval }}后</small>
        </button>
      </div>
      <p class="explain">{{ round.free ? '本轮不会改变复习计划。' : '根据记忆程度安排下一次复习。' }}
        <span class="shortcuts">{{ !opened ? '空格查看答案' : round.free ? '1 或 3 自评' : '数字 1 至 4 自评' }} · Z 撤销</span>
      </p>
    </template>
    <article v-else ref="finished" class="paper done" tabindex="-1" role="status">
      <ShellStamp class="medal"/>
      <h2>本轮完成</h2>
      <p>练完 {{ history.length }} 张，记住了 {{ history.length - weak.length }} 张{{ weak.length ? '，还有 ' + weak.length + ' 张可以再练。' : '。' }}</p>
      <p v-if="round.free" class="explain">自由练习不改变复习计划。</p>
      <p v-else class="explain">{{ nextReview }}</p>
      <div class="end-actions">
        <button v-if="weak.length" type="button" class="station-action primary" @click="emit('retry', weak)">再练难卡</button>
        <button type="button" class="station-action" @click="emit('back')">查看卡组</button>
      </div>
    </article>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
<script setup>
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ArrowBackOutline, ArrowUndoOutline, RepeatOutline } from '@vicons/ionicons5'
import { NIcon } from 'naive-ui'
import { grade, forecast, dueLabel } from './cards'
import ShellStamp from './ShellStamp.vue'

const props = defineProps({ cards: Array, round: Object, now: Number })
const emit = defineEmits(['back', 'update', 'retry'])
const history = ref([])
const opened = ref(false)
const paper = ref()
const finished = ref()
const draft = ref('')
const error = ref('')
const index = computed(() => props.round.queue[history.value.length])
const card = computed(() => props.cards[index.value])
const weak = computed(() => history.value.filter(row => row.rating <= 2).map(row => row.i))
const options = computed(() => {
  try { return forecast(card.value.plan, props.now) }
  catch { return [] }
})
const nextReview = computed(() => {
  const plan = props.cards.reduce((first, item) => first && first.due <= item.plan?.due ? first : item.plan, null)
  if (!plan || plan.due <= props.now) return '有卡片可以开始下一轮复习了。'
  return '下次复习时间为 ' + dueLabel(plan, props.now) + '。'
})

function moveFocus() {
  nextTick(() => {
    const target = paper.value || finished.value
    target?.focus({ preventScroll: true })
    if (target && target.getBoundingClientRect().top < 0) target.scrollIntoView({ block: 'start' })
  })
}
function reveal() {
  if (!card.value || opened.value) return
  opened.value = true
  moveFocus()
}
function update(i, plan) {
  if (props.round.free) return
  const next = props.cards.slice()
  next[i] = { ...next[i], plan }
  emit('update', next)
}
function answer(rating) {
  if (!opened.value || !card.value || (!props.round.free && !options.value.length)) return
  error.value = ''
  const i = index.value
  const plan = card.value.plan
  try {
    if (!props.round.free) update(i, grade(plan, rating, Date.now()))
  } catch { error.value = '无法更新此卡的复习时间，请回到卡组核对后重试。'; return }
  history.value.push({ i, plan, rating })
  draft.value = ''
  opened.value = false
  moveFocus()
}
function undo() {
  const row = history.value.pop()
  if (!row) return
  error.value = ''
  update(row.i, row.plan)
  draft.value = ''
  opened.value = true
  moveFocus()
}
function keydown(event) {
  if (event.isComposing || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
    event.target.closest('input,textarea,select,[contenteditable=true]') ||
    document.querySelector('dialog[open],.n-drawer,.n-modal')) return
  if (event.code === 'Space' && !event.target.closest('button,summary,a')) reveal()
  else if (event.key.toLowerCase() === 'z') undo()
  else if ((props.round.free ? /^[13]$/ : /^[1-4]$/).test(event.key)) answer(Number(event.key))
  else return
  event.preventDefault()
}
onMounted(() => { document.addEventListener('keydown', keydown); moveFocus() })
onBeforeUnmount(() => document.removeEventListener('keydown', keydown))
</script>
<style scoped>
.session { width: min(100%, 790px); margin: 0 auto; }
.top, .track, .plain, header, .end-actions { display: flex; align-items: center; gap: 8px; }
.top, header { justify-content: space-between; color: var(--desk-muted); font-size: 14px; }
.plain { min-height: 44px; font-size: 14px; padding: 0 3px; border: 0; background: none; color: var(--desk-accent); cursor: pointer; }
.plain:disabled { color: var(--desk-subtle); opacity: .7; cursor: default; }
.track { font-size: 14px; color: var(--desk-muted); white-space: nowrap; margin: 7px 0 15px; gap: 18px; }
progress { width: 100%; height: 7px; border: 0; border-radius: 10px; accent-color: var(--station-teal); }
progress::-webkit-progress-bar { border-radius: 10px; background: var(--desk-border); }
progress::-webkit-progress-value { border-radius: 10px; background: var(--station-teal); }
.paper {
  position: relative; background: var(--desk-surface); padding: clamp(20px,3vw,42px);
  border: 1px solid var(--desk-border); border-radius: 23px; box-shadow: 0 7px 0 -1px var(--desk-soft),
    0 8px 0 -1px var(--desk-border), 0 14px 0 -2px var(--desk-soft), var(--desk-shadow-raised);
  white-space: pre-wrap; overflow-wrap: anywhere; text-align: center; display: grid; align-items: center;
  min-height: clamp(288px, 37vh, 445px); grid-template-columns: minmax(0,1fr); outline: none;
  scroll-margin-top: 12px;
}
header { align-self: start; letter-spacing: .06em; }
.shell { width: 42px; transform: rotate(18deg); }
h2 { line-height: 1.65; font-size: clamp(20px, 2.2vw, 30px); font-family: var(--station-serif); margin: 24px 0; }
details { align-self: end; }
summary { font-size: 14px; color: var(--desk-muted); cursor: pointer; padding: 10px; }
textarea { color: inherit; background: var(--desk-bg); border: 1px solid var(--desk-border); border-radius: 12px; padding: 12px; width: 100%; resize: vertical; font-size: 16px; }
.solution { border-top: 1px dashed var(--desk-border); padding: 20px 0 5px; font-size: clamp(17px, 1.45vw, 21px); line-height: 1.8; }
.solution small { display: block; margin-bottom: 6px; color: var(--station-teal); font-size: 14px; font-weight: 600; }
h2, .solution p { text-wrap: balance; }
.own { color: var(--desk-muted); margin-bottom: 16px; font-size: 16px; }
.reveal, .scores, .end-actions { justify-content: center; margin-top: 32px; gap: 12px; }
.reveal, .end-actions { display: flex; flex-wrap: wrap; }
.reveal button { min-width: 214px; min-height: 52px; }
.scores { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); }
.scores.free { grid-template-columns: repeat(2,minmax(0,1fr)); }
.scores button {
  display: grid; gap: 3px; align-content: center; border-radius: 14px; border: 1px solid var(--desk-border); background: var(--desk-surface);
  color: var(--desk-text); cursor: pointer; padding: 13px 1px; font-size: 16px; font-weight: 600;
}
.scores button:first-child { background: var(--desk-tint); color: var(--desk-accent); }
.scores button:nth-child(3), .scores.free button:last-child { background: var(--station-teal-soft); color: var(--station-teal); }
.scores button:hover { border-color: currentColor; }
.scores small { font-weight: 400; font-size: 13px; }
.explain { text-align: center; color: var(--desk-muted); margin-top: 13px; font-size: 14px; }
.shortcuts { padding-left: 14px; }
.end-actions { margin-top: 19px; }
.done { justify-items: center; align-content: center; }
.done h2 { margin: 12px 0; }
.medal { width: 74px; }
@media(max-width: 610px) {
  .shortcuts { display: none; }
  .scores { gap: 6px; }
  .scores button { font-size: 14px; }
  .scores small { font-size: 12px; }
  .plain { gap: 3px; font-size: 13px; }
  .paper { padding: 17px; }
}
@media(prefers-reduced-motion: no-preference) {
  .solution, .paper h2 { animation: desk-enter .25s var(--desk-ease); }
  .medal { animation: beach .64s var(--desk-ease); }
}
@keyframes beach { from { transform: scale(.6) rotate(-20deg); opacity: .3; } }
</style>
