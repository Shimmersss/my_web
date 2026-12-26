<template>
  <div class="image-studio">
    <header class="studio-heading">
      <div><h1>GPT 生图</h1><span>写下画面，或上传参考图继续创作。</span></div>
      <router-link class="station-action tasks-return" to="/tasks">我的任务</router-link>
    </header>

    <section class="studio-grid">
      <aside class="control-panel">
        <div class="mode-tabs" role="group" aria-label="创作方式">
          <button :aria-pressed="form.mode === 'GENERATE'" :class="{ active: form.mode === 'GENERATE' }" @click="setMode('GENERATE')">文生图</button>
          <button :aria-pressed="form.mode === 'EDIT'" :class="{ active: form.mode === 'EDIT' }" @click="setMode('EDIT')">参考图编辑</button>
        </div>

        <label class="field"><span>描述你想要的画面</span>
          <n-input v-model:value="form.prompt" ref="promptInput" :input-props="{ 'aria-label': '描述你想要的画面' }" type="textarea" :maxlength="4000" show-count :autosize="{ minRows: 7, maxRows: 13 }" placeholder="例如：一张克制的杂志封面插画，晨雾中的未来城市，暖金色光线……" />
        </label>

        <div v-if="form.mode === 'EDIT'" class="reference-box">
          <div v-if="parentTask" class="selected-parent">
            <img :src="previewUrl(parentTask.taskId)" alt="历史参考图" />
            <div><strong>沿用历史结果</strong><span>{{ shortPrompt(parentTask.prompt) }}</span></div>
            <button @click="clearReference">移除</button>
          </div>
          <div v-else class="upload-drop" :class="{ dragging }" :aria-busy="checking"
            @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="selectFiles">
            <input type="file" hidden multiple ref="picker" accept="image/png,image/jpeg" aria-label="选择参考图片" @change="selectFiles" />
            <div v-if="localReferences.length" class="reference-previews">
              <figure v-for="(item, index) in localReferences" :key="item.url">
                <img :src="item.url" :alt="`参考图 ${index + 1}`" />
                <button type="button" :aria-label="`移除参考图 ${index + 1}`" :disabled="checking" @click="removeReference(index)">×</button>
                <figcaption>参考 {{ index + 1 }}</figcaption>
              </figure>
            </div>
            <button type="button" v-if="localReferences.length < 4" :disabled="checking" class="choose-reference" @click="picker.click()">
              {{ checking ? '正在检查图片…' : dragging ? '松开以加入图片' : localReferences.length ? '继续添加参考图' : '选择或拖入 1–4 张参考图' }}
            </button>
            <span>PNG 或 JPEG，每张最多 20 MB、1600 万像素，合计最多 40 MB。</span>
          </div>
        </div>

        <button type="button" v-if="undo" class="undo" @click="undoExample">撤销示例</button>
        <div class="option-row">
          <label class="field compact"><span>画幅</span><n-select v-model:value="form.size" :options="sizeOptions" /></label>
          <label class="field compact"><span>质量</span><n-select v-model:value="form.quality" :options="qualityOptions" /></label>
        </div>
        <div class="cost-line"><span>{{ auth.isRoot ? '管理员 · 全站只读审计' : '余额 ' + auth.credits + ' 积分' }} · 1 张 PNG</span><strong>{{ auth.isRoot ? '免费' : `${costs[form.quality] ?? fallbackCosts[form.quality]} 积分` }}</strong></div>
        <n-button type="primary" size="large" block :loading="submitting" :disabled="!canSubmit" @click="submit">开始生成</n-button>
        <p v-if="error" class="safe-error" role="alert">{{ error }}</p>
      </aside>

      <section ref="resultPanel" class="result-panel">
        <div v-if="current?.status === 'completed'" class="result-ready">
          <img :src="resultUrl(current.taskId)" :alt="current.prompt" />
          <div class="result-actions">
            <n-button @click="download(current)">下载 PNG</n-button>
            <n-button @click="browse">浏览灵感</n-button>
            <n-button v-if="isOwnTask(current)" @click="regenerate(current)">重新生成</n-button>
            <n-button v-if="isOwnTask(current)" type="primary" @click="continueEdit(current)">作为参考继续编辑</n-button>
          </div>
        </div>
        <div v-else-if="current && isActive(current)" class="result-empty busy" role="status">
          <div class="orbit"><i></i></div>
          <h2>{{ current.status === 'queued' ? '正在排队' : '正在生成' }}</h2>
          <p>{{ current.status === 'queued' && current.queuePosition ? `前方还有 ${Math.max(0, current.queuePosition - 1)} 个任务` : '可以离开此页，稍后从「我的任务」查看进度。' }}</p>
          <p v-if="connectionIssue">{{ connectionIssue }}</p>
          <n-button v-if="connectionIssue" @click="watchTask(current.taskId)">重新连接</n-button>
          <n-button v-if="isOwnTask(current)" :loading="cancelling" type="error" secondary @click="cancelCurrent">取消本次任务</n-button>
        </div>
        <div v-else-if="current && ['failed','cancelled'].includes(current.status)" class="result-empty" role="status">
          <h2>{{ current.status === 'cancelled' ? '任务已取消' : '这次没有生成图片' }}</h2>
          <p>{{ current.error }}</p>
          <p v-if="current.refundPending">积分返还仍待处理，请稍后核对账户记录。</p>
          <n-button secondary @click="browse">浏览灵感</n-button>
          <n-button v-if="isOwnTask(current)" secondary @click="regenerate(current)">重新编辑描述</n-button>
        </div>
        <InspirationAlbum v-else :append="Boolean(form.prompt.trim())" @use="applyExample" />
      </section>
    </section>

    <section class="history-section">
      <div class="history-heading"><div><h2>{{ auth.isRoot ? '全站最近创作' : '我的最近创作' }}</h2></div><n-button quaternary :loading="loadingHistory" @click="loadHistory">刷新</n-button></div>
      <p v-if="historyError" class="safe-error" role="alert">{{ historyError }}</p>
      <div v-if="history.length" class="history-grid">
        <article v-for="task in history" :key="task.taskId" class="history-card" :class="{ selected: current?.taskId === task.taskId }">
          <button class="history-open" type="button" :disabled="submitting" :aria-label="'查看创作 ' + shortPrompt(task.prompt)" :aria-pressed="current?.taskId === task.taskId" @click="selectTask(task)"></button>
          <div class="thumb"><img v-if="task.status === 'completed'" :src="previewUrl(task.taskId)" :alt="task.prompt" /><span v-else>{{ task.refundPending ? '返还待处理' : statusText(task.status) }}</span></div>
          <div class="card-copy"><small>{{ task.mode === 'EDIT' ? `编辑${task.parentTaskId ? ' · 继承 ' + task.parentTaskId.slice(0, 6) : ''}` : '文生图' }} · {{ qualityLabels[task.quality] || task.quality }}<template v-if="auth.isRoot && !isOwnTask(task)"> · 用户 #{{ task.userId }}</template></small><p>{{ shortPrompt(task.prompt) }}</p></div>
          <button v-if="isOwnTask(task) && !task.refundPending && !isActive(task)" class="delete-button" :disabled="deleting || submitting" title="删除" aria-label="删除这条创作" @click.stop="remove(task)">×</button>
        </article>
      </div>
      <p v-else-if="!historyError" class="empty-history" role="status">{{ loadingHistory ? '正在读取创作记录…' : '还没有历史作品，从第一张开始吧。' }}</p>
    </section>

    <section class="history-section presentation-gallery">
      <div class="history-heading"><div><h2>PPT / HTML 演示生图</h2><small>每账号保留 {{ presentationRetention.maxPerUser || 20 }} 张；{{ auth.isRoot ? 'root 可审计全站素材' : '仅显示本人素材' }}</small></div><n-button quaternary :loading="loadingPresentationAssets" @click="loadPresentationAssets">刷新</n-button></div>
      <p v-if="assetsError" class="safe-error" role="alert">{{ assetsError }}</p>
      <div v-if="presentationAssets.length" class="history-grid">
        <article v-for="asset in presentationAssets" :key="asset.assetId" class="history-card">
          <div class="thumb"><img :src="presentationPreviewUrl(asset.assetId)" :alt="asset.slideTitle || '演示生图'" /></div>
          <div class="card-copy"><small>{{ asset.outputFormat?.toUpperCase() }} · 第 {{ asset.slideIndex }} 页<template v-if="auth.isRoot && Number(asset.userId) !== Number(auth.user?.id)"> · 用户 #{{ asset.userId }}</template></small><p>{{ asset.slideTitle || '演示视觉素材' }}</p><a :href="presentationResultUrl(asset.assetId)" download @click.prevent="downloadPresentationAsset(asset)">下载 PNG</a></div>
          <button v-if="Number(asset.userId) === Number(auth.user?.id)" class="delete-button" :disabled="deleting" title="删除" aria-label="删除这张素材" @click="removePresentationAsset(asset)">×</button>
        </article>
      </div>
      <p v-else-if="!assetsError" class="empty-history" role="status">{{ loadingPresentationAssets ? '正在读取演示图片…' : '尚无已交付演示的 GPT 图片。' }}</p>
    </section>
  </div>
