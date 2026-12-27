<template>
  <dialog ref="album" aria-labelledby="album-title" @cancel.prevent="back" @dragover.prevent @drop.prevent="drop">
    <header>
      <h2 id="album-title">{{ candidate ? '照片取景' : gallery ? '风景册' : '用自己的照片' }}</h2>
      <button type="button" class="close" aria-label="关闭风景册" autofocus @click="close">
        <n-icon aria-hidden="true" size="22"><CloseOutline /></n-icon>
      </button>
    </header>
    <div v-if="candidate" class="crop">
      <img :src="candidate.url" alt="拼图取景预览" :style="{objectPosition: offset + '% ' + offset + '%'}">
      <label v-if="movable">
        {{ landscape ? '左右取景' : '上下取景' }}
        <input v-model.number="offset" type="range" min="0" max="100" :disabled="busy">
      </label>
      <p v-if="local">继续会替换上一次选择的照片和临时进度。</p>
      <p v-else>离开本页或刷新后，照片与进度都会释放。</p>
      <div class="actions">
        <button type="button" class="station-action" @click="back">取消取景</button>
        <button type="button" class="station-action primary" :disabled="busy" @click="apply">
          {{ local ? '替换并开始' : '用这张拼' }}
        </button>
      </div>
    </div>
    <template v-else>
      <template v-if="gallery">
        <p>拼好一幅，盖一枚邮戳。已收集 {{ stamps }} / {{ scenes.length * levels.length }} 枚</p>
        <div class="catalogue">
          <button v-for="item in cards" :key="item.id" type="button" :aria-pressed="item.id === active"
            :disabled="busy" @click="choose(item)">
            <img :src="item.url" alt="" :class="{ right: item.right }" />
            <strong>{{ item.title }}</strong>
            <span class="marks">
              <span v-for="seal in item.seals" :key="seal.count" :class="{ stamped: seal.best, current: seal.count === count }"
                :aria-label="seal.count + ' 块' + (seal.best ? '已拼过' : '未完成')">{{ seal.count }}</span>
            </span>
            <small>{{ count }} 块 · {{ item.status }}</small>
          </button>
        </div>
      </template>
      <div class="photo-area">
        <button v-if="local" type="button" class="mine" :disabled="busy" @click="choose(local)">
          <img :src="local.url" alt=""><span>接着拼我的照片</span>
        </button>
        <button type="button" class="station-action" :disabled="busy" @click="picker.click()">
          <n-icon aria-hidden="true" size="19"><CameraOutline /></n-icon>{{ local ? '另选照片' : '选择本地照片' }}
        </button>
        <p>也可以拖入 JPG、PNG 或 WebP，最大 12 MB。<br>照片仅在本页处理，不上传。</p>
      </div>
    </template>
    <input ref="picker" type="file" hidden aria-label="选择拼图照片" accept="image/jpeg,image/webp,image/png"
      @change="picked" />
    <p v-if="error" class="warn" role="alert">{{ error }}</p>
    <p v-if="busy" role="status">正在准备照片…</p>
  </dialog>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'
import { NIcon } from 'naive-ui'
import { CameraOutline, CloseOutline } from '@vicons/ionicons5'
import { clockText, levels } from './puzzle'
import { framePhoto, openPhoto } from './photo'

const props = defineProps({ scenes: Array, local: Object, count: Number, active: String, shelf: Object, photoPicker: Boolean })
const emit = defineEmits(['choose', 'close'])
const album = ref(null)
const picker = ref(null)
const offset = ref(50)
const busy = ref(false)
const error = ref('')
const candidate = shallowRef(null)
const gallery = !props.photoPicker
const ratio = computed(() => candidate.value.image.naturalWidth / candidate.value.image.naturalHeight)
const movable = computed(() => Math.abs(ratio.value - 1.5) > .001)
const landscape = computed(() => ratio.value > 1.5)
const cards = props.scenes.map(scene => {
  const seals = levels.map(({ count }) => ({ count, ...props.shelf.read(scene.id, count) }))
  const { best, placed } = seals.find(seal => seal.count === props.count)
  const status = placed?.length && placed.length < props.count ? '已拼 ' + placed.length + ' 块'
    : best ? '最快 ' + clockText(best) : '未开始'
  return { ...scene, seals, status }
})
const stamps = cards.flatMap(scene => scene.seals).filter(seal => seal.best).length
let controller

function discard() {
  controller?.abort()
  busy.value = false
  error.value = ''
  candidate.value = null
  offset.value = 50
}
function back() {
  if (candidate.value) discard()
  else close()
}
function close() {
  album.value.close()
  emit('close')
}
function choose(item) {
  album.value.close()
  emit('choose', props.scenes.find(scene => scene.id === item.id) || item)
}
function picked(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) open(file)
}
function drop(event) {
  const files = event.dataTransfer?.files
  if (files?.length !== 1) error.value = '请一次拖入一张照片。'
  else open(files[0])
}

