<template>
  <div class="translate-page tool-page">
    <div class="container">
      <header class="tool-page__header">
        <div>
          <h1>论文翻译</h1>
          <p>保留 PDF 版式，生成中文或双语对照。图片也可以直接翻译。</p>
          <p class="quota-line" aria-live="polite">
            {{ auth.isRoot ? '管理员免费' : auth.isLoggedIn ? '余额 ' + auth.credits + ' 积分' : '请登录后上传' }}
            <template v-if="auth.isLoggedIn && !auth.isRoot && step === 'upload'"> · 每页 {{ translationCreditPerPage }} 积分</template>
          </p>
        </div>
        <router-link v-if="auth.isLoggedIn" class="station-action" to="/tasks">我的任务</router-link>
      </header>

      <!-- 上传态 -->
      <div v-if="step === 'upload'" class="upload-section">
        <button
          type="button"
          class="drop-zone"
          :class="{ dragging: isDragging }"
          aria-describedby="translate-upload-hint"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="handleDrop"
          @click="triggerFileInput"
        >
          <PaperFlight />
          <span class="drop-text">{{ isDragging ? '松开以读取这份文件' : '拖入论文或图片' }}</span>
          <span id="translate-upload-hint" class="drop-hint">支持 PDF、PNG、JPG、GIF 和 BMP，最大 50 MB</span>
          <span class="choose-file"><n-icon size="19"><CloudUploadOutline /></n-icon>选择文件</span>
        </button>
        <input ref="fileInput" class="visually-hidden" tabindex="-1" type="file" accept=".pdf,application/pdf,.png,image/png,.jpg,image/jpeg,.jpeg,image/jpeg,.gif,image/gif,.bmp,image/bmp" aria-label="选择需要翻译的 PDF 或图片文件" @change="handleFileSelect" />
        <n-alert v-if="errorMsg" type="error" :title="errorMsg" closable @close="errorMsg = ''" style="margin-top: 16px" />
        <div class="postscript">只想整理从 PDF 复制的文字？<router-link to="/excerpt">试试摘录整理 ↗</router-link></div>
      </div>

      <!-- 配置态：选择页面范围 -->
      <div v-else-if="step === 'config'" class="config-section" :class="{ 'with-source': localFile }">
        <section v-if="localFile" class="source" aria-label="原文预览">
          <h2>原文预览</h2>
          <img v-if="isImageInput" :src="originalImage" alt="待翻译的原图" />
          <PdfCanvasPreview v-else :file="localFile" source v-slot="{ page, count, rendering }">
            <div v-if="count > 1" class="page-marks">
              <button type="button" :disabled="rendering || !taskId || page > totalPages || isStarting" @click="markPage(page, 'start')">从此页开始</button>
              <button type="button" :disabled="rendering || !taskId || page > totalPages || isStarting" @click="markPage(page, 'end')">到此页结束</button>
            </div>
          </PdfCanvasPreview>
        </section>
        <div class="config-card">
          <div class="config-header">
            <n-icon size="32" color="var(--desk-accent)">
              <DocumentTextOutline />
            </n-icon>
            <div>
              <h2>{{ fileName }}</h2>
              <p v-if="isUploading">正在上传并读取{{ isImageInput ? '图片' : 'PDF 页数' }}...</p>
              <p v-else-if="taskId">共 {{ totalPages }} 页</p>
            </div>
          </div>

          <div class="config-body">
            <n-alert v-if="isUploading" type="info" title="正在准备翻译配置" style="margin-bottom: 20px">
              文件正在上传到服务器并读取页数，完成后即可选择翻译范围。
            </n-alert>

              <n-alert
                v-if="textQualityWarning"
              type="warning"
              title="PDF 文本层可能不可用"
              style="margin-bottom: 20px"
            >
              {{ textQualityWarning }}
            </n-alert>

            <div v-if="!isImageInput" class="range-label">翻译页码</div>
            <div v-if="!isImageInput" class="range-row">
              <n-input-number
                v-model:value="startPage"
                aria-label="翻译起始页"
                :min="1"
                :max="endPage"
                :precision="0" :show-button="false" :disabled="isUploading || isStarting || !taskId"
                placeholder="起始页"
                style="width: 100%"
              />
              <span class="range-sep">至</span>
              <n-input-number
                v-model:value="endPage"
                aria-label="翻译结束页"
                :min="startPage"
                :max="totalPages"
                :precision="0" :show-button="false" :disabled="isUploading || isStarting || !taskId"
                placeholder="结束页"
                style="width: 100%"
              />
              <n-button text type="primary" :disabled="isUploading || !taskId || isStarting" @click="selectAll">
                全选
              </n-button>
            </div>
            <p v-if="!isImageInput && isUploading" class="range-hint">页数读取完成后可选择翻译范围</p>
            <p v-else-if="!isImageInput" class="range-hint" role="status">{{ pageCount ? '已选 ' + pageCount + ' 页' : '请选择有效的起止页码' }}</p>
            <p v-else class="range-hint">将识别图片中的文字并生成一张中文译文图。</p>

            <div v-if="!isImageInput" class="range-label option-label">译文字体风格</div>
            <n-select
              v-if="!isImageInput"
              v-model:value="fontFamily"
              aria-label="译文字体风格"
              :options="fontFamilyOptions"
              :disabled="isUploading || isStarting || !taskId"
              style="width: 100%"
            />
            <p v-if="!isImageInput" class="range-hint">字号会自动适应原文的文本框。</p>

            <div v-if="!isImageInput" class="range-label option-label">翻译速度</div>
            <n-radio-group v-if="!isImageInput" v-model:value="translationQps" size="small" :disabled="isUploading || isStarting || !taskId">
              <n-radio-button :value="2">稳定模式</n-radio-button>
              <n-radio-button :value="4">加速模式</n-radio-button>
            </n-radio-group>
            <p v-if="!isImageInput" class="range-hint">默认使用加速模式。遇到内存压力时会自动降速。</p>

            <p v-if="!auth.isRoot && pageCount && taskId" class="cost-preview" role="status"><span>{{ pageCount }} 页 × {{ translationCreditPerPage }} 积分</span><strong>预计 {{ estimatedCredits }} 积分</strong></p>
            <n-button
              type="primary"
              size="large"
              :loading="isUploading || isStarting"
              :disabled="isUploading || isStarting || !taskId || !pageCount"
              @click="handleStartTranslate"
              style="margin-top: 14px; width: 100%"
            >
              {{ isUploading ? `正在读取${isImageInput ? '图片' : 'PDF'}...` : '开始翻译' }}
            </n-button>

            <n-button text :disabled="isStarting" @click="resetToUpload" style="margin-top: 12px; width: 100%">
              {{ isUploading ? '停止上传' : '重新选择文件' }}
            </n-button>
            <n-alert v-if="errorMsg" type="error" :title="errorMsg" closable @close="errorMsg = ''" style="margin-top: 16px" />
          </div>
        </div>
      </div>

      <!-- 翻译失败态：单独突出恢复入口，避免失败原因被进度条和普通提示淹没 -->
      <section v-else-if="step === 'translating' && errorMsg" class="translation-failure-panel" role="alert" aria-live="assertive">
        <div class="failure-hero">
          <div class="failure-icon" aria-hidden="true">
            <n-icon size="46"><AlertCircleOutline /></n-icon>
          </div>
          <div>
            <span class="failure-eyebrow">{{ cancelled ? '任务已取消' : '翻译失败' }}</span>
            <h2>{{ cancelled ? '本次翻译已停止' : '这次翻译没有完成' }}</h2>
            <p>{{ fileName || (isImageInput ? '当前图片' : '当前 PDF') }}<span v-if="!isImageInput && totalPages"> · 第 {{ translateStartPage }}-{{ translateEndPage }} 页</span></p>
          </div>
        </div>

        <div class="failure-reason">
          <strong>{{ cancelled ? '已停止处理' : '失败原因' }}</strong>
          <p>{{ errorMsg }}</p>
          <p v-if="refundPending">积分返还仍待处理，请稍后查看账户余额。</p>
        </div>

        <div class="failure-actions">
          <n-button v-if="!cancelled && canOperate" type="primary" size="large" @click="retryTranslation">
            <template #icon><n-icon><RefreshOutline /></n-icon></template>
            重新翻译
          </n-button>
          <n-button size="large" @click="resetToUpload">重新上传文件</n-button>
        </div>
        <p v-if="!cancelled && canOperate" class="failure-hint">可以调整页码和参数后重新提交，无需再次上传。</p>
      </section>

      <!-- 翻译中态 -->
      <div v-else-if="step === 'translating'" class="progress-section">
        <div class="progress-header">
          <n-icon size="32" color="#b83126">
            <DocumentTextOutline />
          </n-icon>
          <div>
            <h2>{{ fileName }}</h2>
            <p v-if="queuePosition > 0">{{ isImageInput ? '图片' : `第 ${translateStartPage}-${translateEndPage} 页` }} · 队列第 {{ queuePosition }} 位</p>
            <p v-else>{{ isImageInput ? '视觉模型图片翻译' : `第 ${translateStartPage}-${translateEndPage} 页 · BabelDOC 保留版式翻译` }}</p>
          </div>
        </div>

        <div class="progress-bar-wrap" role="status" aria-live="polite">
          <n-progress
            type="line"
            :percentage="translationProgress"
            :processing="translationProgress < 100"
            indicator-text-color="#b83126"
          />
          <p class="progress-text">
            {{ progressStageLabel }}
          </p>
        </div>

        <n-alert
          v-if="resourceDowngraded"
          type="warning"
          title="已自动切换稳定模式"
          style="margin-top: 16px"
        >
          服务器内存压力较高，已停止加速翻译并使用稳定模式重新处理当前任务。
        </n-alert>

        <n-alert v-if="connectionIssue" type="warning" title="暂时无法同步进度" style="margin-top: 16px">
          {{ connectionIssue }}
          <n-button text type="primary" @click="reconnectSSE">重新连接</n-button>
        </n-alert>

        <div class="next-submission">
          <n-button v-if="canOperate" :loading="cancelling" type="error" secondary @click="cancelCurrentTranslation">取消本次任务</n-button>
          <n-button @click="continueWithNewTranslation">
            <template #icon><n-icon><CloudUploadOutline /></n-icon></template>
            继续提交新任务
          </n-button>
          <span>当前任务会继续在后台处理，可在“最近翻译”中随时查看结果。</span>
        </div>

      </div>

      <!-- 结果态 -->
      <div v-else-if="step === 'result'" class="result-section">
        <div class="result-toolbar">
          <div class="result-info">
            <n-icon size="24" color="#52c41a">
              <CheckmarkCircleOutline />
            </n-icon>
            <span>翻译完成<span v-if="!isImageInput"> · 第 {{ translateStartPage }}-{{ translateEndPage }} 页</span></span>
          </div>

          <div class="result-actions">
            <n-radio-group class="result-mode" v-model:value="pdfPreviewMode" size="small" @update:value="loadPdfPreview">
              <n-radio-button value="translated">{{ isImageInput ? '中文译图' : '纯中文' }}</n-radio-button>
              <n-radio-button value="bilingual">{{ isImageInput ? '双语译图' : '双语对照' }}</n-radio-button>
            </n-radio-group>
            <n-button size="small" @click="downloadResult">
              <template #icon><n-icon><DownloadOutline /></n-icon></template>
              下载中文 TXT
            </n-button>
            <n-button size="small" type="primary" @click="downloadPdf">
              <template #icon><n-icon><DownloadOutline /></n-icon></template>
              下载当前{{ isImageInput ? '图片' : 'PDF' }}
            </n-button>
            <n-button size="small" @click="resetToUpload">
              <template #icon><n-icon><RefreshOutline /></n-icon></template>
              重新翻译
            </n-button>
          </div>
        </div>

        <n-alert
          v-if="keptSourceWarning"
          type="warning"
          title="少量段落保留原文"
          style="margin-bottom: 20px"
        >
          {{ keptSourceWarning }}。这些段落模型多次重试仍未译出，其余内容已正常翻译。
        </n-alert>

        <div v-if="!isImageInput" class="pdf-preview-panel">
          <div class="pdf-preview-header">
            <div>
              <h3>{{ pdfPreviewMode === 'bilingual' ? '双语对照 PDF 预览' : '纯中文 PDF 预览' }}</h3>
              <p>先检查选中页的版式、页码、图片、表格和公式位置，再下载 PDF。</p>
            </div>
            <n-button size="small" :loading="isLoadingPdfPreview" @click="loadPdfPreview">
              刷新预览
            </n-button>
          </div>

          <div v-if="isLoadingPdfPreview" class="pdf-preview-loading">
            正在生成 PDF 预览...
          </div>
          <PdfCanvasPreview v-else-if="pdfPreviewBlob" :file="pdfPreviewBlob" />
          <n-alert v-else type="warning" title="PDF 预览暂不可用">
            {{ pdfPreviewError || '请刷新预览或稍后重试。' }}
          </n-alert>
        </div>

        <div v-else class="image-preview-panel">
          <div class="pdf-preview-header">
            <div>
              <h3>{{ pdfPreviewMode === 'bilingual' ? '双语译图预览' : '中文译图预览' }}</h3>
              <p>视觉模型会覆盖识别到的原文区域；如有文字位置不准确，可调整图片后重新翻译。</p>
            </div>
            <n-button size="small" :loading="isLoadingPdfPreview" @click="loadPdfPreview">刷新预览</n-button>
          </div>
          <div v-if="isLoadingPdfPreview" class="pdf-preview-loading">正在生成图片预览...</div>
          <img v-else-if="pdfPreviewUrl" class="image-preview" :src="pdfPreviewUrl" alt="翻译后的图片预览" />
          <n-alert v-else type="warning" title="图片预览暂不可用">
            {{ pdfPreviewError || '请刷新预览或稍后重试。' }}
          </n-alert>
        </div>
      </div>

      <section class="recent-section">
        <div class="recent-header">
          <div>
            <h2>最近翻译</h2>
            <p>
              {{ auth.isRoot ? '管理员可查看全站近期记录' : '可随时回到这里查看进度和下载结果' }}<span v-if="recentTasks.length"> · {{ recentTasks.length }} 条</span>
            </p>
          </div>
          <n-button size="small" :loading="isLoadingRecent" @click="loadRecentTranslations">刷新</n-button>
        </div>

        <n-alert
          v-if="recentLoadError"
          type="warning"
          title="最近翻译记录加载失败"
          style="margin-bottom: 12px"
        >
          {{ recentLoadError }}
        </n-alert>

        <div v-if="recentTasks.length" class="recent-list">
          <button
            v-for="item in recentTasks"
            :key="item.taskId"
            class="recent-item"
            type="button"
            @click="openRecentTask(item)"
          >
            <div class="recent-copy">
              <strong>{{ item.fileName }}</strong>
              <span>
                <template v-if="auth.isRoot">{{ ownerLabel(item) }} · </template><template v-if="item.inputKind === 'image'">图片</template><template v-else>第 {{ item.startPage }}–{{ item.endPage }} 页 · {{ speedLabel(item) }}</template> · {{ formatTaskTime(item.createdAt) }}
              </span>
            </div>
            <div class="recent-status">
              <n-tag size="small" :type="taskTagType(item.status)">
                {{ taskStatusLabel(item) }}
              </n-tag>
              <span v-if="item.status === 'translating'">{{ Math.round(item.progress || 0) }}%</span>
            </div>
          </button>
        </div>
        <n-empty v-else-if="!isLoadingRecent" description="暂无翻译记录" />
      </section>
    </div>
  </div>