</template>

<script setup>
import { useConfirmation } from '@/composables/useConfirmation'
import InspirationAlbum from './InspirationAlbum.vue'
import { useRoute } from 'vue-router'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { NButton, NInput, NSelect, useMessage } from 'naive-ui'
import { createTaskPoller } from '@/utils/taskPoller'
import { requestChannel } from '@/utils/requestChannel'
import { useImageReferences } from './useImageReferences'
import { useAuthStore } from '@/stores/auth'
import { downloadUrl } from '@/utils/androidBridge'
import {
  createImageGenerationTask, getImageGenerationStatus, deleteImageGenerationTask, cancelImageGenerationTask, getRecentImageGenerations,
  imageGenerationPreviewUrl, imageGenerationResultUrl, imageGenerationStreamUrl,
  deletePresentationImageAsset, getPresentationImageAssets, presentationImagePreviewUrl, presentationImageResultUrl
} from '@/api'

const auth = useAuthStore()
const message = useMessage()
const confirmAction = useConfirmation()
const form = reactive({ prompt: '', mode: 'GENERATE', size: '1024x1024', quality: 'medium', referenceFiles: [], parentTaskId: '' })
const promptInput = ref(null)
const previousPrompt = ref(null)
const undo = computed(() => previousPrompt.value?.filled === form.prompt && previousPrompt.value?.size === form.size)
const scrollBehavior = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
function applyExample(item) {
  const append = Boolean(form.prompt.trim())
  const next = append ? form.prompt + '\n' + item.finish : item.prompt + item.finish
  if (next.length > 4000) { message.warning('追加后将超过 4000 个字符，请先精简描述。'); return }
  previousPrompt.value = {
    text: form.prompt, oldSize: form.size, filled: next, size: append ? form.size : item.size
  }
  form.prompt = next
  form.size = previousPrompt.value.size
  nextTick(() => {
    promptInput.value?.focus()
    document.querySelector('.image-studio .control-panel')?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  })
}

