<template>
  <nav class="directory" aria-label="后台分区">
    <div class="menu">
      <form role="search" @submit.prevent="openFirst">
        <n-icon size="18"><SearchOutline /></n-icon>
        <input v-model="query" type="search" aria-label="查找后台设置" placeholder="查找设置" autocomplete="off" @keydown.esc="query = ''" />
      </form>
      <div ref="list" class="list">
        <div v-for="group in filtered" :key="group.name">
          <p>{{ group.name }}</p>
          <button v-for="[id, label] in group.items" :key="id" type="button" :aria-controls="id"
            :aria-current="active === id ? 'page' : undefined" @click="select(id)">
            {{ label }}<n-icon size="16"><ChevronForwardOutline /></n-icon>
          </button>
        </div>
        <p v-if="!filtered.length" role="status">没有匹配的设置</p>
      </div>
    </div>
    <label class="compact">
      <n-icon size="18"><GridOutline /></n-icon>管理分区
      <select aria-label="管理分区" :value="active" @change="select($event.target.value)">
        <optgroup v-for="group in adminGroups" :key="group.name" :label="group.name">
          <option v-for="[id, label] in group.items" :key="id" :value="id">{{ label }}</option>
        </optgroup>
      </select>
    </label>
  </nav>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronForwardOutline, SearchOutline, GridOutline } from '@vicons/ionicons5'
import { adminGroups, filterSections } from './sections'

const props = defineProps({ active: { type: String, required: true } })
const emit = defineEmits(['pick'])
const query = ref('')
const list = ref(null)
const filtered = computed(() => filterSections(query.value))

function select(id) {
  query.value = ''
  emit('pick', id)
}
function openFirst() {
  const id = filtered.value[0]?.items[0]?.[0]
  if (id) select(id)
}
async function reveal() {
  await nextTick()
  const box = list.value
  const item = box?.querySelector('[aria-current]')
  if (!item || !box.clientHeight) return
  const y = item.getBoundingClientRect().top - box.getBoundingClientRect().top
  if (y < 0 || y + item.offsetHeight > box.clientHeight) box.scrollTop += y - box.clientHeight / 2
}
watch(() => props.active, reveal)
onMounted(reveal)
</script>

<style scoped>
.directory { position: sticky; top: 18px; align-self: start; min-width: 0; z-index: 3; }
.menu { padding: 12px; background: var(--desk-surface); border-radius: var(--desk-radius); border: 1px solid var(--desk-border); }
.list { max-height: calc(100dvh - 110px); overflow-y: auto; scrollbar-width: thin; overscroll-behavior: contain; }
.list p { margin: 17px 10px 6px; font-size: 12px; font-weight: 600; color: var(--desk-muted); }
.list button {
  background: transparent; cursor: pointer; display: flex; width: 100%; text-align: left;
  align-items: center; justify-content: space-between; padding: 10px 11px;
  min-height: 40px; border-radius: 9px; border: 0; font-size: 14px; color: var(--desk-text);
}
.list button:hover { background: var(--desk-soft); }
.list button[aria-current] { background: var(--desk-tint); color: var(--desk-accent); font-weight: 650; }
.list button:focus-visible { outline-offset: -2px; }
.list button .n-icon { opacity: 0; }
.list button[aria-current] .n-icon, .list button:hover .n-icon { opacity: 1; }
form { display: flex; align-items: center; gap: 7px; background: var(--desk-bg); padding: 0 9px; color: var(--desk-muted); border: 1px solid var(--desk-border); border-radius: 10px; }
form:focus-within { border-color: var(--station-teal); }
input { min-width: 0; width: 100%; height: 40px; background: none; border: 0; outline: 0; font-size: 14px; color: var(--desk-text); }
.compact { display: none; }
@media (max-width: 940px), (max-height: 510px) {
  .directory { top: max(8px, env(safe-area-inset-top)); }
  .menu { display: none; }
  .compact {
    display: flex; align-items: center; gap: 7px; min-height: 54px; font-size: 14px;
    padding: 6px 10px; border: 1px solid var(--desk-border); border-radius: 12px;
    background: var(--desk-surface); box-shadow: var(--desk-shadow);
  }
  select {
    min-width: 0; flex: 1; margin-left: 8px; padding: 0 8px; height: 40px; border-radius: 8px; font-size: 15px;
    color: var(--station-teal); font-weight: 600; border: 0; background: var(--station-teal-soft);
  }
}
@media (max-height: 420px) { .directory { position: static; } }
</style>
