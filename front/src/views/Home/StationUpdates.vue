<template>
  <section class="updates" aria-label="小站动态">
    <div v-if="news" class="panel rankings">
      <header>
        <h2><n-icon size="23"><LogoGithub /></n-icon>GitHub 排行榜</h2>
        <div role="group" aria-label="排行周期" class="period">
          <button v-for="opt in periods" :key="opt.id" :aria-pressed="period === opt.id" @click="period = opt.id">{{ opt.title }}</button>
        </div>
      </header>
      <div aria-live="polite">
        <p v-if="rankingFailed" class="state">榜单加载失败 <button @click="reloadRanking">重新加载</button></p>
        <p v-else-if="rankingLoading" class="state">正在读取项目…</p>
        <p v-else-if="!projects.length" class="state">这一期榜单还没有发布。</p>
        <ol v-else class="project-list">
          <li v-for="(project, index) in projects" :key="project.full_name">
            <a :href="'https://github.com/' + project.full_name" target="_blank" rel="noopener noreferrer">
              <b>{{ index + 1 }}</b>
              <div>
                <strong>{{ project.full_name }}</strong>
                <p v-if="project.aiSummary || project.description">{{ project.aiSummary || project.description }}</p>
              </div>
              <small><n-icon size="14" aria-label="星标"><StarOutline /></n-icon>{{ stars.format(project.stargazers_count || 0) }}</small>
            </a>
          </li>
        </ol>
      </div>
      <router-link class="more" to="/news">浏览全部项目 <span aria-hidden="true">↗</span></router-link>
    </div>

    <div class="panel board">
      <header>
        <h2><n-icon size="22"><TrophyOutline /></n-icon>今日签到榜</h2>
        <span>前 10 名</span>
      </header>
      <div aria-live="polite">
        <p v-if="boardFailed" class="state">签到榜加载失败 <button @click="reloadBoard">重新加载</button></p>
        <p v-else-if="boardLoading" class="state">正在读取签到记录…</p>
        <p v-else-if="!leaders?.length" class="state">今天还没有人签到。</p>
        <ol v-else class="leaders">
          <li v-for="(item, index) in leaders.slice(0, 10)" :key="index">
            <b>{{ index + 1 }}</b><span>{{ item.username }}</span><small>+{{ item.amount }} 积分</small>
          </li>
        </ol>
      </div>
      <router-link v-if="desk.byKey.has('Guestbook')" class="more" to="/guestbook">去留言板逛逛 <span aria-hidden="true">↗</span></router-link>
    </div>
    <div class="sync" role="status">
      <span v-if="statusFailed">更新时间获取失败 <button @click="reloadStatus">重试</button></span>
      <template v-else-if="status">
        <span v-for="field in stamps" :key="field.key">{{ field.name }} <time>{{ dateText(field.key) }}</time></span>
        <span>北京时间</span>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { LogoGithub, TrophyOutline, StarOutline } from '@vicons/ionicons5'
import { getDailyCheckinLeaderboard, getGithubRankings, getHomeDailyStatus } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useWorkbench } from '@/stores/workbench'
import { useRemotePanel } from '@/composables/useRemotePanel'

const auth = useAuthStore()
const desk = useWorkbench()
const news = computed(() => desk.byKey.has('News') && !desk.byKey.get('News').needsLogin)
const period = ref('weekly')
const periods = [{ id: 'weekly', title: '周榜' }, { id: 'monthly', title: '月榜' }]
const { data: rankings, loading: rankingLoading, failed: rankingFailed, load: reloadRanking } = useRemotePanel(getGithubRankings, () => news.value && !auth.loading)
const { data: status, failed: statusFailed, load: reloadStatus } = useRemotePanel(getHomeDailyStatus)
const { data: leaders, loading: boardLoading, failed: boardFailed, load: reloadBoard } = useRemotePanel(getDailyCheckinLeaderboard)
watch(() => auth.dailyCheckin?.claimed, (claimed, previous) => { if (claimed && previous === false) reloadBoard() })
const stars = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const projects = computed(() => (rankings.value?.[period.value]?.projects || [])
  .filter(project => /^[\w.-]+\/[\w.-]+$/.test(project.full_name)).slice(0, 3))

const stamps = computed(() => [
  ...(desk.byKey.has('Publications') ? [{ key: 'zotero', name: '文献同步' }] : []),
  ...(news.value ? [{ key: 'github', name: '榜单更新' }] : []),
  { key: 'siteTask', name: '上次任务' }
])
const format = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
function dateText(key) {
  const raw = status.value[key + 'UpdatedAt']
  return status.value[key + 'Ready'] && raw && Number.isFinite(new Date(raw).getTime()) ? format.format(new Date(raw)) : '暂无记录'
}
</script>
<style scoped>
.updates { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 20px; margin-top: 32px; }
.panel { background: var(--desk-surface); border: 1px solid var(--desk-border); border-radius: var(--desk-radius); display: flex; flex-direction: column; padding: 22px 26px; gap: 12px; }
.board:first-child, .sync { grid-column: 1/-1; }
header, h2, .period, .project-list small, .sync { display: flex; align-items: center; }
header { justify-content: space-between; gap: 10px; min-height: 37px; flex-wrap: wrap; }
h2 { font-size: 19px; gap: 9px; font-weight: 600; }
header span, .sync, .project-list p, .project-list small, .state { color: var(--desk-muted); font-size: 13px; }
ol { list-style: none; }
a { color: inherit; text-decoration: none; }
button { cursor: pointer; border: none; background: none; color: var(--desk-accent); }
.period { background: var(--desk-soft); border-radius: 10px; padding: 3px; }
.period button { color: var(--desk-muted); border-radius: 8px; padding: 6px 12px; font-size: 13px; }
.period [aria-pressed=true] { background: var(--desk-surface); color: var(--desk-accent); font-weight: 600; box-shadow: var(--desk-shadow); }
.project-list a, .leaders li { display: grid; align-items: baseline; grid-template-columns: 24px 1fr auto; gap: 9px; padding-block: 15px; overflow-wrap: anywhere; }
.project-list a:hover strong, b, .more { color: var(--desk-accent); }
.project-list small { gap: 4px; }
.project-list p { margin-top: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
li + li { border-top: 1px solid var(--desk-border); }
.leaders li { padding: 9px 0; }
.leaders small { color: var(--station-teal); font-weight: 600; }
.more { margin-top: auto; padding-top: 10px; font-weight: 600; font-size: 14px; }
.more:hover { text-decoration: underline; }
.sync { flex-wrap: wrap; gap: 9px 23px; font-size: 12px; }
.sync time { margin-left: 4px; }
.sync span:last-child { margin-left: auto; }
.state { padding: 24px 0; }
@media (max-width: 780px) {
  .updates { grid-template-columns: minmax(0,1fr); margin-top: 20px; gap: 14px; }
  .panel { padding: 16px; }
  .sync { flex-direction: column; align-items: flex-start; }
  .sync span:last-child { margin: 0; }
  h2 { font-size: 17px; gap: 6px; }
  .project-list a { grid-template-columns: 15px 1fr auto; }
  .period button { padding: 7px; }
}
</style>