</template>

<script setup>
import { useConfirmation } from '@/composables/useConfirmation'
import { computed, defineAsyncComponent, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  CloudUploadOutline,
  DocumentTextOutline,
  CheckmarkCircleOutline,
  DownloadOutline,
  AlertCircleOutline,
  RefreshOutline
} from '@vicons/ionicons5'
import {
  uploadTranslationFile,
  startTranslation,
  cancelTranslation,
  getTranslationStatus,
  getRecentTranslations,
  getQuotaSettings,
  downloadTranslation,
  downloadTranslatedPdf,
  getTranslatedPdfBlob,
  getTranslatedImageBlob,
  downloadTranslatedImage
} from '@/api'
import { useAuthStore } from '@/stores/auth'
import PaperFlight from './PaperFlight.vue'
import { requestChannel } from '@/utils/requestChannel'

const PdfCanvasPreview = defineAsyncComponent(() => import('@/components/PdfCanvasPreview.vue'))

const message = useMessage()
const confirmAction = useConfirmation()
const auth = useAuthStore()
const route = useRoute()
const DEFAULT_FAST_QPS = 4

// 状态
const step = ref('upload') // 'upload' | 'config' | 'translating' | 'result'
const isDragging = ref(false)
const errorMsg = ref('')
const fileInput = ref(null)
const localFile = shallowRef(null)
const originalImage = ref('')
const ownerId = ref(null)
const canOperate = computed(() => ownerId.value != null && Number(ownerId.value) === auth.user?.id)
const cancelled = ref(false)
const cancelling = ref(false)
const refundPending = ref(false)
const connectionIssue = ref('')
const fileName = ref('')
const taskId = ref('')
const inputKind = ref('pdf')
const textQualitySuspicious = ref(false)
const textQualityWarning = ref('')
const totalPages = ref(0)
const startPage = ref(1)
const endPage = ref(1)
const translateStartPage = ref(1)
const translateEndPage = ref(1)
const fontFamily = ref('auto')
const fontFamilyOptions = [
  { label: '自动匹配原文', value: 'auto' },
  { label: '衬线字体', value: 'serif' },
  { label: '无衬线字体', value: 'sans-serif' },
  { label: '手写 / 斜体风格', value: 'script' }
]
const translationQps = ref(DEFAULT_FAST_QPS)
const requestedQps = ref(DEFAULT_FAST_QPS)
const resourceDowngraded = ref(false)
const keptSourceWarning = ref('')
const translationProgress = ref(0)
const progressStageLabel = ref('正在启动 BabelDOC...')
const queuePosition = ref(0)
const recentTasks = ref([])
const isLoadingRecent = ref(false)
const recentLoadError = ref('')
const pdfPreviewMode = ref('translated')
const isUploading = ref(false)
const isStarting = ref(false)
const isLoadingPdfPreview = ref(false)
const isGeneratingPdf = ref(false)
const pdfPreviewUrl = ref('')
const pdfPreviewBlob = ref(null)
const pdfPreviewError = ref('')
let eventSource = null
let recentRefreshTimer = null
let reconnectTimer
let activeRequest = new AbortController()
let previewRequest
const lifetime = new AbortController()
const restoring = requestChannel(lifetime.signal)
const statusRequest = requestChannel(lifetime.signal)
const recentRequest = requestChannel(lifetime.signal)

