<template>
  <section v-if="cache.pending.length" class="cache-queue" aria-label="本机视频缓存">
    <header>
      <CineIcon name="down" /><h2>本机缓存</h2>
      <span>暂停后保留 24 小时</span>
      <button v-if="cache.pending.length > 1" class="cine-bare" aria-controls="video-transfers"
        :aria-expanded="!collapsed" @click="collapsed = !collapsed">{{ collapsed ? '展开' : '收起' }}</button>
    </header>
    <div v-if="cache.pending.length > 1" class="summary">
      <span class="cine-caption" role="status">{{ summary }}</span>
      <button v-if="cache.state.waiting.length" class="cine-bare" @click="cache.pauseAll">全部暂停</button>
      <button v-else-if="!cache.state.active" class="cine-bare" :disabled="!!cache.state.cancelling"
        @click="cache.resumeAll">继续全部</button>
    </div>
    <div id="video-transfers" v-show="!collapsed || cache.pending.length === 1">
      <div v-for="row in cache.pending" :key="row.id" class="job" role="group" :aria-label="row.title">
        <div class="job-meta">
          <strong>{{ row.title }}</strong>
          <p class="cine-caption" role="status">
            {{ status(row) }} · <span>{{ size(row.offset) }} / {{ size(row.bytes) }}</span> · {{ Math.floor(row.offset * 100 / row.bytes) }}%
            <span v-if="row.id === cache.state.active && cache.state.speed && !cache.state.pausing"> · {{ size(cache.state.speed) }}/s</span>
          </p>
          <progress :aria-label="'缓存进度 ' + row.title" :max="row.bytes" :value="row.offset" />
          <p v-if="cache.state.errors[row.id]" class="danger" role="alert">{{ cache.state.errors[row.id] }}</p>
        </div>
        <div class="cine-actions">
          <template v-if="removing === row.id">
            <button class="cine-action" @click="removing = ''">保留</button>
            <button class="cine-bare danger" :disabled="!!cache.state.cancelling" @click="cancel(row)">确认取消缓存</button>
          </template>
          <template v-else>
            <button v-if="row.id === cache.state.active" class="cine-action" @click="cache.pause(row)" :disabled="cache.state.pausing">
              <CineIcon name="pause" :size="15" />{{ cache.state.pausing ? '正在暂停' : '暂停缓存' }}
            </button>
            <button v-else-if="cache.position(row)" class="cine-action" @click="cache.pause(row)">
              <CineIcon name="pause" :size="15" />暂停排队
            </button>
            <button v-else class="cine-action" :disabled="!!cache.state.cancelling" @click="cache.resume(row)">
              <CineIcon name="play" :size="15" />{{ cache.state.active ? '加入队列' : '继续缓存' }}
            </button>
            <button class="cine-bare" :disabled="!!cache.state.cancelling" @click="removing = row.id">取消缓存</button>
          </template>
        </div>
      </div>
    </div>
  </section>
  <DialogFrame v-if="dialog" class="cache-modal" labelledby="cache-title" :busy="dialog.saving" @close="cache.dismiss">
    <section class="cache-content">
      <header>
        <h2 class="cine-h2" id="cache-title">{{ dialog.action === 'cache' ? '缓存到私人片库' : '在线播放' }}</h2>
        <button class="cine-icon-button" aria-label="关闭片源详情" :disabled="dialog.saving" @click="cache.dismiss"><CineIcon name="close" :size="22" /></button>
      </header>
      <p class="video-title">{{ video?.title || dialog.item.title }}</p>
      <div v-if="dialog.action === 'cache' && dialog.item.source !== 'commons'" class="quality" role="group" aria-label="视频版本">
        <button v-for="(label, i) in ['标准优先', '省流优先']" :key="label" class="cine-pill"
          :aria-pressed="dialog.compact === !!i" :disabled="dialog.saving" @click="change(!!i)">{{ label }}</button>
      </div>
      <p v-if="dialog.loading" class="checking" role="status"><span></span>正在核对来源、视频格式和大小…</p>
      <template v-if="video">
        <div class="facts">
          <div><span>本次缓存</span><strong>{{ size(video.bytes) }}</strong></div>
          <div><span>{{ video.mime.split('/')[1].toUpperCase() }} · {{ video.quality }}</span><strong>{{ video.name }}</strong></div>
        </div>
        <p class="cine-caption">{{ [video.credit, video.license].filter(Boolean).join(' · ') }}</p>
        <p v-if="limit" class="danger">{{ limit }}</p>
        <p v-else class="cine-caption">片库还可用 {{ size(free) }}。{{ cache.state.active ? '确认后按顺序缓存。' : '' }}仅保存在这台电脑的当前账号中，离开放映馆会暂停缓存。</p>
      </template>
      <p v-if="dialog.error" role="alert" class="danger">{{ dialog.error }}</p>
      <div class="cine-actions">
        <a v-if="source" class="cine-bare" :href="source" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
          查看来源<CineIcon name="external" :size="15" />
        </a>
        <button v-if="dialog.loading" class="cine-action" @click="cache.dismiss">取消</button>
        <button v-else-if="dialog.error" class="cine-action" @click="change(dialog.compact)">重试</button>
        <button v-else-if="video" :disabled="!!limit || dialog.saving" class="cine-action primary" @click="cache.confirm">
          <CineIcon name="down" />{{ dialog.saving ? '准备中' : cache.state.active ? '加入队列' : '开始缓存' }}
        </button>
      </div>
    </section>
  </DialogFrame>
