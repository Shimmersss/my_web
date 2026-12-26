<template>
  <n-badge v-if="compact" :value="badgeValue" :show="auth.unreadNotifications > 0" :offset="[-2, 3]">
    <n-button text circle class="notification-trigger" aria-label="查看站内通知" @click="open = true">
      <n-icon size="21"><NotificationsOutline /></n-icon>
    </n-button>
  </n-badge>
  <component :is="compact ? NModal : NPopover" v-model:show="open"
    v-bind="compact ? {} : { trigger: 'click', placement: 'bottom-end', showArrow: false }">
    <template v-if="!compact" #trigger>
      <n-badge :value="badgeValue" :max="99" :show="auth.unreadNotifications > 0" :offset="[-2, 3]">
        <n-button text circle class="notification-trigger" aria-label="查看站内通知">
          <n-icon size="21"><NotificationsOutline /></n-icon>
        </n-button>
      </n-badge>
    </template>
    <section class="notification-panel" :class="{ compact }" aria-label="站内通知">
      <header>
        <div><strong>站内通知</strong><small v-if="auth.unreadNotifications">{{ auth.unreadNotifications }} 条未读</small></div>
        <n-button v-if="auth.unreadNotifications" text type="primary" :loading="markingAll" :disabled="loading || loadingMore || visiting" @click="markAll">全部已读</n-button>
        <n-button v-if="compact" text circle aria-label="关闭通知" @click="open = false"><n-icon size="23"><CloseOutline /></n-icon></n-button>
      </header>
      <p v-if="error" role="alert" class="notice-error">{{ error }} <n-button text type="primary" @click="load(1)">重试</n-button></p>
      <n-spin :show="loading">
        <div v-if="items.length" class="notification-list">
          <button v-for="item in items" :key="item.id" type="button" :disabled="markingAll || visiting || loading" class="notification-item" :class="{ unread: !item.readAt }" @click="openNotification(item)">
            <span class="notification-kind">{{ item.type === 'REPLY' ? '回复' : '点赞' }}</span>
            <span class="notification-copy"><strong>{{ item.actorUsername }}</strong>{{ item.type === 'REPLY' ? ' 回复了你的留言' : ' 点赞了你的留言' }}<small>{{ relativeTime(item.createdAt) }}</small></span>
          </button>
        </div>
        <p v-else-if="!error && !loading" class="notification-empty">暂无通知</p>
      </n-spin>
      <n-button v-if="page < totalPages" :disabled="markingAll || visiting" block text type="primary" :loading="loadingMore" @click="loadMore">加载更多</n-button>
    </section>
  </component>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NBadge, NButton, NIcon, NModal, NPopover, NSpin, useMessage } from 'naive-ui'
import { CloseOutline, NotificationsOutline } from '@vicons/ionicons5'
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '@/api'
import { useAuthStore } from '@/stores/auth'

import { requestChannel } from '@/utils/requestChannel'

defineProps({ compact: Boolean })
const emit = defineEmits(['visit'])
const toast = useMessage()
const lifetime = new AbortController()
const { signal } = lifetime
const reads = requestChannel(signal)
onBeforeUnmount(() => lifetime.abort())
const visiting = ref(false)
const error = ref('')
const auth = useAuthStore()
const router = useRouter()
const open = ref(false)
const loading = ref(false)
const loadingMore = ref(false)
const markingAll = ref(false)
const items = ref([])
const page = ref(1)
const totalPages = ref(1)
const badgeValue = computed(() => auth.unreadNotifications > 99 ? '99+' : auth.unreadNotifications)

watch(open, value => {
  if (!value) {
    reads.cancel()
    loading.value = loadingMore.value = false
    return
  }
  if (auth.isLoggedIn) {
    load(1)
    auth.refreshUnreadNotifications().catch(() => {})
  }
})

async function load(nextPage) {
  const read = reads.begin()
  loading.value = nextPage === 1
  loadingMore.value = nextPage > 1
  error.value = ''
  try {
    const data = (await getNotifications(nextPage, read)).data
    if (read.aborted) return
    items.value = nextPage === 1 ? data.items : [...items.value, ...data.items]
    page.value = data.page
    totalPages.value = data.totalPages
  } catch {
    if (!read.aborted) error.value = '通知暂时无法加载。'
  } finally {
    if (!read.aborted) loading.value = loadingMore.value = false
  }
}

function loadMore() { return load(page.value + 1) }

async function markAll() {
  if (markingAll.value || visiting.value) return
  markingAll.value = true
  try {
    await markAllNotificationsRead(signal)
    if (signal.aborted) return
    items.value = items.value.map(item => ({ ...item, readAt: new Date().toISOString() }))
    auth.refreshUnreadNotifications().catch(() => {})
  } catch {
    if (!signal.aborted) toast.warning('暂时无法标记为已读，请重试。')
  } finally { markingAll.value = false }
}

async function openNotification(item) {
  if (visiting.value || markingAll.value) return
  visiting.value = true
  try {
    if (!item.readAt) {
      await markNotificationRead(item.id, signal)
      if (signal.aborted) return
      item.readAt = new Date().toISOString()
      auth.refreshUnreadNotifications().catch(() => {})
    }
  } catch {
    if (!signal.aborted) toast.warning('暂时无法标记为已读，仍可查看留言。')
  } finally { visiting.value = false }
  if (signal.aborted) return
  open.value = false
  emit('visit')
  await router.push({ path: '/guestbook', query: { entry: item.entryId } })
}

function relativeTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return ''

  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`
  return `${Math.floor(seconds / 86400)} 天前`
}
</script>

<style scoped>
.notification-panel {
  width: min(340px, calc(100vw - 54px));
  max-height: min(520px, calc(100dvh - 145px));
  display: grid; gap: 8px; overflow: auto; color: var(--desk-text);
}
.notification-panel.compact {
  width: min(360px, calc(100vw - 28px));
  max-height: calc(100dvh - 52px);
  padding: 14px;
  border-radius: 18px;
  background: var(--desk-surface);
}
.compact header div { margin-right: auto; }
.compact header .n-button { min-width: 32px; min-height: 38px; }
.notification-trigger { width: 38px; height: 40px; }
.notification-panel header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0 12px; border-bottom: 1px solid var(--desk-border); }
.notification-panel header div { display: grid; gap: 2px; }
.notification-panel header strong { font-size: 16px; }
.notification-panel small { color: var(--desk-muted); font-size: 12px; }
.notification-list { max-height: min(370px, calc(100dvh - 255px)); min-height: 80px; overflow: auto; display: grid; gap: 4px; }
.compact .notification-list { max-height: calc(100dvh - 228px); }
.notification-item { border: 0; border-radius: 10px; background: transparent; color: var(--desk-text); text-align: left; display: grid; grid-template-columns: 32px minmax(0,1fr); gap: 4px; padding: 12px; cursor: pointer; }
.notification-item.unread { background: var(--desk-tint); }
.notification-item:hover, .notification-item:focus-visible { box-shadow: inset 0 0 0 1px var(--desk-accent); }
.notification-kind { color: var(--desk-accent); font-size: 13px; font-weight: 700; }
.notification-copy { display: grid; gap: 2px; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.notification-empty, .notice-error { color: var(--desk-muted); text-align: center; padding: 26px 0; margin: 0; }
</style>
