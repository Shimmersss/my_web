import { defineStore } from 'pinia'
import { setCsrfToken } from '@/utils/request'
import { computed, ref } from 'vue'
import { changeOwnPassword, claimDailyCheckin, getCurrentUser, getSiteSettings, getUnreadNotificationCount, loginAccount, logoutAccount, redeemMatchmakingTrial, registerAccount } from '@/api'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const loading = ref(false)
  const visibility = ref({ Publications: 'PUBLIC', Translate: 'USER', Contact: 'USER', ImageGenerate: 'USER', Matchmaking: 'USER', News: 'PUBLIC', Guestbook: 'PUBLIC' })
  const pausedFeatures = ref([])
  const announcement = ref({ enabled: false, title: '公告', content: '', tone: 'info' })
  const unreadNotifications = ref(0)
  const authPrompt = ref('')
  const pendingPath = ref('')

  const isLoggedIn = computed(() => Boolean(user.value?.id))
  const isRoot = computed(() => Boolean(user.value?.root))
  const isMatchmakingTrial = computed(() => Boolean(user.value?.matchmakingTrial))
  const credits = computed(() => Number(user.value?.credits || 0))
  const dailyCheckin = computed(() => user.value?.dailyCheckin || null)

  let refreshPending
  let identityVersion = 0

  function clearTaskSession() {
    try {
      sessionStorage.removeItem('translateTaskId')
      sessionStorage.removeItem('ppt-generation-task-tokens')
      sessionStorage.removeItem('ppt-generation-active-task')
      sessionStorage.removeItem('ppt-generation-task-tokens-v2')
      sessionStorage.removeItem('ppt-generation-active-task-v2')
    } catch {
      // Storage can be disabled in private browsing; auth transitions still proceed.
    }
  }

  function applyUser(data) {
    if (!data || typeof data !== 'object') {
      clearTaskSession()
      setCsrfToken('')
      unreadNotifications.value = 0
      user.value = null
      return
    }
    if (user.value?.id && data.id && user.value.id !== data.id) {
      clearTaskSession()
      unreadNotifications.value = 0
    }
    const csrfToken = data.csrfToken
    if (csrfToken) setCsrfToken(csrfToken)
    user.value = { ...data }
  }

  // A route guard and the application bootstrap may both request the same session.
  // An older /me response must never replace a subsequent login or logout.
  function refresh({ force = false } = {}) {
    if (refreshPending && !force) return refreshPending
    const version = identityVersion
    loading.value = true
    const request = Promise.all([getCurrentUser(), getSiteSettings().catch(() => null)])
      .then(async ([res, site]) => {
        if (version !== identityVersion || request !== refreshPending) return user.value
        applyUser(res.data)
        if (site) {
          visibility.value = { ...visibility.value, ...(site.data?.visibility || {}) }
          pausedFeatures.value = Array.isArray(site.data?.pausedFeatures) ? site.data.pausedFeatures : []
          if (site.data?.announcement) announcement.value = { ...announcement.value, ...site.data.announcement }
        }
        if (user.value && !isMatchmakingTrial.value) refreshUnreadNotifications().catch(() => {})
        return user.value
      }).finally(() => {
        if (request !== refreshPending) return
        refreshPending = null
        loading.value = false
      })
    refreshPending = request
    return request
  }

  function changeIdentity(data) {
    identityVersion++
    refreshPending = null
    loading.value = false
    applyUser(data)
  }

  async function login(username, password) {
    const res = await loginAccount(username, password)
    changeIdentity(res.data)
    if (!isMatchmakingTrial.value) refreshUnreadNotifications().catch(() => {})
    return user.value
  }

  async function register(username, password, inviteCode) {
    return registerAccount(username, password, inviteCode)
  }

  async function redeemTrial(code) {
    const response = await redeemMatchmakingTrial(code)
    changeIdentity(response.data)
    unreadNotifications.value = 0
    return user.value
  }

  async function logout() {
    try {
      await logoutAccount()
    } finally {
      changeIdentity(null)
    }
  }

  async function changePassword(currentPassword, newPassword) {
    const response = await changeOwnPassword(currentPassword, newPassword)
    changeIdentity(response.data)
    return user.value
  }

  function updateCredits(value) {
    if (user.value) user.value = { ...user.value, credits: Number(value || 0) }
  }

  async function checkIn() {
    const owner = user.value?.id
    const res = await claimDailyCheckin()
    if (owner && user.value?.id === owner) {
      const data = res.data || {}
      user.value = { ...user.value, credits: Number(data.balance ?? user.value.credits), dailyCheckin: { ...data } }
    }
    return res.data
  }

  function isPaused(feature) {
    return pausedFeatures.value.includes(feature)
  }

  function canView(feature) {
    if (isPaused(feature)) return false
    const level = visibility.value[feature] || 'PUBLIC'
    if (isMatchmakingTrial.value) return level === 'PUBLIC' || feature === 'Matchmaking'
    return level === 'PUBLIC' || (level === 'USER' && isLoggedIn.value) || (level === 'ROOT' && isRoot.value)
  }

  async function refreshUnreadNotifications() {
    if (!user.value || isMatchmakingTrial.value) { unreadNotifications.value = 0; return 0 }
    const owner = user.value.id
    const response = await getUnreadNotificationCount()
    if (user.value?.id !== owner) return 0
    unreadNotifications.value = Number(response.data?.count || 0)
    return unreadNotifications.value
  }

  function requestLogin(path) { pendingPath.value = path || '/'; authPrompt.value = 'login' }
  function requestPermissionDenied() { pendingPath.value = ''; authPrompt.value = 'forbidden' }
  function clearAuthPrompt() { authPrompt.value = '' }
  function consumePendingPath() { const path = pendingPath.value; pendingPath.value = ''; authPrompt.value = ''; return path }

  return { user, loading, isLoggedIn, isRoot, isMatchmakingTrial, credits, dailyCheckin, visibility, pausedFeatures, announcement, unreadNotifications, authPrompt, isPaused, canView, requestLogin, requestPermissionDenied, clearAuthPrompt, consumePendingPath, refresh, refreshUnreadNotifications, login, register, redeemTrial, logout, changePassword, updateCredits, checkIn }
})
