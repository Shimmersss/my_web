<template>
  <div class="studio" :class="{ live }">
    <header class="top">
      <div>
        <h1 class="station-title">演讲排练</h1>
        <p v-if="!live" class="document">{{ source.title }}</p>
      </div>
      <div class="actions" v-if="!live">
        <button type="button" class="link" @click="emit('close')" :disabled="asking">
          <n-icon aria-hidden="true"><ArrowBackOutline /></n-icon>{{ origin ? '返回' + origin : '更换材料' }}
        </button>
        <ScriptPicker v-if="source.file && planning && !failure && single === null" title="载入提词"
          :disabled="!pdfReady || asking" @open="attachScript" />
        <button type="button" class="link" :disabled="!sections.length || asking" @click="saveScript">
          <n-icon aria-hidden="true"><DownloadOutline /></n-icon>导出讲稿
        </button>
        <button v-if="result && planning" type="button" class="link" @click="report" :disabled="asking">回到记录</button>
      </div>
      <div v-else class="indicator" aria-live="polite">
        <span :class="{ on: recording && !paused }">{{ paused ? '已暂停' : recording ? '录音中' : '仅计时' }}</span>
        <button class="link" type="button" :disabled="finishing" @click="finish">结束排练</button>
      </div>
    </header>
    <p role="alert" class="error" v-if="failure">{{ failure }}</p>
    <p role="status" v-if="micNotice" class="status">{{ micNotice }}</p>
    <p role="status" v-if="reason" class="status">{{ reason }}</p>
    <RunReport v-if="phase === 'report'" :result="result" :previous="previous" :audio="audio" @retry="prepare" />
    <div v-else class="console" :class="{ pdf: source.file }">
      <div class="paper">
        <div v-if="current" class="pager">
          <label for="talk-section">{{ source.file ? '当前页' : '当前段' }}</label>
          <select :disabled="single !== null || asking || finishing" id="talk-section" :value="page" @change="go(Number($event.target.value))">
            <option v-for="(part, i) in sections" :key="i" :value="i">{{ i + 1 }} / {{ sections.length }}　{{ part.title }}</option>
          </select>
          <button v-if="source.file && !failure" type="button" class="link" :aria-pressed="zoomed"
            :disabled="asking" @click="zoomed = !zoomed">{{ zoomed ? '整页' : '放大' }}</button>
        </div>
        <PdfCanvasPreview v-if="source.file && !failure" ref="preview" :file="source.file" :zoom="zoomed ? 2 : 1" source presentation
          @page="onPage" @unavailable="unavailable" />
        <div v-if="current && planning" class="edit">
          <label for="talk-title">段落标题</label>
          <input type="text" id="talk-title" :maxlength="120" v-model="current.title" :disabled="asking"
            @input="markChanged" autocomplete="off" />
          <div class="note-head"><label for="talk-notes">提词</label>
            <span>{{ current.notes.length.toLocaleString('zh-CN') }} / {{ noteLimit.toLocaleString('zh-CN') }} 字符</span>
          </div>
          <textarea id="talk-notes" :disabled="asking" v-model="current.notes" :rows="source.file ? 3 : 8"
            :maxlength="noteLimit" placeholder="写下这一段的提示词，排练时会显示在这里。" @input="markChanged" />
          <p v-if="noteLimit < maxNotes" class="small">所有提词合计最多 12 万字符。</p>
        </div>
        <div v-else-if="current && live" class="prompter" tabindex="0" ref="prompter" aria-label="演讲提词">
          <h2 aria-live="polite">{{ current.title || '第 ' + (page + 1) + ' 段' }}</h2>
          <p v-if="current.notes">{{ current.notes }}</p>
        </div>
        <div v-if="planning && current && single === null && sections.length > 1" class="turns">
          <button class="link" type="button" @click="go(page - 1)" :disabled="!page || asking"><n-icon aria-hidden="true"><ChevronBackOutline /></n-icon>上一段</button>
          <button class="link" type="button" @click="go(page + 1)" :disabled="last || asking">下一段<n-icon aria-hidden="true"><ChevronForwardOutline /></n-icon></button>
        </div>
      </div>

      <aside v-if="current && planning" class="plan">
        <div class="panel-head">
          <h2>{{ single === null ? '安排时间' : '单练第 ' + (page + 1) + ' 段' }}</h2>
          <button v-if="single !== null" class="link" type="button" :disabled="asking" @click="single = null">改练整场</button>
        </div>
        <div v-if="single === null" class="distribute">
          <label for="all-minutes">总分钟数</label>
          <input id="all-minutes" v-model.number="minutes" type="number" :disabled="asking" min=".1" step=".1" max="120"
            inputmode="decimal" @input="pendingBudget = true; budgetError = ''" @keydown.enter.prevent="balance" />
          <button class="station-action" type="button" :disabled="asking" @click="balance">均分到各段</button>
        </div>
        <p v-if="single === null && pendingBudget" class="small" role="status">
          点「均分到各段」应用总时长，或
          <button type="button" class="link" @click="keepBudget">保留现有分配</button>
        </p>
        <p class="small" v-else-if="single === null">均分后，仍可逐段调整秒数。</p>
        <label class="target">本段计划
          <input aria-label="本段计划秒数" v-model.number="current.target" :disabled="asking" type="number"
            min="1" :max="maxDuration" inputmode="numeric" @input="markChanged(); keepBudget()" /> 秒
        </label>
        <div class="plan-total">
          <span>{{ single === null ? '共 ' + sections.length + ' 段' : '本次只练一段' }}</span>
          <b>{{ valid ? clock(planned) : '—' }}</b>
        </div>
        <p v-if="budgetError || !valid" class="error" role="alert">
          {{ budgetError || '每段至少 1 整秒，排练合计不超过 120 分钟。' }}
          <button v-if="invalidPage >= 0 && invalidPage !== page" type="button" class="link" @click="go(invalidPage)">检查第 {{ invalidPage + 1 }} 段</button>
        </p>
        <label v-if="micAvailable" class="mic">
          <input type="checkbox" v-model="withVoice" :disabled="asking" />
          <n-icon aria-hidden="true"><MicOutline /></n-icon>本轮录音
        </label>
        <p class="small">{{ micAvailable ? '开始时才请求麦克风权限。录音时切换窗口会暂停。最多录 10 分钟，之后继续计时。' : '此环境仅支持无声练习。录音需要在支持麦克风的安全浏览器中使用。' }}</p>
        <p v-if="audio" class="small alert">开始下一轮会清除上次录音。需要保留时，请先回到记录保存。</p>
        <button v-if="asking" type="button" class="station-action start" @click="cancelMic">取消麦克风请求</button>
        <button v-else type="button" class="station-action primary start" :disabled="!valid || !pdfReady || !!failure || pendingBudget" @click="start">
          <n-icon aria-hidden="true"><PlayOutline /></n-icon>{{ withVoice ? '开始有声排练' : '开始排练' }}
        </button>
        <p class="small keys" role="status">{{ asking ? '等待麦克风权限…' : single === null ? '整场从第一段开始，切至后台自动暂停。' : '切至后台自动暂停。' }}</p>
      </aside>

      <aside v-else-if="current && live" class="monitor">
        <div class="reading" :class="{ overtime: measured.page >= current.target }">
          <div class="metric-name"><span>第 {{ page + 1 }} 段</span><span>{{ measured.page >= current.target ? '超时' : '剩余' }}</span></div>
          <strong role="timer" aria-label="本段时间">{{ clock(Math.abs(measured.page - current.target), measured.page >= current.target ? Math.floor : Math.ceil) }}</strong>
          <progress aria-label="本段进度" :max="current.target" :value="measured.page"/>
        </div>
        <div class="total">
          <div class="metric-name"><span>{{ single === null ? '整场' : '单段' }}用时</span></div>
          <p :class="{ overtime: measured.total > planned }"><b>{{ clock(measured.total) }}</b> / {{ clock(planned) }}</p>
          <progress aria-label="本场进度" :max="planned" :value="measured.total" />
        </div>
        <p class="small keys">左右键换段，空格暂停。超时后可继续讲。</p>
      </aside>
      <div v-if="live && current" class="controls">
        <button v-if="single === null && sections.length > 1" type="button" class="station-action" :disabled="!page || finishing" @click="go(page - 1)">
          <n-icon aria-hidden="true"><ChevronBackOutline /></n-icon>上一段
        </button>
        <button type="button" class="station-action" :disabled="finishing" @click="togglePause()">
          <n-icon aria-hidden="true"><PlayOutline v-if="paused" /><PauseOutline v-else /></n-icon>{{ paused ? '继续' : '暂停' }}
        </button>
        <button v-if="last || single !== null" type="button" class="station-action primary" :disabled="finishing" @click="finish">完成排练</button>
        <button v-else type="button" class="station-action primary" @click="go(page + 1)" :disabled="finishing">
          下一段<n-icon aria-hidden="true"><ChevronForwardOutline /></n-icon>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NIcon, useMessage } from 'naive-ui'
