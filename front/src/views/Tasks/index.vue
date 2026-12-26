<template>
  <div class="station-width tasks">
    <header class="task-header">
      <div>
        <h1 class="station-title">我的任务</h1>
        <p>这里只显示你最近的翻译、演示和生图记录。各工具按自己的期限保留结果。</p>
      </div>
      <button type="button" class="station-action" :disabled="loading" @click="load">
        <n-icon size="18"><RefreshOutline /></n-icon>{{ loading ? '更新中' : '刷新' }}
      </button>
    </header>
    <div class="filter-bar">
      <div role="group" class="segments" aria-label="任务状态">
        <button v-for="filter in filters" :key="filter.key" :aria-pressed="status === filter.key" @click="status = filter.key">
          {{ filter.title }} <span>{{ filter.count }}</span>
        </button>
      </div>
      <label class="search"><n-icon size="18"><SearchOutline /></n-icon>
        <input v-model="query" type="search" aria-label="查找任务" placeholder="搜索文件名或工具" autocomplete="off" />
      </label>
    </div>
    <p v-if="failed" class="warning" role="alert">任务更新失败，{{ rows.length ? '以下为上一次读取的记录。' : '请稍后重试。' }} <button @click="load">重试</button></p>
    <section class="records" aria-label="任务记录" :aria-busy="loading">
      <ul v-if="shown.length">
        <li v-for="row in shown" :key="row.feature + row.taskId">
          <router-link :to="row.to">
            <span class="icon"><ToolSymbol :name="row.feature" :size="25" /></span>
            <div class="info"><h2>{{ row.title }}</h2><p>{{ row.toolTitle }} · {{ formatDate(row.updatedAt) }}</p></div>
            <span :class="['badge', row.group]">{{ row.label }}<span v-if="row.group === 'active' && row.progress != null"> {{ row.progress }}%</span></span>
            <n-icon size="17" class="go"><ChevronForwardOutline /></n-icon>
          </router-link>
        </li>
      </ul>
      <div v-else-if="loading" class="empty" role="status">正在读取任务…</div>
      <div v-else-if="rows.length" class="empty">
        <p>没有符合条件的任务</p>
        <button class="station-action" @click="status = 'all'; query = ''">清除筛选</button>
      </div>
      <div v-else-if="!failed" class="empty">
        <ToolSymbol name="Tasks" :size="44" />
        <h2>还没有任务记录</h2>
        <div class="starts">
          <router-link v-for="tool in starts" :key="tool.key" class="station-action" :to="tool.path">{{ tool.title }}</router-link>
        </div>
      </div>
    </section>
    <p v-if="active" class="poll-note" role="status">有 {{ active }} 项任务在进行中，停留在此页时会自动更新。</p>
  </div>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { NIcon } from 'naive-ui'
import { RefreshOutline, SearchOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { getWorkspaceTasks } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useWorkbench } from '@/stores/workbench'
import { useRemotePanel } from '@/composables/useRemotePanel'
import { taskRows } from '@/utils/taskList'
import ToolSymbol from '@/components/common/ToolSymbol.vue'

const desk = useWorkbench()
const auth = useAuthStore()
const query = ref('')
const status = ref('all')
const { data, loading, failed, load, stop } = useRemotePanel(getWorkspaceTasks, () => !auth.isMatchmakingTrial && auth.user?.id)
const rows = computed(() => taskRows(data.value, desk.byKey))
const starts = computed(() => ['Translate', 'Contact', 'ImageGenerate'].map(key => desk.byKey.get(key)).filter(Boolean))
const active = computed(() => rows.value.filter(row => row.group === 'active').length)
const filters = computed(() => [
  { key: 'all', title: '全部', count: rows.value.length },
  { key: 'active', title: '进行中', count: active.value },
  { key: 'done', title: '已完成', count: rows.value.filter(row => row.group === 'done').length },
  { key: 'other', title: '未完成', count: rows.value.filter(row => ['failed', 'cancelled', 'other'].includes(row.group)).length }
])
const shown = computed(() => rows.value.filter(row => {
  const match = status.value === 'all' || (status.value === 'other' ? ['failed', 'cancelled', 'other'].includes(row.group) : row.group === status.value)
  return match && (row.toolTitle + row.title).toLowerCase().includes(query.value.trim().toLowerCase())
}))
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' })
function formatDate(value) { return value > 0 ? date.format(new Date(value)) : '暂无时间' }

