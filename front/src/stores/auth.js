import { defineStore } from 'pinia'
import { getCsrfToken, setCsrfToken } from '@/utils/request'
import { computed, ref, shallowRef, onScopeDispose } from 'vue'
import { changeOwnPassword, claimDailyCheckin, getCurrentUser, getSiteSettings, getUnreadNotificationCount, loginAccount, logoutAccount, redeemMatchmakingTrial, registerAccount } from '@/api'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const loading = ref(false)
  const sessionPending = ref(false)
  const visibility = ref({ Publications: 'PUBLIC', Translate: 'USER', Contact: 'USER', ImageGenerate: 'USER', Matchmaking: 'USER', News: 'PUBLIC', Guestbook: 'PUBLIC' })
  const pausedFeatures = ref([])
  const announcement = ref({ enabled: false, title: '公告', content: '', tone: 'info' })
  const unreadNotifications = ref(0)
  const authPrompt = ref('')
  const activeCheckin = shallowRef(null)
  const checkingIn = computed(() => activeCheckin.value !== null)
  const pendingPath = ref('')

  const isLoggedIn = computed(() => Boolean(user.value?.id))
  const isRoot = computed(() => Boolean(user.value?.root))
  const isMatchmakingTrial = computed(() => Boolean(user.value?.matchmakingTrial))
  const credits = computed(() => Number(user.value?.credits || 0))
  const dailyCheckin = computed(() => user.value?.dailyCheckin || null)

  let refreshPending
  let identityVersion = 0
  let balanceVersion = 0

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

  function stopCheckin() {
    activeCheckin.value?.abort()
    activeCheckin.value = null
  }
  onScopeDispose(stopCheckin)

  function applyUser(data) {
    sessionPending.value = false
    if (user.value?.id !== data?.id) stopCheckin()
    if (!data || typeof data !== 'object') {
      clearTaskSession()
      const notified = setCsrfToken('')
      unreadNotifications.value = 0
      user.value = null
      return notified
    }
    if (user.value?.id && data.id && user.value.id !== data.id) {
      clearTaskSession()
      unreadNotifications.value = 0
    }
    const notified = data.csrfToken && setCsrfToken(data.csrfToken)
    user.value = { ...data }
    return notified
  }

  // A route guard and the application bootstrap may both request the same session.
  // An older /me response must never replace a subsequent login or logout.
  function refresh({ force = false } = {}) {
    if (refreshPending && !force) return refreshPending
    const version = identityVersion
    const balanceAtStart = balanceVersion
    loading.value = true
    const request = Promise.all([getCurrentUser(), getSiteSettings().catch(() => null)])
      .then(async ([res, site]) => {
        if (version !== identityVersion || request !== refreshPending) return user.value
        // A refresh may still be in flight at check-in or when a paid draw completes.
        // Re-read instead of rolling back a confirmed balance and card.
        if (balanceAtStart !== balanceVersion && res.data?.id === user.value?.id) return refresh({ force: true })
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

  // The shared store owns the recheck for every workspace. Only /me can
  // select an owner. A failed request keeps sensitive content covered.
  let channel
  function recheckSession() {
    sessionPending.value = true
    stopCheckin()
    refresh({ force: true }).catch(() => { /* keep the old workspace covered until retry */ })
  }
  if (typeof window !== 'undefined') {
    try {
      channel = new window.BroadcastChannel('shimmer.session')
      channel.onmessage = event => { if (event.data === 'changed') recheckSession() }
    } catch { /* Older WebViews fall back to storage events. */ }
    function stored(event) {
      if (event.key === 'csrfToken' || event.key === null) recheckSession()
    }
    function resume(event) {
      if (event.type === 'pageshow') {
        if (event.persisted) recheckSession()
        return
      }
      if (document.hidden || loading.value) return
      if (sessionPending.value || (user.value?.csrfToken || '') !== getCsrfToken()) recheckSession()
    }
    window.addEventListener('storage', stored)
    window.addEventListener('pageshow', resume)
    document.addEventListener('visibilitychange', resume)
    onScopeDispose(() => {
      channel?.close()
      window.removeEventListener('storage', stored)
      window.removeEventListener('pageshow', resume)
      document.removeEventListener('visibilitychange', resume)
    })
  }

  function changeIdentity(data) {
    stopCheckin()
    identityVersion++
    refreshPending = null
    loading.value = false
    // A token write normally alerts every tab. Broadcast only if storage
    // was unavailable or unchanged, without including any account data.
    if (!applyUser(data)) channel?.postMessage('changed')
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

  async function redeemTrial(code, { signal } = {}) {
    const identity = identityVersion
    const response = await redeemMatchmakingTrial(code, { signal })
    if (signal?.aborted || identity !== identityVersion) return null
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
    if (!user.value || credits.value === Number(value)) return
    balanceVersion++
    user.value = { ...user.value, credits: Number(value || 0) }
  }

  function requestCheckin() {
    if (!isLoggedIn.value) requestLogin('/')
    else if (!isMatchmakingTrial.value && !checkingIn.value) authPrompt.value = 'checkin'
  }

  async function checkIn() {
    const owner = user.value?.id
    if (!owner || isMatchmakingTrial.value || checkingIn.value) return
    const request = new AbortController()
    activeCheckin.value = request
    const current = () => user.value?.id === owner && activeCheckin.value === request
    try {
      const { data } = await claimDailyCheckin(request.signal, owner)
      if (!current()) return
      if (!data?.claimed) throw new Error('未能确认签到状态，请刷新后查看。')
      balanceVersion++
      user.value = { ...user.value, credits: Number(data.balance ?? user.value.credits), dailyCheckin: { ...data } }
      return data
    } catch (error) {
      if (!current()) return
      if ([401, 403].includes(error.status)) {
        await refresh({ force: true }).catch(() => null)
        if (!current()) return
      }
      if (error.status && error.status < 500) throw error
      // The POST may have committed before the connection dropped. Only a
      // fresh read can confirm that. Never repeat the write automatically.
      const fresh = await refresh({ force: true }).catch(() => null)
      if (!current()) return
      if (fresh?.dailyCheckin?.claimed && fresh.dailyCheckin.tarotCard) return fresh.dailyCheckin
      throw new Error('暂时无法确认签到结果，请刷新后查看。')
    } finally {
      if (current()) activeCheckin.value = null
    }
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

  return { user, loading, sessionPending, recheckSession, checkingIn, requestCheckin, isLoggedIn, isRoot, isMatchmakingTrial, credits, dailyCheckin, visibility, pausedFeatures, announcement, unreadNotifications, authPrompt, isPaused, canView, requestLogin, requestPermissionDenied, clearAuthPrompt, consumePendingPath, refresh, refreshUnreadNotifications, login, register, redeemTrial, logout, changePassword, updateCredits, checkIn }
})
