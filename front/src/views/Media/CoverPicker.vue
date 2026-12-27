<template>
  <div class="artwork" ref="artwork">
    <input type="file" ref="picker" hidden aria-label="封面文件" :accept="artworkTypes.join(',')" @change="pickImage" />
    <button type="button" class="cover-box" :disabled="reading || locked" @click="picker.click()" aria-label="选择剧集封面">
      <img v-if="preview" :src="preview" alt="预览封面" />
      <span v-else class="prompt"><CineIcon name="image" :size="32" />选择封面</span>
      <span ref="host" class="capture" aria-hidden="true"></span>
    </button>
    <div class="cine-actions">
      <button v-if="preview" type="button" class="cine-bare" :disabled="reading || locked" @click="picker.click()">更换</button>
      <button v-if="preview" type="button" class="cine-bare" :disabled="reading" @click="setImage(null)">移除</button>
      <button v-if="source" type="button" class="cine-bare" :disabled="reading" @click="capture()">{{ reading ? '读取画面…' : '从视频截帧' }}</button>
    </div>
    <p v-if="locked" class="cine-caption">上传完成后可更换本地封面。</p>
    <p v-else-if="!preview" class="cine-caption">JPG、PNG、WebP · {{ size(quota.maxCoverBytes) }} 以内</p>
    <div v-if="source && choosing" class="frames">
      <select v-if="clips.length > 1" v-model="choice" class="cine-select" :disabled="reading" aria-label="截帧分集" @change="capture()">
        <option v-for="(item,i) in clips" :key="item.id" :value="i">{{ item.name }}</option>
      </select>
      <label v-if="length" class="cine-caption">
        <span>选择画面</span>
        <output>{{ elapsed(time) }} / {{ elapsed(length) }}</output>
        <input type="range" aria-label="截帧时间" v-model.number="time" step=".1" min="0"
          :max="Math.max(0, length - .05)" :disabled="reading" :aria-valuetext="elapsed(time)" @change="capture(time)" />
      </label>
    </div>
    <p v-if="issue" class="cine-error" role="alert">{{ issue }}</p>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { artworkTypes, elapsed, episodeTitle, localResource, size } from './catalogue'
import { inspectFile } from './mediaFile'
import CineIcon from './CineIcon.vue'

const props = defineProps({ series: Object, files: Array, nativeLocked: Boolean, quota: { type: Object, required: true } })
const native = isShimmerAndroid()
const locked = computed(() => native && (props.nativeLocked || props.files.length > 0))
const emit = defineEmits(['change'])
const lifetime = new AbortController()
const picker = ref()
const host = ref()
const artwork = ref()
const preview = ref(localResource(props.series?.coverUrl))
const reading = ref(false)
const choosing = ref(false)
const issue = ref('')
const time = ref(0)
const length = ref(0)
const choice = ref(0)
const clips = computed(() => props.series
  ? props.series.episodes.filter(item => item.mime.startsWith('video/'))
    .map(item => ({ id: item.id, name: episodeTitle(item), value: item.streamUrl }))
  : props.files.filter(file => /\.(mp4|m4v|webm)$/i.test(file.name))
    .map((file,i) => ({ id: i, name: file.name, value: file })))
const source = computed(() => clips.value[choice.value]?.value)

watch(clips, items => { if (choice.value >= items.length) choice.value = 0 })
watch(source, () => { time.value = length.value = 0 })
function release() {
  if (preview.value.startsWith('blob:')) URL.revokeObjectURL(preview.value)
}
function setImage(blob, fromFrame = false) {
  release()
  preview.value = blob ? URL.createObjectURL(blob) : ''
  choosing.value = fromFrame
  issue.value = ''
  emit('change', blob)
  if (blob) nextTick(() => {
    const dialog = artwork.value?.closest('dialog')
    const header = dialog?.querySelector('header')
    if (header && artwork.value.getBoundingClientRect().top < header.getBoundingClientRect().bottom) dialog.scrollTop = 0
  })
}
async function pickImage(e) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (!artworkTypes.includes(file.type) || !file.size || file.size > props.quota.maxCoverBytes) {
    issue.value = '请选择符合格式和大小要求的图片。'
    return
  }
  if (!native) { setImage(file); return }
  // A later native media selection may remove the picker-backed image.
  reading.value = true
  try {
    const content = await file.arrayBuffer()
    if (!lifetime.signal.aborted) setImage(new Blob([content], { type: file.type }))
  } catch { issue.value = '封面读取失败，请重新选择。' }
  finally { reading.value = false }
}
async function capture(at = true) {
  if (reading.value || !source.value) return
  const input = source.value
  choosing.value = true
  reading.value = true
  issue.value = ''
  try {
    const result = await inspectFile(input, lifetime.signal, at, host.value)
    if (lifetime.signal.aborted || source.value !== input) return
    time.value = result.time || 0
    length.value = result.duration || 0
    if (!result.cover || result.cover.size > props.quota.maxCoverBytes) throw new Error()
    setImage(result.cover, true)
  } catch {
    if (!lifetime.signal.aborted) issue.value = native
      ? '当前设备未能截取有效画面，可在上传完成后选择本地图片作为封面。'
      : '未读到有效画面，请换个时间点、其他视频或另选本地封面。'
  } finally { reading.value = false }
}
onBeforeUnmount(() => { lifetime.abort(); release() })
defineExpose({ reading })
</script>

<style scoped>
.artwork { min-width: 0; }
.cover-box {
  position: relative; width: 100%; aspect-ratio: 16/9; border-radius: 14px; display: grid;
  overflow: hidden; background: var(--desk-soft); color: var(--desk-muted);
}
.cover-box:disabled { opacity: 1; }
.prompt { display: grid; gap: 8px; place-content: center; justify-items: center; border: 1px dashed var(--desk-border); border-radius: inherit; font-size: 14px; }
.capture { position: absolute; inset: 0; pointer-events: none; }
.capture :deep(video) { width: 100%; height: 100%; object-fit: cover; }
.cover-box img { width: 100%; height: 100%; object-fit: cover; min-height: 0; }
.artwork .cine-actions { gap: 2px; }
.artwork > p { margin-top: 7px; }
.frames { display: grid; gap: 10px; margin-top: 5px; }
.frames label { display: grid; grid-template-columns: auto auto; align-items: center; gap: 4px; }
.frames output { justify-self: end; font-variant-numeric: tabular-nums; }
.frames .cine-select { max-width: 100%; width: 100%; min-width: 0; }
.frames input { grid-column: 1 / -1; width: 100%; height: 26px; accent-color: var(--desk-accent); cursor: pointer; }
@media (max-width: 610px) {
  .cover-box { max-height: 190px; }
  .artwork .cine-actions { justify-content: center; }
}
</style>
