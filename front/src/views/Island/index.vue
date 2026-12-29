<template>
  <component v-if="view" :is="view" :seed="puzzleSeed" @return="back"/>
  <div v-else class="station-width island" @keydown="historyKeys">
    <header class="heading">
      <div>
        <h1 class="station-title">口袋海岛</h1>
        <p>画一片浅滩，种一座森林，再等潮水漫过海岸。</p>
      </div>
      <div class="actions">
        <button type="button" class="station-action undo" aria-label="撤销" title="撤销 (Ctrl + Z)"
          :disabled="!undoable" @click="historyStep('undo')"><n-icon aria-hidden="true" size="20"><ArrowUndoOutline/></n-icon><span>撤销</span></button>
        <button type="button" class="station-action redo" aria-label="重做" title="重做 (Ctrl + Shift + Z)"
          :disabled="!redoable" @click="historyStep('redo')"><n-icon aria-hidden="true" size="20"><ArrowRedoOutline/></n-icon><span>重做</span></button>
        <button type="button" ref="saveButton" class="station-action primary save" :disabled="preparing || opening" @click="makePrint">
          <n-icon aria-hidden="true" size="19"><DownloadOutline/></n-icon>{{ preparing ? '生成中…' : opening ? '打开中…' : native ? '查看岛图' : '保存岛图' }}
        </button>
      </div>
    </header>

    <div class="workspace">
      <MapCanvas ref="map" :world="world" :stats="stats" :tool="tool" :radius="radius" :play="playing && !photo"
        @commit="commit" @message="notice = $event" @select="select"/>
      <section class="palette" aria-labelledby="tools-title">
        <div class="tools-top">
          <h2 id="tools-title">造岛工具</h2>
          <button type="button" class="motion" @click="playing = !playing">
            <n-icon aria-hidden="true" size="15"><Pause v-if="playing"/><Play v-else/></n-icon>{{ playing ? '暂停动效' : '开启动效' }}
          </button>
        </div>
        <div class="tools">
          <button v-for="(brush, i) in tools" :key="brush.id" type="button" class="tool"
            :aria-pressed="tool.id === brush.id" :title="brush.label + '（' + ((i + 1) % 10) + '）'" @click="select(brush)">
            <IslandIcon :name="brush.id"/>{{ brush.label }}
          </button>
        </div>
        <p class="hint" role="status">{{ notice || tool.hint }}</p>
        <div class="brush-size">
          <span id="brush-title">笔刷大小</span>
          <div class="choices" role="group" aria-labelledby="brush-title">
            <button type="button" v-for="(size, i) in sizes" :key="size" :aria-pressed="radius === size"
              :disabled="tool.fixed" @click="radius = size; notice = ''">
              <i :style="{ width: (7 + i * 4) + 'px' }" aria-hidden="true"></i>{{ ['小', '中', '大'][i] }}
            </button>
          </div>
        </div>
        <div class="tide-panel">
          <div class="tide-head">
            <label for="sea-level">潮位</label>
            <output for="sea-level">{{ tideLabel }}</output>
          </div>
          <input id="sea-level" type="range" :min="-tideLimit" :max="tideLimit" :value="tide" :aria-valuetext="tideLabel"
            @input="tide = Number($event.target.value)" @change="applyTide(tide)" @blur="applyTide(tide)"/>
          <div class="tide-actions">
            <button type="button" @click="applyTide(-tideLimit)">退潮</button>
            <button type="button" @click="applyTide(0)">平潮</button>
            <button type="button" @click="applyTide(tideLimit)">涨潮</button>
          </div>
        </div>
        <div class="skies choices" role="group" aria-label="海岛光景">
          <button v-for="(sky, i) in skies" :key="sky" type="button" :aria-pressed="world.sky === i" @click="setSky(i)">
            <n-icon aria-hidden="true" size="18"><SunnyOutline v-if="!i"/><PartlySunnyOutline v-else-if="i === 1"/><MoonOutline v-else/></n-icon>
            {{ sky }}
          </button>
        </div>
      </section>

      <form class="seed-row" @submit.prevent="generate()">
        <label for="island-seed">海图种子</label>
        <div class="seed-input">
          <input ref="seedInput" id="island-seed" v-model="seed" maxlength="20" autocomplete="off" spellcheck="false"
            aria-describedby="seed-note" @keydown.enter="submitSeed" @focus="$event.target.select()"/>
          <button type="button" aria-label="复制当前海图种子" title="复制当前海图种子" @click="copySeed">
            <n-icon aria-hidden="true" size="18"><CopyOutline/></n-icon>
          </button>
        </div>
        <button type="submit" class="shuffle"><n-icon aria-hidden="true" size="18"><ShuffleOutline/></n-icon>{{ newSeed ? '生成' : '换一座' }}</button>
        <span class="area">{{ stats.islands }} 座岛 · 陆地 {{ stats.percent }}%</span>
      </form>
    </div>

    <div v-if="conflict" class="conflict" role="alert">
      <span>另一页的存档有变动。本页编辑已暂停自动保存。</span>
      <button type="button" class="station-action" @click="adopt">载入存档</button>
      <button type="button" class="station-action" @click="save(true)">用本页覆盖</button>
    </div>
    <p v-else-if="!durable || damaged" role="alert" class="warn">{{ durable ? '本机存档无法读取，已打开初始岛屿。下一笔将存为新作品。' : '浏览器无法保存进度，作品仅在本页有效，请及时保存岛图。' }}</p>

    <section class="guests" aria-labelledby="guest-title">
      <header>
        <h2 id="guest-title">海岛来客</h2>
        <p>满足条件就会现身，潮水淹没的物件暂不计数。</p>
      </header>
      <div class="guest-list">
        <article v-for="visitor in stats.guests" :key="visitor.id" class="guest" :class="{ here: visitor.count >= visitor.goal }">
          <IslandIcon :name="visitor.id" />
          <div>
            <h3>{{ visitor.name }}<span v-if="visitor.count >= visitor.goal">已到访</span></h3>
            <div class="meter"><span>{{ visitor.need }}</span><b>{{ visitor.count }} / {{ visitor.goal }}</b></div>
            <progress :value="Math.min(visitor.count, visitor.goal)" :max="visitor.goal" :aria-label="visitor.name + '到访进度'"/>
          </div>
        </article>
      </div>
    </section>

    <section class="files" aria-labelledby="files-title">
      <div>
        <h2 id="files-title">海岛存档</h2>
        <p id="seed-note">输入种子，按回车重现初始岛屿。导出存档可带走所有编辑，在另一台设备继续造岛。</p>
        <p v-if="fileNote" class="file-note" role="status">{{ fileNote }}</p>
      </div>
      <div class="file-actions">
        <button class="station-action" type="button" @click="exportMap"><n-icon aria-hidden="true" size="19"><DownloadOutline/></n-icon>导出存档</button>
        <button class="station-action" type="button" :disabled="loading" @click="fileInput.click()">
          <n-icon aria-hidden="true" size="19"><FolderOpenOutline/></n-icon>读取存档
        </button>
        <input ref="fileInput" type="file" hidden accept=".json,application/json" aria-label="选择海岛存档" @change="readMap"/>
      </div>
    </section>

    <footer class="footnotes">
      <p>{{ durable ? '最近一座岛的编辑保存在此浏览器。' : '' }}换岛和读取存档都可撤销，刷新会清空撤销记录。</p>
      <p id="island-keys">选中画布后用方向键移动，按住 Shift 加速，空格或回车绘制，Esc 取消这一笔。数字 1 至 0 依次选择工具。</p>
      <p>连成一片的陆地达到 24 格才算一座岛。涨潮只会暂时淹没物件，挖水和清理会移除它们。</p>
    </footer>

    <dialog ref="print" aria-labelledby="print-title" @close="closePrint">
      <header><h2 id="print-title">{{ world.seed }}</h2>
        <button type="button" class="close" autofocus aria-label="关闭岛图" @click="print.close()">
          <n-icon aria-hidden="true" size="23"><CloseOutline/></n-icon>
        </button>
      </header>
      <img v-if="photo" :src="photo" :alt="world.seed + '海岛全景'" width="1440" height="960"/>
      <footer>
        <p v-if="native">可用系统截屏，或导出存档后在浏览器生成 PNG。</p>
        <p v-else>1440 × 960<span> · 可长按保存</span></p>
        <button class="station-action jigsaw" type="button" :disabled="opening" @click="startPuzzle">
          <n-icon aria-hidden="true" size="19"><ExtensionPuzzleOutline/></n-icon>拼这座岛
        </button>
        <a v-if="!native" class="station-action primary" :href="photo" :download="world.seed + '.png'">下载 PNG</a>
      </footer>
    </dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { useStudyView } from '@/components/study/useStudyView'