function undoExample() {
  if (!undo.value) return
  form.prompt = previousPrompt.value.text
  form.size = previousPrompt.value.oldSize
  previousPrompt.value = null
}
const current = ref(null)
const resultPanel = ref(null)
const history = ref([])
const costs = ref({})
const submitting = ref(false)
const loadingHistory = ref(false)
const error = ref('')
const presentationAssets = ref([])
const presentationRetention = ref({ maxPerUser: 20, maxTotal: 100 })
const loadingPresentationAssets = ref(false)
const connectionIssue = ref('')
const historyError = ref('')
const assetsError = ref('')
const cancelling = ref(false)
const deleting = ref(false)
const { picker, checking, dragging, localReferences, clearReference, selectFiles, removeReference } = useImageReferences(form, message)
let eventSource = null
const route = useRoute()
const lifetime = new AbortController()
const recentRequests = requestChannel(lifetime.signal)
const assetRequests = requestChannel(lifetime.signal)
const isActive = task => ['creating', 'queued', 'generating'].includes(task.status)
const poller = createTaskPoller({
  fetchTask: getImageGenerationStatus,
  onTask: receive,
  onError: text => { connectionIssue.value = text },
  isTerminal: task => !isActive(task),
  accessError: '访问已失效，请重新登录后查看。'
})
let requested = route.query.taskId

