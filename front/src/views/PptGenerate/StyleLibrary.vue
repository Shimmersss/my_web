<template>
  <button type="button" class="choice" aria-haspopup="dialog" aria-label="选择演示风格" @click="open">
    <StyleSpecimen :item="selected" thumb />
    <span class="choice-copy">
      <small>{{ html ? 'HTML 主题' : 'PPTX 风格' }} · {{ templates.length }} 套</small>
      <strong>{{ selected.displayName || selected.name }}</strong>
      <span class="palette" aria-hidden="true"><i v-for="(color, i) in selected.palette" :key="i" :style="{ backgroundColor: '#' + color }" /></span>
    </span>
    <span class="switch">选择风格<n-icon size="17"><ChevronForwardOutline /></n-icon></span>
  </button>
  <dialog ref="modal" class="library" :aria-label="html ? 'HTML 主题库' : 'PPTX 风格库'" @click.self="modal.close()" @close="opened = false" @keydown="navigate">
    <div v-if="opened" class="library-body">
      <header>
        <h2>{{ html ? 'HTML 主题库' : 'PPTX 风格库' }}</h2>
        <button aria-label="关闭风格库" type="button" class="close" @click="modal.close()"><n-icon size="24"><CloseOutline /></n-icon></button>
      </header>
      <div class="browse">
        <section class="catalog" aria-label="全部风格">
          <label class="search-box">
            <n-icon size="19"><SearchOutline /></n-icon>
            <input type="search" v-model="query" aria-label="搜索演示风格" :placeholder="html ? '搜索主题或场景' : '搜索答辩、科技、蓝色…'" />
            <span role="status">{{ results.length }} 套</span>
          </label>
          <div v-if="families.length" class="families" role="group" aria-label="风格用途">
            <button v-for="option in ['', ...families]" :key="option" type="button" :aria-pressed="family === option"
              @click="family = option">{{ option || '全部' }}</button>
          </div>
          <div class="scroll" ref="list">
            <div class="options" v-if="results.length">
              <button v-for="item in results" :key="item.key" type="button" :aria-pressed="item.key === draft.key"
                :aria-label="item.displayName || item.name" @click="choose(item)" :title="item.description">
                <StyleSpecimen :item="item" thumb />
                <strong>{{ item.displayName || item.name }}</strong>
                <span v-if="item.key === draft.key" class="tick"><n-icon size="16"><CheckmarkOutline /></n-icon></span>
              </button>
            </div>
            <div v-else class="empty">
              <p>没有找到相关风格</p>
              <button type="button" class="station-action" @click="query = ''; family = ''">清除筛选</button>
            </div>
          </div>
        </section>
        <section v-if="draft" class="detail" aria-label="所选风格">
          <div class="detail-copy">
            <h3>{{ draft.displayName || draft.name }} <small v-if="draft.displayName">{{ draft.name }}</small></h3>
            <p>{{ draft.description }}</p>
          </div>
          <div class="screen">
            <StyleSpecimen :key="draft.key + '-' + index" :item="draft" :index="index" />
          </div>
          <div class="sequence" role="group" aria-label="选择样式页">
            <button type="button" v-for="(label, i) in specimenLabels" :key="i" :aria-pressed="i === index"
              :aria-label="'查看第 ' + (i + 1) + ' 页'" @click="index = i">
              <StyleSpecimen :item="draft" :index="i" thumb />
              <small>{{ html ? '第 ' + (i + 1) + ' 页' : label }}</small>
            </button>
          </div>
          <p class="source">{{ html ? '真实渲染样张 · reveal.js' : '配色与版式示意，实际排版随内容调整。' }}
            <a v-if="draft.sourceUrl" :href="draft.sourceUrl" target="_blank" rel="noreferrer">{{ draft.source }}</a>
            <small v-if="draft.license"> · {{ draft.license }}</small>
          </p>
        </section>
        <div v-else class="no-selection">请选择风格查看样张</div>
      </div>
      <footer>
        <span v-if="draft">已选 <strong>{{ draft.displayName || draft.name }}</strong></span>
        <button type="button" class="station-action" @click="modal.close()">取消</button>
        <button type="button" class="station-action primary" :disabled="!draft" @click="apply">使用此风格</button>
      </footer>
    </div>
  </dialog>
</template>
<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { CheckmarkOutline, ChevronForwardOutline, CloseOutline, SearchOutline } from '@vicons/ionicons5'
import StyleSpecimen from './StyleSpecimen.vue'
import { filterTemplates, specimenLabels } from './styleLibrary.js'

