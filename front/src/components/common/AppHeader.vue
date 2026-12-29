<template>
  <header class="app-header">
    <StationNavigation :busy="auth.checkingIn" @login="openLogin" @password="openPasswordModal"
      @checkin="handleDailyCheckin" @logout="handleLogout" />
    <ToolSearch />

    <n-modal v-model:show="authModalOpen" preset="card" class="account-modal" role="dialog" aria-modal="true"
      :aria-label="authMode === 'login' ? '账号登录' : '邀请码注册'" :bordered="false" closable>
      <template #header>
        <span class="account-title"><StationMark />{{ authMode === 'login' ? '账号登录' : '邀请码注册' }}</span>
      </template>
      <form class="auth-form" autocomplete="on" @submit.prevent="submitAuth">
        <img class="account-scene" width="360" height="110" :srcset="scene.srcset" :sizes="coastSizes" :src="scene.src" alt="" decoding="async" />
        <div class="auth-field">
          <label for="shimmer-login-username">用户名</label>
          <input class="station-input" v-model="authForm.username" v-bind="usernameInputProps" placeholder="输入用户名" />
        </div>
        <div class="auth-field">
          <label for="shimmer-login-password">密码</label>
          <input class="station-input" v-model="authForm.password" type="password" v-bind="passwordInputProps" :placeholder="authMode === 'login' ? '输入密码' : '设置密码'" />
        </div>
        <div v-if="authMode === 'register'" class="auth-field">
          <label for="shimmer-register-invite">邀请码</label>
          <input class="station-input" v-model="authForm.inviteCode" v-bind="inviteInputProps" placeholder="输入邀请码" />
        </div>
        <p v-if="hasLocalDraft" class="auth-note" role="status">切换身份会清空各标签页的临时内容。需要保留时，请先关闭弹窗并保存。</p>
        <p v-if="authError" class="auth-error" role="alert">{{ authError }}</p>
        <n-button attr-type="submit" size="large" block type="primary" :loading="authSubmitting">
          {{ authMode === 'login' ? '登录' : '注册' }}
        </n-button>
        <n-button attr-type="button" text :disabled="authSubmitting" @click="toggleAuthMode">
          {{ authMode === 'login' ? '使用邀请码注册' : '已有账号登录' }}
        </n-button>
      </form>
    </n-modal>

    <n-modal v-model:show="passwordModalOpen" preset="card" class="account-modal" title="修改密码"
      role="dialog" aria-modal="true" aria-label="修改密码" :bordered="false" closable>
      <form class="auth-form" @submit.prevent="submitPasswordChange">
        <input class="station-input" v-model="passwordForm.currentPassword" type="password" v-bind="currentPasswordInputProps" placeholder="当前密码" />
        <input class="station-input" v-model="passwordForm.newPassword" type="password" v-bind="newPasswordInputProps" placeholder="新密码（至少 10 位）" />
        <input class="station-input" v-model="passwordForm.confirmPassword" type="password" v-bind="confirmPasswordInputProps" placeholder="再次输入新密码" />
        <p v-if="passwordError" class="auth-error" role="alert">{{ passwordError }}</p>
        <p class="password-change-note">修改后会退出其他设备上的登录会话。</p>
        <n-button attr-type="submit" type="primary" size="large" :loading="passwordSubmitting">保存新密码</n-button>
      </form>
    </n-modal>

    <n-modal v-model:show="dailyTarotOpen" preset="card" class="daily-tarot-modal"
      role="dialog" aria-label="今日塔罗" aria-modal="true" :bordered="false" closable>
      <template #header>
        <div class="daily-heading">
          今日塔罗
          <span v-if="dailyAward" class="daily-award" role="status">签到 +{{ dailyAward }} 积分</span>
        </div>
      </template>
      <DailyTarotCard v-if="dailyTarotCard && dailyTarotOpen" :card="dailyTarotCard" />
    </n-modal>
  </header>
</template>

<script setup>
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { NModal, NButton, useMessage } from 'naive-ui'
import StationNavigation from './StationNavigation.vue'
import StationMark from './StationMark.vue'
import { useThemeStore } from '@/stores/theme'
import { coast, coastSizes } from '@/utils/stationArtwork'
import ToolSearch from './ToolSearch.vue'
import { useAuthStore } from '@/stores/auth'
import { useConfirmation } from '@/composables/useConfirmation'
import { hasLocalDraft } from '@/composables/useLocalDraft'