const fallbackCosts = { low: 2, medium: 4, high: 8 }
const sizeOptions = [
  { label: '方形 · 1024×1024', value: '1024x1024' },
  { label: '横版 · 1536×1024', value: '1536x1024' },
  { label: '竖版 · 1024×1536', value: '1024x1536' }
]
const qualityLabels = { low: '经济', medium: '标准', high: '精细' }
const qualityOptions = computed(() => ['low', 'medium', 'high'].map(value => ({ label: `${qualityLabels[value]} · ${auth.isRoot ? '免费' : (costs.value[value] ?? fallbackCosts[value]) + ' 积分'}`, value })))
const parentTask = computed(() => history.value.find(task => task.taskId === form.parentTaskId))
const canSubmit = computed(() => !checking.value && Boolean(form.prompt.trim()) &&
  (form.mode === 'GENERATE' || form.referenceFiles.length > 0 || Boolean(parentTask.value)))

onMounted(async () => {
  await auth.refresh().catch(() => {})
  if (!lifetime.signal.aborted) await Promise.all([loadHistory(), loadPresentationAssets()])
})
onBeforeUnmount(() => { lifetime.abort(); closeStream() })

function setMode(mode) { if (form.mode === mode) return; form.mode = mode; clearReference(); error.value = '' }
async function submit() {
  if (!canSubmit.value || submitting.value) return
  submitting.value = true
  error.value = ''
  const owner = auth.user?.id
  try {
    const response = await createImageGenerationTask(form, lifetime.signal)
    if (lifetime.signal.aborted || owner !== auth.user?.id) return
    const task = response.data?.task
    if (!task?.taskId) throw new Error('尚未收到任务编号，请先查看最近创作。')
    requested = null
    recentRequests.cancel()
    loadingHistory.value = false
    closeStream()
    auth.updateCredits(response.data.credits)
    current.value = task
    receive(task)
    if (isActive(task)) watchTask(task.taskId)
    nextTick(() => resultPanel.value?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }))
  } catch (e) {
    if (!lifetime.signal.aborted) {
      error.value = e.message || '提交失败，请稍后重试'
      loadHistory()
    }
  } finally { submitting.value = false }
}

function receive(task) {
  if (!task?.taskId || task.taskId !== current.value?.taskId || lifetime.signal.aborted) return
  current.value = task
  const index = history.value.findIndex(item => item.taskId === task.taskId)
  if (index >= 0) history.value[index] = task
  else history.value.unshift(task)
  if (!isActive(task)) {
    closeStream()
    loadHistory()
  }
}