const visible = ref(!document.hidden)
function onVisibility() {
  visible.value = !document.hidden
  if (!visible.value) stop()
  else load()
}
document.addEventListener('visibilitychange', onVisibility)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibility))
watch([active, visible, loading, failed], (_, previous, cleanup) => {
  if (!active.value || !visible.value || loading.value || failed.value) return
  const timer = window.setTimeout(load, 12000)
  cleanup(() => window.clearTimeout(timer))
})
</script>

<style scoped>
.tasks { min-height: calc(100vh - 175px); max-width: 1110px; padding: 38px 0 62px; }
.task-header, .filter-bar, .segments, .search, .starts, li a { display: flex; align-items: center; gap: 16px; }
.task-header, .filter-bar { justify-content: space-between; flex-wrap: wrap; }
.task-header p, .info p, .poll-note { color: var(--desk-muted); margin-top: 8px; }
.filter-bar { margin: 28px 0 20px; }
.segments { gap: 5px; flex-wrap: wrap; }
.segments button, .warning button { cursor: pointer; padding: 9px 13px; border: 0; border-radius: 10px; background: none; color: var(--desk-muted); font-size: 14px; }
.segments button[aria-pressed=true], .warning { color: var(--desk-accent); background: var(--desk-tint); font-weight: 600; }
.segments button span { margin-left: 3px; }
.warning { padding: 10px; border-radius: 10px; margin-bottom: 12px; }
.search { padding: 9px 14px; gap: 8px; border: 1px solid var(--desk-border); background: var(--desk-surface); color: var(--desk-muted); border-radius: 12px; }
.search input { min-width: 0; flex: 1; background: none; border:none; font-size: 16px; color: var(--desk-text); }
.records { border: 1px solid var(--desk-border); border-radius: 18px; background: var(--desk-surface); }
ul { list-style: none; }
li + li { border-top: 1px solid var(--desk-border); }
li a { padding: 22px; text-decoration: none; color: inherit; }
li a:hover h2 { color: var(--desk-accent); }
.icon { width: 52px; height: 52px; background: var(--desk-soft); display: grid; place-items: center; border-radius: 15px; color: var(--desk-accent); }
.info { flex: 1; min-width: 0; overflow-wrap: anywhere; }
h2 { font-size: 17px; font-weight: 600; }
.info p, .badge, .poll-note { font-size: 13px; }
.badge { padding: 6px 12px; border-radius: 8px; background: var(--desk-soft); font-weight: 600; }
.done { background: var(--station-teal-soft); color: var(--station-teal); }
.active, .failed { background: var(--desk-tint); color: var(--desk-accent); }
.empty { min-height: 320px; display: grid; place-content: center; justify-items: center; padding: 28px; gap: 20px; color: var(--desk-muted); }
.starts { flex-wrap: wrap; justify-content: center; }
@media (max-width: 710px) {
  .tasks { padding: 12px 0 40px; }
  .task-header p { font-size: 14px; }
  .filter-bar { margin: 16px 0; }
  .segments { gap: 3px; }
  .segments button { padding: 10px 7px; font-size: 13px; }
  .search { width: 100%; }
  li a { padding: 16px 12px; gap: 9px; }
  li .icon, .go { display: none; }
  .info h2 { font-size: 15px; }
  .badge { padding: 5px; font-size: 12px; }
}
</style>
