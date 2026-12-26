<template>
  <dialog class="postcard" ref="editor" aria-labelledby="card-title" :class="{ expanded }" @cancel.stop.prevent="cancel">
    <header>
      <h2 id="card-title">海岸明信片</h2>
      <button type="button" class="illustrate" aria-label="光绘" title="在明信片上点星绘画" @click="drawing = true">
        <n-icon size="18"><SparklesOutline /></n-icon>光绘
      </button>
      <button autofocus type="button" aria-label="回到车窗" title="回到车窗" @click="close">
        <n-icon size="21"><CloseOutline /></n-icon>
      </button>
    </header>
    <button class="printing" type="button" :aria-label="expanded ? '缩小明信片' : '放大明信片'" :aria-pressed="expanded" @click="expanded = !expanded">
      <canvas ref="paper" aria-label="明信片预览" role="img" />
    </button>
    <label for="card-caption">给这趟旅程留句话<span>{{ caption.length }} / 22</span></label>
    <input id="card-caption" v-model="caption" autocomplete="off" maxlength="22" :placeholder="greeting(capture)" />
    <footer>
      <p v-if="error" role="alert">暂时无法生成图片，可用系统截屏保存。</p>
      <p v-else-if="native">仅在本机制作，可用系统截屏保存。</p>
      <p v-else>在本机制作，关掉后不留副本。</p>
      <a v-if="url" :href="url" :download="'闪闪小站-海岸明信片-' + capture.date + '.jpg'">
        <n-icon size="18"><DownloadOutline /></n-icon>保存图片
      </a>
      <span v-else-if="!native && !error" role="status">显影中…</span>
    </footer>
    <LightStudio v-if="drawing" :frame="capture.frame" :lines="lines" :night="capture.night" @close="applySketch" />
  </dialog>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { CloseOutline, DownloadOutline, SparklesOutline } from '@vicons/ionicons5'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { greeting, paintCard } from './postcard'
import LightStudio from './LightStudio.vue'

const props = defineProps({ capture: { type: Object, required: true } })
const emit = defineEmits(['close'])
const native = isShimmerAndroid()
const editor = ref(null)
const paper = ref(null)
const expanded = ref(false)
const drawing = ref(false)
const lines = shallowRef([])

function applySketch(result) {
  drawing.value = false
  if (result) {
    lines.value = result
    compose()
  }
}
const caption = ref('')
const url = ref('')
const error = ref(false)
let version = 0
let delay

function release() {
  version++
  clearTimeout(delay)
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
}
function compose() {
  release()
  error.value = false
  const request = version
  try {
    paintCard(paper.value, props.capture, caption.value, lines.value)
    // GeckoView intentionally allows only known same-origin downloads.
    if (native) return
    delay = setTimeout(() => {
      paper.value.toBlob(blob => {
        if (version !== request) return
        if (!blob) error.value = true
        else url.value = URL.createObjectURL(blob)
      }, 'image/jpeg', .94)
    }, 125)
  } catch {
    error.value = true
  }
}
function cancel() {
  if (expanded.value) expanded.value = false
  else close()
}
function close() {
  editor.value.close()
  emit('close')
}
watch(caption, compose)
onMounted(() => {
  editor.value.showModal()
  compose()
})
onBeforeUnmount(release)
</script>

<style scoped>
.postcard {
  width: min(670px, 94vw); max-width: none; max-height: 94vh; max-height: 94dvh; margin: auto;
  border-radius: 22px; padding: 16px 24px 23px; border: 1px solid #ffffff35;
  color: #fff5e0; background: #142732; overscroll-behavior: contain;
  box-shadow: 0 24px 120px #00111b66;
}
.postcard::backdrop { background: #001021a3; backdrop-filter: blur(12px); }
header, label, footer, button, a { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h2 { font: 600 21px/1.4 var(--station-serif); color: inherit; }
button { color: inherit; background: transparent; border: none; justify-content: center; width: 42px; height: 42px; border-radius: 50%; cursor: pointer; }
header button:hover { background: #fff1; }
header h2 { margin-right: auto; white-space: nowrap; }
button.illustrate { width: auto; flex: none; white-space: nowrap; height: 38px; padding: 0 12px; letter-spacing: .03em; gap: 6px; font-size: 14px;
  border: 1px solid #ffdc9e50; color: #ffdfaf; border-radius: 24px; background: #ffffff08;
}
.printing {
  display: grid; place-items: center; grid-template-columns: minmax(0, 1fr); margin: 12px 0 20px;
  width: 100%; height: auto; border-radius: 5px; cursor: zoom-in; padding: 0;
}
canvas { display: block; width: auto; max-width: 100%; height: auto; max-height: 48vh; max-height: 48dvh; box-shadow: 0 6px 22px #0004; }
label, input { font-size: 15px; }
input { font: inherit; font-size: 16px; color: inherit; background: #081a25; border: 1px solid #f4fcff4a; border-radius: 10px; padding: 12px; margin: 7px 0 16px; width: 100%; }
input::placeholder { color: #aabac4; }
p, span { color: #c6d4da; font-size: 13px; line-height: 1.65; }
a { border-radius: 26px; flex: none; background: #ffdeac; font-weight: 600; font-size: 15px; color: #2b2421; text-decoration: none; gap: 6px; padding: 10px 18px; min-height: 44px; }
footer { min-height: 44px; }
.postcard :focus-visible { outline-color: #ffdfb0; }
@media(max-width: 510px), (max-height: 510px) and (max-width: 680px) {
  .postcard { padding: 10px 15px 15px; }
  header { gap: 4px; }
  header h2 { font-size: 18px; }
  .printing { margin: 8px 0 16px; }
  canvas { max-height: max(120px, 94dvh - 265px); }
  p, span { font-size: 12px; }
  a { padding: 9px 14px; }
}
@media(max-height: 510px) and (min-width: 560px) {
  .postcard[open] { display: grid; width: min(900px, 96vw); grid-template-columns: 1fr 1fr; column-gap: 18px; padding: 10px 16px 16px; }
  header, label, input, footer { grid-column: 2; }
  .printing { grid-column: 1; grid-row: 1 / 5; margin: 0; }
  footer { gap: 8px; }
  canvas { max-height: 75dvh; }
}
.postcard.expanded[open] {
  display: block; width: 100vw; max-width: none; height: 100dvh; max-height: none;
  background: transparent; border: none; padding: 0; border-radius: 0;
}
.postcard.expanded :is(header, label, input, footer) { display: none; }
.expanded .printing { display: block; height: 100%; margin: 0; cursor: zoom-out; }
.expanded canvas {
  width: 100%; height: 100%; max-height: none; max-width: none; object-fit: contain;
  animation: none; box-shadow: none;
}
@media(prefers-reduced-motion: no-preference) {
  .postcard[open] { animation: reveal .28s var(--desk-ease) both; }
  canvas { animation: develop .65s var(--desk-ease) both; }
}
@keyframes reveal { from { opacity: 0; transform: translateY(10px); } }
@keyframes develop { from { opacity: .2; filter: sepia(1) brightness(2); transform: translateY(14px) rotate(-3deg); } }
</style>
