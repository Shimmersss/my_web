import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { isAndroidMobileWeb } from '@/utils/androidBridge'
import { routeAccessDecision } from '@/utils/routeAccess'
import { preloadPremiere } from '@/utils/stationArtwork'

const routes = [
  {
    path: '/download-app',
    name: 'DownloadApp',
    component: () => import('@/views/DownloadApp/index.vue'),
    meta: { title: '下载 App', mobileWebOnly: true, requiresLogin: true }
  },
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/Home/index.vue'),
    meta: { title: '首页' }
  },
  {
    path: '/media',
    name: 'Media',
    component: () => import('@/views/Media/index.vue'),
    meta: { title: '放映馆', requiresLogin: true, regularOnly: true }
  },
  {
    path: '/tasks',
    name: 'Tasks',
    component: () => import('@/views/Tasks/index.vue'),
    meta: { title: '我的任务', requiresLogin: true, regularOnly: true }
  },
  {
    path: '/excerpt',
    name: 'Excerpt',
    component: () => import('@/views/Excerpt/index.vue'),
    meta: { title: '摘录整理', regularOnly: true }
  },
  {
    path: '/mind-map',
    name: 'MindMap',
    component: () => import('@/views/MindMap/index.vue'),
    meta: { title: '思维导图', regularOnly: true }
  },
  {
    path: '/recall',
    name: 'Recall',
    component: () => import('@/views/Recall/index.vue'),
    meta: { title: '拾贝复习', regularOnly: true }
  },
  {
    path: '/rehearsal',
    name: 'Rehearsal',
    component: () => import('@/views/Rehearsal/index.vue'),
    meta: { title: '演讲排练', regularOnly: true }
  },
  {
    path: '/post-game',
    name: 'PostGame',
    component: () => import('@/views/PostGame/index.vue'),
    meta: { title: '海风投递', regularOnly: true }
  },
  {
    path: '/puzzle',
    name: 'Puzzle',
    component: () => import('@/views/Puzzle/index.vue'),
    meta: { title: '风景拼图', regularOnly: true }
  },
  {
    path: '/observatory',
    name: 'Observatory',
    component: () => import('@/views/Observatory/index.vue'),
    meta: { title: '海边天文台', regularOnly: true }
  },
  {
    path: '/chess',
    name: 'Chess',
    component: () => import('@/views/Chess/index.vue'),
    meta: { title: '海湾棋桌', regularOnly: true }
  },
  {
    path: '/island',
    name: 'Island',
    component: () => import('@/views/Island/index.vue'),
    meta: { title: '口袋海岛', regularOnly: true }
  },
  {
    path: '/passport',
    name: 'Passport',
    component: () => import('@/views/Passport/index.vue'),
    meta: { title: '海岸集章册', regularOnly: true }
  },
  {
    path: '/focus',
    name: 'Focus',
    component: () => import('@/views/Focus/index.vue'),
    meta: { title: '专注列车', regularOnly: true }
  },
  {
    path: '/news',
    name: 'News',
    component: () => import('@/views/News/index.vue'),
    meta: { title: 'GitHub 项目开源', visibility: 'News' }
  },
  {
    path: '/guestbook',
    name: 'Guestbook',
    component: () => import('@/views/Guestbook/index.vue'),
    meta: { title: '留言板', visibility: 'Guestbook' }
  },
  {
    path: '/contact',
    name: 'Contact',
    component: () => import('@/views/PptGenerate/index.vue'),
    meta: { title: 'PPT 生成', visibility: 'Contact' }
  },
  {
    path: '/image-generate',
    name: 'ImageGenerate',
    component: () => import('@/views/ImageGenerate/index.vue'),
    meta: { title: 'GPT 生图', visibility: 'ImageGenerate' }
  },
  {
    path: '/tarot-reading',
    name: 'TarotReading',
    component: () => import('@/views/TarotReading/index.vue'),
    meta: { title: '月下占卜', visibility: 'Matchmaking', trialEntry: true }
  },
  {
    path: '/tarot-reading/report/:reportId',
    name: 'TarotReadingReport',
    component: () => import('@/views/TarotReading/ReportView.vue'),
    meta: { title: '占卜报告', visibility: 'Matchmaking' }
  },
  {
    // Reports saved before 月下占卜 stay readable here until their retention period ends.
    path: '/tarot-reading/legacy/:reportId',
    name: 'TarotReadingLegacyReport',
    component: () => import('@/views/TarotReading/legacy/LegacyReportView.vue'),
    meta: { title: '旧版报告', visibility: 'Matchmaking' }
  },
  { path: '/matchmaking-report', redirect: '/tarot-reading' },
  { path: '/matchmaking-report/:reportId', redirect: to => `/tarot-reading/report/${to.params.reportId}` },
  {
    path: '/moonlit-collection',
    name: 'MoonlitCollection',
    component: () => import('@/views/MoonlitCollection/index.vue'),
    meta: { title: '月下收藏库' }
  },
  {
    path: '/moonlit-draw',
    name: 'MoonlitDraw',
    component: () => import('@/views/MoonlitDraw/index.vue'),
    meta: { title: '月下抽卡', regularOnly: true }
  },
  {
    path: '/publications',
    name: 'Publications',
    component: () => import('@/views/Publications/index.vue'),
    meta: { title: '文献库', visibility: 'Publications' }
  },
  {
    path: '/translate',
    name: 'Translate',
    component: () => import('@/views/Translate/index.vue'),
    meta: { title: '论文翻译', visibility: 'Translate' }
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('@/views/Admin/index.vue'),
    meta: { title: '账号后台', visibility: 'Admin' }
  },
  // Retire unused showcase pages without leaving old links on a blank view.
  { path: '/about', redirect: '/' },
  { path: '/business/:pathMatch(.*)*', redirect: '/' },
  { path: '/cases/:pathMatch(.*)*', redirect: '/' },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (from.name === to.name && ['Admin', 'MoonlitCollection'].includes(to.name)) return false
    if (to.hash === '#quick-access') return { el: to.hash }
    return { top: 0 }
  }
})

router.beforeEach(async (to, from, next) => {
  if (to.meta.requiresLogin || to.meta.mobileWebOnly || to.meta.regularOnly) {
    const auth = useAuthStore()
    if (!auth.user) await auth.refresh().catch(() => {})
    if (to.meta.regularOnly && auth.isMatchmakingTrial) {
      auth.requestPermissionDenied()
      return next('/')
    }
    if (to.meta.requiresLogin && !auth.isLoggedIn) {
      auth.requestLogin(to.fullPath)
      return next(from.name ? false : '/')
    }
    if (to.meta.mobileWebOnly && !isAndroidMobileWeb()) return next('/')
  }
  const visibility = to.meta.visibility
  if (visibility) {
    const auth = useAuthStore()
    if (!auth.user) await auth.refresh().catch(() => {})
    if (auth.isPaused(visibility)) return next('/')
    const level = auth.visibility[visibility] || 'PUBLIC'
    const decision = routeAccessDecision({
      visibility,
      level,
      trialEntry: Boolean(to.meta.trialEntry),
      isLoggedIn: auth.isLoggedIn,
      isRoot: auth.isRoot,
      isMatchmakingTrial: auth.isMatchmakingTrial
    })
    if (decision === 'login') {
      auth.requestLogin(to.fullPath)
      if (from.name) return next(false)
      return next(visibility === 'Matchmaking' ? '/tarot-reading' : '/')
    }
    if (decision === 'forbidden') {
      auth.requestPermissionDenied()
      return next('/')
    }
  }
  if (!from.name && to.name === 'Media') preloadPremiere()
  next()
})

export default router
