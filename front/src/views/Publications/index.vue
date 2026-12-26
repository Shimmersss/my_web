<template>
  <div class="station-width reading-room">
    <header>
      <div>
        <h1 class="station-title">文献库</h1>
        <p v-if="local">在本机整理题录，挑出这次要引用的文献。</p>
        <p v-else>浏览站内分组，查阅原文和引用。</p>
      </div>
      <div v-if="!auth.isMatchmakingTrial" class="sources" role="group" aria-label="切换文献来源">
        <button type="button" :aria-pressed="!local" @click="choose(false)">
          <n-icon size="18"><LibraryOutline /></n-icon>站内 Zotero
        </button>
        <button type="button" :aria-pressed="local" @click="choose(true)">
          <n-icon size="18"><FolderOpenOutline /></n-icon>本地文献夹
        </button>
      </div>
    </header>
    <ZoteroShelf v-show="!local" :active="!local" @unconfigured="fallback" />
    <LocalShelf v-if="visited" v-show="local" :active="local" :disconnected="!configured" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { NIcon } from 'naive-ui'
import { LibraryOutline, FolderOpenOutline } from '@vicons/ionicons5'
import { useAuthStore } from '@/stores/auth'
import LocalShelf from './LocalShelf.vue'
import ZoteroShelf from './ZoteroShelf.vue'

const auth = useAuthStore()
const local = ref(false)
const visited = ref(false)
const configured = ref(true)
let manual = false

function choose(value) {
  manual = true
  local.value = value
  if (value) visited.value = true
}
function fallback(unconfigured) {
  configured.value = !unconfigured
  if (unconfigured && !manual && !auth.isMatchmakingTrial) {
    visited.value = true
    local.value = true
  }
}
</script>

<style scoped>
.reading-room { padding: 30px 0 60px; min-height: calc(100vh - 185px); }
header, .sources, button { display: flex; align-items: center; gap: 8px; }
header { justify-content: space-between; flex-wrap: wrap; gap: 18px; margin-bottom: 26px; }
header p { margin-top: 9px; color: var(--desk-muted); }
.sources { padding: 4px; border-radius: 16px; background: var(--desk-soft); gap: 4px; }
button {
  font: inherit; font-size: 15px; color: var(--desk-muted); padding: 9px 16px; min-height: 42px;
  border: 0; background: none; border-radius: 12px; cursor: pointer; justify-content: center;
}
button[aria-pressed=true] { color: var(--desk-accent); font-weight: 600; background: var(--desk-surface); box-shadow: var(--desk-shadow); }
@media(max-width: 650px) {
  .reading-room { padding: 18px 0 40px; }
  header { margin-bottom: 18px; }
  header p { font-size: 14px; }
  .sources { flex: 1 1 100%; }
  button { flex: 1; font-size: 14px; padding: 9px 4px; }
}
</style>
