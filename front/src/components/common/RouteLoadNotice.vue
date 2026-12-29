<template>
  <section v-if="initialFailure" class="load-failure" role="alert">
    <h1 class="station-title">这一页没能打开</h1>
    <p>网络可能中断，或小站刚刚更新。请联网后再试。</p>
    <button type="button" class="station-action primary" :disabled="retrying" @click="reload">
      {{ retrying ? '正在重新加载…' : '重新加载' }}
    </button>
  </section>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'

const router = useRouter()
const message = useMessage()
const initialFailure = ref(false)
const retrying = ref(false)
const failed = new Set()
const assetRoot = location.origin + '/assets/'
let retry

// WebKit can reuse a failed modulepreload across page reloads. Only a user
// retry on an empty first page may revalidate the failed Vite assets.
function rememberAsset({ target }) {
  if (!(target instanceof HTMLLinkElement) || !['modulepreload', 'stylesheet'].includes(target.rel)) return
  const href = target.href
  if (href.startsWith(assetRoot) && /^[\w.-]+\.(js|css)$/.test(href.slice(assetRoot.length))) failed.add(href)
}
window.addEventListener('error', rememberAsset, true)
function endStartup() {
  window.removeEventListener('error', rememberAsset, true)
  initialFailure.value = false
  failed.clear()
  retry?.abort()
}
async function reload() {
  if (retrying.value || !initialFailure.value) return
  retrying.value = true
  retry = new AbortController()
  const timeout = setTimeout(() => retry.abort(), 4000)
  await Promise.allSettled([...failed].map(async href => {
    const res = await fetch(href, { cache: 'reload', mode: 'same-origin', redirect: 'error', signal: retry.signal })
    if (res.ok) await res.arrayBuffer()
  }))
  clearTimeout(timeout)
  // The app may now have a different entry bundle, or the user may
  // already have reached a working page through the header.
  if (initialFailure.value && !router.currentRoute.value.name) window.location.reload()
}

// A tab left open during a release can reference a removed lazy chunk.
// Never refresh (or discard local edits) automatically on navigation failure.
const stopErrors = router.onError((error, to, from) => {
  const asset = /dynamically imported module|importing a module script failed|preload CSS|module script.*MIME|^Load failed$/i.test(error?.message)
  if (!asset) console.error(error)
  if (!from.name) initialFailure.value = true
  else message.error(asset
    ? '页面资源暂时无法载入。请先保存当前内容，再联网刷新页面。'
    : '暂时无法打开目标页面，请稍后重试。', { duration: 8000, closable: true })
})
const stopAfter = router.afterEach((to, from, failure) => {
  if (!failure) endStartup()
})
onBeforeUnmount(() => { endStartup(); stopErrors(); stopAfter() })
</script>

<style scoped>
.load-failure { display: grid; justify-items: start; gap: 18px; max-width: 40rem; margin: 12vh auto; padding: 24px; }
.load-failure p { color: var(--desk-muted); line-height: 1.7; }
</style>