function watchTask(taskId) {
  if (lifetime.signal.aborted) return
  closeStream()
  function fallback() {
    closeStream()
    connectionIssue.value = '实时连接已断开，正在查询后台状态。'
    poller.start(taskId)
  }
  try {
    const source = new EventSource(imageGenerationStreamUrl(taskId), { withCredentials: true })
    eventSource = source
    source.addEventListener('status', event => {
      if (eventSource !== source) return
      try { receive(JSON.parse(event.data)) } catch { fallback() }
    })
    source.onerror = () => { if (eventSource === source) fallback() }
  } catch { fallback() }
}
function closeStream() {
  poller.stop()
  eventSource?.close()
  eventSource = null
  connectionIssue.value = ''
}

async function loadHistory() {
  const signal = recentRequests.begin()
  loadingHistory.value = true
  historyError.value = ''
  try {
    const response = await getRecentImageGenerations(signal)
    if (signal.aborted) return
    const latest = response.data?.tasks || []
    const displayed = current.value
    const match = latest.find(task => task.taskId === displayed?.taskId)
    if (displayed && match && Number(displayed.updatedAt) > Number(match.updatedAt)) {
      latest[latest.indexOf(match)] = displayed
    }
    history.value = latest
    costs.value = response.data?.costs || {}
    if (response.data?.credits != null) auth.updateCredits(response.data.credits)
    if (requested) {
      const target = history.value.find(task => task.taskId === requested && isOwnTask(task))
      requested = null
      if (target) {
        selectTask(target)
        nextTick(() => resultPanel.value?.scrollIntoView({ block: 'nearest' }))
      } else historyError.value = '该任务已过期或不属于当前账号。'
    } else if (displayed) {
      const task = latest.find(item => item.taskId === displayed.taskId)
      if (task && !isActive(task)) {
        current.value = task
        closeStream()
      }
    } else {
      const active = latest.find(task => isOwnTask(task) && isActive(task))
      if (active) selectTask(active)
    }
  } catch (e) {
    if (!signal.aborted && auth.isLoggedIn) historyError.value = '未能更新最近创作和积分，请刷新后核对。'
  } finally {
    if (!signal.aborted) loadingHistory.value = false
  }
}