const props = defineProps({
  selected: { type: Object, required: true },
  templates: { type: Array, required: true }
})
const emit = defineEmits(['choose'])
const modal = ref(null)
const opened = ref(false)
const list = ref(null)
const candidate = ref('')
const query = ref('')
const family = ref('')
const index = ref(0)
const html = computed(() => props.selected.category === 'html')
const families = computed(() => [...new Set(props.templates.map(t => t.family).filter(Boolean))])
const results = computed(() => filterTemplates(props.templates, query.value, family.value))
const draft = computed(() => results.value.find(item => item.key === candidate.value) || results.value[0])

async function open() {
  candidate.value = props.selected.key
  family.value = ''
  query.value = ''
  index.value = 0
  opened.value = true
  await nextTick()
  if (!modal.value) return
  modal.value.showModal()
  list.value?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' })
}
function choose(item) { candidate.value = item.key }
function apply() {
  if (!draft.value) return
  emit('choose', draft.value.key)
  modal.value.close()
}
function navigate(event) {
  if (event.target.tagName === 'INPUT' || event.isComposing) return
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const n = specimenLabels.length
  index.value = (index.value + n + (event.key === 'ArrowRight' ? 1 : -1)) % n
}
watch([query, family], () => { if (list.value) list.value.scrollTop = 0 })
watch(() => draft.value?.key, () => { index.value = 0 })
</script>