function setSource(file = null) {
  if (originalImage.value) URL.revokeObjectURL(originalImage.value)
  originalImage.value = file && isImageInput.value ? URL.createObjectURL(file) : ''
  localFile.value = file
}

function rememberTask(id) {
  try {
    if (id) sessionStorage.setItem('translateTaskId', id)
    else sessionStorage.removeItem('translateTaskId')
  } catch { /* The server history is still available if storage is disabled. */ }
}

function lastTask() {
  try { return sessionStorage.getItem('translateTaskId') } catch { return '' }
}

function stopReadingTask() {
  window.clearTimeout(reconnectTimer)
  restoring.cancel()
  statusRequest.cancel()
  connectionIssue.value = ''
  isUploading.value = false
  isStarting.value = false
  activeRequest.abort()
  activeRequest = new AbortController()
  previewRequest?.abort()
  eventSource?.close()
  eventSource = null
  isLoadingPdfPreview.value = false
}

function scheduleReconnect() {
  window.clearTimeout(reconnectTimer)
  const id = taskId.value
  reconnectTimer = window.setTimeout(() => {
    if (!lifetime.signal.aborted && step.value === 'translating' && taskId.value === id) reconnectSSE()
  }, 2200)
}
const translationCreditPerPage = ref(1)
const pageCount = computed(() => {
  const start = startPage.value
  const end = endPage.value
  return Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start && end <= totalPages.value
    ? end - start + 1 : 0
})
const estimatedCredits = computed(() => pageCount.value * translationCreditPerPage.value)
const isImageInput = computed(() => inputKind.value === 'image')