async function open(file) {
  discard()
  controller = new AbortController()
  const { signal } = controller
  busy.value = true
  try {
    const source = await openPhoto(file, signal)
    if (!signal.aborted) candidate.value = source
  } catch (err) {
    if (signal.aborted) return
    controller.abort()
    error.value = /^请|^图片超过/.test(err.message) ? err.message : '这张照片无法读取，请更换一张。'
  } finally {
    if (controller.signal === signal) busy.value = false
  }
}

async function apply() {
  if (busy.value || !candidate.value) return
  const { signal } = controller
  busy.value = true
  try {
    const blob = await framePhoto(candidate.value.image, offset.value)
    if (!signal.aborted) choose({ id: 'local', title: '我的照片', url: URL.createObjectURL(blob) })
  } catch {
    if (!signal.aborted) error.value = '取景失败，请换一张照片试试。'
  } finally {
    if (!signal.aborted) busy.value = false
  }
}
onMounted(() => album.value.showModal())
onBeforeUnmount(discard)
</script>
<style scoped>
dialog {
  width: min(760px, 94vw); border-radius: 22px; max-width: none; max-height: 92vh; max-height: 92dvh;
  overscroll-behavior: contain; border: 1px solid var(--desk-border); background: var(--desk-surface);
  padding: 20px 24px 25px; color: var(--desk-text); margin: auto; box-shadow: 0 20px 100px #00132456;
}
dialog::backdrop { background: #07182296; backdrop-filter: blur(6px); }
header, .actions, .marks, .photo-area, label, .mine, .close { display: flex; align-items: center; gap: 10px; }
header { justify-content: space-between; margin-bottom: 6px; }
h2 { font: 600 26px/1.4 var(--station-serif); }
button:not(.station-action) { border: none; background: transparent; color: inherit; cursor: pointer; }
.close { width: 42px; height: 42px; border-radius: 50%; justify-content: center; }
.close:hover { background: var(--desk-soft); }
p, small { color: var(--desk-muted); font-size: 14px; }
.catalogue { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 15px; margin-block: 18px; }
.catalogue button {
  text-align: left; background: var(--desk-bg); border: 1px solid var(--desk-border); border-radius: 13px;
  padding: 0 0 10px; transition: border-color .15s;
}
.catalogue button:hover { border-color: var(--station-teal); }
.catalogue [aria-pressed=true] { box-shadow: 0 0 0 2px var(--desk-accent); }
img { display: block; width: 100%; object-fit: cover; aspect-ratio: 3/2; border-radius: 12px; }
img.right { object-position: right; }
.catalogue img { border-radius: 12px 12px 0 0; }
.catalogue strong, .catalogue small { display: block; margin: 8px 10px 0; }
.catalogue small { font-size: 13px; }
.marks { gap: 7px; margin: 6px 10px 0; }
.marks span {
  display: grid; place-items: center; width: 25px; height: 25px; border: 1px dashed var(--desk-subtle); border-radius: 50%;
  color: var(--desk-muted); font-size: 12px;
}
.marks .current { border-style: solid; }
.marks .stamped { color: var(--desk-accent); outline: 1px solid currentColor; outline-offset: 1px; border-color: currentColor; background: var(--desk-tint); font-weight: bold; transform: rotate(-12deg); }
.photo-area { flex-wrap: wrap; border: 1px dashed var(--station-teal); border-radius: 14px; padding: 17px; gap: 12px 20px; }
.photo-area p { font-size: 13px; }
.mine { font-weight: 600; }
.mine img { width: 62px; }
.crop img { max-width: 540px; margin: 10px auto; background: #fffefa; }
label { justify-content: center; margin-block: 14px; }
input[type=range] { width: 55%; height: 36px; accent-color: var(--station-teal); }
.crop p { text-align: center; }
.actions { margin-top: 18px; justify-content: center; }
.warn { margin-top: 12px; color: var(--desk-accent); }
@media(max-width: 580px) {
  dialog { padding: 10px 13px 18px; }
  h2 { font-size: 22px; }
  .catalogue { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; margin-block: 13px; }
  .catalogue strong, .catalogue small, .marks { margin: 6px 7px 0; }
  .marks { gap: 5px; }
  .marks span { width: 22px; height: 22px; font-size: 11px; }
  .catalogue strong { font-size: 15px; }
  .catalogue small, .photo-area p { font-size: 12px; }
  .photo-area { padding: 11px; }
  .actions button { padding-inline: 10px; }
}
</style>