<style scoped>
button { appearance: none; cursor: pointer; color: inherit; background: none; border: none; font: inherit; text-align: left; }
.choice, .switch, .palette, header, .close, .search-box, .families, footer { display: flex; align-items: center; gap: 12px; }
.choice { width: 100%; border: 1px solid var(--desk-border); border-radius: 14px; padding: 13px 16px; transition: border-color .18s, background .18s; }
.choice:hover { border-color: var(--desk-accent); background: var(--desk-soft); }
.choice .specimen { width: 124px; border-radius: 6px; border: 1px solid var(--desk-border); }
.choice-copy { display: grid; min-width: 0; gap: 3px; }
.choice-copy small, .detail-copy small { color: var(--desk-muted); }
.choice-copy small { white-space: nowrap; }
.choice-copy strong { font-size: 17px; line-height: 1.4; }
.palette { gap: 4px; }
.palette i { width: 22px; height: 8px; border-radius: 3px; box-shadow: inset 0 0 0 1px #47423722; }
.switch { margin-left: auto; gap: 6px; font-weight: 600; color: var(--desk-accent); white-space: nowrap; font-size: 14px; }
.library {
  margin: auto; padding: 0; width: min(1140px, 95vw); max-width: none; height: min(830px, 90vh); height: min(830px, 90dvh);
  max-height: none; background: var(--desk-surface); color: var(--desk-text); border: 1px solid var(--desk-border);
  border-radius: 22px; box-shadow: 0 22px 65px #07132a42; overscroll-behavior: contain;
}
.library::backdrop { background: #071a2d92; backdrop-filter: blur(7px); }
.library-body { display: grid; grid-template-rows: auto minmax(0,1fr) auto; height: 100%; }
header, footer { padding: 15px 26px; gap: 12px; }
header { justify-content: space-between; border-bottom: 1px solid var(--desk-border); }
h2 { font-size: 22px; }
.close { height: 42px; width: 42px; border-radius: 100%; justify-content: center; }
.close:hover, .families button:hover { background: var(--desk-soft); }
.browse { display: grid; grid-template-columns: minmax(0, .84fr) minmax(0, 1fr); min-height: 0; }
.catalog { display: flex; flex-direction: column; gap: 12px; padding: 20px 16px 0 24px; min-height: 0; }
.search-box { padding: 9px 13px; border: 1px solid var(--desk-border); color: var(--desk-muted); border-radius: 12px; }
.search-box:focus-within { border-color: var(--desk-accent); }
.search-box input { flex: 1; min-width: 0; border: 0; font-size: 16px; outline: none; color: var(--desk-text); background: transparent; }
.search-box span { font-size: 13px; }
.families { gap: 3px; flex-wrap: wrap; }
.families button { padding: 6px 13px; border-radius: 16px; color: var(--desk-muted); font-size: 14px; }
.families [aria-pressed=true] { color: var(--desk-accent); background: var(--desk-tint); }
.scroll, .detail { overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.options { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; padding: 6px 8px 22px 5px; }
.options button { padding: 6px 6px 9px; border: 1px solid var(--desk-border); border-radius: 12px; position: relative; }
.options strong { display: block; margin: 7px 4px 0; font-size: 14px; font-weight: 600; }
.options button[aria-pressed=true], .options button:hover { border-color: var(--desk-accent); background: var(--desk-tint); color: var(--desk-accent); }
.options .specimen { border-radius: 7px; }
.tick { position: absolute; right: 10px; top: 10px; border-radius: 50%; background: var(--desk-accent); color: var(--station-on-accent); display: grid; place-items: center; width: 24px; height: 24px; }
.detail { padding: 28px; background: var(--desk-soft); }
.detail-copy h3 { font-size: 21px; }
.detail-copy small { font-size: 13px; font-weight: 500; }
.detail-copy p { color: var(--desk-muted); margin: 6px auto 18px; font-size: 14px; }
.screen { border: 1px solid var(--desk-border); border-radius: 12px; box-shadow: var(--desk-shadow-raised); overflow: clip; }
.sequence { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.sequence .specimen { border: 2px solid transparent; border-radius: 6px; }
.sequence [aria-pressed=true] .specimen { border-color: var(--desk-accent); }
.sequence small { display: block; font-size: 12px; text-align: center; margin-top: 3px; }
.source { font-size: 13px; margin-top: 18px; color: var(--desk-muted); overflow-wrap: anywhere; }
.source a { color: var(--desk-accent); }
footer { border-top: 1px solid var(--desk-border); justify-content: flex-end; }
footer span { margin-right: auto; font-size: 14px; color: var(--desk-muted); }
footer strong { color: var(--desk-accent); }
.empty, .no-selection { display: grid; place-content: center; text-align: center; color: var(--desk-muted); gap: 15px; padding: 15px; }
@media(max-width: 940px) {
  .families button { padding-inline: 7px; }
}
@media(max-width: 820px) {
  .library { width: 100vw; height: 100vh; height: 100dvh; border-radius: 0; border: 0; }
  header, footer { padding: 8px 14px; }
  footer { padding-bottom: max(8px, env(safe-area-inset-bottom)); }
  h2 { font-size: 18px; }
  .browse { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
  .catalog { padding: 10px 10px 0; gap: 7px; }
  .search-box { padding: 6px 10px; }
  .families { justify-content: space-between; gap: 0; }
  .families button { font-size: 13px; padding: 6px; }
  .options { grid-template-columns: repeat(auto-fill, minmax(125px, 1fr)); gap: 8px; padding: 5px 5px 15px; }
  .options strong { font-size: 13px; margin: 5px 0 0; }
  .detail { padding: 10px 16px; display: flex; flex-direction: column; max-height: 46dvh; align-items: center; }
  .detail-copy { width: 100%; }
  .detail-copy h3 { font-size: 15px; }
  .detail-copy p { margin: 2px 0 10px; font-size: 12px; }
  .screen { width: min(100%, 40vh); flex: none; }
  .sequence { width: min(100%, 46vh); gap: 4px; margin-top: 5px; }
  .sequence button { min-height: 36px; text-align: center; padding: 1px; border-radius: 10px; }
  .sequence .specimen { display: none; }
  .sequence small { margin: 0; }
  .sequence [aria-pressed=true] { color: var(--desk-accent); background: var(--desk-surface); }
  .source { margin-top: 3px; font-size: 12px; }
  footer span { font-size: 12px; }
  footer button { white-space: nowrap; }
}
@media(max-width: 540px) {
  .choice { gap: 9px; padding: 10px; }
  .choice .specimen { width: 26%; flex-shrink: 0; }
  .choice-copy strong { font-size: 14px; }
  .choice-copy small { font-size: 12px; }
  .palette i { width: 15px; height: 6px; }
  .switch { font-size: 13px; gap: 0; }
  footer { gap: 6px; }
  footer button { padding-inline: 12px; font-size: 14px; }
}
@media(max-height: 580px) {
  .library { width: 100vw; height: 100vh; height: 100dvh; border: 0; border-radius: 0; }
  header, footer { padding: 5px 16px; }
  h2 { font-size: 17px; }
  .catalog { padding: 10px 12px 0; gap: 4px; }
  .families { gap: 2px; }
  .families button { font-size: 13px; padding: 6px; }
  .detail { padding: 8px 15px; }
  .detail-copy p { display: none; }
  .detail-copy h3 { font-size: 15px; margin-bottom: 5px; }
  .screen { width: min(100%, 69vh); margin-inline: auto; }
  .sequence, .source { margin-top: 5px; }
  .sequence .specimen { display: none; }
  .sequence button { padding: 5px; border-radius: 7px; }
  .sequence [aria-pressed=true] { background: var(--desk-surface); color: var(--desk-accent); }
}
@media(max-height: 580px) and (max-width: 820px) {
  .browse { display: block; overflow-y: auto; }
  .options { grid-template-columns: repeat(auto-fill, minmax(115px,1fr)); }
  .scroll { max-height: 42vh; }
  .detail { max-height: none; }
}
@media(prefers-reduced-motion:no-preference) {
  .screen .specimen { animation: slide .32s var(--desk-ease); }
  .library[open] { animation: reveal .32s var(--desk-ease); }
  .options button { transition: border-color .18s, background .18s; }
}
@keyframes slide { from { opacity: 0; transform: translateX(10px); } }
@keyframes reveal { from { opacity: 0; transform: scale(.97) translateY(16px); } }
</style>