// 触发文件选择
function triggerFileInput() {
  fileInput.value?.click()
}

// 处理拖拽
function handleDrop(e) {
  isDragging.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    processFile(files[0])
  }
}

// 处理文件选择
function handleFileSelect(e) {
  const files = e.target.files
  if (files && files.length > 0) {
    processFile(files[0])
  }
  e.target.value = ''
}

// 处理文件上传（只获取页数/图片信息，不开始翻译）
async function processFile(file) {
  errorMsg.value = ''
  if (!auth.isLoggedIn) {
    errorMsg.value = '请先登录账号再上传文件'
    return
  }

  const extension = file.name.toLowerCase().split('.').pop()
  const supportedExtensions = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'bmp']
  if (!supportedExtensions.includes(extension)) {
    errorMsg.value = '仅支持 PDF、PNG、JPG、JPEG、GIF、BMP 文件格式'
    return
  }
  if (file.size > 50 * 1024 * 1024) {
    errorMsg.value = '文件大小超过 50MB 限制'
    return
  }

  stopReadingTask()
  const signal = activeRequest.signal
  fileName.value = file.name
  inputKind.value = extension === 'pdf' ? 'pdf' : 'image'
  ownerId.value = auth.user.id
  setSource(file)
  rememberTask(null)
  taskId.value = ''
  textQualitySuspicious.value = false
  textQualityWarning.value = ''
  totalPages.value = 0
  startPage.value = 1
  endPage.value = 1
  isUploading.value = true
  step.value = 'config'

  try {
    const res = await uploadTranslationFile(file, signal)
    if (signal.aborted) return
    if (res.code !== 200) {
      throw new Error(res.message || '上传失败')
    }

    taskId.value = res.data.taskId
    inputKind.value = res.data.inputKind || inputKind.value
    textQualitySuspicious.value = Boolean(res.data.textQualitySuspicious)
    textQualityWarning.value = res.data.textQualityWarning || ''
    totalPages.value = res.data.totalPages
    startPage.value = 1
    endPage.value = res.data.totalPages

    // 保存 taskId 用于断线重连
    rememberTask(taskId.value)

    loadRecentTranslations()
  } catch (e) {
    if (signal.aborted) return
    errorMsg.value = e.message || '上传失败，请重试'
    textQualitySuspicious.value = false
    textQualityWarning.value = ''
  } finally {
    if (!signal.aborted) isUploading.value = false
  }
}

function markPage(page, edge) {
  if (edge === 'start') {
    startPage.value = page
    endPage.value = Math.max(page, endPage.value || totalPages.value)
  } else {
    endPage.value = page
    startPage.value = Math.min(page, startPage.value || 1)
  }
}

// 全选页面
function selectAll() {
  startPage.value = 1
  endPage.value = totalPages.value
}

// 开始翻译
async function handleStartTranslate() {
  if (isUploading.value || isStarting.value || !taskId.value || !pageCount.value) return
  restoring.cancel()
  const signal = activeRequest.signal
  isStarting.value = true
  errorMsg.value = ''
  keptSourceWarning.value = ''
  if (!auth.isLoggedIn) {
    errorMsg.value = '请先登录账号'
    isStarting.value = false
    return
  }
  if (!auth.isRoot && auth.credits < estimatedCredits.value) {
    errorMsg.value = `额度不足，预计需要 ${estimatedCredits.value} 积分`
    isStarting.value = false
    return
  }

  try {
    const res = await startTranslation(taskId.value, startPage.value, endPage.value, fontFamily.value, translationQps.value, signal)
    if (signal.aborted) return
    if (res.code !== 200) {
      throw new Error(res.message || '启动翻译失败')
    }

    translateStartPage.value = startPage.value
    translateEndPage.value = endPage.value
    requestedQps.value = translationQps.value
    resourceDowngraded.value = false
    isGeneratingPdf.value = false
    translationProgress.value = 0
    progressStageLabel.value = isImageInput.value ? '正在准备视觉模型翻译...' : '正在启动 BabelDOC...'
    queuePosition.value = res.data.queuePosition || 0
    if (typeof res.data.credits !== 'undefined') auth.updateCredits(res.data.credits)

    setSource()
    step.value = 'translating'
    if (['error', 'cancelled', 'completed'].includes(res.data.status)) reconnectSSE()
    else startSSE()
    loadRecentTranslations()
  } catch (e) {
    if (!signal.aborted) errorMsg.value = e.message || '启动翻译失败，请重试'
  } finally {
    if (!signal.aborted) isStarting.value = false
  }
}

// Treat the server status as authoritative on terminal events. A dropped stream is not a failed job.
function startSSE() {
  if (lifetime.signal.aborted) return
  eventSource?.close()
  const source = new EventSource(`/api/translate/stream/${encodeURIComponent(taskId.value)}`)
  eventSource = source
  const on = (type, handler) => source.addEventListener(type, e => {
    if (eventSource === source) handler(e)
  })
  const finish = () => {
    source.close()
    eventSource = null
    reconnectSSE()
  }
  on('done', finish)
  on('cancelled', finish)
  on('task-error', finish)
  on('open', () => { connectionIssue.value = '' })
  on('layout', () => {
    isGeneratingPdf.value = true
    queuePosition.value = 0
    progressStageLabel.value = isImageInput.value ? '正在识别图片文字并翻译…' : '正在分析版面、翻译并重建 PDF…'
  })
  on('queued', event => {
    let position
    try { position = JSON.parse(event.data).queuePosition } catch { /* missing queue position */ }
    queuePosition.value = position || 1
    progressStageLabel.value = '等待后台翻译'
  })
  on('progress', event => {
    try {
      const data = JSON.parse(event.data)
      translationProgress.value = Math.round(data.progress || 0)
      queuePosition.value = 0
      progressStageLabel.value = data.stageLabel || '处理中…'
      translationQps.value = data.qps || translationQps.value
      resourceDowngraded.value = Boolean(data.resourceDowngraded)
    } catch { finish() }
  })
  source.onerror = () => {
    if (eventSource !== source) return
    source.close()
    eventSource = null
    connectionIssue.value = '连接已中断，将自动重试。'
    scheduleReconnect()
  }
}

