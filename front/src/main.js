import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import { useThemeStore } from './stores/theme'
import { preloadSky } from './utils/stationArtwork'
import { isShimmerAndroid } from '@/utils/androidBridge'

import './assets/styles/main.scss'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
preloadSky(location.pathname, useThemeStore().isDark)
app.use(router)

useAuthStore().refresh().catch(() => {})

app.mount('#app')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (isShimmerAndroid()) {
      navigator.serviceWorker.getRegistrations()
        .then(registrations => Promise.all(registrations.map(registration => registration.unregister())))
        .catch(error => console.warn('Service Worker cleanup failed:', error))
    } else {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(error => {
        console.warn('Service Worker registration failed:', error)
      })
    }
  })
}