import { ArrowBackOutline, ChevronBackOutline, ChevronForwardOutline, MicOutline, PlayOutline, PauseOutline, DownloadOutline } from '@vicons/ionicons5'
import { useLocalExport } from '@/components/study/useLocalExport'
import { useConfirmation } from '@/composables/useConfirmation'
import { clock, distribute, exportScript, maxPages, maxNotes, maxTotal, maxDuration } from './timing'
import { useRehearsal } from './useRehearsal'
import RunReport from './RunReport.vue'
import ScriptPicker from './ScriptPicker.vue'

const PdfCanvasPreview = defineAsyncComponent(() => import('@/components/PdfCanvasPreview.vue'))
const props = defineProps({ source: { type: Object, required: true }, origin: String })
const emit = defineEmits(['changed', 'close'])
const saveFile = useLocalExport()
const message = useMessage()
const confirm = useConfirmation()
const sections = ref([])
const minutes = ref(3)
const budgetError = ref('')
const pendingBudget = ref(false)
const failure = ref('')
const zoomed = ref(false)
const preview = ref()
const prompter = ref()
const pdfReady = ref(!props.source.file)
const markChanged = () => emit('changed', true)
const {
  phase, page, single, live, paused, finishing, reason, result, previous, planned, measured, audio,
  withVoice, micAvailable, micNotice, recording, asking, cancelMic,
  go, start, togglePause, finish, prepare, report
} = useRehearsal(sections, markChanged)
const current = computed(() => sections.value[page.value])
const noteLimit = computed(() => Math.min(maxNotes, maxTotal - sections.value.reduce((sum, part, i) =>
  sum + (i === page.value ? 0 : part.notes.length), 0)))