function applyOutcome(data) {
  cancelled.value = data.status === 'cancelled'
  refundPending.value = Boolean(data.refundPending)
  isGeneratingPdf.value = false
  if (typeof data.credits === 'number') auth.updateCredits(data.credits)
  if (data.status === 'completed') {
    translationProgress.value = 100
    progressStageLabel.value = '翻译完成'
    keptSourceWarning.value = data.keptSourceWarning || ''
    step.value = 'result'
    loadPdfPreview()
  } else {
    errorMsg.value = data.errorMessage || (cancelled.value ? '翻译已取消' : '翻译失败')
    step.value = 'translating'
  }
}

async function reconnectSSE() {
  if (lifetime.signal.aborted || !taskId.value) return
  window.clearTimeout(reconnectTimer)
  const signal = statusRequest.begin()
  try {
    const res = await getTranslationStatus(taskId.value, signal)
    if (signal.aborted) return
    if (res.code !== 200 || !res.data) throw new Error('任务状态暂不可用')
    connectionIssue.value = ''
    const data = res.data
    if (['completed', 'error', 'cancelled'].includes(data.status)) {
      applyOutcome(data)
      if (data.status === 'completed') message.success('翻译已完成')
      loadRecentTranslations()
      return
    }
    queuePosition.value = data.queuePosition || 0
    translationProgress.value = Math.round(data.progress || 0)
    translationQps.value = data.qps || translationQps.value
    requestedQps.value = data.requestedQps || translationQps.value
    resourceDowngraded.value = Boolean(data.resourceDowngraded)
    progressStageLabel.value = data.progressStageLabel || '正在处理…'
    scheduleReconnect()
  } catch (error) {
    if (signal.aborted) return
    if ([401, 403, 404].includes(error.status)) {
      connectionIssue.value = '无法读取这条任务，请检查登录状态或任务是否已过期。'
      return
    }
    connectionIssue.value = '任务可能仍在处理，将自动重试。'
    scheduleReconnect()
  }
}

// 复用已经上传的 PDF 和任务目录，只重新打开配置界面；后端允许 error 任务重新入队，避免用户再次上传大文件。
function retryTranslation() {
  stopReadingTask()
  errorMsg.value = ''
  isGeneratingPdf.value = false
  translationProgress.value = 0
  queuePosition.value = 0
  progressStageLabel.value = '准备重新翻译...'
  step.value = 'config'
}

async function cancelCurrentTranslation() {
  const id = taskId.value
  const { signal } = activeRequest
  if (!id || cancelling.value || !canOperate.value) return
  if (!await confirmAction('停止这次翻译？', '本次任务将停止，积分返还进度请以账户记录为准。', '停止翻译', '继续翻译')) return
  if (signal.aborted || taskId.value !== id || !canOperate.value || step.value !== 'translating' || errorMsg.value) return
  cancelling.value = true
  try {
    const res = await cancelTranslation(id, signal)
    if (signal.aborted || id !== taskId.value) return
    if (res.code !== 200 || !res.data?.cancelled) throw new Error(res.message || '取消失败')
    if (res.data.credits != null) auth.updateCredits(res.data.credits)
    message.success('翻译任务已取消')
    resetToUpload()
    loadRecentTranslations()
  } catch (e) {
    if (!signal.aborted && id === taskId.value) {
      message.error(e.message || '未能确认取消结果，请查看最新进度。')
      if (step.value === 'translating' && !errorMsg.value) reconnectSSE()
    }
  } finally { cancelling.value = false }
}

// 下载结果
function downloadResult() {
  downloadTranslation(taskId.value)
}

// 下载翻译 PDF
function downloadPdf() {
  if (isImageInput.value) {
    downloadTranslatedImage(taskId.value, pdfPreviewMode.value)
  } else {
    downloadTranslatedPdf(taskId.value, pdfPreviewMode.value)
  }
}

async function loadPdfPreview() {
  if (!taskId.value || lifetime.signal.aborted) return
  previewRequest?.abort()
  previewRequest = new AbortController()
  const signal = previewRequest.signal
  isLoadingPdfPreview.value = true
  pdfPreviewError.value = ''

  try {
    const blob = isImageInput.value
      ? await getTranslatedImageBlob(taskId.value, pdfPreviewMode.value, signal)
      : await getTranslatedPdfBlob(taskId.value, pdfPreviewMode.value, signal)
    if (signal.aborted) return
    if (pdfPreviewUrl.value) {
      URL.revokeObjectURL(pdfPreviewUrl.value)
    }
    pdfPreviewUrl.value = ''
    if (isImageInput.value) {
      pdfPreviewBlob.value = null
      pdfPreviewUrl.value = URL.createObjectURL(blob)
    } else {
      pdfPreviewBlob.value = blob
    }
  } catch (e) {
    if (signal.aborted) return
    pdfPreviewError.value = e.message || (isImageInput.value ? '生成图片预览失败' : '生成 PDF 预览失败')
  } finally {
    if (!signal.aborted) isLoadingPdfPreview.value = false
  }
}

// 重置到上传态
function resetToUpload() {
  stopReadingTask()
  if (pdfPreviewUrl.value) {
    URL.revokeObjectURL(pdfPreviewUrl.value)
  }
  pdfPreviewUrl.value = ''
  pdfPreviewBlob.value = null
  pdfPreviewError.value = ''
  step.value = 'upload'
  errorMsg.value = ''
  isUploading.value = false
  isGeneratingPdf.value = false
  fontFamily.value = 'auto'
  translationQps.value = DEFAULT_FAST_QPS
  requestedQps.value = DEFAULT_FAST_QPS
  resourceDowngraded.value = false
  keptSourceWarning.value = ''
  translationProgress.value = 0
  queuePosition.value = 0
  progressStageLabel.value = '正在启动 BabelDOC...'
  pdfPreviewMode.value = 'translated'
  totalPages.value = 0
  inputKind.value = 'pdf'
  taskId.value = ''
  textQualitySuspicious.value = false
  textQualityWarning.value = ''
  fileName.value = ''
  rememberTask(null)
  ownerId.value = null
  cancelled.value = false
  refundPending.value = false
  setSource()
}

