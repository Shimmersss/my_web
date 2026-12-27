<template>
  <section v-show="open" class="subtitle-panel" aria-label="本机字幕设置">
    <div class="tools">
      <input type="file" ref="picker" hidden accept=".srt,.vtt" aria-label="字幕文件" @change="readFile" />
      <button class="accent" @click="picker.click()" :disabled="reading || nativeLocked">{{ reading ? '读取中…' : bytes ? '更换字幕' : '载入字幕' }}</button>
      <select v-model="encoding" aria-label="字幕编码" @change="reparse" :disabled="reading">
        <option value="auto">自动识别</option>
        <option v-for="value in ['utf-8','gb18030','big5','utf-16le','utf-16be']" :key="value" :value="value">{{ value.toUpperCase() }}</option>
      </select>
      <button v-if="cues.length" :aria-pressed="enabled" @click="toggle">{{ enabled ? '隐藏字幕' : '显示字幕' }}</button>
      <button v-if="bytes" @click="clear">移除</button>
      <button aria-label="收起字幕设置" class="icon" @click="$emit('close')"><CineIcon name="close" /></button>
    </div>
    <p class="note" v-if="nativeLocked">请先完成媒体上传，再在安卓应用中选择字幕。</p>
    <p class="note" v-if="!bytes">支持 SRT 和 WebVTT 纯文本字幕，最大 2 MB。仅本机读取，换集或关闭后清除。</p>
    <p v-else class="note" role="status">
      {{ name }} <template v-if="cues.length">· {{ resolvedEncoding.toUpperCase() }} · {{ cues.length }} 条
        <template v-if="skipped">（已跳过 {{ skipped }} 条无效字幕）</template></template>
    </p>
    <p v-if="error" role="alert" class="problem">{{ error }}</p>
    <template v-if="cues.length">
      <div class="tools offset">
        <button aria-label="字幕提前半秒" @click="shift(-500)">−0.5</button>
        <label>偏移 <input type="number" :value="offset / 1000" min="-600" max="600" step="0.1" aria-label="字幕偏移秒数" @change="setOffset" /> 秒</label>
        <button aria-label="字幕延迟半秒" @click="shift(500)">+0.5</button>
        <button @click="applyOffset(0)" :disabled="!offset">复位</button>
        <button @click="browse = !browse" :aria-expanded="browse"><CineIcon name="search" :size="15" />搜台词</button>
      </div>
      <div class="transcript" v-if="browse">
        <input type="search" aria-label="搜索字幕" placeholder="输入关键词，点击台词跳转" v-model="query" autocomplete="off" />
        <p role="status" v-if="!matches.length" class="note">没有匹配的台词。</p>
        <ol v-else>
          <li v-for="(cue,i) in shown" :key="i">
            <button @click="$emit('jump', (cue.start + offset) / 1000)">
              <time>{{ elapsed((cue.start + offset) / 1000) }}</time><span>{{ cue.text }}</span>
            </button>
          </li>
        </ol>
        <button v-if="shown.length < matches.length" @click="limit += 40">继续显示 · 剩余 {{ matches.length - shown.length }} 条</button>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import CineIcon from './CineIcon.vue'
import { elapsed } from './catalogue'
import { composeVtt, decodeSubtitles, MAX_SUBTITLE_BYTES, parseSubtitles } from './subtitles'