const theme = useThemeStore()
const scene = computed(() => coast(theme.isDark))
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const message = useMessage()
const confirm = useConfirmation()
const authModalOpen = ref(false)
const authMode = ref('login')
const authSubmitting = ref(false)
const authError = ref('')
const passwordModalOpen = ref(false)
const passwordSubmitting = ref(false)
const passwordError = ref('')
const dailyTarotOpen = ref(false)
const dailyAward = ref(0)
const dailyTarotCard = ref(null)
const DailyTarotCard = defineAsyncComponent(() => import('./DailyTarotCard.vue'))
const authForm = reactive({
  username: '',
  password: '',
  inviteCode: ''
})
const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const usernameInputProps = {
  id: 'shimmer-login-username',
  name: 'username',
  autocomplete: 'username',
  autocapitalize: 'none',
  spellcheck: false,
  enterkeyhint: 'next',
  'aria-label': '用户名'
}
const passwordInputProps = computed(() => ({
  id: 'shimmer-login-password',
  name: 'password',
  autocomplete: authMode.value === 'login' ? 'current-password' : 'new-password',
  enterkeyhint: authMode.value === 'login' ? 'go' : 'next',
  'aria-label': '密码'
}))
const currentPasswordInputProps = { autocomplete: 'current-password', 'aria-label': '当前密码' }
const newPasswordInputProps = { autocomplete: 'new-password', 'aria-label': '新密码' }
const confirmPasswordInputProps = { autocomplete: 'new-password', 'aria-label': '确认新密码' }
const inviteInputProps = {
  id: 'shimmer-register-invite',
  name: 'inviteCode',
  autocomplete: 'off',
  autocapitalize: 'none',
  spellcheck: false,
  enterkeyhint: 'go',
  'aria-label': '邀请码'
}

const TAROT_ROUTES = new Set(['TarotReading', 'TarotReadingReport', 'TarotReadingLegacyReport'])
watch(authModalOpen, open => {
  if (!open) {
    authForm.password = ''
    authForm.inviteCode = ''
    auth.consumePendingPath()
  }
})

watch(passwordModalOpen, open => {
  if (!open) Object.assign(passwordForm, { currentPassword: '', newPassword: '', confirmPassword: '' })
})

watch(() => auth.authPrompt, prompt => {
  if (prompt === 'login') {
    openLogin()
  } else if (prompt === 'checkin') {
    auth.clearAuthPrompt()
    handleDailyCheckin()
  } else if (prompt === 'forbidden') {
    message.error(auth.isMatchmakingTrial ? '内测身份只能使用月下占卜' : '当前账号没有访问权限')
    auth.clearAuthPrompt()
  }
}, { immediate: true })

function openLogin() {
  authMode.value = 'login'
  authError.value = ''
  authModalOpen.value = true
}

function openPasswordModal() {
  passwordError.value = ''
  passwordForm.currentPassword = ''
  passwordForm.newPassword = ''
  passwordForm.confirmPassword = ''
  passwordModalOpen.value = true
}

function toggleAuthMode() {
  authForm.password = ''
  authForm.inviteCode = ''
  authMode.value = authMode.value === 'login' ? 'register' : 'login'
  authError.value = ''
}

async function submitAuth() {
  if (authSubmitting.value) return
  authError.value = ''
  authSubmitting.value = true
  try {
    if (authMode.value === 'login') {
      await auth.login(authForm.username, authForm.password)
      authModalOpen.value = false
      const pendingPath = auth.consumePendingPath()
      message.success('已登录')
      if (pendingPath && pendingPath !== '/') await router.push(pendingPath)
    } else {
      await auth.register(authForm.username, authForm.password, authForm.inviteCode)
      authMode.value = 'login'
      authForm.password = ''
      authForm.inviteCode = ''
      message.success('注册成功，请登录')
    }
  } catch (error) {
    authError.value = error.message || '操作失败'
  } finally {
    authSubmitting.value = false
  }
}