function continueWithNewTranslation() {
  resetToUpload()
  message.info('当前翻译仍在后台继续，现可提交新的翻译任务')
}

async function loadRecentTranslations() {
  const signal = recentRequest.begin()
  isLoadingRecent.value = true
  try {
    const res = await getRecentTranslations(signal)
    if (signal.aborted) return
    if (res.code !== 200 || !Array.isArray(res.data)) {
      throw new Error(res.message || '服务器返回的翻译记录格式不正确')
    }
    recentTasks.value = res.data
    recentLoadError.value = ''
  } catch (e) {
    if (!signal.aborted) recentLoadError.value = e.message || '无法连接服务器，请稍后重试'
  } finally {
    if (!signal.aborted) isLoadingRecent.value = false
  }
}

function taskStatusLabel(item) {
  if (item.refundPending) return '返还待处理'
  if (item.status === 'cancelled') return '已取消'
  if (item.inputKind === 'image' && item.status === 'translating') return '图片翻译中'
  if (item.status === 'queued') return `排队中 · 第 ${item.queuePosition || 1} 位`
  if (item.status === 'translating') return item.progressStageLabel || '翻译中'
  if (item.status === 'completed') return '已完成'
  if (item.status === 'error') return '失败'
  return '待配置'
}

function ownerLabel(item) {
  const userId = Number(item?.userId || 0)
  return userId > 0 ? `用户 #${userId}` : '历史任务'
}

function speedLabel(item) {
  const currentQps = item.qps || item.requestedQps || 4
  if (item.resourceDowngraded) return `已降级稳定模式 · ${currentQps} QPS`
  return currentQps >= 4 ? `加速模式 · ${currentQps} QPS` : `稳定模式 · ${currentQps} QPS`
}

function taskTagType(status) {
  if (status === 'completed') return 'success'
  if (status === 'error') return 'error'
  if (status === 'queued') return 'warning'
  return 'info'
}

function formatTaskTime(timestamp) {
  return timestamp ? new Date(timestamp).toLocaleString() : ''
}

async function openRecentTask(item) {
  try {
    if (await restoreTask(item.taskId, true)) rememberTask(item.taskId)
  } catch (error) {
    if (error.name !== 'AbortError') message.warning('任务已过期或暂时无法读取')
  }
}

async function restoreTask(savedTaskId, notify = false) {
  const signal = restoring.begin()
  const res = await getTranslationStatus(savedTaskId, signal)
  if (signal.aborted || res.code !== 200) return false
  stopReadingTask()
  setSource()
  errorMsg.value = ''
  const data = res.data
  ownerId.value = Number(data.userId)
  if (typeof data.credits === 'number') auth.updateCredits(data.credits)
  if (taskId.value !== savedTaskId && pdfPreviewUrl.value) {
    URL.revokeObjectURL(pdfPreviewUrl.value)
    pdfPreviewUrl.value = ''
  }
  if (taskId.value !== savedTaskId) pdfPreviewBlob.value = null
  taskId.value = savedTaskId
  fileName.value = data.fileName
  inputKind.value = data.inputKind || 'pdf'
  textQualitySuspicious.value = Boolean(data.textQualitySuspicious)
  textQualityWarning.value = data.textQualityWarning || ''
  totalPages.value = data.totalPages || 0
  startPage.value = data.startPage || 1
  endPage.value = data.endPage || data.totalPages || 1
  translateStartPage.value = data.startPage || 1
  translateEndPage.value = data.endPage || data.totalPages || 1
  fontFamily.value = data.fontFamily || 'auto'
  translationQps.value = data.qps || 4
  requestedQps.value = data.requestedQps || translationQps.value
  resourceDowngraded.value = Boolean(data.resourceDowngraded)
  keptSourceWarning.value = data.keptSourceWarning || ''
  translationProgress.value = Math.round(data.progress || 0)
  queuePosition.value = data.queuePosition || 0
  progressStageLabel.value = data.status === 'queued'
    ? `等待后台翻译，当前队列第 ${queuePosition.value || 1} 位`
    : data.progressStageLabel || '正在使用 BabelDOC 处理...'

  if (['completed', 'cancelled', 'error'].includes(data.status)) {
    applyOutcome(data)
    if (notify && data.status === 'completed') message.info('已打开翻译结果')
  } else if (['queued', 'creating', 'translating'].includes(data.status)) {
    step.value = 'translating'
    isGeneratingPdf.value = data.status === 'translating'
    if (notify) message.info(data.status === 'queued' ? '已恢复排队任务' : '已恢复翻译进度')
    startSSE()
  } else if (data.status === 'preview') {
    step.value = 'config'
  } else {
    errorMsg.value = data.errorMessage || '翻译失败'
    step.value = 'translating'
  }
  return true
}

// Only poll history while this view is visible. A single active task has its own SSE or reconnect loop.
function scheduleHistory() {
  window.clearTimeout(recentRefreshTimer)
  if (document.hidden || lifetime.signal.aborted) return
  const delay = recentTasks.value.some(item => ['creating', 'translating', 'queued'].includes(item.status)) ? 6000 : 30000
  recentRefreshTimer = window.setTimeout(async () => {
    if (!isLoadingRecent.value) await loadRecentTranslations()
    scheduleHistory()
  }, delay)
}

onMounted(async () => {
  await auth.refresh().catch(() => {})
  if (lifetime.signal.aborted) return
  await Promise.all([loadQuotaSettings(), loadRecentTranslations()])
  if (lifetime.signal.aborted) return
  document.addEventListener('visibilitychange', scheduleHistory)
  scheduleHistory()
  if (step.value !== 'upload') return
  const requestedTaskId = String(route.query.taskId || '')
  const savedTaskId = requestedTaskId || lastTask()
  if (!savedTaskId || !/^[a-zA-Z0-9_-]+$/.test(savedTaskId)) return
  try {
    if (await restoreTask(savedTaskId)) rememberTask(savedTaskId)
  } catch (error) {
    if (error.name === 'AbortError') return
    if ([401, 403, 404].includes(error.status)) rememberTask(null)
    if (requestedTaskId) message.warning('任务已过期或暂时无法读取')
  }
})

