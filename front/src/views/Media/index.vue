<template>
  <MediaRoom v-if="!auth.sessionPending && allowed" :key="roomKey" @recheck="auth.recheckSession" />
  <div v-else class="station-width cine-room">
    <h1 class="station-title">放映馆</h1>
    <p v-if="auth.sessionPending && auth.loading" role="status">正在核对登录状态…</p>
    <p v-else-if="auth.sessionPending" role="alert" class="cine-error">
      <span>暂时无法确认登录状态。</span><button @click="auth.recheckSession">重试</button>
    </p>
    <p v-else-if="auth.isMatchmakingTrial">放映馆仅向普通登录账号开放。</p>
    <button v-else class="cine-action" @click="auth.requestLogin('/media')">登录后打开片库</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import MediaRoom from './MediaRoom.vue'
import './cinema.scss'

const auth = useAuthStore()
const allowed = computed(() => auth.isLoggedIn && !auth.isMatchmakingTrial)
// The shared session check unmounts this room immediately, including its
// local files and playback, even if the same account signs back in.
const roomKey = computed(() => [auth.user?.id, auth.isRoot].join('/'))
</script>

<style scoped>
.station-title { margin-bottom: 24px; }
</style>