async function submitPasswordChange() {
  if (passwordSubmitting.value) return
  passwordError.value = ''
  if (passwordForm.newPassword.length < 10) {
    passwordError.value = '新密码至少 10 位'
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordError.value = '两次输入的新密码不一致'
    return
  }
  passwordSubmitting.value = true
  try {
    await auth.changePassword(passwordForm.currentPassword, passwordForm.newPassword)
    passwordModalOpen.value = false
    message.success('密码已更新，其他设备已退出登录')
  } catch (error) {
    passwordError.value = error.message || '密码修改失败'
  } finally {
    passwordSubmitting.value = false
  }
}

async function handleLogout() {
  if (hasLocalDraft.value && !await confirm('退出登录？', '本页还留有临时内容，退出后会清空。', '退出登录', '继续使用')) return
  try {
    await auth.logout()
    message.success('已退出')
  } catch {
    message.error('退出请求失败，请检查网络后重试')
  } finally {
    dailyTarotOpen.value = false
    dailyTarotCard.value = null
    if (route.meta.requiresLogin || route.meta.visibility || route.name === 'MoonlitDraw') {
      await router.replace(TAROT_ROUTES.has(route.name) ? '/tarot-reading' : '/')
    }
  }
}

watch([() => auth.user?.id, () => auth.dailyCheckin?.date, () => auth.sessionPending], () => {
  dailyTarotOpen.value = false
  dailyTarotCard.value = null
}, { flush: 'sync' })

async function handleDailyCheckin() {
  if (auth.checkingIn || !auth.isLoggedIn || auth.isMatchmakingTrial) return
  const owner = auth.user.id
  dailyAward.value = 0
  try {
    if (auth.dailyCheckin?.claimed && auth.dailyCheckin?.tarotCard) {
      dailyTarotCard.value = auth.dailyCheckin.tarotCard
      dailyTarotOpen.value = true
      return
    }
    const result = await auth.checkIn()
    if (!result || auth.user?.id !== owner) return
    if (result.tarotCard) {
      dailyAward.value = result.granted || 0
      dailyTarotCard.value = result.tarotCard
      dailyTarotOpen.value = true
    } else if (result.granted) message.success(`签到成功，获得 ${result.granted} 积分`)
    else message.info('今天已经签到过了')
  } catch (error) {
    if (auth.user?.id === owner) message.error(error.message || '签到失败，请稍后重试')
  }
}
</script>

<style scoped>
.app-header { position: relative; z-index: 60; background: var(--desk-bg); }
:global(.account-modal.n-card) { width: min(418px, calc(100vw - 28px)); border-radius: 21px; background: var(--desk-surface); }
.account-title { display: flex; align-items: center; gap: 9px; color: var(--desk-text); font-size: 20px; font-weight: 650; }
.account-title .station-mark { width: 27px; height: 27px; }
.auth-form, .auth-field { display: grid; gap: 16px; }
.auth-field { gap: 6px; min-width: 0; }
.auth-note { color: var(--desk-muted); font-size: 14px; line-height: 1.6; }
.auth-error { color: var(--desk-accent); background: var(--desk-tint); border-radius: 10px; padding: 10px 14px; overflow-wrap: anywhere; }
.auth-field label { font-weight: 550; color: var(--desk-text); }
.account-scene { width: 100%; height: clamp(85px, 13dvh, 124px); object-fit: cover; object-position: right 60%; border-radius: 12px; }
.password-change-note { font-size: 14px; color: var(--desk-muted); }
@media(max-height: 640px) { .account-scene { display: none; } .auth-form { gap: 12px; } }

:global(.daily-tarot-modal.n-card) {
  width: min(674px, calc(100vw - 26px));
  border-radius: 20px; background: var(--desk-surface);
  --n-padding-bottom: 20px !important;
}
.daily-heading { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.daily-award {
  font-size: 13px; font-weight: 600; border-radius: 18px; padding: 3px 11px;
  background: var(--station-teal-soft); color: var(--station-teal);
}
@media (prefers-reduced-motion: no-preference) {
  .daily-award { animation: credited .55s .35s var(--desk-ease) both; }
  @keyframes credited { from { opacity: 0; transform: translateY(7px) scale(.9); } }
}
@media (max-width: 560px), (max-height: 545px) {
  :global(.daily-tarot-modal.n-card) {
    --n-padding-left: 16px !important; --n-padding-top: 11px !important; --n-padding-bottom: 11px !important;
  }
}
</style>
