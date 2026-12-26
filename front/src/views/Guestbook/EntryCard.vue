<template>
  <article :id="'entry-' + entry.id" class="entry-card" :class="{ reply, highlighted }">
    <header>
      <span class="avatar" aria-hidden="true">{{ initial }}</span>
      <div class="identity">
        <strong>{{ entry.username }}</strong>
        <time>{{ formattedDate }}</time>
      </div>
      <n-button v-if="entry.canDelete" class="remove" text size="small" :disabled="busy" @click="$emit('delete', entry)">删除</n-button>
    </header>
    <p class="entry-content">{{ entry.content }}</p>
    <footer>
      <button class="heart" type="button" :class="{ liked: entry.likedByMe }" :disabled="self || busy"
        :aria-pressed="Boolean(entry.likedByMe)" :aria-label="likeLabel" :title="likeLabel" @click="$emit('like', entry)">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
          <path d="M12 21C10 19 2 14 2 8.6 2 3 9 1 12 6c3-5 10-3 10 2.6C22 14 14 19 12 21Z"/>
        </svg>
        {{ entry.likeCount || 0 }}
      </button>
      <button v-if="!reply" class="comments" type="button" :aria-expanded="expanded" @click="$emit('toggle')">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
          <path d="M12 3C6 3 2 6 2 11q0 3 3 6l-1 4 6-2h2c6 0 10-3 10-8s-4-8-10-8Z" />
          <path d="M7 11h.2m4.7 0h.2m4.7 0h.2" stroke-width="2.7" stroke-linecap="round" />
        </svg>
        {{ expanded ? '收起回复' : entry.replyCount ? entry.replyCount + ' 条回复' : '回复' }}
      </button>
    </footer>
    <slot />
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  entry: { type: Object, required: true },
  reply: Boolean, expanded: Boolean, busy: Boolean, highlighted: Boolean,
})
defineEmits(['toggle', 'like', 'delete'])
const auth = useAuthStore()
const initial = computed(() => Array.from(props.entry.username || '客')[0].toUpperCase())
const self = computed(() => props.entry.authorId === auth.user?.id)
const likeLabel = computed(() => {
  const action = self.value ? '收到的赞' : props.entry.likedByMe ? '取消点赞' : '点赞'
  return action + '，' + (props.entry.likeCount || 0)
})
const formattedDate = computed(() => {
  const date = new Date(props.entry.createdAt)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
})
</script>

<style scoped>
.entry-card {
  padding: clamp(16px, 2.2vw, 26px) clamp(16px, 2.2vw, 26px) 12px;
  border: 1px solid var(--desk-border);
  background: var(--desk-surface);
  border-radius: var(--desk-radius);
  transition: box-shadow .4s, border-color .4s;
  scroll-margin: 90px;
  min-width: 0;
}
.reply { padding: 12px 14px 4px; background: var(--desk-bg); border-radius: 12px; border-color: transparent; }
.highlighted { border-color: var(--desk-accent); box-shadow: 0 0 0 4px var(--desk-tint); }
header, footer, footer button { display: flex; align-items: center; }
header { gap: 10px; }
.avatar {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: 50%;
  background: var(--station-teal-soft);
  color: var(--station-teal);
  font: 600 19px var(--station-serif);
}
.reply .avatar { background: var(--desk-tint); color: var(--desk-accent); width: 32px; height: 32px; }
.identity { display: grid; min-width: 0; gap: 2px; }
.identity strong { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; font-size: 15px; }
time { font-size: 12px; color: var(--desk-muted); }
.remove { margin-left: auto; padding: 0 4px; min-height: 38px; color: var(--desk-muted); }
.remove:hover { color: var(--desk-accent); }
.entry-content { margin: 14px 0 6px; font-size: 16px; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.8; }
.reply .entry-content { font-size: 15px; margin: 10px 0 2px; }
footer { gap: 12px; margin-left: -6px; }
footer button { position: relative; border: 0; gap: 7px; min-height: 40px; min-width: 44px; padding: 4px 7px; color: var(--desk-muted); font-size: 14px; background: transparent; }
footer button:enabled { cursor: pointer; }
footer button:enabled:hover, footer button.liked { color: var(--desk-accent); }
footer svg { flex: none; width: 18px; height: 18px; }
.liked svg { fill: currentColor; }
@media (prefers-reduced-motion: no-preference) {
  .liked svg { animation: appreciate .42s var(--desk-ease); }
  .liked::after {
    content: ''; position: absolute; left: 6px; width: 20px; height: 20px;
    border-radius: 50%; border: 2px solid; opacity: 0; animation: ripple .38s ease-out;
  }
  @keyframes appreciate { 35% { transform: translateY(-2px) scale(1.4) rotate(-12deg); } }
  @keyframes ripple { from { transform: scale(.8); opacity: .8; } to { transform: scale(1.7); opacity: 0; } }
}
@media (max-width: 360px) {
  .reply { padding-inline: 9px; }
  time { font-size: 11px; }
  header { gap: 7px; }
}
</style>