import { useLocalExport } from '@/components/study/useLocalExport'
import { isShimmerAndroid } from '@/utils/androidBridge'
import {
  ArrowRedoOutline, ArrowUndoOutline, CloseOutline, CopyOutline, DownloadOutline, ExtensionPuzzleOutline, FolderOpenOutline, MoonOutline,
  PartlySunnyOutline, Pause, Play, ShuffleOutline, SunnyOutline
} from '@vicons/ionicons5'
import IslandIcon from './IslandIcon.vue'
import MapCanvas from './MapCanvas.vue'
import { nextSeed, restore, serialize, validSeed } from './album'
import { sizes, tools } from './brush'
import { createIsland, skies, survey, tideLimit } from './world'
import { useAlbum } from './useAlbum'

const { view, seed: puzzleSeed, opening, launch, back } = useStudyView()
const saveButton = ref(null)
const saveFile = useLocalExport()
const native = isShimmerAndroid()
const { current, undoable, redoable, durable, conflict, damaged, change, loadOther, save } = useAlbum()
const map = ref(null)
const tool = shallowRef(tools[0])
const radius = ref(6)
const tide = ref(current.value.tide)
const seed = ref(current.value.seed)
const seedInput = ref(null)
const notice = ref('')
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const playing = ref(!reduced.matches)
const world = computed(() => tide.value === current.value.tide ? current.value : { ...current.value, tide: tide.value })
const stats = computed(() => survey(world.value))
const tideLabel = computed(() => tide.value === 0 ? '平潮' : tide.value < 0 ? '退潮 ' + tide.value : '涨潮 +' + tide.value)
const newSeed = computed(() => seed.value.trim() !== current.value.seed)
watch(current, next => { tide.value = next.tide; seed.value = next.seed })

