<template>
  <section v-if="rows.length" class="transfers" aria-label="上传列表">
    <button class="summary" :aria-expanded="expanded" @click="expanded = !expanded">
      <CineIcon name="upload" :size="22" />
      <strong>上传列表 · {{ rows.length }}</strong>
      <span class="hint">{{ summary }}</span>
      <CineIcon :name="expanded ? 'collapse' : 'more'" />
    </button>
    <div v-show="expanded" class="content">
      <p class="cine-caption">同一部剧按列表顺序上传。暂存保留 24 小时，续传前会逐块核对全部已传内容。</p>
      <p v-if="native" class="cine-caption">安卓应用单个文件上限 256 MiB。请先完成当前文件，再选择其他原件。</p>
      <div v-if="rows.length > 1" class="batch">
        <span class="cine-caption">剩余 {{ size(remaining) }}</span>
        <button v-if="pausable.length" class="cine-bare" @click="pausable.forEach(pause)">全部暂停</button>
        <button v-if="resumable.length" class="cine-bare" @click="resumeBatch">继续上传 {{ resumable.length }} 项</button>
      </div>
      <ol>
        <li v-for="job in rows" :key="job.key">
          <div class="metadata">
            <strong>{{ job.filename }}</strong>
            <p class="cine-caption">
              {{ findTitle(job) }} · {{ status(job) }}
              <template v-if="job.status === 'checking'">
                <template v-if="job.checkBytes"> · {{ size(job.checked) }} / {{ size(job.checkBytes) }}</template>
              </template>
              <template v-else> · {{ size(job.offset) }} / {{ size(job.bytes) }}</template>
            </p>
            <progress v-if="job.status === 'checking'" :max="job.checkBytes || 1" :value="job.checkBytes ? job.checked : undefined"
              :aria-label="job.filename + ' 核对进度'"></progress>
            <progress v-else :max="job.bytes" :value="job.offset" :aria-label="job.filename + ' 上传进度'"></progress>
            <p v-if="job.error" role="alert" class="failure">{{ job.error }}</p>
          </div>
          <div class="cine-actions">
            <template v-if="cancelKey === job.key && canRemove(job)">
              <span>丢弃暂存？</span>
              <button class="cine-bare" @click="cancelKey = null">保留</button>
              <button class="cine-action danger" @click="discard(job)">确认移除</button>
            </template>
            <template v-else-if="['paused','failed'].includes(job.status)">
              <button v-if="job.file" class="cine-action" @click="resume(job)">{{ job.status === 'failed' ? '重试' : '继续上传' }}</button>
              <span v-else-if="native && job.bytes > nativeFileLimit" class="cine-caption">请在浏览器中续传</span>
              <button v-else class="cine-action" :disabled="nativeLocked" @click="pick(job)">选择原文件续传</button>
              <button class="cine-bare danger" @click="cancelKey = job.key">移除</button>
            </template>
            <button v-else-if="!['finishing','cancelling','reconciling'].includes(job.status)" class="cine-action" :disabled="job.pause" @click="pause(job)">{{ job.pause ? '即将暂停' : job.status === 'checking' ? '暂停核对' : '暂停' }}</button>
          </div>
        </li>
      </ol>
      <input type="file" ref="input" hidden :accept="mediaTypes" aria-label="选择续传原文件" @change="picked" />
    </div>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { mediaTypes, nativeFileLimit, size } from './catalogue'
import CineIcon from './CineIcon.vue'
const props = defineProps({ transfers: { type: Object, required: true }, series: Array })
const native = isShimmerAndroid()
const { rows, expanded, pause, cancel, resume, busy, blocked, nativeLocked } = props.transfers
const labels = { queued: '排队中', paused: '暂停', failed: '上传失败', cancelling: '正在移除', sending: '正在上传', finishing: '正在校验', reconciling: '正在核对入库状态', starting: '正在对齐分块', checking: '核对原文件', probing: '读取时长' }
const input = ref()
const cancelKey = ref(null)
let candidate
const count = computed(() => rows.filter(job => job.status === 'failed').length)
const remaining = computed(() => rows.reduce((bytes, job) => bytes + Math.max(0, job.bytes - job.offset), 0))
const pausable = computed(() => rows.filter(job => !job.pause && ['queued', 'probing', 'starting', 'sending', 'checking'].includes(job.status)))
const resumable = computed(() => rows.filter(job => job.file && job.status === 'paused'))
function resumeBatch() { for (const job of resumable.value) resume(job) }
const summary = computed(() => count.value ? count.value + ' 项需处理' : busy.value ? '正在上传' : '待续传')
const canRemove = job => ['paused','failed'].includes(job.status)
const findTitle = job => props.series.find(s => s.id === job.seriesId)?.title || '剧集'
function status(job) { return blocked.value.has(job.key) ? '等待前一集继续或移除' : labels[job.status] || '' }
function pick(job) { candidate = job; input.value.click() }
function picked(e) {
  if (candidate && rows.includes(candidate) && e.target.files[0]) resume(candidate, e.target.files[0])
  candidate = null
  e.target.value = ''
}
function discard(job) { cancelKey.value = null; cancel(job) }
</script>
<style scoped>
.transfers { border: 1px solid var(--desk-border); border-radius: 16px; background: var(--desk-surface); margin-bottom: 20px; }
.summary, li { display: flex; gap: 12px; align-items: center; }
.summary { width: 100%; padding: 14px 20px; color: var(--desk-accent); }
.summary strong { font-size: 15px; }
.hint { font-size: 13px; margin-left: auto; }
.content { padding: 0 20px 10px; }
.batch { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-top: 8px; }
.batch > span { margin-right: auto; }
ol { max-height: 45vh; overflow-y: auto; margin-top: 10px; }
li { padding: 12px 0; border-top: 1px solid var(--desk-border); font-size: 14px; justify-content: space-between; }
.metadata { flex: 1; min-width: 0; }
progress { width: 100%; height: 7px; display: block; margin-top: 5px; }
.failure { font-size: 14px; margin-top: 6px; color: var(--desk-accent); }
@media (max-width: 600px) {
  li { flex-wrap: wrap; gap: 6px; }
  .metadata { flex-basis: 100%; }
  .cine-actions { justify-content: flex-end; width: 100%; }
  .summary { padding: 13px; gap: 8px; }
  .content { padding-inline: 13px; }
}
</style>
