<template>
  <div class="file-picker">
    <input ref="picker" hidden type="file" multiple :accept="mediaTypes" aria-label="上传媒体文件" @change="select" />
    <button type="button" class="drop-box" :class="{ dragging }" :disabled="locked" @click="picker.click()" @dragover.prevent="dragging=true"
      @dragleave.prevent.self="dragging = false" @drop.prevent="drop">
      <CineIcon name="upload" :size="30" />
      <span><strong>{{ native ? '一次选择本批文件' : files.length ? '继续添加文件' : '选择文件或拖入多集' }}</strong>
        <span class="cine-caption">MP4、M4V、WebM、MP3、M4A、OGG、WAV · 单个上限 {{ native && nativeFileLimit <= quota.maxFileBytes ? '256 MiB' : size(quota.maxFileBytes) }}</span>
      </span>
    </button>
    <p v-if="native" class="cine-caption">{{ nativeLocked ? '请先完成本批上传或封面读取，再选择文件。' : '安卓应用每次选取都会替换上一批文件。请先选封面，再一次选好多集。重选前请清空列表。' }}</p>
    <p v-if="rejected" class="cine-error" role="alert">{{ rejected }}</p>
    <p v-if="problem" class="cine-error" role="alert">{{ problem }}</p>
    <template v-if="files.length">
      <div class="batch-label">
        <span>共 {{ files.length }} 集 · {{ size(bytes) }}<template v-if="!canSort"> · 按文件名排序</template></span>
        <button type="button" class="cine-bare" @click="reset">清空</button>
      </div>
      <label v-if="canSort" class="sort">
        本批顺序
        <select class="cine-select" :value="order" aria-label="本批顺序" @change="applyOrder">
          <option value="name">按文件名排序</option>
          <option value="season">按季集号排序</option>
        </select>
      </label>
      <p v-if="order === 'season'" class="cine-caption">同号按文件名排列，未识别的放在最后。只改变本批上传顺序。</p>
      <SeasonSummary v-if="recognised" :index="seasons" importing />
      <ol>
        <li v-for="(file, index) in files" :key="index">
          <span>{{ pad(index + 1) }}</span>
          <span class="name">
            <span class="cine-trim" :title="file.name">{{ file.name }}</span>
            <small v-if="recognised" :class="{ duplicate: seasons.marks.get(file)?.duplicate }">
              {{ seasons.marks.get(file)?.code || '未识别' }}{{ seasons.marks.get(file)?.duplicate ? ' · 重号' : '' }}
            </small>
          </span>
          <small>{{ size(file.size) }}</small>
          <button type="button" class="cine-icon-button" :aria-label="'移除文件' + file.name" @click="remove(index)"><CineIcon name="close" :size="16" /></button>
        </li>
      </ol>
    </template>
    <p class="cine-caption">可用 {{ size(available) }}。请仅上传有权存储和播放的内容。</p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { fileProblem, mediaTypes, nativeFileLimit, pad, size, sortFiles } from './catalogue'
import { seasonIndex, sortSeasonFiles } from './seasons'
import CineIcon from './CineIcon.vue'
import SeasonSummary from './SeasonSummary.vue'
const props = defineProps({
  quota: { type: Object, required: true }, available: { type: Number, required: true },
  initial: { type: Array, default: () => [] }, remaining: { type: Number, required: true }, nativeLocked: Boolean,
  existing: { type: Array, default: () => [] }
})
const files = defineModel({ type: Array, required: true })
const native = isShimmerAndroid()
const locked = computed(() => native && (props.nativeLocked || files.value.length > 0))
const picker = ref()
const rejected = ref('')
const dragging = ref(false)
const order = ref('name')
const seasons = computed(() => seasonIndex(files.value.length ? [...props.existing, ...files.value] : []))
const recognised = computed(() => files.value.some(file => seasons.value.marks.has(file)))
const canSort = computed(() => recognised.value && files.value.length > 1)
function sorted(batch) { return order.value === 'season' ? sortSeasonFiles(batch) : sortFiles(batch) }
function applyOrder(e) { order.value = e.target.value; files.value = sorted(files.value) }
const bytes = computed(() => files.value.reduce((sum,f) => sum + f.size, 0))
const problem = computed(() => {
  if (files.value.length > props.remaining) return '该作品还可添加 ' + props.remaining + ' 集。每部最多 500 集，每个账号最多 1200 集。'
  if (bytes.value > props.available) return '所选文件超出剩余空间，请减少文件后再试。'
  return ''
})
function add(filesPicked) {
  if (locked.value) return
  const accepted = [...files.value]
  const key = f => [f.name, f.size, f.lastModified].join('\0')
  const seen = new Set(accepted.map(key))
  const issues = []
  for (const file of filesPicked) {
    const issue = fileProblem(file, props.quota, native)
    if (issue) issues.push(file.name + '，' + issue)
    else if (seen.has(key(file))) issues.push(file.name + '，已在列表中')
    else {
      accepted.push(file)
      seen.add(key(file))
    }
  }
  files.value = sorted(accepted)
  rejected.value = issues.length ? issues[0] + (issues.length > 1 ? '，共跳过 ' + issues.length + ' 个文件。' : '，已跳过。') : ''
}
function select(e) { add(e.target.files); e.target.value = '' }
function drop(e) { dragging.value = false; add(e.dataTransfer.files) }
function remove(index) {
  const rest = files.value.filter((_, i) => i !== index)
  if (rest.length <= 1 || !rest.some(file => seasons.value.marks.has(file))) order.value = 'name'
  files.value = rest
}
function reset() { files.value = []; rejected.value = ''; order.value = 'name' }
onMounted(() => { if (props.initial.length) add(props.initial) })
defineExpose({ problem })
</script>
<style scoped>
.file-picker { min-width: 0; }
.drop-box {
  border: 1px dashed color-mix(in srgb, var(--desk-text) 34%, transparent);
  background: var(--desk-bg); border-radius: 14px; padding: 22px 18px; display: flex;
  align-items: center; justify-content: center; gap: 18px; width: 100%; color: var(--desk-accent);
}
.drop-box > * { pointer-events: none; }
.drop-box span { display: grid; gap: 5px; text-align: left; }
.drop-box:hover, .drop-box.dragging { border-color: var(--desk-accent); background: var(--desk-tint); }
.batch-label, li, .sort { display: flex; align-items: center; gap: 12px; font-size: 14px; }
.batch-label { justify-content: space-between; margin-top: 6px; }
.sort { flex-wrap: wrap; justify-content: space-between; gap: 6px; }
ol { max-height: 165px; overflow-y: auto; }
li { border-top: 1px solid var(--desk-border); }
.name { flex: 1; min-width: 0; display: grid; gap: 2px; padding-block: 5px; }
.duplicate { color: var(--desk-accent); }
small, li > span:first-child { color: var(--desk-muted); font-variant-numeric: tabular-nums; }
p { margin-top: 9px; }
@media (max-width: 500px) {
  .drop-box { padding: 16px 12px; gap: 12px; font-size: 14px; }
  .batch-label { font-size: 13px; }
}
</style>
