<template>
  <MoonNav v-if="navigation" />
  <div v-if="auth.sessionPending" class="pending">
    <h1>月下</h1>
    <p v-if="auth.loading" role="status">正在重新核对登录状态…</p>
    <p v-else role="alert">暂时无法确认当前账号。<button @click="auth.recheckSession">重试</button></p>
  </div>
  <slot v-else />
</template>
<script setup>
import { useAuthStore } from '@/stores/auth'
import MoonNav from './MoonNav.vue'

defineProps({ navigation: { type: Boolean, default: true } })

// A second tab can rotate the shared cookie while a paid confirmation or
// a private result is still visible. Tear down that view before re-reading /me.
const auth = useAuthStore()
</script>
<style scoped>
.pending { min-height:60svh; display:grid; place-content:center; gap:18px; background:#05111e; color:#fff2d9; text-align:center }
h1 { font:500 30px var(--station-serif) }
button { cursor:pointer; color:#efcf92; border:none; background:none; text-decoration:underline; min-height:44px; }
</style>
