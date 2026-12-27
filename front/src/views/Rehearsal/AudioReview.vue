<template>
  <section class="playback">
    <div class="playback-head">
      <h3>回听录音</h3>
      <button v-if="!native" class="save" type="button" @click="download"><n-icon aria-hidden="true"><DownloadOutline /></n-icon>保存录音</button>
    </div>
    <div class="wave-bar">
      <button class="toggle" type="button" :aria-label="playing ? '暂停回听' : '播放录音'" :disabled="!ready" @click="toggle">
        <n-icon aria-hidden="true" :size="21"><PauseOutline v-if="playing" /><PlayOutline v-else /></n-icon>
      </button>
      <div ref="wave" class="wave" aria-hidden="true" />
      <span>{{ clock(position) }} / {{ clock(duration, Math.ceil) }}</span>
    </div>
    <p role="status" v-if="error || !ready">{{ error || '正在读取本次录音…' }}</p>
    <template v-if="ready">
      <input class="seek" type="range" :min="0" :max="duration" step=".05" :value="position"
        aria-label="回听进度" :aria-valuetext="clock(position)" @input="seek($event.target.value)" />
      <div v-if="cuts.length > 1" class="parts" role="group" aria-label="按讲述顺序回听">
        <button v-for="(part, i) in cuts" :key="i" type="button" :aria-pressed="active === i"
          @click="playPart(i)">第 {{ part.index + 1 }} 段 · {{ clock(part.start) }}</button>
      </div>
      <p>点波形跳转。分段按实际开讲时间近似定位，暂停区间不计时。离开后录音会清空。</p>
    </template>
  </section>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { DownloadOutline, PauseOutline, PlayOutline } from '@vicons/ionicons5'
import { NIcon } from 'naive-ui'
import { useLocalExport } from '@/components/study/useLocalExport'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { useThemeStore } from '@/stores/theme'
import { clock } from './timing'

const props = defineProps({ audio: Blob, visits: Array })
const saveFile = useLocalExport()
const native = isShimmerAndroid()
const theme = useThemeStore()
const ready = ref(false)
const playing = ref(false)
const active = ref(-1)
const wave = ref()
const error = ref('')
const position = ref(0)
const duration = ref(0)
const cuts = computed(() => props.visits
  .filter(visit => visit.start < duration.value)
  .map(visit => ({ ...visit, end: Math.min(duration.value, visit.end) })))
let player, disposed = false, action = 0

function colors() {
  return theme.isDark
    ? { waveColor: '#80bdb6', progressColor: '#ffb299', cursorColor: '#f7edbf' }
    : { waveColor: '#38887f', progressColor: '#ac432e', cursorColor: '#872914' }
}
watch(() => theme.isDark, () => player?.setOptions(colors()))

function download() {
  const ext = props.audio.type.includes('mp4') ? 'm4a' : props.audio.type.includes('ogg') ? 'ogg' : 'webm'
  saveFile(props.audio, '本次排练.' + ext)
}
function seek(value) {
  active.value = -1
  player?.setTime(Number(value))
}
function pause() {
  action++
  active.value = -1
  player?.pause()
}
async function playPart(index) {
  if (playing.value && active.value === index) return pause()
  pause()
  const request = action
  error.value = ''
  active.value = index
  try {
    const part = cuts.value[index]
    if (part) await player.play(part.start, part.end)
    else await player.play(position.value >= duration.value - .01 ? 0 : position.value)
  } catch {
    if (!disposed && action === request) error.value = '当前浏览器无法播放这份录音，可以保存文件后回听。'
  }
}
function toggle() {
  if (playing.value) pause()
  else playPart(-1)
}
function hide() { if (document.hidden) pause() }
onMounted(async () => {
  document.addEventListener('visibilitychange', hide)
  try {
    const { default: WaveSurfer } = await import('wavesurfer.js')
    if (disposed) return
    player = WaveSurfer.create({
      container: wave.value, height: 68, barWidth: 3, barGap: 2, barRadius: 3,
      normalize: true, sampleRate: 8000, ...colors()
    })
    player.on('play', () => { playing.value = true })
    player.on('pause', () => { playing.value = false })
    player.on('finish', () => { active.value = -1 })
    player.on('interaction', () => { active.value = -1 })
    player.on('timeupdate', time => { position.value = time })
    await player.loadBlob(props.audio)
    if (disposed) return
    duration.value = player.getDuration()
    if (!Number.isFinite(duration.value) || duration.value <= 0) throw new Error()
    ready.value = true
  } catch {
    if (!disposed) error.value = '没有读取到有效的波形。可以保存录音，在其他播放器打开。'
  }
})
onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('visibilitychange', hide)
  pause()
  player?.destroy()
  player = null
})
</script>
<style scoped>
.playback { background: var(--desk-surface); border-radius: 17px; padding: 19px 23px; border: 1px solid var(--desk-border); }
.playback-head, .parts, .wave-bar, button { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.playback-head { justify-content: space-between; }
h3 { font-size: 19px; }
button { cursor: pointer; color: var(--station-teal); background: none; border: none; min-height: 40px; justify-content: center; padding: 6px 10px; font-weight: 550; }
.toggle { width: 46px; height: 46px; border-radius: 50%; color: var(--station-on-accent); background: var(--desk-accent); }
.toggle:disabled { opacity: .5; }
.wave-bar { font-variant-numeric: tabular-nums; font-size: 14px; margin: 8px 0; }
.wave { flex: 1 1 150px; height: 68px; min-width: 0; }
.seek { width: 100%; height: 18px; cursor: pointer; accent-color: var(--station-teal); }
.parts { margin: 8px 0; max-height: 144px; overflow: auto; }
.parts button { color: var(--desk-muted); font-size: 14px; font-variant-numeric: tabular-nums; background: var(--desk-bg); border: 1px solid var(--desk-border); border-radius: 10px; }
.parts button:hover, .parts button[aria-pressed=true] { color: var(--station-teal); background: var(--station-teal-soft); }
p { font-size: 14px; color: var(--desk-muted); }
@media (max-width: 580px) {
  .playback { padding: 14px; }
  .wave-bar span { flex-basis: 100%; text-align: right; }
  .parts { gap: 6px; }
  .parts button { font-size: 13px; }
}
</style>
