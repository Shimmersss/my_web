<template>
  <MediaRoom v-if="!checking && !failed && allowed" :key="roomKey" @recheck="checkSession" />
  <div v-else class="station-width cine-room">
    <h1 class="station-title">放映馆</h1>
    <p v-if="checking" role="status">正在核对登录状态…</p>
    <p v-else-if="failed" role="alert" class="cine-error">
      <span>暂时无法确认登录状态。</span><button @click="checkSession">重试</button>
    </p>
    <p v-else-if="auth.isMatchmakingTrial">放映馆仅向普通登录账号开放。</p>
    <button v-else class="cine-action" @click="auth.requestLogin('/media')">登录后打开片库</button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import MediaRoom from './MediaRoom.vue'
import './cinema.scss'

const auth = useAuthStore()
const allowed = computed(() => auth.isLoggedIn && !auth.isMatchmakingTrial)
const checking = ref(false)
const failed = ref(false)
const roomKey = computed(() => [auth.user?.id, auth.isRoot].join('/'))
let latest = 0

// Cookies are shared across tabs. A sign-out, sign-in or session rotation
// elsewhere must discard selected files, subtitles and playback immediately,
// even if the identity check fails or the same account signs back in.
async function checkSession() {
  const attempt = ++latest
  checking.value = true
  failed.value = false
  try { await auth.refresh({ force: true }) }
  catch { if (attempt === latest) failed.value = true }
  finally { if (attempt === latest) checking.value = false }
}
function storageChanged(event) {
  if (event.key === 'csrfToken' || event.key === null) checkSession()
}
function shown(event) {
  if (event.persisted) checkSession()
}
onMounted(() => {
  window.addEventListener('storage', storageChanged)
  window.addEventListener('pageshow', shown)
})
onBeforeUnmount(() => {
  latest++
  window.removeEventListener('storage', storageChanged)
  window.removeEventListener('pageshow', shown)
})
</script>

<style scoped>
.station-title { margin-bottom: 24px; }
</style>
