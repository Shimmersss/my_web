<template>
  <div class="station-width puzzle">
    <header>
      <div>
        <div class="title-line">
          <h1 class="station-title">风景拼图</h1>
          <button v-if="seed" class="return" type="button" @click="returnToSource">
            <n-icon aria-hidden="true" size="18"><ArrowBackOutline /></n-icon>返回{{ seed.origin }}
          </button>
        </div>
        <p>拖入拼块，或先点拼块再点画中的位置。</p>
      </div>
      <div class="setup">
        <div class="levels" role="group" aria-label="拼图难度">
          <button v-for="level in levels" :key="level.count" type="button"
            :aria-pressed="count === level.count" @click="change(scene, level.count)">
            {{ level.count }} 块
          </button>
        </div>
        <button type="button" class="station-action primary" @click="album = true">
          <n-icon aria-hidden="true" size="19"><ImagesOutline /></n-icon>换幅风景
        </button>
      </div>
    </header>
    <PuzzleTable :key="scene.url + '-' + count" :scene="scene" :count="count" :album="album"
      :shelf="scene.id === 'local' ? privateShelf : shelf" @album="album = true" />
    <div class="afterword">
      <p>
        <template v-if="scene.id === 'local'">这张图和进度只留在本页，刷新或离开后释放。</template>
        <template v-else-if="shelf.available.value">进度和最快用时按图、按难度保存在此浏览器。</template>
        <template v-else>当前浏览器无法保存进度，刷新或离开后会丢失。</template>
      </p>
      <button type="button" @click="photoPicker = true; album = true">
        <n-icon aria-hidden="true" size="17"><CameraOutline /></n-icon>用自己的照片
      </button>
    </div>
    <SceneAlbum v-if="album" :scenes="scenes" :local="local" :active="scene.id" :count="count"
      :shelf="shelf" :photo-picker="photoPicker" @choose="change" @close="closeAlbum" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { NIcon } from 'naive-ui'
import { CameraOutline, ImagesOutline, ArrowBackOutline } from '@vicons/ionicons5'
import PuzzleTable from './PuzzleTable.vue'
import SceneAlbum from './SceneAlbum.vue'
import { levels, sceneList } from './progress'
import { createShelf } from './shelf'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import bakery from '@/assets/images/puzzle/bakery.webp'
import winter from '@/assets/images/puzzle/winter.webp'
import day from '@/assets/images/station/day.webp'
import night from '@/assets/images/station/night.webp'
import sunset from '@/assets/images/station/sunset.webp'
import midnight from '@/assets/images/station/midnight.webp'

const props = defineProps({ seed: Object })
const emit = defineEmits(['return'])
const images = { bakery, winter, sunset, day, night, midnight }
const scenes = sceneList.map(item => ({ ...item, url: images[item.id] }))
const shelf = createShelf(scenes.map(item => item.id))
const privateShelf = shallowRef(null)
const latest = shelf.latest()
const scene = shallowRef(scenes.find(item => item.id === latest?.id) || scenes[0])
const count = ref(latest?.count || 12)
const local = shallowRef(null)
const mayLeave = useLeaveCheck(() => shelf.unsaved || !!privateShelf.value?.unsaved,
  '还有未拼完的拼图只保存在本页，离开会丢失这些进度。')
const album = ref(false)
const photoPicker = ref(false)

async function returnToSource() {
  if (await mayLeave()) emit('return')
}

function closeAlbum() {
  album.value = false
  photoPicker.value = false
}

function change(chosen, pieces = count.value) {
  if (chosen.id === 'local' && local.value?.url !== chosen.url) {
    if (local.value) URL.revokeObjectURL(local.value.url)
    privateShelf.value = createShelf([])
    local.value = chosen
  }
  scene.value = chosen
  count.value = pieces
  shelf.remember(chosen.id, pieces)
  closeAlbum()
}

if (props.seed?.photo instanceof Blob) {
  change({ id: 'local', title: props.seed.title, url: URL.createObjectURL(props.seed.photo) }, 12)
}

onBeforeUnmount(() => {
  if (local.value) URL.revokeObjectURL(local.value.url)
})
</script>

<style scoped>
.puzzle { max-width: 1200px; padding: 25px 0 56px; min-height: calc(100vh - 176px); }
header, .setup, .levels, .afterword, .afterword button { display: flex; align-items: center; }
header, .afterword { justify-content: space-between; gap: 12px; flex-wrap: wrap; }
header { margin-bottom: 21px; }
.title-line, .return { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.return { padding: 6px; min-height: 40px; background: transparent; color: var(--station-teal); border: none; font-size: 14px; gap: 4px; }
.return:hover { text-decoration: underline; }
header p { margin-top: 6px; color: var(--desk-muted); }
.setup { gap: 14px; font-size: 15px; }
.levels { background: var(--desk-soft); border-radius: 13px; padding: 4px; gap: 3px; }
button { cursor: pointer; white-space: nowrap; }
.levels button { background: transparent; color: var(--desk-muted); border: none; border-radius: 9px; padding: 7px 16px; min-height: 39px; }
.levels button:hover { color: var(--desk-accent); }
.levels button[aria-pressed=true] { background: var(--desk-surface); color: var(--desk-accent); box-shadow: 0 2px 6px #301e1314; font-weight: 650; }
.afterword { color: var(--desk-muted); font-size: 14px; margin-top: 12px; }
.afterword button { background: none; color: var(--station-teal); border: 0; gap: 6px; min-height: 40px; }
.afterword button:hover { text-decoration: underline; text-underline-offset: 4px; }
@media(max-width: 820px) {
  .puzzle { max-width: 640px; padding-top: 12px; }
  header { margin-bottom: 12px; gap: 9px; }
  header p { font-size: 14px; }
  .setup { width: 100%; justify-content: space-between; gap: 8px; font-size: 14px; }
  .setup .station-action { padding-inline: 10px; gap: 5px; }
  .levels, .levels button { flex: 1; }
  .levels button { padding-inline: 4px; }
  .afterword { font-size: 13px; gap: 3px; }
}
@media(max-width: 380px) {
  .levels { padding: 3px; gap: 1px; }
  .setup { font-size: 13px; }
  .levels button { padding-inline: 2px; }
  .setup .station-action { padding-inline: 8px; }
  .setup .n-icon { display: none; }
}
</style>