const last = computed(() => page.value === sections.value.length - 1)
const planning = computed(() => phase.value === 'plan')
const invalidPage = computed(() => sections.value.findIndex((part, i) =>
  (single.value === null || single.value === i) && (!Number.isInteger(part.target) || part.target < 1)))
const valid = computed(() => invalidPage.value === -1 && planned.value > 0 && planned.value <= maxDuration)

function loadSections(parts, duration = props.source.minutes) {
  pendingBudget.value = false
  minutes.value = duration ?? Math.max(1, Math.ceil(parts.length / 2))
  const targets = distribute(minutes.value, parts.length)
  sections.value = parts.map((part, index) => ({ ...part, target: part.target ?? targets[index] }))
}
if (props.source.sections) loadSections(props.source.sections)

async function attachScript(plan) {
  if (plan.sections.length !== sections.value.length) {
    message.warning('讲稿有 ' + plan.sections.length + ' 段，PDF 有 ' + sections.value.length + ' 页。请按每页一段准备讲稿。')
    return
  }
  if (!await confirm('按页载入提词？', '会替换当前 PDF 各页的标题、提词与计划时长。请核对文件和页序。', '载入')) return
  if (!planning.value || asking.value || single.value !== null) return
  loadSections(plan.sections, plan.minutes)
  budgetError.value = ''
  markChanged()
}

function onPage({ count, number }) {
  if (count > maxPages) {
    failure.value = '这份 PDF 超过 160 页，请更换一份较短的文件。'
    return
  }
  if (!sections.value.length) loadSections(Array.from({ length: count }, (_, i) => ({ title: '第 ' + (i + 1) + ' 页', notes: '' })))
  if (!pdfReady.value && number !== page.value + 1) {
    nextTick(() => preview.value?.showPage(page.value + 1))
    return
  }
  pdfReady.value = true
}
function unavailable() {
  failure.value = 'PDF 打开或渲染失败。请检查文件是否完整、是否加密，再更换材料。'
  if (live.value) finish()
  else if (asking.value) cancelMic()
}
watch(page, index => {
  if (pdfReady.value) preview.value?.showPage(index + 1)
  if (prompter.value) prompter.value.scrollTop = 0
}, { flush: 'post' })
watch(phase, value => {
  zoomed.value = false
  if (value === 'report' && pendingBudget.value) keepBudget()
  if (value === 'report' && props.source.file) pdfReady.value = false
})
function keepBudget() {
  const sum = sections.value.reduce((total, part) => total + Number(part.target || 0), 0)
  if (sum > 0 && sum <= maxDuration) minutes.value = Math.ceil(sum / 6) / 10
  budgetError.value = ''
  pendingBudget.value = false
}
function balance() {
  try {
    const targets = distribute(minutes.value, sections.value.length)
    sections.value.forEach((part, index) => { part.target = targets[index] })
    budgetError.value = ''
    pendingBudget.value = false
    markChanged()
  } catch (error) { pendingBudget.value = true; budgetError.value = error.message }
}
function saveScript() {
  if (pendingBudget.value) return message.warning('请先应用总时长或保留现有分配。')
  try {
    if (saveFile(exportScript(sections.value), '排练讲稿.txt')) {
      message.info('已请求保存标题、提词和时长。讲稿不含 PDF 和录音。')
    }
  } catch (error) { message.error(error.message) }
}
function keyboard(event) {
  if (!live.value || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.repeat ||
      event.target.closest('input,select,textarea,[contenteditable],header,.n-modal,.n-drawer,dialog') || document.querySelector('.n-modal,.n-drawer,dialog[open]')) return
  if (event.key === 'ArrowRight' && !last.value) go(page.value + 1)
  else if (event.key === 'ArrowLeft') go(page.value - 1)
  else if (event.key === ' ' && !event.target.closest('button,a')) togglePause()
  else return
  event.preventDefault()
}
onMounted(() => window.addEventListener('keydown', keyboard))
onBeforeUnmount(() => window.removeEventListener('keydown', keyboard))
</script>

<style scoped src="./studio.css"></style>
