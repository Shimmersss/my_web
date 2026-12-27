<template>
  <dialog ref="modal" class="finder" aria-label="查找工具" @cancel.prevent="close" @close="syncClosed" @click.self="close">
    <div class="finder-body">
      <div class="search-bar">
        <n-icon size="23" aria-hidden="true"><SearchOutline /></n-icon>
        <input ref="input" v-model="query" autofocus autocomplete="off" spellcheck="false" placeholder="查找工具或功能"
          aria-label="查找工具或功能" role="combobox" aria-autocomplete="list" aria-controls="tools-matches"
          aria-expanded="true" :aria-activedescendant="matches.length ? 'match-' + active : undefined"
          @keydown="navigate">
        <button type="button" aria-label="关闭搜索" @click="close"><n-icon size="20"><CloseOutline /></n-icon></button>
      </div>
      <p class="result-title" role="status">{{ query ? '找到 ' + matches.length + ' 个入口' : '全部入口' }}</p>
      <div id="tools-matches" ref="list" class="results" role="listbox" aria-label="可用工具">
        <div v-for="(item, index) in matches" :id="'match-' + index" :key="item.path"
          :aria-selected="index === active" class="result" role="option" @pointermove="active = index" @click="open(item)">
          <ToolSymbol :name="item.key" />
          <div><strong>{{ item.title }}</strong><small v-if="item.description">{{ item.description }}</small></div>
          <small>{{ item.needsLogin ? '登录后使用' : item.group }}</small>
        </div>
      </div>
      <div v-if="!matches.length" class="no-match">
        <p>换个短一点的词试试，比如「PDF」或「塔罗」。</p>
        <button type="button" @click="query = ''; input.focus()">清空搜索</button>
      </div>
      <div class="finder-foot" aria-hidden="true"><span>↑ ↓ 选择</span><span>↵ 打开</span><span>Esc 关闭</span></div>
    </div>
  </dialog>
</template>
<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { NIcon } from 'naive-ui'
import { CloseOutline, SearchOutline } from '@vicons/ionicons5'
import { useWorkbench } from '@/stores/workbench'
import { findTools } from '@/utils/navigation'
import ToolSymbol from './ToolSymbol.vue'

const desk = useWorkbench()
const router = useRouter()
const route = useRoute()
const modal = ref(null)
const list = ref(null)
const input = ref(null)
const query = ref('')
const active = ref(0)
const matches = computed(() => findTools(desk.sorted, query.value))

function close() { desk.searchOpen = false }
// Native 'close' is queued, so a second shortcut may already have reopened the dialog.
function syncClosed() { if (!modal.value?.open) close() }

watch(matches, () => {
  active.value = 0
  if (list.value) list.value.scrollTop = 0
})
watch(() => route.fullPath, close)
watch(() => desk.searchOpen, show => {
  if (show) {
    query.value = ''
    active.value = 0
    modal.value.showModal()
    list.value.scrollTop = 0
    input.value.focus()
  } else modal.value.close()
})

function open(item) {
  if (!item) return
  close()
  const replace = item.key === 'Focus' && route.name === 'Focus'
  // RouteLoadNotice handles failed lazy imports without reloading a draft.
  const pending = replace ? router.replace(item.path) : router.push(item.path)
  pending.catch(() => {})
}

function navigate(e) {
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter') { e.preventDefault(); open(matches.value[active.value]); return }
  if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !matches.value.length) return
  e.preventDefault()
  const length = matches.value.length
  active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + length) % length
  nextTick(() => list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' }))
}

function shortcut(e) {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k' || e.altKey || e.isComposing || e.repeat) return
  if (!desk.searchOpen && document.querySelector('.n-modal, .n-drawer, dialog[open], [aria-modal="true"]')) return
  e.preventDefault()
  desk.searchOpen = !desk.searchOpen
}
onMounted(() => document.addEventListener('keydown', shortcut))
onBeforeUnmount(() => document.removeEventListener('keydown', shortcut))
</script>
<style scoped>
.finder {
  color: var(--desk-text); background: var(--desk-surface); border-radius: 20px;
  border: 1px solid var(--desk-border); margin: min(12vh, 96px) auto auto;
  width: min(590px, 94vw); max-height: 83vh; max-height: 83dvh;
  box-shadow: 0 28px 90px #11192436; padding: 0;
}
.finder::backdrop { background: #101b2d69; backdrop-filter: blur(5px); }
@media (prefers-reduced-motion: no-preference) {
  .finder[open] { animation: enter .25s var(--desk-ease); }
  .finder[open]::backdrop { animation: fade .25s ease; }
}
@keyframes enter { from { opacity: 0; transform: scale(.97) translateY(-10px); } }
@keyframes fade { from { opacity: 0; } }
.finder-body { display: flex; flex-direction: column; max-height: inherit; }
.search-bar, .result, .finder-foot { display: flex; align-items: center; gap: 15px; }
.search-bar { padding: 12px 16px 12px 22px; color: var(--desk-muted); border-bottom: 1px solid var(--desk-border); }
.search-bar input { flex: 1; min-width: 0; font-size: 17px; color: var(--desk-text); border: 0; outline: none; background: transparent; }
.search-bar button, .no-match button { display: grid; place-items: center; height: 40px; min-width: 40px; cursor: pointer; background: none; border: none; color: var(--desk-accent); }
.result-title { padding: 12px 22px 6px; font-size: 12px; color: var(--desk-muted); }
.results { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 9px 10px; }
.result { padding: 10px 14px; cursor: pointer; border-radius: 11px; }
.result div { flex: 1; min-width: 0; }
.result small { display: block; color: var(--desk-muted); }
.result[aria-selected=true] { background: var(--desk-tint); color: var(--desk-accent); }
.no-match { padding: 18px; display: grid; justify-items: center; gap: 8px; }
.finder-foot { padding: 13px 22px; border-top: 1px solid var(--desk-border); font-size: 12px; color: var(--desk-muted); }
@media (max-width: 600px) {
  .finder { margin-top: 12px; max-height: 85dvh; }
  .finder-foot, .result div small { display: none; }
  .result { min-height: 48px; }
}
</style>
