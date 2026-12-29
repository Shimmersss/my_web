<template>
  <n-config-provider :theme="theme" :theme-overrides="themeOverrides" :locale="zhCN">
    <n-message-provider>
      <n-dialog-provider>
        <a class="skip-link" href="#main-content">跳到主要内容</a>
        <AppHeader :class="{ nocturne: showMoonNav }" />
        <ServicePauseNotice />
        <main id="main-content" tabindex="-1">
          <RouteLoadNotice />
          <template v-if="!trialBlocked">
            <MoonSession v-if="showMoonNav || moonReport" :navigation="showMoonNav"><router-view :key="viewKey" /></MoonSession>
            <router-view v-else :key="viewKey" />
          </template>
        </main>
        <dialog v-if="checkingWorkspace" ref="sessionDialog" class="session-check" aria-label="确认当前账号"
          @cancel.prevent>
          <p role="status">{{ auth.loading ? '正在确认当前账号…' : '账号状态可能有变化。请联网确认后继续使用本页。' }}</p>
          <button v-if="!auth.loading" class="station-action primary" type="button"
            @click="auth.recheckSession">重新确认</button>
        </dialog>
        <div v-if="showMoonNav" class="nocturne"><AppFooter /></div>
        <AppFooter v-else-if="route.name" />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup>
import { computed, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useFocus } from './stores/focus'
import {
  NConfigProvider,
  NMessageProvider,
  NDialogProvider,
  darkTheme,
  zhCN
} from 'naive-ui'
import MoonSession from './components/moon/MoonSession.vue'
import AppHeader from './components/common/AppHeader.vue'
import AppFooter from './components/common/AppFooter.vue'
import RouteLoadNotice from './components/common/RouteLoadNotice.vue'
import ServicePauseNotice from './components/common/ServicePauseNotice.vue'
import { useThemeStore } from './stores/theme'

const themeStore = useThemeStore()
const focus = useFocus()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
// A refresh in an already open tab can change identity without a navigation.
const trialBlocked = computed(() => route.meta.regularOnly && auth.isMatchmakingTrial)
watch(trialBlocked, blocked => {
  if (blocked) router.replace('/')
}, { flush: 'post' })
// A protected workspace owns requests, form data and Blob URLs for one session.
// A new owner or a different deep link must go through a full unmount first.
const showMoonNav = computed(() => ['MoonlitDraw', 'MoonlitCollection', 'TarotReading'].includes(route.name))
const moonReport = computed(() => ['TarotReadingReport', 'TarotReadingLegacyReport'].includes(route.name))
const privateViews = ['Contact', 'Translate', 'ImageGenerate', 'Tasks', 'Media', 'MoonlitDraw', 'MoonlitCollection', 'Publications', 'Guestbook', 'Admin']
const localViews = ['Excerpt', 'MindMap', 'Recall', 'Rehearsal', 'Puzzle', 'Observatory', 'Island', 'Passport']
const checkingWorkspace = computed(() => auth.sessionPending && localViews.includes(route.name))
const sessionDialog = ref()
watch(sessionDialog, dialog => dialog?.showModal(), { flush: 'post' })
const viewKey = computed(() => {
  const identity = [route.name, auth.user?.id || '']
  if (localViews.includes(route.name)) return identity.join(':')
  if (privateViews.includes(route.name)) return [...identity, route.query.taskId || ''].join(':')
})
watchEffect(() => {
  const title = route.name && route.name !== 'Home' ? route.meta.title + ' · 闪闪小站' : '闪闪小站'
  const timer = focus.clock.phase === 'running' ? focus.label + ' · ' : ''
  document.title = timer + title
})
watchEffect(() => {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', showMoonNav.value ? '#071420' : themeStore.isDark ? '#101924' : '#faf9f5')
})

const theme = computed(() => themeStore.isDark ? darkTheme : null)
const themeOverrides = computed(() => ({
  common: {
    primaryColor: themeStore.isDark ? '#ffab92' : '#ac392b',
    primaryColorHover: themeStore.isDark ? '#ffc5b4' : '#992f20',
    primaryColorPressed: themeStore.isDark ? '#f39882' : '#842819',
    primaryColorSuppl: themeStore.isDark ? '#ffab92' : '#ac392b',
    borderRadius: '10px'
  }
}))
</script>

<style>
html, body, #app {
  margin: 0;
  padding: 0;
  min-height: 100%;
  font-family: 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: var(--desk-bg);
  color: var(--desk-text);
}

.skip-link {
  position: fixed;
  top: 8px;
  left: 8px;
  z-index: 3000;
  padding: 10px 14px;
  border-radius: 4px;
  background: #fff;
  color: #1264a3;
  font-weight: 600;
  transform: translateY(-150%);
  transition: transform 0.2s ease;
}

.skip-link:not(:focus) {
  clip-path: inset(100%);
  pointer-events: none;
}

.skip-link:focus {
  transform: translateY(0);
}

#main-content:focus {
  outline: none;
}
.session-check {
  margin: auto;
  width: min(360px, 90vw);
  padding: 24px;
  border: 1px solid var(--desk-border);
  border-radius: 16px;
  background: var(--desk-surface);
  color: var(--desk-text);
}
.session-check button { margin-top: 16px; }
.session-check::backdrop { background: var(--desk-bg, #faf9f5); }
</style>