async function loadPresentationAssets() {
  const signal = assetRequests.begin()
  loadingPresentationAssets.value = true
  assetsError.value = ''
  try {
    const response = await getPresentationImageAssets(signal)
    if (signal.aborted) return
    presentationAssets.value = response.data?.assets || []
    presentationRetention.value = response.data?.retention || presentationRetention.value
  } catch (e) {
    if (!signal.aborted && auth.isLoggedIn) assetsError.value = '未能读取演示图片，请刷新重试。'
  } finally {
    if (!signal.aborted) loadingPresentationAssets.value = false
  }
}
function presentationPreviewUrl(assetId) { return presentationImagePreviewUrl(assetId) }
function presentationResultUrl(assetId) { return presentationImageResultUrl(assetId) }
async function removePresentationAsset(asset) {
  if (deleting.value || !isOwnTask(asset)) return
  if (!await confirmAction('删除这张素材？', '演示图片会从素材库中移除，已经交付的演示不受影响。', '删除素材')) return
  if (lifetime.signal.aborted || !isOwnTask(asset)) return
  deleting.value = true
  try {
    await deletePresentationImageAsset(asset.assetId, lifetime.signal)
    if (lifetime.signal.aborted) return
    presentationAssets.value = presentationAssets.value.filter(item => item.assetId !== asset.assetId)
    message.success('素材已删除')
    loadPresentationAssets()
  } catch (e) {
    if (!lifetime.signal.aborted) message.error(e.message || '删除失败')
  } finally { deleting.value = false }
}
function selectTask(task) {
  closeStream()
  current.value = task
  error.value = ''
  if (isActive(task)) watchTask(task.taskId)
}
function browse() {
  requested = null
  closeStream()
  current.value = null
  error.value = ''
  nextTick(() => resultPanel.value?.querySelector('button')?.focus({ preventScroll: true }))
}
function isOwnTask(task) { return Number(task?.userId) === Number(auth.user?.id) }
function continueEdit(task) {
  if (!isOwnTask(task)) return
  clearReference()
  form.mode = 'EDIT'
  form.parentTaskId = task.taskId
  form.prompt = ''
  window.scrollTo({ top: 0, behavior: scrollBehavior() })
}
function regenerate(task) {
  if (!isOwnTask(task)) return
  clearReference()
  form.mode = task.mode
  form.prompt = task.prompt
  form.size = task.size
  form.quality = task.quality
  if (task.mode === 'EDIT') {
    const parentId = task.parentTaskId || (task.status === 'completed' ? task.taskId : '')
    const parent = history.value.find(row => row.taskId === parentId && row.status === 'completed' && isOwnTask(row))
    if (parent) form.parentTaskId = parent.taskId
    else message.info('请重新选择参考图')
  }
  window.scrollTo({ top: 0, behavior: scrollBehavior() })
}
function download(task) { downloadUrl(resultUrl(task.taskId), `gpt-image-${task.taskId}.png`, 'image/png') }
function downloadPresentationAsset(asset) { downloadUrl(presentationResultUrl(asset.assetId), `presentation-image-${asset.assetId}.png`, 'image/png') }
async function remove(task) {
  if (deleting.value || submitting.value || !isOwnTask(task) || isActive(task) || task.refundPending) return
  if (!await confirmAction('删除这条创作？', '创作记录和生成的图片都会被删除，无法恢复。', '删除创作')) return
  const latest = history.value.find(item => item.taskId === task.taskId)
  if (!latest || !isOwnTask(latest) || latest.refundPending || isActive(latest) || lifetime.signal.aborted || submitting.value) return
  deleting.value = true
  try {
    await deleteImageGenerationTask(task.taskId, lifetime.signal)
    if (lifetime.signal.aborted) return
    history.value = history.value.filter(item => item.taskId !== task.taskId)
    if (current.value?.taskId === task.taskId) browse()
    if (form.parentTaskId === task.taskId) form.parentTaskId = ''
    message.success('创作已删除')
    loadHistory()
  } catch (e) {
    if (!lifetime.signal.aborted) message.error(e.message || '删除失败')
  } finally { deleting.value = false }
}
async function cancelCurrent() {
  const task = current.value
  if (!task || cancelling.value || !isOwnTask(task) || !isActive(task)) return
  if (!await confirmAction('停止生成图片？', '本次任务将停止，积分返还进度请以账户记录为准。', '停止生成', '继续生成')) return
  if (lifetime.signal.aborted || current.value?.taskId !== task.taskId || !isOwnTask(current.value) || !isActive(current.value)) return
  cancelling.value = true
  try {
    const res = await cancelImageGenerationTask(task.taskId, lifetime.signal)
    if (res.code !== 200) throw new Error(res.message || '取消失败')
    if (lifetime.signal.aborted) return
    if (typeof res.data?.credits !== 'undefined') auth.updateCredits(res.data.credits)
    if (current.value?.taskId === task.taskId) {
      current.value = { ...task, status: 'cancelled' }
      closeStream()
    }
    message.success('生图任务已取消')
    loadHistory()
  } catch (e) {
    if (!lifetime.signal.aborted) {
      message.error(e.message || '取消失败')
      loadHistory()
    }
  } finally { cancelling.value = false }
}
function resultUrl(taskId) { return `${imageGenerationResultUrl(taskId)}?v=${encodeURIComponent(history.value.find(t => t.taskId === taskId)?.updatedAt || '')}` }
function previewUrl(taskId) { return `${imageGenerationPreviewUrl(taskId)}?v=${encodeURIComponent(history.value.find(t => t.taskId === taskId)?.updatedAt || '')}` }
function shortPrompt(prompt) { return prompt?.length > 72 ? `${prompt.slice(0, 72)}…` : prompt }
function statusText(status) { return ({ queued: '排队中', generating: '生成中', failed: '未完成', cancelled: '已取消', completed: '已完成' })[status] || status }
</script>

