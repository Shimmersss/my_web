<template>
  <div class="station-width passport">
    <header class="mast">
      <div>
        <h1 class="station-title">海岸集章册</h1>
        <p>带上出发章，沿海玩五站。把一路收集的纪念章盖在明信片上。</p>
      </div>
      <button type="button" class="station-action primary" :disabled="!ready || printing" @click="save">
        <n-icon aria-hidden="true" :size="19"><ExpandOutline v-if="native" /><DownloadOutline v-else /></n-icon>
        {{ printing ? '冲印中…' : native ? '查看大图' : '保存明信片' }}
      </button>
    </header>
    <div class="columns">
      <section class="easel" aria-label="制作明信片">
        <PrintDesk ref="printDesk" :scene="scene" :caption="messageText" :day="desk.today" :unlocked="unlocked"
          :sources="sources" :names="names" @ready="ready = $event" @change="onArrange" />
        <div class="options">
          <div class="scenes" role="group" aria-label="选择风景">
            <button v-for="option in scenery" type="button" :key="option.title" :class="option.key"
              :disabled="option.prize && !complete" :aria-pressed="scene.key === option.key"
              @click="selected = option.key">
              <n-icon aria-hidden="true" :size="17">
                <LockClosedOutline v-if="option.prize && !complete"/>
                <component v-else :is="option.icon" />
              </n-icon>
              {{ option.title }}
            </button>
          </div>
          <label for="greeting">寄语 <span>{{ caption.length }} / 22</span></label>
          <input id="greeting" v-model="caption" aria-label="明信片寄语" maxlength="22" autocomplete="off"
            :placeholder="scene.line" />
          <p role="status" class="hint">{{ result || '寄语和排版只在本页使用，成图不含账号信息。' }}</p>
        </div>
      </section>

      <section class="stops" aria-labelledby="stamp-title">
        <header class="section-title">
          <h2 id="stamp-title">沿海五站</h2>
          <span aria-live="polite"><b>{{ earned.length }}</b> / 5 枚</span>
        </header>
        <p class="instruction" v-if="!progress.available" role="alert">
          浏览器未允许读取进度。你仍可以用出发章制作明信片。
        </p>
        <p v-else class="instruction">{{ native ? '玩过后回到这里，收下刚得到的章。' : '点站名在新标签页游玩，完成后回来收章。' }}</p>
        <ol>
          <li v-for="stop in stops" :key="stop.id" :class="{ earned: has(stop) }">
            <img :src="has(stop) ? sources[stop.id] : blanks[stop.id]" alt="" width="82" height="82" />
            <div class="details">
              <router-link v-if="desk.byKey.has(stop.route)" :to="desk.byKey.get(stop.route).path"
                :target="native ? undefined : '_blank'" rel="noopener" :aria-label="'去' + stop.title">
                {{ stop.title }} <n-icon aria-hidden="true" :size="16"><ArrowForwardOutline v-if="native"/><ArrowForwardOutline v-else class="up" /></n-icon>
              </router-link>
              <span v-else>{{ stop.title }} · 暂未开放</span>
              <p v-if="has(stop)">{{ stop.done(progress.counts[stop.id]) }}</p>
              <p v-else>{{ stop.task }}</p>
            </div>
            <span v-if="has(stop)" class="received"><n-icon aria-hidden="true" :size="16"><CheckmarkCircleOutline /></n-icon>已集</span>
          </li>
        </ol>
        <div class="reward" :class="{ earned: complete }">
          <n-icon aria-hidden="true" :size="26"><SparklesOutline v-if="complete"/><GiftOutline v-else/></n-icon>
          <div>
            <h3>{{ complete ? '海湾花火已解锁' : '集齐五枚，解锁海湾花火' }}</h3>
            <p>{{ complete ? '选「花火」，去看站长猫的夏夜庆典。' : '还有 ' + (5 - earned.length) + ' 站，下一枚由你决定。' }}</p>
          </div>
        </div>
        <p class="footnote">印章来自此浏览器的休闲记录，共用设备的访客共享进度。清除站点数据会移除这些记录。</p>
      </section>
    </div>
    <dialog ref="viewer" aria-label="明信片大图" @close="release">
      <img v-if="preview" :src="preview" alt="完成的海岸明信片">
      <div>可用系统截屏保存 <button class="station-action" type="button" @click="viewer.close()">关闭大图</button></div>
    </dialog>
  </div>
</template>

