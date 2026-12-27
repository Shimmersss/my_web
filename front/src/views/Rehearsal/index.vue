<template>
  <div class="station-width rehearsal">
    <template v-if="!source">
      <StudyBanner :image="theme.isDark ? night : day" title="演讲排练" intro="打开一份 PDF 或写下讲稿，给每一段分配时间。讲完看哪里超时，也能录下来逐段回听。"
        privacy="材料和录音只在本页使用">
        <button class="station-action primary" type="button" @click="picker.click()">
          <n-icon aria-hidden="true" :size="19"><FolderOpenOutline /></n-icon>打开本地 PDF
        </button>
        <button class="station-action" type="button" @click="open(demo)">
          <n-icon aria-hidden="true" :size="17"><PlayOutline /></n-icon>试讲 3 分钟
        </button>
      </StudyBanner>
      <input ref="picker" hidden type="file" accept=".pdf,application/pdf" aria-label="选择排练 PDF" @change="pick" />
      <p v-if="fileError" class="error" role="alert">{{ fileError }}</p>
      <section class="compose">
        <div>
          <h2>用自己的讲稿</h2>
          <p>用空行分段。每段第一行作为标题，下面写提示词或正文。也可打开 TXT 文件，恢复导出的提词和时长。</p>
          <ScriptPicker title="打开讲稿" @open="open" />
          <p class="note">还没想好怎么讲？<router-link to="/mind-map">先画一张导图</router-link>，每个主分支可以直接变成一段讲稿。</p>
        </div>
        <form @submit.prevent="openScript">
          <textarea ref="input" v-model="script" rows="6" aria-label="分段讲稿" :placeholder="placeholder"/>
          <p role="alert" class="error" v-if="parseError && script.trim()">{{ parseError }}</p>
          <div class="compose-end">
            <small>{{ count ? count + ' 段 · ' : '' }}{{ script.length.toLocaleString('zh-CN') }} 字符</small>
            <button class="station-action primary" type="submit" :disabled="!script.trim() || !!parseError">安排时间<n-icon aria-hidden="true" :size="18"><ArrowForwardOutline /></n-icon></button>
          </div>
        </form>
      </section>
      <p class="help">支持 50 MB、160 页以内的未加密 PDF，纯文字最多 160 段、12 万字符。录音默认关闭，随时可以只计时。</p>
    </template>
    <RehearsalStudio v-else :source="source" :origin="seed?.origin" @close="close" @changed="changed = $event" />
  </div>
</template>

<script setup>
import { ref, computed, shallowRef, nextTick } from 'vue'
import { NIcon } from 'naive-ui'
import { FolderOpenOutline, PlayOutline, ArrowForwardOutline } from '@vicons/ionicons5'
import { useThemeStore } from '@/stores/theme'
import { useConfirmation } from '@/composables/useConfirmation'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'
import StudyBanner from '@/components/study/StudyBanner.vue'
import day from '@/assets/images/study/rehearsal.webp'
import night from '@/assets/images/study/rehearsal-night.webp'
import RehearsalStudio from './RehearsalStudio.vue'
import ScriptPicker from './ScriptPicker.vue'
import { parseScript, demo } from './timing'

const props = defineProps({ seed: Object })
const emit = defineEmits(['return'])
const theme = useThemeStore()
const picker = ref()
const input = ref()
const script = ref('')
const placeholder = '开场，抛出一个问题\n用一张海边的照片引入。\n\n第二段，讲观察结果\n先说结论，再给出证据。'
const source = shallowRef(props.seed || null)
const changed = ref(false)
const fileError = ref('')
const draft = computed(() => {
  if (!script.value.trim()) return {}
  try { return { plan: parseScript(script.value) } }
  catch (error) { return { error: error.message } }
})
const count = computed(() => draft.value.plan?.sections.length)
const parseError = computed(() => draft.value.error)
const confirm = useConfirmation()
useLeaveCheck(() => changed.value || !!script.value.trim(), '排练稿、用时记录和录音不会自动保存。离开前可先导出。')

function top() {
  nextTick(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  })
}
function open(plan) {
  changed.value = false
  fileError.value = ''
  source.value = plan
  top()
}
function openScript() {
  if (draft.value.plan) open(draft.value.plan)
  else input.value?.focus()
}
function pick(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!file.size || file.size > 50 * 1024 * 1024) {
    fileError.value = '请选一份不超过 50 MB 的非空 PDF。'
    return
  }
  open({ file, title: file.name })
}
async function close() {
  if (changed.value && !await confirm('离开排练？', '这轮的用时、录音和提词修改会清空。', '离开', '继续排练')) return
  changed.value = false
  if (props.seed) return emit('return')
  source.value = null
  top()
}
</script>

<style scoped>
.rehearsal { padding: 12px 0 54px; min-height: calc(100vh - 175px); }
.compose { display: grid; grid-template-columns: minmax(210px, .75fr) minmax(320px, 1.65fr); gap: clamp(26px, 4vw, 64px); }
h2 { font: 600 25px/1.45 var(--station-serif); margin: 3px 0 12px; }
p, small { color: var(--desk-muted); line-height: 1.75; }
.note { margin-top: 8px; }
a { color: var(--station-teal); font-weight: 600; }
textarea {
  display: block; width: 100%; font: inherit; font-size: 16px; color: var(--desk-text); line-height: 1.75; padding: 15px 20px;
  resize: vertical; background: var(--desk-surface); border-radius: var(--desk-radius); border: 1px solid var(--desk-border); min-height: 135px;
}
.compose-end { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
small { font-size: 13px; }
.help { margin-top: 24px; font-size: 14px; }
.error { color: var(--desk-accent); margin: 10px 0; }
@media (max-width: 740px) {
  .rehearsal { padding-top: 5px; }
  .compose { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  h2 { font-size: 22px; margin: 0 0 6px; }
  p { font-size: 14px; }
  .note { margin-top: 6px; }
  textarea { padding: 12px 14px; }
  .station-action { padding-inline: 12px; font-size: 14px; }
}
</style>
