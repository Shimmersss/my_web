<template>
  <div class="ticket">
    <div v-show="!failed" class="stock" role="img"
      :aria-label="label.day + ' · ' + label.title + ' · ' + label.edition + (label.stamped ? '，已签到' : '')">
      <canvas ref="paper" :width="save ? 1680 : 1008" :height="save ? 560 : 336"></canvas>
      <canvas v-if="label.stamped" ref="ink" class="ink" width="300" height="300"></canvas>
    </div>
    <p v-if="failed" role="status">车票暂时无法绘制。</p>
    <template v-if="save && label.stamped && !failed">
      <p v-if="native || unavailable">可截图留存这张纪念车票。</p>
      <a v-else-if="url" :href="url" :download="'闪闪小站-纪念车票-' + label.day + '.png'">
        <n-icon size="17"><DownloadOutline /></n-icon>保存纪念车票
      </a>
      <p v-else role="status">正在印制车票…</p>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { DownloadOutline } from '@vicons/ionicons5'
import { useThemeStore } from '@/stores/theme'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { coast, coastSizes } from '@/utils/stationArtwork'
import { useNearby } from '@/composables/useNearby'
import { pressSeal, printPass, stampedPrint, ticketLabel } from './ticketPrint'

const props = defineProps({ day: { type: String, required: true }, card: Object, save: Boolean })
const theme = useThemeStore()
const native = isShimmerAndroid()
const label = computed(() => ticketLabel(props.day, props.card))
const paper = ref(null)
const ink = ref(null)
const url = ref('')
const failed = ref(false)
const unavailable = ref(false)
let generation = 0
let photo
const { nearby } = useNearby(paper, props.save)

function release() {
  generation++
  if (photo) photo.onload = photo.onerror = null
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
}

function draw() {
  release()
  const current = generation
  const night = theme.isDark
  photo = new Image()
  unavailable.value = false

  function paint(complete) {
    if (current !== generation || !paper.value) return
    try {
      printPass(paper.value, complete && photo, night, label.value)
      failed.value = false
      if (!ink.value || !label.value.stamped) return
      pressSeal(ink.value, night)
      if (!complete || !props.save || native) return
      stampedPrint(paper.value, ink.value).toBlob(blob => {
        if (current !== generation) return
        if (blob) url.value = URL.createObjectURL(blob)
        else unavailable.value = true
      }, 'image/png')
    } catch {
      failed.value = true
    }
  }
  // Clear the last person's ticket immediately, including on a slow connection.
  paint(false)
  photo.onload = photo.onerror = () => paint(true)
  const scene = coast(night)
  if (!props.save) {
    photo.sizes = coastSizes
    photo.srcset = scene.srcset
  }
  photo.src = scene.src
}

watch([nearby, label, () => theme.isDark], () => { if (nearby.value) draw() }, { flush: 'post' })
onBeforeUnmount(release)
</script>

<style scoped>
.ticket { color: var(--desk-muted); font-size: 13px; }
.stock { position: relative; filter: drop-shadow(0 4px 6px #3d271218); }
canvas { display: block; width: 100%; height: auto; }
.ink { width: 17.857%; position: absolute; left: 80.893%; top: 22.857%; }
p, a { display: flex; align-items: center; justify-content: center; min-height: 40px; margin-top: 5px; }
a { gap: 6px; font-weight: 600; font-size: 14px; color: var(--station-teal); text-decoration: none; }
a:hover { text-decoration: underline; }
@media (prefers-reduced-motion: no-preference) {
  .ink { animation: seal .62s .13s both; }
  @keyframes seal {
    0% { opacity: 0; transform: translate(-15%, -28%) scale(1.7) rotate(-13deg); }
    46% { opacity: 1; transform: scale(.91) rotate(2deg); }
    60% { transform: scale(1.075) rotate(-1deg); }
    84% { transform: scale(.988); }
  }
}
</style>