async function loadQuotaSettings() {
  try {
    const res = await getQuotaSettings(lifetime.signal)
    translationCreditPerPage.value = Number(res.data?.translationCreditPerPage || 1)
  } catch {
    translationCreditPerPage.value = 1
  }
}

onBeforeUnmount(() => {
  lifetime.abort()
  stopReadingTask()
  setSource()
  document.removeEventListener('visibilitychange', scheduleHistory)
  window.clearTimeout(recentRefreshTimer)
  if (pdfPreviewUrl.value) {
    URL.revokeObjectURL(pdfPreviewUrl.value)
  }
  pdfPreviewBlob.value = null
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.translate-page {
  background: var(--desk-bg);
}

.container {
  max-width: 1110px;
  margin: 0 auto;
  padding: 0 $spacing-lg;
  min-width: 0;
}

.tool-page__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0 12px;
  .station-action { white-space: nowrap; font-size: 14px; }
  .quota-line { color: var(--desk-accent); font-size: 14px; margin-top: 6px; }
}

@media (max-width: 620px) {
  .tool-page__header {
    div { display: contents; }
    h1 { grid-area: 1 / 1; }
    p { grid-column: 1 / -1; }
    .station-action { grid-area: 1 / 2; margin-bottom: 8px; padding: 7px 12px; min-height: 38px; }
  }
}

.recent-section {
  margin-top: 28px;
  padding: 20px 24px;
  border: 1px solid var(--desk-border);
  border-radius: 2px;
  background: var(--desk-surface);
  box-shadow: var(--desk-shadow);
}

.recent-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;

  h2 {
    margin: 0;
    font-size: 18px;
    color: var(--desk-text);
  }

  p {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--desk-subtle);
  }
}

.recent-list {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.recent-item {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid var(--desk-border);
  border-radius: 10px;
  background: var(--desk-surface);
  overflow: hidden;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: var(--station-teal);
    background: var(--station-teal-soft);
  }
}

.recent-copy,
.recent-status {
  display: flex;
  min-width: 0;
}

.recent-copy {
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;

  strong {
    overflow: hidden;
    color: var(--desk-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span {
    font-size: 12px;
    color: var(--desk-subtle);
  }
}

.recent-status {
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--desk-subtle);
}

/* ===== 上传态 ===== */
.upload-section {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.drop-zone {
  appearance: none;
  color: inherit;
  font: inherit;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: clamp(26px, 3.5vw, 46px) clamp(14px, 3vw, 36px);
  border: 2px dashed color-mix(in srgb, var(--desk-border) 70%, var(--desk-muted));
  border-radius: 20px;
  background-color: var(--desk-surface);
  background-image: radial-gradient(color-mix(in srgb, var(--station-teal) 13%, transparent) .95px, transparent .95px);
  background-size: 20px 20px;
  text-align: center;
  cursor: pointer;
  transition: border-color .28s, background-color .28s, box-shadow .28s;

  > * { pointer-events: none; }

  &:hover,
  &.dragging {
    border-color: var(--station-teal);
    background-color: color-mix(in srgb, var(--station-teal-soft) 48%, var(--desk-surface));
    box-shadow: var(--desk-shadow);
  }

  &:focus-visible {
    outline: 3px solid rgba(24, 144, 255, 0.3);
    outline-offset: 4px;
  }

  .choose-file {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font-size: 15px;
    line-height: 1.5;
    font-weight: 600;
    padding: 11px 23px;
    margin-top: 21px;
    color: var(--station-on-accent);
    background: var(--desk-accent);
    border-radius: 12px;
  }

  .drop-text {
    font-size: 21px;
    color: var(--desk-text);
    margin: 0 0 8px;
    font-weight: 500;
  }

  .drop-hint {
    font-size: 14px;
    color: var(--desk-subtle);
    margin: 0;
  }
}

.postscript {
  margin-top: 14px; font-size: 14px; color: var(--desk-muted); text-align: center;
  a { color: var(--desk-accent); white-space: nowrap; text-decoration: none; }
  a:hover { text-decoration: underline; text-underline-offset: 3px; }
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ===== 配置态 ===== */
.config-section { display: grid; grid-template-columns: minmax(0, 480px); justify-content: center; gap: 22px; }
.with-source {
  grid-template-columns: minmax(0, 1fr) minmax(315px, 41%);
  align-items: start;
}
.source {
  min-width: 0;
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius);
  overflow: clip;
  box-shadow: var(--desk-shadow);
  h2 { padding: 16px 20px; font-size: 17px; border-bottom: 1px solid var(--desk-border); }
  img { max-height: min(60vh, 580px); width: 100%; object-fit: contain; padding: 20px; background: var(--desk-soft); }
}
.page-marks {
  padding: 11px; display: flex; align-items: center; justify-content: center; gap: 10px;
  background: var(--desk-surface);
  button { font-size: 14px; padding: 9px 13px; background: var(--station-teal-soft); color: var(--station-teal); border: 0; border-radius: 10px; cursor: pointer; }
  button:hover { box-shadow: inset 0 0 0 1px currentColor; }
  button:disabled { opacity: .6; cursor: default; }
}
.cost-preview { margin-top: 21px; font-size: 14px; color: var(--desk-muted); display: flex; justify-content: space-between; gap: 5px; flex-wrap: wrap; }
.cost-preview strong { color: var(--desk-accent); }
@media (max-width: 740px) {
  .with-source {
    grid-template-columns: minmax(0, 500px); gap: 16px;
    .config-card { max-width: 100%; }
    .source img { max-height: 30vh; padding: 8px; }
    .source h2 { padding: 12px 16px; font-size: 15px; }
    .source :deep(.canvas-shell) { max-height: clamp(140px, 32vh, 350px); }
  }
}

.config-card {
  width: 100%;
  max-width: 480px;
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius);
  box-shadow: var(--desk-shadow);
  overflow: hidden;
}

.config-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 24px 28px;
  border-bottom: 1px solid var(--desk-soft);

  h2 {
    font-size: 18px;
    font-weight: 600;
    margin: 0;
    color: var(--desk-text);
    word-break: break-all;
  }

  p {
    font-size: 14px;
    color: var(--desk-subtle);
    margin: 4px 0 0;
  }
}

.config-body {
  padding: 24px 28px;
}

.range-label {
  font-size: 14px;
  font-weight: 500;
  color: var(--desk-text);
  margin-bottom: 12px;
}

.option-label {
  margin-top: 20px;
}

.range-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}

