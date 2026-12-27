<template>
  <aside class="reference" aria-label="资料来源">
    <div class="head">
      <span><CineIcon name="link" :size="16" />资料来源 · {{ source.name }}</span>
      <a v-if="link" :href="link" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
        {{ domain }}<CineIcon name="external" :size="14" />
      </a>
    </div>
    <p class="original">{{ source.title }}</p>
    <p v-if="source.license" class="terms">{{ source.license }}</p>
    <p v-if="creating" class="note">新建后仅自己可见。请按来源页许可另选有权使用的本地媒体和封面。</p>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { externalLink } from './catalogue'
import CineIcon from './CineIcon.vue'
const props = defineProps({ source: { type: Object, required: true }, creating: Boolean })
const link = computed(() => externalLink(props.source.url))
const domain = computed(() => link.value ? new URL(link.value).hostname : '')
</script>

<style scoped>
.reference { padding: 12px 16px; border-radius: 13px; background: var(--desk-soft); overflow-wrap: anywhere; }
.head, .head > * { display: flex; align-items: center; gap: 6px; }
.head { justify-content: space-between; flex-wrap: wrap; color: var(--desk-muted); font-size: 13px; }
.head a { color: var(--desk-accent); min-height: 32px; }
.head a:hover { text-decoration: underline; text-underline-offset: 4px; }
.original { margin-top: 3px; font-size: 15px; font-weight: 550; }
.terms { font-size: 13px; color: var(--station-teal); margin-top: 5px; }
.note { color: var(--desk-muted); font-size: 13px; margin-top: 7px; }
</style>
