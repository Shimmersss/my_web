<template>
  <article class="entry" :class="{ compact }">
    <div v-if="!stored && !compact && allowSave" class="image" :class="{ portrait, ready }">
      <StockArt v-if="!ready" :seed="item.source + '/' + item.id" :title="item.title" :caption="name" />
      <img v-if="image" :key="image" :src="image" loading="lazy" alt="" decoding="async" @error="failed = true" @load="fitImage" />
    </div>
    <div class="copy">
      <div class="credit cine-caption">
        <span class="source" :class="{ warm: ['bangumi', 'archive'].includes(item.source) }">{{ name }}</span>
        <span v-if="item.kind">{{ item.kind }}</span>
        <time v-if="item.year">{{ item.year }}</time>
        <time v-if="stored">{{ date(item.createdAt) }}</time>
      </div>
      <h3><a v-if="link" :href="link" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">{{ item.title }}</a><template v-else>{{ item.title }}</template></h3>
      <div v-if="item.description" class="description">
        <p v-if="!compact || expanded" :class="{ limit: long && !expanded }">{{ item.description }}</p>
        <button v-if="long" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起' : '展开介绍' }}</button>
      </div>
      <p v-if="item.license" class="license">{{ item.license }}</p>
      <p v-if="!link" class="cine-caption">此条目未提供可打开的公开来源页。</p>
      <div v-if="item.videoId && cache && !stored && allowSave" class="video-actions">
        <button v-if="copy?.seriesId" class="cine-action primary" @click="cache.choose(item, 'local')">
          <CineIcon name="play" :size="16" />播放本地
        </button>
        <button class="cine-action" :class="{ primary: !copy?.seriesId }" @click="cache.choose(item)">
          <CineIcon v-if="!copy?.seriesId" name="play" :size="16" />在线播放
        </button>
        <button v-if="!copy?.seriesId" class="cine-action" @click="cache.choose(item, 'cache')"
          :disabled="!!copy && (cache.state.active === copy.id || !!cache.position(copy) || !!cache.state.cancelling)">
          <CineIcon name="down" :size="16" />{{ cacheLabel }}
        </button>
      </div>
      <div v-if="link || stored" class="actions">
        <a v-if="link" :href="link" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" class="visit">
          {{ stored ? domain : '前往' + name }}<CineIcon name="external" :size="15" />
        </a>
        <button v-if="stored && confirming" class="cine-bare" :disabled="busy" @click="confirming = false">取消</button>
        <button v-if="stored" class="cine-bare" :class="{ danger: confirming }" :disabled="busy"
          :aria-label="(confirming ? '确认移除' : '移除收藏') + item.title" @click="remove">
          <CineIcon name="trash" :size="16" />{{ confirming ? '确认移除' : '移除' }}
        </button>
        <button v-else-if="reference" class="cine-bare" :disabled="busy || saved"
          :aria-label="(saved ? '已收藏' : '收藏') + item.title" @click="$emit('save', item)">
          <CineIcon :name="saved ? 'saved' : 'bookmark'" :size="16" />{{ saved ? '已收藏' : busy ? '保存中' : '收藏' }}
        </button>
      </div>
      <button v-if="reference && !confirming" class="create" :aria-label="'用资料建剧集 ' + item.title"
        @click="$emit('build', reference)" :disabled="busy">
        <CineIcon name="library" :size="17" />用资料建剧集<CineIcon name="forward" :size="15" />
      </button>
    </div>
  </article>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { date, externalLink, localResource } from './catalogue'
import { catalogueSource, directories, sourceLabel } from './discovery'
import CineIcon from './CineIcon.vue'
import StockArt from './StockArt.vue'
const props = defineProps({
  item: {type: Object, required: true}, cache: Object, stored: Boolean, saved: Boolean, busy: Boolean, compact: Boolean,
  allowSave: {type: Boolean, default: true}
})
const emit = defineEmits(['save','remove','build'])
const copy = computed(() => props.cache?.find(props.item.id))
const cacheLabel = computed(() => {
  if (!copy.value) return '缓存到片库'
  if (props.cache.state.active === copy.value.id) return '缓存中'
  if (props.cache.position(copy.value)) return '已排队'
  return props.cache.state.active ? '加入队列' : '继续缓存'
})
const confirming = ref(false)
const expanded = ref(false)
const failed = ref(false)
const ready = ref(false)
const portrait = ref(false)
const link = computed(() => externalLink(props.item.url))
const reference = computed(() => props.allowSave ? catalogueSource(props.item) : null)
const image = computed(() => failed.value ? '' : localResource(props.item.thumbnail, '/api/media/discover/thumbnail/'))
const domain = computed(() => link.value ? new URL(link.value).hostname : '')
const name = computed(() => props.stored ? sourceLabel(props.item) :
  props.item.sourceName || directories.find(s => s.id === props.item.source)?.name || '来源页')