.range-row :deep(.n-input-number) {
  flex: 1 1 120px;
  min-width: 0;
}

.range-sep {
  color: var(--desk-subtle);
  font-size: 14px;
}

.range-hint {
  font-size: 13px;
  color: var(--desk-subtle);
  margin: 12px 0 0;
}

/* ===== 翻译中态 ===== */
.translation-failure-panel {
  padding: 32px;
  border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius);
  background: var(--desk-surface);
  box-shadow: var(--desk-shadow);
}

.next-submission {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
  color: var(--desk-muted);
  font-size: 13px;
}

.failure-hero {
  display: flex;
  align-items: center;
  gap: 18px;
}

.failure-icon {
  flex: 0 0 auto;
  width: 78px;
  height: 78px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: var(--desk-accent);
  background: var(--desk-tint);
}

.failure-eyebrow {
  color: var(--desk-accent);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.failure-hero h2 {
  margin: 5px 0 0;
  color: var(--desk-text);
  font-size: 25px;
}

.failure-hero p {
  margin-top: 6px;
  color: var(--desk-muted);
  font-size: 14px;
  overflow-wrap: anywhere;
}

.failure-reason {
  margin-top: 26px;
  padding: 16px 18px;
  border-left: 4px solid #d84a3a;
  background: var(--desk-bg);
}

.failure-reason strong {
  color: var(--desk-text);
  font-size: 13px;
}

.failure-reason p {
  margin: 7px 0 0;
  color: var(--desk-muted);
  font-size: 14px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.failure-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 26px;
}

.failure-actions :deep(.n-button) {
  min-width: 148px;
}

.failure-hint {
  margin: 14px 0 0;
  color: var(--desk-muted);
  font-size: 13px;
}

.progress-section {
  background: var(--desk-surface);
  border-radius: 16px;
  padding: 32px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.progress-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;

  h2 {
    font-size: 20px;
    font-weight: 600;
    margin: 0;
    color: var(--desk-text);
  }

  p {
    font-size: 14px;
    color: var(--desk-subtle);
    margin: 4px 0 0;
  }
}

.progress-bar-wrap {
  margin-bottom: 32px;

  .progress-text {
    font-size: 14px;
    color: var(--desk-muted);
    margin: 8px 0 0;
    text-align: center;
  }
}

.preview-list {
  max-height: 400px;
  overflow-y: auto;
  border-top: 1px solid var(--desk-soft);
  padding-top: 16px;
}

.preview-item {
  padding: 12px 0;
  border-bottom: 1px solid var(--desk-soft);

  .preview-original {
    font-size: 13px;
    color: var(--desk-subtle);
    margin-bottom: 6px;
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .preview-translated {
    font-size: 14px;
    color: var(--desk-text);
    line-height: 1.6;
  }
}

/* ===== 结果态 ===== */
.result-section {
  background: var(--desk-surface);
  border-radius: 16px;
  padding: 24px 32px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
}

.result-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--desk-soft);
}

.result-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 500;
  color: var(--desk-text);
  min-width: 0;
  overflow-wrap: anywhere;
}

.result-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.result-mode {
  flex: 0 0 auto;
}

.pdf-preview-panel {
  margin-bottom: 24px;
  border: 1px solid var(--desk-border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--desk-surface);
}

.image-preview-panel {
  margin-bottom: 24px;
  border: 1px solid var(--desk-border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--desk-soft);
}

.image-preview {
  display: block;
  max-width: 100%;
  max-height: 72vh;
  margin: 0 auto;
  object-fit: contain;
  background: var(--desk-soft);
}

.pdf-preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border-bottom: 1px solid #eef0f3;
  background: var(--desk-surface);
  min-width: 0;

  h3 {
    margin: 0;
    font-size: 15px;
    color: var(--desk-text);
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--desk-subtle);
  }
}

.pdf-preview-loading {
  height: 70vh;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--desk-subtle);
  background: var(--desk-soft);
}

.result-list {
  max-height: 70vh;
  overflow-y: auto;
}

.result-item {
  padding: 16px 0;
  border-bottom: 1px solid var(--desk-soft);

  &:last-child {
    border-bottom: none;
  }
}

.result-page-tag {
  font-size: 12px;
  color: var(--desk-subtle);
  margin-bottom: 8px;
}

.result-original {
  font-size: 14px;
  color: var(--desk-muted);
  line-height: 1.7;
  padding: 12px 16px;
  background: var(--desk-soft);
  border-radius: 8px;
  margin-bottom: 8px;
  border-left: 3px solid #d9d9d9;
}

.result-translated {
  font-size: 15px;
  color: var(--desk-text);
  line-height: 1.8;
  padding: 12px 16px;
  background: var(--station-teal-soft);
  border-radius: 8px;
  border-left: 3px solid #52c41a;
}

.result-translated-only {
  font-size: 15px;
  color: var(--desk-text);
  line-height: 1.8;
}

/* ===== 响应式 ===== */
@media (max-width: 768px) {
  .container {
    padding: 0 16px;
  }

  .recent-section {
    padding: 18px 16px;
    border-radius: 12px;
  }

  .recent-header {
    align-items: flex-start;
  }

  .drop-zone {
    padding: 26px 16px;
  }

  .config-header,
  .progress-header {
    align-items: flex-start;
  }

  .config-header {
    padding: 20px 16px;
  }

  .config-body {
    padding: 20px 16px;
  }

  .progress-section,
  .translation-failure-panel,
  .result-section {
    padding: 20px 16px;
  }

  .failure-hero {
    align-items: flex-start;
  }

  .failure-icon {
    width: 60px;
    height: 60px;
  }

  .failure-hero h2 {
    font-size: 21px;
  }

  .failure-actions,
  .failure-actions :deep(.n-button) {
    width: 100%;
  }

  .result-toolbar {
    flex-direction: column;
    align-items: flex-start;
  }

  .range-row { gap: 8px; }

  .range-sep {
    flex: 0 0 auto;
  }

  .result-actions,
  .result-actions :deep(.n-button) {
    width: 100%;
  }

  .result-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: stretch;
  }

  .result-actions :deep(.n-radio-group) {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .result-actions :deep(.n-radio-button) {
    min-width: 0;
  }

  .result-actions :deep(.n-radio-button__state-border) {
    width: 100%;
  }

  .pdf-preview-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .pdf-preview-loading {
    height: 62vh;
    min-height: 360px;
  }

  .recent-item {
    align-items: flex-start;
    flex-direction: column;
  }

  .recent-copy strong {
    white-space: normal;
  }
}
</style>