const props = defineProps({ open: Boolean, video: Object, length: Number, overlay: Boolean, nativeLocked: Boolean })
const emit = defineEmits(['close','state','flash','jump','overlay-cue'])
const picker = ref()
const name = ref('')
const bytes = shallowRef(null)
const cues = shallowRef([])
const skipped = ref(0)
const reading = ref(false)
const enabled = ref(false)
const encoding = ref('auto')
const resolvedEncoding = ref('')
const offset = ref(0)
const error = ref('')
const query = ref('')
const browse = ref(false)
const limit = ref(40)
let request = 0
let url = ''
let track
function overlaps(c) {
  return c.end + offset.value > 0 && (!props.length || c.start + offset.value < props.length * 1000)
}
const matches = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return cues.value.filter(c => overlaps(c) && (!needle || c.text.toLowerCase().includes(needle)))
})
const shown = computed(() => matches.value.slice(0, limit.value))
watch(query, () => limit.value = 40)
watch(enabled, value => emit('state', value))
function release() {
  if (track) {
    track.onerror = null
    track.track.oncuechange = null
    track.track.mode = 'disabled'
    track.remove()
    track = null
  }
  if (url) URL.revokeObjectURL(url)
  url = ''
  emit('overlay-cue', '')
}
function clear() {
  request++
  release()
  bytes.value = null
  cues.value = []
  name.value = query.value = error.value = ''
  offset.value = skipped.value = 0
  reading.value = enabled.value = browse.value = false
}
async function readFile(e) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (!/\.(srt|vtt)$/i.test(file.name) || !file.size || file.size > MAX_SUBTITLE_BYTES) {
    error.value = '请选择 2 MB 以内的 SRT 或 VTT 文件。'
    return
  }
  clear()
  const version = request
  reading.value = true
  name.value = file.name
  try {
    const data = await file.arrayBuffer()
    if (version !== request) return
    bytes.value = data
    reparse()
  } catch {
    if (version === request) error.value = '无法读取该文件，请重新选择。'
  } finally {
    if (version === request) reading.value = false
  }
}
function reparse() {
  if (!bytes.value) return
  release()
  error.value = ''
  try {
    const decoded = decodeSubtitles(bytes.value, encoding.value)
    resolvedEncoding.value = decoded.encoding
    const parsed = parseSubtitles(decoded.text, name.value)
    skipped.value = parsed.skipped
    cues.value = parsed.cues
    enabled.value = true
    attach()
  } catch (reason) {
    enabled.value = false
    cues.value = []
    error.value = reason.message
  }
}
watch(() => props.overlay, syncVisibility)
function syncVisibility() {
  if (!track) return
  track.track.mode = enabled.value && !props.overlay ? 'showing' : 'hidden'
  updateOverlay()
}
function updateOverlay() {
  if (!props.overlay || !track) { emit('overlay-cue', ''); return }
  const active = Array.from(track.track.activeCues || [])
  // This remains a Vue text node even for malformed input.
  const text = active.slice(0, 3).map(c => c.getCueAsHTML().textContent).join('\n')
  emit('overlay-cue', enabled.value ? text : '')
}
function attach() {
  release()
  const vtt = composeVtt(cues.value, offset.value)
  url = URL.createObjectURL(new Blob([vtt], {type: 'text/vtt;charset=utf-8'}))
  track = document.createElement('track')
  track.kind = 'subtitles'
  track.label = '本机字幕'
  track.srclang = 'und'
  track.onerror = () => { error.value = '浏览器无法载入本机字幕。'; enabled.value = false }
  track.src = url
  props.video.appendChild(track)
  track.track.oncuechange = updateOverlay
  syncVisibility()
  error.value = cues.value.some(overlaps) ? '' : '当前字幕时间轴与这段媒体没有重叠，请检查文件或偏移。'
}
function toggle() {
  if (!track) return false
  enabled.value = !enabled.value
  syncVisibility()
  emit('flash', enabled.value ? '字幕已显示' : '字幕已隐藏')
  return true
}
function shift(delta) { return applyOffset(offset.value + delta) }
function setOffset(e) {
  const n = Number(e.target.value)
  if (Number.isFinite(n)) applyOffset(Math.round(n * 1000))
  e.target.value = String(offset.value / 1000)
}
function applyOffset(ms) {
  if (!cues.value.length) return false
  offset.value = Math.min(600000, Math.max(-600000, ms))
  attach()
  emit('flash', '字幕偏移 ' + (offset.value > 0 ? '+' : '') + (offset.value / 1000) + ' 秒')
  return true
}
onBeforeUnmount(() => { request++; release() })
defineExpose({ toggle, shift })
</script>

<style scoped>
.subtitle-panel { padding: 14px 20px; background: #151f2c; border-block: 1px solid #ffffff14; font-size: 13px; max-height: 36dvh; overflow-y: auto; }
.tools { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.tools button, select, input, .transcript > button {
  background: #ffffff0e; color: #edf0f7; border: 1px solid #ffffff30; border-radius: 8px;
  min-height: 36px; padding: 6px 11px; font-variant-numeric: tabular-nums;
}
select, input { background: #101824; max-width: 100%; }
.tools button, .tools label { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.tools .icon { margin-left: auto; padding: 4px; width: 35px; }
button.accent { color: #181f29; background: #ffe2be; font-weight: 600; }
.note, .problem { margin-top: 11px; color: #c7d1e1; }
.problem { color: #ffc9b4; }
.offset { margin-top: 11px; }
.offset input { width: 82px; padding: 5px 6px; text-align: center; }
.transcript { margin-top: 12px; display: grid; gap: 8px; }
ol { max-height: 150px; overflow-y: auto; }
li button { padding: 7px; width: 100%; display: flex; gap: 14px; text-align: left; border-radius: 6px; white-space: pre-line; }
time { flex: none; font-variant-numeric: tabular-nums; color: #ffcea7; }
@media (hover:hover) { button:not(.accent):enabled:hover { background: #ffffff1b; } }
@media (max-width: 560px) {
  .subtitle-panel { padding: 12px; }
  .tools { gap: 6px; }
  .tools button { padding-inline: 8px; }
  .tools input { width: 65px; }
  .tools select, input { font-size: 16px; }
}
</style>