<style scoped lang="scss">
.image-studio { min-height: calc(100vh - 72px); padding: 48px clamp(20px, 4vw, 72px) 80px; color: var(--desk-text); background: radial-gradient(circle at 78% 3%, rgba(204,111,77,.16), transparent 28%), var(--desk-bg); }
.studio-heading, .history-heading { max-width: 1280px; margin: 0 auto 24px; display:flex; align-items:flex-end; justify-content:space-between; gap:20px; }
.studio-heading p,.history-heading p { margin:0 0 8px; font-size:11px; letter-spacing:.18em; color:var(--desk-accent); font-weight:800; }
.studio-heading h1 { margin:0; font-family:Georgia,serif; font-size:clamp(36px,5vw,64px); font-weight:500; line-height:1; }
.studio-heading span { display:block; margin-top:12px; color:var(--desk-muted); }
.tasks-return { white-space: nowrap; font-size: 14px; }
.undo { display:block; color:var(--desk-accent); border:none; background:none; cursor:pointer; margin: -9px 0 12px auto; font-size: 14px; padding:4px; }
.history-open { cursor:pointer; position:absolute; background:transparent; inset:0; border:0; width:100%; height:100%; }
.history-open:focus-visible { outline-offset:-3px; }
.history-card .thumb { background:var(--desk-soft); color:var(--desk-muted); }
.history-card .card-copy small { color:var(--desk-accent); }
.history-card .card-copy p { overflow-wrap:anywhere; }
.studio-grid { max-width:1280px; margin:auto; display:grid; grid-template-columns:minmax(300px,420px) minmax(0,1fr); gap:20px; }
.control-panel,.result-panel { border:1px solid var(--desk-border); background:rgba(249,246,239,.88); box-shadow:0 18px 50px rgba(63,50,31,.08); }
.control-panel { padding:24px; }
.mode-tabs { display:grid; grid-template-columns:1fr 1fr; gap:4px; padding:4px; background:#e7dfd2; margin-bottom:22px; }
.mode-tabs button { min-height:40px; border:0; background:transparent; color:var(--desk-muted); cursor:pointer; font-weight:700; }
.mode-tabs button.active { color:var(--desk-text); background:var(--desk-surface); box-shadow:0 3px 12px rgba(56,43,25,.08); }
.field { display:grid; gap:9px; margin-bottom:18px; }.field>span { font-size:13px; font-weight:700; }.option-row { display:grid; grid-template-columns:1fr 1fr; gap:12px; }.compact { min-width:0; }
.reference-box { margin: -4px 0 18px; }
.upload-drop {
  min-height: 150px; padding: 14px; border: 1px dashed var(--desk-border);
  display: grid; align-content: center; justify-items: center; gap: 9px;
  color: var(--desk-muted); text-align: center;
}
.upload-drop.dragging, .upload-drop:focus-within { border-color: var(--station-teal); background: var(--station-teal-soft); }
.choose-reference { color: var(--station-teal); background: transparent; border: 0; font-weight: 600; cursor: pointer; padding: 10px; }
.upload-drop span { font-size: 12px; line-height: 1.7; pointer-events: none; }
.reference-previews { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; width: 100%; }
.reference-previews figure { position: relative; margin: 0; min-width: 0; }
.reference-previews img { width: 100%; aspect-ratio: .8; object-fit: cover; background: var(--desk-soft); border-radius: 7px; }
.reference-previews button {
  position: absolute; right: 1px; top: 1px; border: 0; border-radius: 50%; background: #031520be;
  color: #fff; width: 31px; height: 31px; cursor: pointer; font-size: 20px; line-height: 1;
}
.reference-previews figcaption { font-size: 11px; text-align: center; padding-top: 3px; }
.selected-parent { display:grid; grid-template-columns:78px 1fr auto; align-items:center; gap:12px; padding:10px; border:1px solid #d3c7b5; }.selected-parent img { width:78px; height:70px; object-fit:cover; }.selected-parent div { min-width:0; display:grid; gap:5px; }.selected-parent span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:12px; color:var(--desk-muted); }.selected-parent button { border:0; background:none; color:var(--desk-accent); cursor:pointer; }
.cost-line { display:flex; justify-content:space-between; margin:-2px 0 18px; color:var(--desk-muted); font-size:12px; }.cost-line strong { color:var(--desk-accent); }.safe-error { padding:10px 12px; margin:14px 0; color:var(--desk-accent); background:var(--desk-tint); font-size:14px; border-radius:9px; overflow-wrap:anywhere; }
.result-empty p { margin: 10px 0 20px; overflow-wrap: anywhere; }
.result-empty :deep(.n-button) { margin: 6px; }
.result-panel { min-height:620px; display:grid; place-items:center; overflow:hidden; background:linear-gradient(135deg,rgba(255,255,255,.35),rgba(229,218,201,.62)); }.result-ready { width:100%; height:100%; min-height:620px; display:flex; flex-direction:column; }.result-ready>img { width:100%; height:560px; object-fit:contain; padding:20px; box-sizing:border-box; }.result-actions { display:flex; justify-content:center; flex-wrap:wrap; gap:10px; padding:16px; border-top:1px solid var(--desk-border); }
.result-empty { text-align:center; color:var(--desk-muted); padding:30px; }.result-empty h2 { color:var(--desk-text); font-family:Georgia,serif; font-weight:500; }.orbit { width:78px; height:78px; margin:auto; border:1px solid #c9baa4; border-radius:50%; position:relative; animation:spin 2s linear infinite; }.orbit i { width:12px;height:12px;background:#b45740;border-radius:50%;position:absolute;top:-6px;left:33px; }@keyframes spin{to{transform:rotate(360deg)}}
.history-section { max-width:1280px; margin:54px auto 0; }.history-heading { margin-bottom:18px; }.history-heading h2 { margin:0; font-size:clamp(18px,2vw,23px); font-weight:600; }.history-grid { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:14px; }.history-card { min-width:0; position:relative; cursor:pointer; border:1px solid var(--desk-border); background:var(--desk-surface); transition:.2s; }.history-card:hover,.history-card.selected { transform:translateY(-3px); border-color:#ad5a43; box-shadow:0 12px 28px rgba(65,48,28,.1); }.thumb { aspect-ratio:1; display:grid; place-items:center; background:#ddd5c8; color:#766e62; }.thumb img { width:100%;height:100%;object-fit:cover; }.card-copy { padding:12px; }.card-copy small { color:#a04b37; }.card-copy p { margin:7px 0 0; font-size:13px; line-height:1.45; min-height:38px; }.delete-button { position:absolute; top:6px; right:6px; width:34px;height:34px;border:0;border-radius:50%;background:rgba(37,37,31,.75);color:#fff;font-size:20px;cursor:pointer; }.empty-history { color:var(--desk-muted); padding:30px 0; border-top:1px solid var(--desk-border); }
@media (max-width:1000px){.studio-grid{grid-template-columns:1fr}.result-panel,.result-ready{min-height:520px}.result-ready>img{height:460px}.history-grid{grid-template-columns:repeat(3,1fr)}}
@media (max-width:600px){.image-studio{padding:28px 14px 60px}.studio-heading{align-items:flex-start;position:relative}.studio-heading h1{padding-right:95px}.tasks-return{position:absolute;right:0;top:-2px;min-height:38px;padding:6px 12px}.studio-heading h1{font-size:42px}.control-panel{padding:16px}.option-row{grid-template-columns:1fr}.result-panel,.result-ready{min-height:390px}.result-ready>img{height:330px;padding:10px}.history-grid{grid-template-columns:repeat(2,1fr)}.history-heading{align-items:center}.card-copy p{font-size:12px}}
</style>