function select(brush) {
  tool.value = brush
  notice.value = ''
}
function commit(next) {
  const before = stats.value.guests
  change('commit', next)
  const arrival = stats.value.guests.find((v, i) => v.count >= v.goal && before[i].count < v.goal)
  notice.value = arrival ? arrival.name + '来啦！到岛上找一找。' : ''
}
function historyStep(action) {
  change(action)
  notice.value = action === 'undo' ? '已撤销上一步。' : '已重做上一步。'
}
function historyKeys(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.target instanceof HTMLInputElement || photo.value) return
  const key = event.key.toLowerCase()
  if (key !== 'z' && key !== 'y') return
  event.preventDefault()
  const redo = key === 'y' || event.shiftKey
  if (redo ? redoable.value : undoable.value) historyStep(redo ? 'redo' : 'undo')
}
function applyTide(level) {
  if (current.value.tide === level) return
  tide.value = level
  commit({ ...current.value, tide: level })
  notice.value = '潮水只会暂时淹没物件，退潮后就能再见。'
}
function setSky(sky) {
  if (sky !== current.value.sky) commit({ ...current.value, sky })
}
function submitSeed(event) {
  if (event.isComposing) return
  event.preventDefault()
  if (!event.repeat) generate(true)
}
function generate(replay = false) {
  const name = replay || newSeed.value ? seed.value.trim() : nextSeed(current.value.seed)
  if (!validSeed(name)) {
    notice.value = '种子限 1 至 20 字，支持文字、数字、空格和 · _ -。'
    seedInput.value.focus()
    return
  }
  commit(createIsland(name))
  notice.value = '新岛已生成。点撤销可回到上一座。'
}
async function copySeed() {
  const original = current.value.seed
  try {
    await navigator.clipboard.writeText(original)
    notice.value = '已复制种子，只重现初始岛屿。'
  } catch {
    if (!seedInput.value) return
    seed.value = original
    await nextTick()
    seedInput.value?.select()
    notice.value = '请手动复制已选中的种子。'
  }
}
function adopt() {
  notice.value = loadOther() ? '已载入另一页的存档。' : '没有可用的存档，仍保留本页。'
}

const fileInput = ref(null)
const fileNote = ref('')
const loading = ref(false)
function exportMap() {
  if (saveFile(serialize(current.value), '口袋海岛.json', 'application/json')) fileNote.value = '已请求保存可编辑的海岛存档，请核对本机文件。'
}
async function readMap(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || loading.value) return
  if (file.size > 40000) {
    fileNote.value = '文件太大，请选择口袋海岛导出的 JSON 存档。'
    return
  }
  const before = current.value
  loading.value = true
  try {
    const next = restore(await file.text())
    if (!fileInput.value) return
    if (!next) fileNote.value = '未能识别这份存档，原岛屿保持不变。'
    else if (current.value !== before) fileNote.value = '海岛有新编辑，请重新选择存档。'
    else {
      commit(next)
      fileNote.value = '已载入「' + next.seed + '」，可撤销回到原岛屿。'
      map.value.focusMap()
    }
  } catch {
    fileNote.value = '无法读取文件，请重新选择。'
  } finally { loading.value = false }
}

const print = ref(null)
const photo = ref('')
let image
const preparing = ref(false)
async function makePrint() {
  if (preparing.value || photo.value) return
  preparing.value = true
  try {
    const source = world.value
    const blob = await map.value.png()
    if (!print.value) return
    if (world.value !== source) {
      notice.value = '海岛刚刚有改动，请再保存一次。'
      return
    }
    image = blob
    photo.value = URL.createObjectURL(blob)
    print.value.showModal()
  } catch {
    closePrint()
    notice.value = '未能生成岛图，请稍后重试。'
  } finally { preparing.value = false }
}
function closePrint() {
  if (photo.value) URL.revokeObjectURL(photo.value)
  photo.value = ''
  image = null
}
async function startPuzzle() {
  if (!image || opening.value) return
  const source = { origin: '海岛', title: '我的海岛', photo: image }
  print.value.close()
  closePrint()
  await launch(() => import('@/views/Puzzle/index.vue'), source, saveButton)
}
function syncMotion() { playing.value = !reduced.matches }
onMounted(() => reduced.addEventListener('change', syncMotion))
onBeforeUnmount(() => {
  reduced.removeEventListener('change', syncMotion)
  closePrint()
})
</script>
<style scoped src="./island.css"></style>