const long = computed(() => props.compact || (props.item.description || '').length > 55 || props.item.description?.includes('\n'))
watch(() => props.item, () => { expanded.value = false; confirming.value = false })
watch(() => props.item.thumbnail, () => { failed.value = false; ready.value = false; portrait.value = false })
watch(() => props.compact, () => { ready.value = false; portrait.value = false })
function fitImage({ target }) {
  portrait.value = target.naturalWidth < 1.4 * target.naturalHeight
  ready.value = true
}
function remove() {
  if (confirming.value) emit('remove', props.item)
  else confirming.value = true
}
</script>
<style scoped lang="scss">
.entry {
  position: relative; isolation: isolate; min-width: 0; height: 100%; display: flex; flex-direction: column;
  border: 1px solid var(--desk-border); border-radius: 17px; background: var(--desk-surface); overflow: hidden;
}
.copy { display: flex; flex-direction: column; flex: 1; gap: 12px; padding: clamp(16px, 1.8vw, 24px); min-width: 0; }
.image { position: relative; aspect-ratio: 2; width: 100%; background: var(--desk-soft); overflow: hidden; }
.image img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: transform .6s var(--desk-ease); }
.image.ready img { opacity: 1; }
.image.portrait {
  background: radial-gradient(ellipse at center, #344562, #10192b 74%);
}
.image.portrait img { object-fit: contain; }
.description, h3 { overflow-wrap: anywhere; }
.credit, .actions, .visit { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.credit > * { max-width: 100%; overflow-wrap: anywhere; }
.source { font-size: 13px; font-weight: 600; color: var(--station-teal); padding: 3px 7px; border-radius: 6px; background: var(--station-teal-soft); }
.source.warm { color: var(--desk-accent); background-color: var(--desk-tint); }
h3 { font-size: clamp(17px, 1.6vw, 21px); line-height: 1.55; }
.description p, .license { color: var(--desk-muted); font-size: 14px; line-height: 1.68; white-space: pre-line; }
.description p.limit { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.description button { color: var(--desk-accent); font-size: 13px; margin-top: 3px; min-height: 32px; }
.license { font-size: 12px; }
.video-actions { display: flex; margin-top: auto; gap: 7px; flex-wrap: wrap; }
.video-actions .cine-action { padding-inline: 9px; flex: 1 1 auto; gap: 5px; }
.video-actions + .actions { margin-top: 0; }
.actions { margin-top: auto; border-top: 1px solid var(--desk-border); padding-top: 9px; row-gap: 2px; }
.create {
  display: flex; align-items: center; gap: 8px; border-radius: 10px; min-height: 42px;
  font-size: 14px; background: var(--desk-soft); color: var(--desk-text); padding: 8px 13px;
}
.create > :last-child { margin-left: auto; }
.create:hover:enabled { background: var(--desk-tint); color: var(--desk-accent); }
.visit { min-height: 40px; color: var(--desk-accent); font-size: 14px; gap: 6px; margin-right: auto; max-width: 100%; overflow-wrap: anywhere; }
.compact {
  border-radius: 12px;
  .copy { padding: 12px 16px; gap: 3px 12px; }
  h3 { font-size: 17px; }
  .actions { padding-top: 0; border: none; margin-top: 0; }
  .license { margin-bottom: 3px; }
  @media (min-width: 770px) {
    .copy { display: grid; grid-template-columns: minmax(0,1fr) auto auto; align-items: center; }
    .copy > :is(.credit,h3,.description,.license,p) { grid-column: 1; }
    .video-actions { grid-column: 1 / -1; margin-top: 7px; justify-self: start; }
    .actions { grid-column: 2; grid-row: 1 / 3; }
    .create { grid-column: 3; grid-row: 1 / 3; }
  }
}
@media (hover:hover) {
  .entry:hover .image:not(.portrait) img { transform: scale(1.045); }
  h3 a:hover, .visit:hover { color: var(--desk-accent); text-decoration: underline; text-underline-offset: 4px; }
}
</style>