</template>

<script setup>
import { computed, ref } from 'vue'
import { externalLink, size } from './catalogue'
import CineIcon from './CineIcon.vue'
import DialogFrame from './DialogFrame.vue'

const props = defineProps({ cache: { type: Object, required: true }, quota: Object })
const collapsed = ref(false)
const summary = computed(() => {
  const { pending, state } = props.cache
  const left = pending.reduce((total, item) => total + item.bytes - item.offset, 0)
  const failed = pending.filter(item => state.errors[item.id]).length
  const active = pending.find(item => item.id === state.active)
  return [collapsed.value && active && '正在缓存 ' + Math.floor(active.offset * 100 / active.bytes) + '%',
    state.waiting.length ? state.waiting.length + ' 项排队' : '共 ' + pending.length + ' 项',
    failed && failed + ' 项需重试', '剩余 ' + size(left)].filter(Boolean).join(' · ')
})
const dialog = computed(() => props.cache.state.dialog)
const video = computed(() => dialog.value?.preview?.video)
const source = computed(() => externalLink(dialog.value?.item.url))
const free = computed(() => props.quota ? Math.max(0, props.quota.maxBytes - props.quota.usedBytes - props.quota.reservedBytes) : 0)
const limit = computed(() => {
  if (!props.quota) return '请刷新片库后再缓存。'
  if (video.value.bytes > props.quota.maxFileBytes) return '超出单集上限 ' + size(props.quota.maxFileBytes) + '，仍可尝试在线播放。'
  if (video.value.bytes > free.value) return '空间不足，当前可用 ' + size(free.value) + '。'
  return ''
})
const removing = ref('')
function change(compact) { props.cache.choose(dialog.value.item, dialog.value.action, compact) }
function cancel(row) {
  removing.value = ''
  props.cache.cancel(row)
}
function status(row) {
  const state = props.cache.state
  if (row.id === state.cancelling) return '正在取消'
  if (props.cache.position(row)) return '排队第 ' + props.cache.position(row) + ' 位'
  if (row.id !== state.active) return '已暂停'
  if (state.pausing) return '正在保存当前分段'
  return state.retrying ? '正在重新连接' : '正在缓存'
}
</script>

<style scoped>
.cache-queue { border-radius: 16px; border: 1px solid var(--desk-border); margin-bottom: 20px; background: var(--desk-surface); padding: 16px clamp(15px,2vw,26px); }
header, .job { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.summary { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px; margin-top: 10px; }
.summary span { margin-right: auto; }
header h2 { font-size: 17px; margin-right: auto; }
header span { font-size: 13px; color: var(--desk-muted); }
.job { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--desk-border); gap: 14px 24px; }
.job-meta { flex: 1 1 290px; display: grid; gap: 5px; min-width: 0; }
.job-meta p span { white-space: nowrap; }
.job-meta strong { font-size: 15px; }
.job-meta progress { width: 100%; height: 6px; border: none; border-radius: 8px; background: var(--desk-soft); }
progress::-webkit-progress-bar { background: var(--desk-soft); border-radius: 8px; }
progress::-webkit-progress-value { border-radius: 8px; background: var(--station-teal); transition: width .22s; }
.cache-modal.cine-dialog { width: min(480px, calc(100vw - 24px)); }
.cache-content { padding: clamp(18px, 3vw, 28px); display: grid; gap: 15px; }
.cache-content header { justify-content: space-between; flex-wrap: nowrap; }
.cache-content h2 { font-size: 23px; }
.video-title { font-weight: 600; line-height: 1.55; }
.facts, .quality { display: flex; gap: 12px; flex-wrap: wrap; }
.facts > div { display: grid; gap: 5px; flex: 1 1 124px; padding: 15px; background: var(--desk-soft); border-radius: 12px; }
.facts span, .checking { color: var(--desk-muted); font-size: 14px; }
.facts strong { font-size: 16px; }
.cache-content .cine-actions { justify-content: space-between; }
.danger { font-size: 14px; }
.checking { display: flex; gap: 10px; align-items: center; min-height: 54px; }
.checking span { width: 18px; height: 18px; flex: none; border: 2px solid var(--desk-border); border-right-color: var(--station-teal); border-radius: 50%; }
@media (max-width: 359px) {
  .cache-queue header { column-gap: 5px; }
  .cache-queue header span { font-size: 12px; }
  .summary { column-gap: 8px; }
}
@media (prefers-reduced-motion: no-preference) {
  .checking span { animation: inspect 1s linear infinite; }
  @keyframes inspect { to { transform: rotate(1turn); } }
}
</style>