<script setup>
import { computed, ref, shallowRef, onMounted, onBeforeUnmount, watch } from 'vue'
import { NIcon } from 'naive-ui'
import {
  ArrowForwardOutline, CheckmarkCircleOutline, DownloadOutline, ExpandOutline, GiftOutline,
  LockClosedOutline, MoonOutline, SnowOutline, SparklesOutline, SunnyOutline, PartlySunnyOutline
} from '@vicons/ionicons5'
import { useWorkbench } from '@/stores/workbench'
import { useThemeStore } from '@/stores/theme'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { useLocalExport } from '@/components/study/useLocalExport'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import sea from '@/assets/images/post-game/day.webp'
import sunset from '@/assets/images/station/sunset.webp'
import moon from '@/assets/images/station/midnight.webp'
import winter from '@/assets/images/puzzle/winter.webp'
import fireworks from '@/assets/images/passport/fireworks.webp'
import PrintDesk from './PrintDesk.vue'
import { ids } from './card'
import { isProgressKey, readProgress } from './progress'
import { stampSvg } from './stamps'

const desk = useWorkbench()
const native = isShimmerAndroid()
const saveFile = useLocalExport()
const printDesk = ref(null)
const progress = shallowRef(readProgress())
const has = stop => progress.value.counts[stop.id] > 0
const stops = [
  { id: 'post', title: '海风投递', route: 'PostGame', task: '完成一次普通投递', done: n => '已送达 ' + n + ' / 12 站' },
  { id: 'puzzle', title: '风景拼图', route: 'Puzzle', task: '拼好任意一幅内置风景', done: n => '已拼好 ' + n + ' / 6 幅' },
  { id: 'sky', title: '海边天文台', route: 'Observatory', task: '完成一次连星挑战', done: n => '已点亮 ' + n + ' / 8 组星星' },
  { id: 'chess', title: '海湾棋桌', route: 'Chess', task: '解出一道一步将死', done: n => '已解开 ' + n + ' / 8 道残局' },
  { id: 'island', title: '口袋海岛', route: 'Island', task: '动手改造海岛，留下存档', done: () => '已有一座自己的岛' }
]
const names = { arrival: '出发章', post: '邮差章', puzzle: '风景章', sky: '观星章', chess: '骑士章', island: '海岛章' }
const art = (id, color) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(stampSvg(id, color))
const sources = Object.fromEntries(ids.map(id => [id, art(id, true)]))
const blanks = Object.fromEntries(stops.map(({ id }) => [id, art(id, false)]))
const earned = computed(() => stops.filter(has))
const complete = computed(() => earned.value.length === stops.length)
const unlocked = computed(() => ['arrival', ...earned.value.map(stop => stop.id)])
const scenery = [
  { key: 'blue', title: '晴海', url: sea, icon: SunnyOutline, line: '愿下一站，也有好风景。' },
  { key: 'sunset', title: '晚霞', url: sunset, icon: PartlySunnyOutline, line: '橘子色的傍晚，等一班慢车。' },
  { key: 'night', title: '月夜', url: moon, icon: MoonOutline, line: '回去的路上，带着一口袋星星。' },
  { key: 'snow', title: '初雪', url: winter, icon: SnowOutline, line: '寄一场雪，给远方的你。' },
  { key: 'festival', title: '花火', url: fireworks, icon: SparklesOutline, line: '去海边吧，今晚有烟花。', prize: true }
]
const selected = ref(useThemeStore().isDark ? 'night' : 'blue')
const scene = computed(() => scenery.find(entry => entry.key === selected.value && (!entry.prize || complete.value)) || scenery[0])
const caption = ref('')
const messageText = computed(() => caption.value.trim() || scene.value.line)
const arranged = ref(false)
const ready = ref(false)
const printing = ref(false)
const result = ref('')
const viewer = ref()
const preview = ref('')
let stopped = false
let revision = 0
useLeaveCheck(() => arranged.value || !!caption.value.trim(), '寄语和印章排版没有自动保存。离开前请确认已留好明信片。')

function changed() {
  revision++
  result.value = ''
}
function onArrange(dirty) {
  arranged.value = dirty
  changed()
}
function refresh() {
  if (!document.hidden) progress.value = readProgress()
}
function sync(event) { if (isProgressKey(event.key)) refresh() }
watch(complete, value => { if (!value && selected.value === 'festival') selected.value = 'blue' })
watch([caption, scene, () => desk.today, () => unlocked.value.join(',')], changed)
onMounted(() => {
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
})
function release() {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
}
async function save() {
  if (!ready.value || printing.value) return
  const day = desk.today
  const snapshot = revision
  printing.value = true
  result.value = ''
  try {
    const image = await printDesk.value.print()
    if (stopped) return
    if (native) {
      preview.value = URL.createObjectURL(image)
      viewer.value.showModal()
    } else if (saveFile(image, '海岸集章册-' + day + '.png') && snapshot === revision) {
      result.value = '已请求保存 1620 × 1080 明信片，请核对本机文件。'
    }
  } catch {
    release()
    result.value = '这次没有生成明信片，请放下印章，等图片加载完后再试。'
  } finally { printing.value = false }
}
onBeforeUnmount(() => {
  stopped = true
  window.removeEventListener('storage', sync)
  window.removeEventListener('pageshow', refresh)
  document.removeEventListener('visibilitychange', refresh)
  release()
})
</script>

<style scoped src="./passport.css"></style>
