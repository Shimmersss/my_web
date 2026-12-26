<template>
  <n-config-provider :theme="theme" :theme-overrides="themeOverrides" :locale="naiveLocale" :date-locale="dateLocale">
    <n-message-provider>
      <n-dialog-provider>
        <a class="skip-link" href="#main-content">跳到主要内容</a>
        <AppHeader />
        <ServicePauseNotice />
        <main id="main-content" tabindex="-1">
          <router-view :key="viewKey" />
        </main>
        <AppFooter />
        <ScrollToTop v-if="route.name !== 'Admin'" />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>

<script setup>
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useFocus } from './stores/focus'
import {
  NConfigProvider,
  NMessageProvider,
  NDialogProvider,
  darkTheme
} from 'naive-ui'
import AppHeader from './components/common/AppHeader.vue'
import AppFooter from './components/common/AppFooter.vue'
import ScrollToTop from './components/common/ScrollToTop.vue'
import ServicePauseNotice from './components/common/ServicePauseNotice.vue'
import { useThemeStore } from './stores/theme'
import { zhCN, dateZhCN } from 'naive-ui'

const themeStore = useThemeStore()
const focus = useFocus()
const route = useRoute()
const auth = useAuthStore()
// A protected workspace owns requests, form data and Blob URLs for one session.
// A new owner or a different deep link must go through a full unmount first.
const viewKey = computed(() => ['Contact', 'Translate', 'ImageGenerate', 'Tasks', 'Publications', 'Guestbook', 'Admin'].includes(route.name)
  ? [route.name, auth.user?.id || '', route.query.taskId || ''].join(':')
  : undefined)
watchEffect(() => {
  const title = route.name && route.name !== 'Home' ? route.meta.title + ' · 闪闪小站' : '闪闪小站'
  const timer = focus.clock.phase === 'running' ? focus.label + ' · ' : ''
  document.title = timer + title
})
watchEffect(() => {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeStore.isDark ? '#101924' : '#faf9f5')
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
const naiveLocale = zhCN
const dateLocale = dateZhCN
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
</style>
