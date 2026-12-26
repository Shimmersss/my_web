<template>
  <div class="ppt-page tool-page">
    <div class="container">
      <div class="tool-page__header ppt-page-header">
        <div>
          <h1>PPT 生成</h1>
          <p>从一个想法或一份资料开始，制作可编辑的 PPTX 或网页演示。</p>
          <p class="quota-line">{{ auth.isRoot ? '管理员免费' : auth.isLoggedIn ? '余额 ' + auth.credits + ' 积分' : '请登录后提交' }}</p>
        </div>
        <router-link v-if="auth.isLoggedIn" to="/tasks" class="station-action">我的任务</router-link>
      </div>
      <section class="workspace">
        <div class="workspace-main">
          <section v-if="step === 'form'" class="panel">
            <div class="prompt-header">
              <label for="presentation-topic">这次想讲什么？</label>
              <button type="button" v-if="!prompt && !sourceFile" class="example" @click="prompt = samplePrompt">填入示例</button>
            </div>
            <PromptField id="presentation-topic" v-model="prompt" aria-label="PPT 生成提示词" :limit="8000"
              placeholder="写下主题、听众和要点，也可以直接选择资料。比如，向高中生介绍潮汐的成因。" />
            <div class="attachments">
              <div class="attachment">
                <label class="file-box">
                  <input type="file" accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.txt,text/plain,.md,text/markdown,.csv,text/csv,.html,text/html,.htm,text/html" aria-label="上传资料文件" :disabled="isSubmitting || editingSource" @change="handleSourceSelect" />
                  <n-icon size="19"><DocumentTextOutline /></n-icon>
                  <span>{{ sourceFile ? sourceFile.name : '选择资料' }}</span>
                </label>
                <button type="button" v-if="sourceFile" aria-label="移除资料" :disabled="isSubmitting" @click="sourceFile = null">×</button>
              </div>
              <div v-if="outputFormat === 'pptx'" class="attachment">
                <label class="file-box">
                  <input type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" aria-label="上传自定义 PPT 模板" :disabled="isSubmitting" @change="handleTemplateSelect" />
                  <n-icon size="19"><EaselOutline /></n-icon>
                  <span>{{ templateFile ? templateFile.name : '上传 PPTX 参考' }}</span>
                </label>
                <button type="button" v-if="templateFile" aria-label="移除视觉参考" :disabled="isSubmitting" @click="templateFile = null">×</button>
              </div>
            </div>
            <SourceClips v-if="sourcePdf" :file="sourcePdf" :selection="clips" :using-clips="clips?.file === sourceFile"
              :disabled="isSubmitting" @switch="switchSource" @apply="applyClips" @editing="editingSource = $event" />
            <p class="field-hint">支持 PDF、Word、PPT、Excel、TXT、Markdown、CSV 和网页，单个文件上限 30 MB。<template v-if="!sourceFile">PDF 可先选段，点生成时才会上传。</template><template v-if="outputFormat === 'pptx'">PPTX 参考仅用于提供视觉风格。</template></p>

            <div class="output-setup">
              <div>
                <div class="field-label">输出格式</div>
                <div class="output-format-picker" role="group" aria-label="输出格式">
                  <button type="button" :class="['output-format-card', { active: outputFormat === 'pptx' }]" :aria-pressed="outputFormat === 'pptx'" @click="outputFormat = 'pptx'">
                    <strong>PPTX</strong>
                    <span>在 PowerPoint 中编辑</span>
                  </button>
                  <button type="button" :class="['output-format-card', { active: outputFormat === 'html' }]" :aria-pressed="outputFormat === 'html'" @click="outputFormat = 'html'">
                    <strong>HTML</strong>
                    <span>带动效的网页演示</span>
                  </button>
                </div>
              </div>
              <label class="pages">
                <span class="field-label">演示页数</span>
                <select v-model="requestedPageCount" aria-label="演示页数">
                  <option :value="0">智能推荐</option>
                  <option v-for="count in 28" :key="count" :value="count + 2">{{ count + 2 }} 页</option>
                </select>
                <small>含封面与结束页</small>
              </label>
            </div>

            <StyleLibrary v-if="selectedTemplate" :selected="selectedTemplate" :templates="formatTemplates"
               @choose="templateKey = $event" />
            <p v-if="catalogFailed" class="field-hint" role="alert">
              风格目录加载失败，当前仅提供默认风格。
              <button type="button" class="example" @click="loadTemplates">重新加载</button>
            </p>
            <p v-else-if="!selectedTemplate" role="status">正在加载风格…</p>

            <details class="generation-options">
              <summary class="generation-options__header">
                <span>生成偏好</span><small>{{ preferenceSummary }}</small>
                <n-icon size="19"><ChevronDownOutline /></n-icon>
              </summary>
              <div class="generation-options__body">
                <div class="font-family-block">
                  <div class="field-label">生成字体</div>
                  <label class="font-family-control">
                    <span class="font-family-control__label">应用于自动填充的文字与 HTML 页面</span>
                    <select v-model="fontFamily" aria-label="生成字体">
                      <option v-for="font in fontOptions" :key="font.value" :value="font.value">{{ font.label }}</option>
                    </select>
                  </label>
                  <p class="field-hint">PPTX 会把这个选择写入全部生成文字；标题过长会先缩写或换行，不会再压住正文。</p>
                </div>
                <div class="generation-options__grid">
                  <div class="preference-group">
                    <div class="field-label">联网研究</div>
                    <div class="output-format-picker" role="radiogroup" aria-label="联网研究">
                      <button type="button" role="radio" :class="['output-format-card', { active: researchMode === 'auto' }]" :aria-checked="researchMode === 'auto'" @click="researchMode = 'auto'">
                        <strong>自动研究</strong><span>检索可信来源并核验事实</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: researchMode === 'off' }]" :aria-checked="researchMode === 'off'" @click="researchMode = 'off'">
                        <strong>关闭联网</strong><span>仅使用提示词与上传资料</span>
                      </button>
                    </div>
                  </div>
                  <div class="preference-group">
                    <div class="field-label">网络配图</div>
                    <div class="output-format-picker" role="radiogroup" aria-label="网络配图">
                      <button type="button" role="radio" :class="['output-format-card', { active: visualMode === 'best_effort' }]" :aria-checked="visualMode === 'best_effort'" @click="visualMode = 'best_effort'">
                        <strong>尽力配图</strong><span>可靠素材优先；没有合适图片时保留清晰版式</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: visualMode === 'strict' }]" :aria-checked="visualMode === 'strict'" @click="visualMode = 'strict'">
                        <strong>严格图文并茂</strong><span>要求内容页有贴题图片；无可用素材会明确失败</span>
                      </button>
                    </div>
                  </div>
                  <div v-if="outputFormat === 'html'" class="preference-group preference-group--wide">
                    <div class="field-label">演示动效</div>
                    <div class="output-format-picker motion-mode-picker" role="radiogroup" aria-label="HTML 演示动效">
                      <button type="button" role="radio" :class="['output-format-card', { active: motionMode === 'auto' }]" :aria-checked="motionMode === 'auto'" @click="motionMode = 'auto'">
                        <strong>自动编排</strong><span>按叙事和主题选择克制动效</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: motionMode === 'subtle' }]" :aria-checked="motionMode === 'subtle'" @click="motionMode = 'subtle'">
                        <strong>克制</strong><span>短淡入与少量分步呈现</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: motionMode === 'expressive' }]" :aria-checked="motionMode === 'expressive'" @click="motionMode = 'expressive'">
                        <strong>强调</strong><span>更鲜明的节奏与元素编排</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: motionMode === 'off' }]" :aria-checked="motionMode === 'off'" @click="motionMode = 'off'">
                        <strong>关闭</strong><span>全部内容直接呈现</span>
                      </button>
                    </div>
                    <p class="field-hint">系统“减少动态效果”设置始终优先；下载文件也支持按 L 切换低功耗静态模式。</p>
                  </div>
                  <div v-if="outputFormat === 'pptx'" class="preference-group preference-group--wide">
                    <div class="field-label">AI 生图（GPT Image 2）</div>
                    <div class="output-format-picker" role="radiogroup" aria-label="AI 生图">
                      <button type="button" role="radio" :class="['output-format-card', { active: imageGenerationMode === 'off' }]" :aria-checked="imageGenerationMode === 'off'" @click="imageGenerationMode = 'off'">
                        <strong>关闭</strong><span>只使用资料、研究和可追溯网络素材</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: imageGenerationMode === 'supplement' }]" :aria-checked="imageGenerationMode === 'supplement'" @click="imageGenerationMode = 'supplement'">
                        <strong>补充生图</strong><span>生成少量无文字视觉素材，优先补齐缺图页面</span>
                      </button>
                      <button type="button" role="radio" :class="['output-format-card', { active: imageGenerationMode === 'prefer' }]" :aria-checked="imageGenerationMode === 'prefer'" @click="imageGenerationMode = 'prefer'">
                        <strong>优先 AI 生图</strong><span>优先采用生成图，但资料原图与可信来源仍可覆盖</span>
                      </button>
                    </div>
                    <div v-if="imageGenerationMode !== 'off'" class="image-count-control">
                      <span><strong>生图数量</strong><small>{{ imageGenerationMode === 'supplement' ? '补充模式最多 2 张' : `最多 ${imageGenerationMaxImages} 张` }}</small></span>
                      <n-input-number v-model:value="requestedImageGenerationCount" :min="1" :max="imageGenerationCountMax" :show-button="false" aria-label="GPT 生图数量" />
                      <span class="image-count-control__unit">张</span>
                    </div>
                    <p class="field-hint">在演示大纲确定后生图，和 GPT 生图共用余额与单价。预扣 {{ pptImageCredits }} 积分（{{ pptImageCount }} 张 {{ imageGenerationQuality }}）。若任务失败，请以账户实际返还记录为准。</p>
                  </div>
                </div>
              </div>
            </details>

            <div class="actions compose-actions">
              <div class="estimate" role="status" v-if="auth.isLoggedIn">
                <strong>{{ auth.isRoot ? '管理员免费' : '预计 ' + pptEstimatedCredits + ' 积分' }}</strong>
                <small v-if="pptImageCount && !auth.isRoot">含 {{ pptImageCount }} 张生图，共 {{ pptImageCredits }} 生图积分</small>
              </div>
              <n-button type="primary" size="large" :loading="isSubmitting" :disabled="!selectedTemplate || editingSource" @click="submitTask">
                <template #icon><n-icon><SparklesOutline /></n-icon></template>
                生成 {{ outputFormat === 'html' ? 'HTML' : 'PPTX' }}
              </n-button>
              <n-button size="large" :disabled="isSubmitting" @click="resetForm">
                <template #icon><n-icon><RefreshOutline /></n-icon></template>
                清空
              </n-button>
            </div>

            <n-alert v-if="errorMsg" type="error" :title="errorMsg" closable @close="errorMsg = ''" />
          </section>

          <section v-else-if="step === 'running' && taskFailed" class="panel ppt-failure-panel" role="alert" aria-live="assertive">
            <div class="failure-hero">
              <div class="failure-icon" aria-hidden="true">
                <n-icon size="46"><AlertCircleOutline /></n-icon>
              </div>
              <div>
                <span class="failure-eyebrow">{{ activeTask?.status === 'cancelled' ? '已取消' : '生成失败' }}</span>
                <h2>{{ outputFormatLabel(activeTask) }} 未完成</h2>
                <p>{{ runningTitle }}</p>
              </div>
            </div>

            <div class="failure-reason">
              <strong>{{ activeTask?.status === 'cancelled' ? '任务已取消' : '失败原因' }}</strong>
              <p>{{ errorMsg || activeTask?.errorMessage || '后台任务未能完成，请重新提交。' }}</p>
            </div>

            <p v-if="activeTask?.refundPending" class="failure-hint">积分返还仍待处理，请稍后核对账户记录。</p>
            <div class="failure-actions">
              <n-button v-if="ownsActiveTask" type="primary" size="large" @click="editFailed">
                <template #icon><n-icon><RefreshOutline /></n-icon></template>
                重新生成
              </n-button>
              <n-button size="large" @click="resetAndBackToForm">重新选择资料</n-button>
            </div>
            <p v-if="ownsActiveTask" class="failure-hint">返回后可以调整提示词、模板和资料，确认后再提交。</p>
          </section>

          <section v-else-if="step === 'running'" class="panel progress-panel">
            <div class="progress-title" role="status" aria-live="polite">
              <n-icon size="32"><TimeOutline /></n-icon>
              <div>
                <h2>{{ runningTitle }}</h2>
                <p v-if="queuePosition > 0">正在排队，第 {{ queuePosition }} 位</p>
                <p v-else>{{ progressStageLabel }}</p>
              </div>
            </div>
            <n-progress type="line" :percentage="Math.round(progress)" :processing="progress < 100" />
            <div class="stage-grid">
              <div v-for="item in stageItems" :key="item.key" :class="['stage-item', { active: item.key === progressStage }]">
                <n-icon><component :is="item.icon" /></n-icon>
                <span>{{ item.label }}</span>
              </div>
            </div>
            <p v-if="connectionIssue" role="status" class="compact-alert">{{ connectionIssue }}</p>
            <div class="actions">
              <n-button v-if="connectionIssue" @click="monitor.refresh()">重新连接</n-button>
              <n-button @click="backToForm">返回表单</n-button>
              <n-button v-if="ownsActiveTask" :loading="cancelling" type="error" secondary @click="cancelCurrentPpt">取消本次任务</n-button>
            </div>
          </section>

          <section v-else class="panel result-panel result-panel--wide">
            <div class="result-toolbar">
              <div class="result-heading">
                <div class="result-mark">
                  <n-icon size="34"><EaselOutline /></n-icon>
                </div>
                <div>
                  <h2>{{ outputFormatLabel(activeTask) }} 已生成</h2>
                  <p>{{ activeTask?.outputFileName }}</p>
                </div>
              </div>
              <div class="result-toolbar-actions">
                <n-button size="small" :loading="previewLoading" @click="loadPreview">刷新预览</n-button>
              </div>
            </div>

            <n-alert
              v-if="activeTask?.qaValid === false"
              type="warning"
              title="PPT 已交付，但质量审查发现可改进项"
              class="preview-alert"
            >已保留可下载的成品和真实预览。建议查看缩略图后，按下方“继续修改”修复文字截断、版式或素材问题。</n-alert>
            <n-alert v-if="errorMsg" type="error" :title="errorMsg" class="preview-alert" />
            <n-alert v-if="previewError" type="warning" :title="previewError" class="preview-alert" />
            <div v-if="htmlPreviewUrl" class="html-preview-stage">
              <iframe :src="htmlPreviewUrl" title="reveal.js HTML 演示预览" class="html-preview-frame" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-presentation"></iframe>
              <div class="html-preview-stage__caption"><strong>动态交互预览（优先）</strong><span>点击画面后按 ← / → 或空格翻页，查看入场、分步呈现与转场；按 L 可切换低功耗静态模式。</span></div>
            </div>
            <div v-if="previewLoading && !previewSlides.length" class="preview-empty">正在读取预览…</div>
            <div v-else-if="previewSlides.length" class="preview-workbench">
              <div class="preview-rail" aria-label="幻灯片缩略图">
                <button
                  v-for="(slide, index) in previewSlides"
                  :key="`${taskId}-${index}`"
                  type="button"
                  :class="['preview-thumb', { active: previewSelectedIndex === index }]"
                  :aria-label="`查看第 ${index + 1} 页`"
                  @click="previewSelectedIndex = index"
                >
                  <img v-if="previewImageUrls[slide.imageFile]" :src="previewImageUrls[slide.imageFile]" class="preview-thumb__canvas" :alt="`第 ${index + 1} 页真实预览`" />
                  <small v-else>{{ previewLoading ? '载入中' : '无预览' }}</small>
                  <span>{{ index + 1 }}</span>
                </button>
              </div>
              <div class="preview-stage">
                <div class="preview-stage__canvas-wrap">
                  <img v-if="previewImageUrls[selectedPreviewSlide?.imageFile]" :src="previewImageUrls[selectedPreviewSlide?.imageFile]" class="preview-canvas" :alt="`第 ${previewSelectedIndex + 1} 页真实渲染预览`" />
                  <p v-else class="preview-empty">{{ previewLoading ? '正在加载本页…' : '本页预览未载入，请刷新预览。' }}</p>
                </div>
                <div class="preview-stage__caption">
                  <div>
                    <strong>{{ selectedPreviewSlide?.title || 'PPT 页面预览' }}</strong>
                    <span>{{ previewSelectedIndex + 1 }} / {{ previewSlides.length }} · {{ selectedPreviewSlide?.width || 1600 }}×{{ selectedPreviewSlide?.height || 900 }}</span>
                  </div>
                  <span class="preview-stage__hint">LibreOffice / Chromium 真实全页渲染</span>
                </div>
              </div>
            </div>
            <div v-else class="preview-empty">此任务暂未生成可用的网页预览，但仍可下载 {{ outputFormatLabel(activeTask) }}。</div>

            <section v-if="activeTask?.editorAvailable" class="revision-box">
              <div class="revision-box__heading"><div><h3>PPTD 项目编辑</h3><p>在画布中直接改文字和版式；点击编辑器内的保存会创建新版本，不调用 Codex、不扣 LLM credits。</p></div><n-tag size="small" type="success">v{{ activeTask.version || 1 }}</n-tag></div>
              <div class="pptd-editor-guide" aria-label="PPTD 编辑步骤">
                <span><b>1</b> 选中页面或元素</span><span><b>2</b> 在画布和右侧面板调整</span><span><b>3</b> 保存为新版本</span>
              </div>
              <div class="actions"><n-button type="primary" @click="toggleEditor">{{ editorVisible ? '收起编辑器' : '在画布中编辑' }}</n-button><n-button v-if="editorVisible" @click="editorExpanded = !editorExpanded">{{ editorExpanded ? '退出专注模式' : '专注编辑' }}</n-button><n-button @click="downloadPptdProject">下载完整 PPTD 项目</n-button></div>
              <p v-if="editorVisible" class="pptd-editor-state" aria-live="polite">{{ editorStatus }}</p>
              <iframe v-if="editorVisible" ref="editorFrame" :src="editorUrl" title="PPTD 项目编辑器" :class="['pptd-editor-frame', { 'pptd-editor-frame--expanded': editorExpanded }]" sandbox="allow-scripts allow-same-origin" referrerpolicy="same-origin"></iframe>
            </section>

            <section v-if="previewData?.sources?.length" class="revision-box">
              <div class="revision-box__heading"><div><h3>研究来源</h3><p>共 {{ previewData.sources.length }} 项，已按幻灯片建立引用映射。</p></div><n-tag size="small" type="success">可追溯</n-tag></div>
              <ul>
                <li v-for="source in previewData.sources" :key="source.id"><a :href="source.url" target="_blank" rel="noreferrer">{{ source.title }}</a><span v-if="source.year"> · {{ source.year }}</span></li>
              </ul>
            </section>

            <section class="revision-box">
              <div class="revision-box__heading">
                <div>
                  <h3>继续修改这份 PPT</h3>
                  <p>写下要修改的页面、内容和风格。生成新版本后将重新检查每一页。</p>
                </div>
                <n-tag size="small" type="info">会生成新版本</n-tag>
              </div>
              <PromptField v-model="revisionPrompt" aria-label="新版本修改要求" :min="3" :max="6" :limit="4000"
                placeholder="例如：把第 2 页改成客户痛点，第 5 页增加一个竞品对比，整体语气更像产品发布会。" />
              <div class="actions">
                <n-button type="primary" :loading="revisionSubmitting" @click="submitRevision">
                  <template #icon><n-icon><SparklesOutline /></n-icon></template>
                  按提示词生成新版本
                </n-button>
                <n-button size="large" @click="downloadCurrent">
                  <template #icon><n-icon><DownloadOutline /></n-icon></template>
                  下载 {{ outputFormatLabel(activeTask) }}
                </n-button>
                <n-button size="large" :disabled="revisionSubmitting" @click="backToForm">再生成一份</n-button>
              </div>
            </section>
          </section>
        </div>

        <aside class="recent-panel">
          <div class="recent-header">
            <div>
              <h2>最近任务</h2>
              <p>{{ recentRetentionLabel }}</p>
            </div>
            <n-button size="small" :loading="isLoadingRecent" @click="loadRecent">刷新</n-button>
          </div>
          <n-alert v-if="recentError" type="warning" :title="recentError" class="compact-alert" />
          <div v-if="recentTasks.length" class="recent-list">
            <button v-for="item in recentTasks" :key="item.taskId" type="button" class="recent-item" :disabled="isSubmitting || revisionSubmitting" :aria-current="item.taskId === taskId ? 'true' : undefined" @click="openRecent(item)">
              <strong>{{ recentTitle(item) }}</strong>
              <span class="recent-time">{{ formatTime(item.createdAt) }}<template v-if="auth.isRoot"> · 用户 #{{ item.userId }}</template></span>
              <n-tag size="small" :type="tagType(item.status)">{{ statusLabel(item) }}</n-tag>
            </button>
          </div>
          <n-empty v-else-if="!isLoadingRecent" description="暂无 PPT 生成记录" />
        </aside>
      </section>
    </div>
  </div>
</template>

<script setup>
import { useConfirmation } from '@/composables/useConfirmation'
import { createPptMonitor } from './taskMonitor'
import { submissionKey } from './submission'
import { makeClips } from './sourceClips'
import SourceClips from './SourceClips.vue'
import { requestChannel } from '@/utils/requestChannel'
import StyleLibrary from './StyleLibrary.vue'
import PromptField from './PromptField.vue'
import { useRoute } from 'vue-router'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { NAlert, NButton, NEmpty, NIcon, NInputNumber, NProgress, NTag } from 'naive-ui'
import {
  ChevronDownOutline,
  ColorPaletteOutline,
  DocumentTextOutline,
  DownloadOutline,
  EaselOutline,
  AlertCircleOutline,
  RefreshOutline,
  SparklesOutline,
  TimeOutline
} from '@vicons/ionicons5'
import {
  createPptGenerationTask,
  downloadGeneratedPpt,
  getQuotaSettings,
  getPptHtmlPreview,
  getPptPreview,
  getPptPreviewImage,
  getPptGenerationStatus,
  getPptTemplates,
  getRecentPptGenerations,
  cancelPptGenerationTask,
  revisePptGenerationTask
} from '@/api'
import { apiUrl, BASE_URL } from '@/utils/request'
import { useAuthStore } from '@/stores/auth'

const message = useMessage()
const confirmAction = useConfirmation()
const auth = useAuthStore()
const step = ref('form')
const prompt = ref('')
const templateKey = ref('pptd-navy-cyan-technology')
const outputFormat = ref('pptx')
const researchMode = ref('auto')
const visualMode = ref('best_effort')
const motionMode = ref('auto')
const imageGenerationMode = ref('off')
const requestedPageCount = ref(0)
const requestedImageGenerationCount = ref(0)
const fontFamily = ref('Microsoft YaHei')
const templateFile = ref(null)
// sourceFile is always the actual upload. Selecting clips replaces that File
// with a plain text attachment. Only this editor retains the original PDF.
const sourceFile = ref(null)
const clips = shallowRef(null)
const editingSource = ref(false)
const sourcePdf = computed(() => clips.value?.original ||
  (/\.pdf$/i.test(sourceFile.value?.name || '') ? sourceFile.value : null))
const samplePrompt = '给高中生上一节关于潮汐的自然课。先从海边涨潮的生活场景切入，解释月球和太阳的影响，用一张图比较大潮和小潮，最后留两个课堂问题。'
const catalogFailed = ref(false)
const templates = ref([])
const themeByFormat = { pptx: 'pptd-navy-cyan-technology', html: 'html-reveal-white' }
const isSubmitting = ref(false)
const isLoadingRecent = ref(false)
const recentTasks = ref([])
const recentError = ref('')
const recentScope = ref('own')
const recentRetention = ref({ maxPerUser: 5, maxTotal: 20 })
const errorMsg = ref('')
const activeTask = ref(null)
const previewData = ref(null)
const previewImageUrls = ref({})
const htmlPreviewUrl = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const revisionPrompt = ref('')
const revisionSubmitting = ref(false)
const editorVisible = ref(false)
const editorExpanded = ref(false)
const editorStatus = ref('正在加载项目编辑器…')
const taskFailed = ref(false)
const previewSelectedIndex = ref(0)
const taskId = ref('')
const taskAccessToken = ref('')
const progress = ref(0)
const progressStage = ref('queued')
const progressStageLabel = ref('等待后台生成')
const queuePosition = ref(0)
const connectionIssue = ref('')
const editorFrame = ref(null)
const ownsActiveTask = computed(() => Boolean(auth.user?.id) && Number(activeTask.value?.userId) === auth.user.id)
const cancelling = ref(false)
let previewGeneration = 0
let previewAbortController = null
const route = useRoute()
const lifetime = new AbortController()
const recentRequests = requestChannel(lifetime.signal)
const restoreRequests = requestChannel(lifetime.signal)
const newTaskKey = submissionKey()
const revisionKey = submissionKey()
let draftStarted = false
let uploadedFor = ''
const PPT_TASK_TOKENS_KEY = 'ppt-generation-task-tokens-v2'
const PPT_ACTIVE_TASK_KEY = 'ppt-generation-active-task-v2'
const pptCreditPerTask = ref(10)
const imageGenerationQuality = ref('medium')
const imageGenerationMaxImages = ref(3)
const imageCredits = ref({ low: 2, medium: 4, high: 8 })
const imageGenerationCountMax = computed(() => imageGenerationMode.value === 'supplement'
  ? Math.min(2, imageGenerationMaxImages.value)
  : imageGenerationMaxImages.value)
const pptImageCount = computed(() => {
  if (outputFormat.value !== 'pptx' || !['supplement', 'prefer'].includes(imageGenerationMode.value)) return 0
  return Math.min(imageGenerationCountMax.value, Math.max(1, Number(requestedImageGenerationCount.value || imageGenerationCountMax.value)))
})
const recentRetentionLabel = computed(() => recentScope.value === 'all'
  ? `全站保留最多 ${recentRetention.value.maxTotal || 20} 条终态任务；活动任务始终显示`
  : `每账号保留最多 ${recentRetention.value.maxPerUser || 5} 条终态任务；活动任务始终显示`)
const pptImageCredits = computed(() => pptImageCount.value * (imageCredits.value[imageGenerationQuality.value] || imageCredits.value.medium))
const pptEstimatedCredits = computed(() => pptCreditPerTask.value + pptImageCredits.value)
const fontOptions = [
  { value: 'Microsoft YaHei', label: '微软雅黑（默认）' },
  { value: 'Noto Sans CJK SC', label: 'Noto Sans CJK SC' },
  { value: 'PingFang SC', label: '苹方' },
  { value: 'Source Han Sans SC', label: '思源黑体' },
  { value: 'SimSun', label: '宋体' }
]
const previewSlides = computed(() => previewData.value?.slides || [])
const formatTemplates = computed(() => templates.value.filter(item => !Array.isArray(item.formats) || item.formats.includes(outputFormat.value)))
const selectedTemplate = computed(() => formatTemplates.value.find(item => item.key === templateKey.value) || formatTemplates.value[0] || null)
const selectedPreviewSlide = computed(() => previewSlides.value[previewSelectedIndex.value] || null)
const motionModeLabels = { auto: '自动动效', subtle: '克制动效', expressive: '强调动效', off: '无动效' }
const preferenceSummary = computed(() => {
  const parts = [
    fontOptions.find(item => item.value === fontFamily.value)?.label || fontFamily.value,
    researchMode.value === 'auto' ? '自动研究' : '仅本地资料',
    visualMode.value === 'strict' ? '严格配图' : '尽力配图'
  ]
  parts.push(requestedPageCount.value ? `${requestedPageCount.value} 页` : '智能页数')
  if (outputFormat.value === 'html') parts.push(motionModeLabels[motionMode.value] || motionModeLabels.auto)
  else parts.push(imageGenerationMode.value === 'prefer' ? '优先 GPT 生图' : imageGenerationMode.value === 'supplement' ? '补充 GPT 生图' : '不开启 GPT 生图')
  return parts.join(' · ')
})
// Vite dev server only serves the vendored editor reliably through its explicit static file.
// A trailing directory route falls back to the app SPA and used to show the site home page.
const editorUrl = computed(() => taskId.value ? `/pptd-editor/upstream/index.html?taskId=${encodeURIComponent(taskId.value)}` : '')
const stageItems = [
  { key: 'queued', label: '排队', icon: TimeOutline },
  { key: 'researching', label: '联网研究', icon: DocumentTextOutline },
  { key: 'planning', label: '叙事规划', icon: ColorPaletteOutline },
  { key: 'authoring', label: '自主创作', icon: SparklesOutline },
  { key: 'rendering', label: '真实渲染', icon: EaselOutline },
  { key: 'reviewing', label: '质量审查', icon: EaselOutline }
]

const runningTitle = computed(() => activeTask.value?.sourceFileName || activeTask.value?.paperFileName || activeTask.value?.templateFileName || 'PPT 生成任务')

const monitor = createPptMonitor({
  connect: id => new EventSource(apiUrl(`/ppt-generate/stream/${encodeURIComponent(id)}`), {
    withCredentials: /^https?:\/\//i.test(BASE_URL)
  }),
  read: (id, signal) => getPptGenerationStatus(id, taskAccessToken.value, signal),
  connection: text => { connectionIssue.value = text },
  progress(event, data) {
    const queued = event === 'queued' || data.stage === 'queued'
    progress.value = Number(data.progress ?? progress.value)
    progressStage.value = queued ? 'queued' : data.stage || progressStage.value
    progressStageLabel.value = data.stageLabel || data.message || progressStageLabel.value
    queuePosition.value = queued ? data.queuePosition || 0 : 0
  },
  update(data) {
    setActiveTask(data)
    if (data.status !== 'completed' && !taskFailed.value) return
    auth.refresh({ force: true }).catch(() => {})
    loadRecent()
    if (data.status === 'completed') {
      step.value = 'result'
      loadPreview()
      message[data.qaValid === false ? 'warning' : 'success'](outputFormatLabel(data) +
        (data.qaValid === false ? ' 已生成，质量审查有提示' : ' 已生成'))
    } else errorMsg.value = data.errorMessage || (data.status === 'cancelled' ? '任务已取消' : 'PPT 生成失败')
  }
})

onMounted(async () => {
  window.addEventListener('message', handleEditorMessage)
  await auth.refresh().catch(() => {})
  if (lifetime.signal.aborted) return
  await Promise.all([loadTemplates(), loadRecent(), loadQuotaSettings()])
  if (lifetime.signal.aborted || draftStarted || step.value !== 'form') return
  const requested = route.query.taskId
  if (!requested) await restoreActiveTask()
  else {
    const task = recentTasks.value.find(item => item.taskId === requested && Number(item.userId) === auth.user?.id)
    if (task) openRecent(task)
    else if (!recentError.value) message.warning('该任务已过期或不属于当前账号')
  }
})

watch([prompt, sourceFile, templateFile, outputFormat, researchMode, visualMode, motionMode, requestedPageCount, fontFamily,
  imageGenerationMode, requestedImageGenerationCount, templateKey], () => {
  if (step.value === 'form') {
    draftStarted = true
    restoreRequests.cancel()
  }
}, { flush: 'sync' })

watch(outputFormat, (next, previous) => {
  if (formatTemplates.value.some(item => item.key === templateKey.value)) return
  themeByFormat[previous] = templateKey.value
  const preferred = themeByFormat[next]
  templateKey.value = formatTemplates.value.find(item => item.key === preferred)?.key || formatTemplates.value[0]?.key || preferred
})

watch([imageGenerationMode, imageGenerationCountMax], ([mode, maximum]) => {
  if (mode === 'off') {
    requestedImageGenerationCount.value = 0
    return
  }
  requestedImageGenerationCount.value = Math.min(maximum, Math.max(1, Number(requestedImageGenerationCount.value || maximum)))
})

onBeforeUnmount(() => {
  lifetime.abort()
  monitor.stop()
  clearPreview()
  window.removeEventListener('message', handleEditorMessage)
})

watch([sourceFile, templateFile], () => {
  if (clips.value && sourceFile.value !== clips.value.file && sourceFile.value !== clips.value.original) clips.value = null
  uploadedFor = ''
}, { flush: 'sync' })

async function switchSource() {
  const selection = clips.value
  if (!selection || editingSource.value || isSubmitting.value) return
  if (sourceFile.value === selection.file) {
    editingSource.value = true
    try {
      const accepted = await confirmAction('改用整份 PDF？',
        '点击生成时会上传完整原件，包括没有摘取的页面。摘录仍留在本页，可以随时切回。', '使用整份 PDF', '保留摘录')
      if (!accepted || clips.value !== selection || isSubmitting.value || step.value !== 'form') return
      sourceFile.value = selection.original
    } finally {
      editingSource.value = false
    }
  } else {
    sourceFile.value = selection.file
  }
  errorMsg.value = ''
}

function applyClips(pieces) {
  if (!sourcePdf.value || isSubmitting.value || !editingSource.value) return
  clips.value = makeClips(sourcePdf.value, pieces, clips.value)
  sourceFile.value = clips.value.file
  errorMsg.value = ''
}

function handleTemplateSelect(event) {
  const file = event.target.files?.[0] || null
  event.target.value = ''
  if (file && (!file.name.toLowerCase().endsWith('.pptx') || file.size > 30 * 1024 * 1024)) {
    errorMsg.value = file.size > 30 * 1024 * 1024 ? 'PPT 模板不能超过 30MB' : '仅支持 .pptx 模板文件'
    event.target.value = ''
    templateFile.value = null
    return
  }
  errorMsg.value = ''
  templateFile.value = file
}

function handleSourceSelect(event) {
  const file = event.target.files?.[0] || null
  event.target.value = ''
  const lower = file?.name?.toLowerCase() || ''
  if (file && (!isSupportedSource(lower) || file.size > 30 * 1024 * 1024)) {
    errorMsg.value = file.size > 30 * 1024 * 1024 ? '资料文件不能超过 30MB' : '资料支持 PDF、Word、PPT、Excel、TXT、Markdown、CSV 或网页'
    event.target.value = ''
    sourceFile.value = null
    return
  }
  errorMsg.value = ''
  sourceFile.value = file
}

const uncertainSubmission = '尚未确认任务是否已创建。请先刷新最近任务，或留在本页、保持内容不变再次提交。'

function submissionProblem(error, fallback) {
  if (error instanceof TypeError || error?.name === 'AbortError') return uncertainSubmission
  return error?.message || fallback
}

async function submitTask() {
  if (isSubmitting.value || editingSource.value || !selectedTemplate.value) return
  errorMsg.value = ''
  taskFailed.value = false
  if (!prompt.value.trim() && !sourceFile.value) {
    errorMsg.value = '请输入提示词，或上传一份资料'
    return
  }
  if (!auth.isLoggedIn) {
    errorMsg.value = '请先登录账号'
    return
  }
  if (!auth.isRoot && auth.credits < pptEstimatedCredits.value) {
    errorMsg.value = `余额不足，预计需要 ${pptEstimatedCredits.value} 积分`
    return
  }
  if (templateFile.value && (templateFile.value.size > 30 * 1024 * 1024 || !templateFile.value.name.toLowerCase().endsWith('.pptx'))) {
    errorMsg.value = 'PPT 模板无效或超过 30MB'
    return
  }
  if (sourceFile.value && (sourceFile.value.size > 30 * 1024 * 1024 || !isSupportedSource(sourceFile.value.name.toLowerCase()))) {
    errorMsg.value = '资料文件无效或超过 30MB'
    return
  }
  restoreRequests.cancel()
  draftStarted = true
  isSubmitting.value = true
  const owner = auth.user.id
  const payload = {
    prompt: prompt.value.trim(),
    templateKey: templateKey.value,
    outputFormat: outputFormat.value,
    researchMode: researchMode.value,
    visualMode: visualMode.value,
    motionMode: motionMode.value,
    imageGenerationMode: imageGenerationMode.value,
    pageCount: requestedPageCount.value || 0,
    imageGenerationCount: pptImageCount.value,
    fontFamily: fontFamily.value,
    templateFile: outputFormat.value === 'pptx' ? templateFile.value : null,
    sourceFile: sourceFile.value
  }
  try {
    const res = await createPptGenerationTask({
      ...payload, idempotencyKey: newTaskKey.for(payload), signal: lifetime.signal
    })
    if (lifetime.signal.aborted || auth.user?.id !== owner) return
    if (!res.data?.taskId) throw new Error(res.message || uncertainSubmission)
    newTaskKey.clear()
    uploadedFor = res.data.taskId
    acceptTask(res.data)
  } catch (error) {
    if (!lifetime.signal.aborted) errorMsg.value = submissionProblem(error, 'PPT 生成任务提交失败')
  } finally {
    isSubmitting.value = false
  }
}

function acceptTask(data) {
  rememberTaskToken(data.taskId, data.accessToken)
  if (data.credits != null) auth.updateCredits(data.credits)
  openRecent(data)
  loadRecent()
}

function openRecent(item) {
  if (lifetime.signal.aborted) return
  restoreRequests.cancel()
  monitor.stop()
  clearPreview()
  editorVisible.value = editorExpanded.value = false
  connectionIssue.value = ''
  revisionPrompt.value = ''
  revisionKey.clear()
  step.value = item.status === 'completed' ? 'result' : 'running'
  setActiveTask(item)
  errorMsg.value = item.errorMessage || ''
  if (item.status === 'completed') loadPreview()
  else if (!taskFailed.value) monitor.start(item.taskId)
}

async function loadTemplates() {
  const signal = lifetime.signal
  try {
    const res = await getPptTemplates(signal)
    if (signal.aborted) return
    if (!Array.isArray(res.data) || !['html', 'pptx'].every(format => res.data.some(t => t.formats?.includes(format)))) {
      throw new Error('风格目录不完整')
    }
    templates.value = res.data
    catalogFailed.value = false
  } catch {
    if (signal.aborted) return
    catalogFailed.value = true
    templates.value = defaultTemplates()
  }
  if (!formatTemplates.value.some(item => item.key === templateKey.value)) {
    templateKey.value = formatTemplates.value[0]?.key || themeByFormat[outputFormat.value]
  }
}

async function loadPreview() {
  if (lifetime.signal.aborted) return
  clearPreview()
  previewError.value = ''
  if (!taskId.value || activeTask.value?.status !== 'completed') return
  const requestedTaskId = taskId.value
  const requestedToken = taskAccessToken.value
  const generation = ++previewGeneration
  const controller = new AbortController()
  previewAbortController = controller
  previewLoading.value = true
  try {
    const res = await getPptPreview(requestedTaskId, requestedToken, { signal: controller.signal })
    if (generation !== previewGeneration || taskId.value !== requestedTaskId || taskAccessToken.value !== requestedToken) return
    const data = res.data || {}
    data.slides = Array.isArray(data.slides) ? data.slides : []
    previewData.value = data
    previewSelectedIndex.value = Math.min(previewSelectedIndex.value, Math.max(0, data.slides.length - 1))
    // Keep at most four images in flight and publish each page as soon as it
    // arrives. A 30-page deck must not lose its last six thumbnails.
    const imageFiles = [...new Set(data.slides.map(slide => slide.imageFile).filter(Boolean))]
    let missing = 0
    async function loadImages() {
      while (imageFiles.length && !controller.signal.aborted) {
        const fileName = imageFiles.shift()
        try {
          const url = await getPptPreviewImage(requestedTaskId, fileName, requestedToken, { signal: controller.signal })
          if (generation !== previewGeneration || controller.signal.aborted) {
            URL.revokeObjectURL(url)
            return
          }
          previewImageUrls.value[fileName] = url
        } catch {
          if (controller.signal.aborted) return
          missing++
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, imageFiles.length) }, loadImages))
    if (generation !== previewGeneration || controller.signal.aborted) return
    if (missing) previewError.value = `有 ${missing} 张预览图加载失败，可以刷新预览。`
    if (outputFormatLabel(activeTask.value) === 'HTML') {
      const url = await getPptHtmlPreview(requestedTaskId, requestedToken, { signal: controller.signal })
      if (generation !== previewGeneration || taskId.value !== requestedTaskId || taskAccessToken.value !== requestedToken) {
        URL.revokeObjectURL(url)
        return
      }
      if (htmlPreviewUrl.value) URL.revokeObjectURL(htmlPreviewUrl.value)
      htmlPreviewUrl.value = url
    }
  } catch (error) {
    if (error?.name === 'AbortError') return
    if (generation !== previewGeneration || taskId.value !== requestedTaskId) return
    previewError.value = error.message || '网页预览加载失败'
  } finally {
    if (generation === previewGeneration) {
      previewLoading.value = false
      previewAbortController = null
    }
  }
}

function clearPreview() {
  previewGeneration += 1
  previewLoading.value = false
  if (previewAbortController) {
    previewAbortController.abort()
    previewAbortController = null
  }
  Object.values(previewImageUrls.value || {}).forEach(url => URL.revokeObjectURL(url))
  previewImageUrls.value = {}
  if (htmlPreviewUrl.value) URL.revokeObjectURL(htmlPreviewUrl.value)
  htmlPreviewUrl.value = ''
  previewData.value = null
  previewError.value = ''
  previewSelectedIndex.value = 0
}

async function submitRevision() {
  if (revisionSubmitting.value || !taskId.value) return
  const promptText = revisionPrompt.value.trim()
  if (!promptText) {
    errorMsg.value = '请输入自然语言修改要求'
    return
  }
  revisionSubmitting.value = true
  errorMsg.value = ''
  taskFailed.value = false
  const payload = { taskId: taskId.value, prompt: promptText }
  const owner = auth.user?.id
  try {
    const res = await revisePptGenerationTask(payload.taskId, taskAccessToken.value, {
      prompt: promptText, idempotencyKey: revisionKey.for(payload), signal: lifetime.signal
    })
    if (lifetime.signal.aborted || owner !== auth.user?.id || taskId.value !== payload.taskId) return
    if (!res.data?.taskId) throw new Error(res.message || uncertainSubmission)
    acceptTask(res.data)
  } catch (error) {
    if (!lifetime.signal.aborted && taskId.value === payload.taskId) errorMsg.value = submissionProblem(error, 'PPT 修改提交失败')
  } finally {
    revisionSubmitting.value = false
  }
}

async function loadQuotaSettings() {
  try {
    const res = await getQuotaSettings(lifetime.signal)
    if (lifetime.signal.aborted) return
    pptCreditPerTask.value = Number(res.data?.pptCreditPerTask || 10)
    imageGenerationQuality.value = ['low', 'medium', 'high'].includes(res.data?.pptImageGenerationQuality) ? res.data.pptImageGenerationQuality : 'medium'
    imageGenerationMaxImages.value = Math.min(10, Math.max(1, Number(res.data?.pptImageGenerationMaxImages || 3)))
    imageCredits.value = {
      low: Number(res.data?.imageLowCredits || 2),
      medium: Number(res.data?.imageMediumCredits || 4),
      high: Number(res.data?.imageHighCredits || 8)
    }
  } catch {
    pptCreditPerTask.value = 10
    imageGenerationQuality.value = 'medium'
    imageGenerationMaxImages.value = 3
    imageCredits.value = { low: 2, medium: 4, high: 8 }
  }
}

async function loadRecent() {
  const signal = recentRequests.begin()
  isLoadingRecent.value = true
  recentError.value = ''
  try {
    const res = await getRecentPptGenerations(Object.values(readTaskTokens()), signal)
    if (signal.aborted) return
    recentTasks.value = Array.isArray(res.data) ? res.data : []
    recentScope.value = res.scope || 'own'
    recentRetention.value = res.retention || { maxPerUser: 5, maxTotal: 20 }
  } catch (error) {
    if (!signal.aborted) recentError.value = error.message || '最近任务加载失败'
  } finally {
    if (!signal.aborted) isLoadingRecent.value = false
  }
}

function setActiveTask(data) {
  if (!data?.taskId) return
  activeTask.value = data
  taskFailed.value = ['error', 'cancelled'].includes(data.status)
  taskId.value = data.taskId
  taskAccessToken.value = data.accessToken || tokenForTask(data.taskId)
  persistActiveTask()
  progress.value = Number(data.progress || 0)
  progressStage.value = data.progressStage || 'queued'
  progressStageLabel.value = data.progressStageLabel || statusLabel(data)
  queuePosition.value = data.queuePosition || 0
}

// Browsing a previous job should not quietly replace a half-written draft.
// Bring the settings back only on an explicit retry of the owner's own task.
function editFailed() {
  const data = activeTask.value
  if (!ownsActiveTask.value || !data) return
  // This is a deliberate new attempt, even if a lost response meant the
  // previous task was first discovered via the recent list.
  newTaskKey.clear()
  backToForm()
  if (uploadedFor !== data.taskId) {
    templateFile.value = sourceFile.value = null
    if (data.templateFileName || data.sourceFileName) message.info('请重新选择这份任务的本地资料或模板。')
  }
  prompt.value = data.prompt || ''
  researchMode.value = data.researchMode === 'off' ? 'off' : 'auto'
  templateKey.value = data.templateKey || templateKey.value
  outputFormat.value = normalizeOutputFormat(data.outputFormat || outputFormat.value)
  visualMode.value = data.visualMode === 'strict' ? 'strict' : 'best_effort'
  motionMode.value = ['subtle', 'expressive', 'off'].includes(data.motionMode) ? data.motionMode : 'auto'
  imageGenerationMode.value = ['supplement', 'prefer'].includes(data.imageGenerationMode) ? data.imageGenerationMode : 'off'
  requestedPageCount.value = Number(data.requestedPageCount) >= 3 && Number(data.requestedPageCount) <= 30 ? Number(data.requestedPageCount) : 0
  requestedImageGenerationCount.value = Number(data.requestedImageGenerationCount) || Number(data.imageGenerationCount) || 0
  fontFamily.value = data.fontFamily || fontFamily.value
}

async function downloadCurrent() {
  if (activeTask.value?.status !== 'completed' || !taskId.value) return
  try {
    await downloadGeneratedPpt(taskId.value, taskAccessToken.value, activeTask.value?.outputFormat)
  } catch (error) {
    errorMsg.value = error.message || `${outputFormatLabel(activeTask.value)} 下载失败`
  }
}

async function downloadPptdProject() {
  if (!activeTask.value?.pptdAvailable) return
  try { await downloadGeneratedPpt(taskId.value, taskAccessToken.value, 'pptx', 'pptd') }
  catch (error) { errorMsg.value = error.message || 'PPTD 项目下载失败' }
}

function handleEditorMessage(event) {
  if (!editorVisible.value || !editorFrame.value || event.source !== editorFrame.value.contentWindow || event.origin !== window.location.origin) return
  if (event.data?.type === 'pptd-editor-ready') {
    editorStatus.value = `项目已加载：v${event.data?.version || activeTask.value?.version || 1}。可直接在画布中编辑，保存会创建新版本。`
    return
  }
  if (event.data?.type === 'pptd-editor-close') {
    editorVisible.value = false
    editorExpanded.value = false
    return
  }
  if (event.data?.type !== 'pptd-version-created') return
  const task = event.data.task
  if (!task?.taskId) return
  acceptTask(task)
}

function toggleEditor() {
  editorVisible.value = !editorVisible.value
  if (editorVisible.value) editorStatus.value = '正在加载项目编辑器…'
  else editorExpanded.value = false
}

function resetForm() {
  newTaskKey.clear()
  uploadedFor = ''
  prompt.value = ''
  researchMode.value = 'auto'
  visualMode.value = 'best_effort'
  motionMode.value = 'auto'
  imageGenerationMode.value = 'off'
  requestedPageCount.value = 0
  requestedImageGenerationCount.value = 0
  fontFamily.value = 'Microsoft YaHei'
  templateFile.value = null
  sourceFile.value = null
  errorMsg.value = ''
}

function resetAndBackToForm() {
  resetForm()
  backToForm()
}

function backToForm() {
  monitor.stop()
  restoreRequests.cancel()
  editorVisible.value = editorExpanded.value = false
  revisionKey.clear()
  connectionIssue.value = ''
  clearActiveTask()
  step.value = 'form'
  activeTask.value = null
  taskFailed.value = false
  errorMsg.value = ''
  taskId.value = ''
  taskAccessToken.value = ''
  progress.value = 0
  queuePosition.value = 0
  revisionPrompt.value = ''
  clearPreview()
}

async function cancelCurrentPpt() {
  const id = taskId.value
  if (!id || cancelling.value || !ownsActiveTask.value) return
  if (!await confirmAction('停止生成演示？', '本次任务将停止，积分返还进度请以账户记录为准。', '停止生成', '继续生成')) return
  if (lifetime.signal.aborted || taskId.value !== id || !ownsActiveTask.value || step.value !== 'running' || taskFailed.value) return
  cancelling.value = true
  try {
    const res = await cancelPptGenerationTask(id, lifetime.signal)
    if (lifetime.signal.aborted) return
    if (res.code !== 200) throw new Error(res.message || '取消失败')
    if (res.data?.credits != null) auth.updateCredits(res.data.credits)
    if (id === taskId.value) monitor.refresh()
    loadRecent()
    message.success('已取消演示生成任务')
  } catch (error) {
    if (!lifetime.signal.aborted && id === taskId.value) {
      message.error(error.message || '未能确认取消结果，请查看最新进度。')
      monitor.refresh()
    }
  } finally { cancelling.value = false }
}

async function restoreActiveTask() {
  const saved = readActiveTask()
  if (!saved?.taskId || (saved.owner && saved.owner !== auth.user?.id)) return
  const signal = restoreRequests.begin()
  try {
    const res = await getPptGenerationStatus(saved.taskId, saved.accessToken || tokenForTask(saved.taskId), signal)
    if (signal.aborted || draftStarted || step.value !== 'form') return
    if (res.data?.taskId === saved.taskId && (Number(res.data.userId) === auth.user?.id || auth.isRoot)) openRecent(res.data)
  } catch (error) {
    if (signal.aborted) return
    if ([401, 403, 404].includes(error.status)) clearActiveTask()
    else message.warning('暂时无法恢复上次任务，可从最近任务重新打开。')
  }
}

function readTaskTokens() {
  try {
    return JSON.parse(sessionStorage.getItem(PPT_TASK_TOKENS_KEY) || '{}')
  } catch {
    return {}
  }
}

function rememberTaskToken(id, accessToken) {
  if (!id || !accessToken) return
  const tokens = readTaskTokens()
  delete tokens[id]
  tokens[id] = accessToken
  const recentEntries = Object.entries(tokens).slice(-20)
  try {
    sessionStorage.setItem(PPT_TASK_TOKENS_KEY, JSON.stringify(Object.fromEntries(recentEntries)))
  } catch {
    // Private browsing / quota restrictions must not turn a successful task into a submit error.
  }
}

function tokenForTask(id) {
  return readTaskTokens()[id] || ''
}

function readActiveTask() {
  try {
    return JSON.parse(sessionStorage.getItem(PPT_ACTIVE_TASK_KEY) || 'null')
  } catch {
    return null
  }
}

function persistActiveTask() {
  if (!taskId.value) return
  try {
    sessionStorage.setItem(PPT_ACTIVE_TASK_KEY, JSON.stringify({
      owner: auth.user?.id,
      taskId: taskId.value,
      accessToken: taskAccessToken.value || ''
    }))
  } catch {
    // Continue with in-memory state when sessionStorage is unavailable.
  }
}

function clearActiveTask() {
  try { sessionStorage.removeItem(PPT_ACTIVE_TASK_KEY) } catch {}
}

function defaultTemplates() {
  return [
    {
      key: 'pptd-navy-cyan-technology', formats: ['pptx'], category: 'pptd',
      name: 'Navy Cyan Technology', displayName: '深蓝科技', family: '科技',
      description: '深蓝底与青色高光，适合技术方案。', palette: ['57DAF5', '092944', '9DEAC6', 'F1F8FF', '112D47']
    },
    {
      key: 'html-reveal-white', formats: ['html'], category: 'html',
      name: 'Reveal White', description: '白底高可读主题，适合文档、课程和知识分享。'
    }
  ]
}

function normalizeOutputFormat(value) {
  return String(value || 'pptx').toLowerCase() === 'html' ? 'html' : 'pptx'
}

function outputFormatLabel(task) {
  return normalizeOutputFormat(task?.outputFormat || outputFormat.value) === 'html' ? 'HTML' : 'PPTX'
}

function recentTitle(item) {
  return item.sourceFileName || item.paperFileName || item.templateFileName || trimPrompt(item.prompt)
}

function isSupportedSource(name) {
  return /\.(pdf|docx|pptx|xlsx|txt|md|csv|html|htm)$/i.test(name || '')
}

function trimPrompt(value) {
  const text = value || '仅提示词生成'
  return text.length > 28 ? `${text.slice(0, 28)}...` : text
}

function statusLabel(item) {
  if (item.status === 'completed') return '已完成'
  if (item.refundPending) return '返还待处理'
  if (item.status === 'cancelled') return '已取消'
  if (item.status === 'error') return '失败'
  if (item.status === 'generating') return item.progressStageLabel || '生成中'
  return item.queuePosition > 0 ? `排队第 ${item.queuePosition} 位` : '排队中'
}

function tagType(status) {
  if (status === 'completed') return 'success'
  if (status === 'error') return 'error'
  if (status === 'generating') return 'info'
  return 'warning'
}

function formatTime(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<style scoped lang="scss">
.ppt-page {
  background: var(--desk-bg);
}

.quota-line {
  margin-top: 6px;
  color: var(--desk-accent);
  font-size: 14px;
}

.container {
  width: min(1280px, 91%);
  padding: 0;
  margin: 0 auto;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 290px;
  gap: 20px;
  align-items: start;
}

.ppt-page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.panel,
.recent-panel {
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  border-radius: 2px;
  box-shadow: var(--desk-shadow);
}

.panel {
  padding: 24px;
}

.panel-header,
.recent-header,
.progress-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

h1,
h2,
h3 {
  margin: 0;
  color: var(--desk-text);
}

p {
  margin: 6px 0 0;
  color: var(--desk-muted);
}

.prompt-header, .attachments, .attachment, .file-box, .pages {
  display: flex;
  align-items: center;
  gap: 8px;
}
.prompt-header { justify-content: space-between; margin-bottom: 12px; min-height: 34px; }
.prompt-header label { font-size: 20px; font-weight: 650; }
.example, .attachment button {
  border: 0;
  background: none;
  cursor: pointer;
  font-size: 14px;
  color: var(--desk-accent);
  min-height: 34px;
}
.example:hover { text-decoration: underline; text-underline-offset: 3px; }
.attachments { flex-wrap: wrap; margin-top: 12px; gap: 8px 12px; }
.attachment { border-radius: 11px; background: var(--desk-soft); max-width: 100%; min-width: 0; }
.attachment:focus-within { outline: 2px solid var(--desk-accent); outline-offset: 2px; }
.attachment button { font-size: 21px; padding: 3px 12px; }
.file-box { position: relative; cursor: pointer; padding: 9px 14px; min-width: 0; font-size: 14px; font-weight: 500; }
.file-box:hover { color: var(--desk-accent); }
.file-box span { overflow-wrap: anywhere; }
.file-box input { position: absolute; inset: 0; cursor: pointer; width: 100%; height: 100%; opacity: 0; }
.field-label { display: block; font-weight: 600; margin-bottom: 9px; }
.output-setup { display: grid; grid-template-columns: minmax(0, 1fr) minmax(152px, .36fr); align-items: start; gap: 22px; margin: 20px 0; }
.pages { flex-direction: column; align-items: stretch; gap: 0; }
.pages small { margin-top: 6px; font-size: 13px; color: var(--desk-muted); }
.pages select { min-height: 44px; padding: 9px; background: var(--desk-surface); color: var(--desk-text); border-radius: 10px; border: 1px solid var(--desk-border); }

.font-family-control {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 15px;
  border: 1px solid var(--desk-border);
  background: var(--desk-surface);
}

.font-family-control__label {
  color: var(--desk-muted);
  font-size: 13px;
}

.font-family-control select {
  min-width: 190px;
  padding: 9px 32px 9px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 2px;
  background: var(--desk-surface);
  color: var(--desk-text);
  font: inherit;
}

.generation-options {
  margin-top: 16px;
  border-radius: 14px;
  border: 1px solid var(--desk-border);
}
.generation-options__header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  cursor: pointer;
  border-radius: 14px;
}
.generation-options__header::-webkit-details-marker { display: none; }
.generation-options__header span { font-weight: 650; white-space: nowrap; }
.generation-options__header small { font-size: 13px; color: var(--desk-muted); }
.generation-options__header .n-icon { margin-left: auto; transition: transform .24s; }
.generation-options[open] .generation-options__header .n-icon { transform: rotate(180deg); }
.generation-options[open] .generation-options__body { border-radius: 0 0 14px 14px; }
@media (prefers-reduced-motion: no-preference) {
  .generation-options[open] .generation-options__body { animation: desk-enter .24s var(--desk-ease); }
}

.generation-options__body {
  display: grid;
  gap: 20px;
  padding: 20px;
  background: var(--desk-soft);
}

.generation-options__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.preference-group {
  min-width: 0;
  padding: 15px;
  border: 1px solid var(--desk-border);
  border-radius: 12px;
  background: var(--desk-surface);
}

.preference-group--wide {
  grid-column: 1 / -1;
}

.preference-group > .field-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.output-format-picker {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.output-format-card {
  display: grid;
  gap: 5px;
  min-height: 86px;
  padding: 13px 14px;
  border: 1px solid var(--desk-border);
  border-radius: 10px;
  background: var(--desk-surface);
  color: var(--desk-text);
  text-align: left;
  cursor: pointer;
  transition: border-color .18s ease, box-shadow .18s ease, background .18s ease;
}

.output-format-card strong {
  color: var(--desk-text);
  letter-spacing: .04em;
}

.output-format-card span {
  color: var(--desk-muted);
  font-size: 12px;
}

.output-format-card.active {
  border-color: var(--desk-accent);
  background: var(--desk-tint);
  box-shadow: inset 3px 0 0 var(--desk-accent), 0 0 0 3px rgba(184, 49, 38, .08);
}

.output-format-card:focus-visible { outline: 2px solid var(--desk-accent); outline-offset: 2px; }

.image-count-control {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid #e2c8b7;
  border-radius: 10px;
  background: var(--desk-soft);
}

.image-count-control > span:first-child {
  display: grid;
  flex: 1;
  gap: 2px;
  color: var(--desk-text);
}

.image-count-control small,
.image-count-control__unit {
  color: var(--desk-muted);
  font-size: 12px;
}

.image-count-control :deep(.n-input-number) {
  width: 86px;
}

.preference-group--wide .output-format-picker:not(.motion-mode-picker) {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.preference-group--wide .field-hint {
  margin: 12px 2px 0;
  line-height: 1.55;
}

.field-hint { font-size: 13px; color: var(--desk-muted); line-height: 1.65; }
.compose-actions { align-items: center; justify-content: flex-end; }
.estimate { margin-right: auto; display: flex; flex-direction: column; font-size: 14px; color: var(--desk-accent); }
.estimate small { color: var(--desk-muted); }

.actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  flex-wrap: wrap;
}

.actions :deep(.n-button) {
  min-width: 0;
}

.actions.centered {
  justify-content: center;
}

.progress-panel,
.result-panel {
  min-height: 420px;
}

.ppt-failure-panel {
  min-height: 420px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  border: 1px solid var(--desk-border);
  background: var(--desk-surface);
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
  border-left: 4px solid var(--desk-accent);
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

.progress-title {
  justify-content: flex-start;
  margin-bottom: 22px;
}

.stage-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 22px;
}

.stage-item {
  border: 1px solid #e5eaf2;
  border-radius: 8px;
  padding: 14px 10px;
  color: var(--desk-muted);
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
}

.stage-item.active {
  color: var(--desk-accent);
  border-color: #d9b5ab;
  background: var(--desk-tint);
}

.result-panel {
  text-align: center;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

.result-panel--wide {
  align-items: stretch;
  text-align: left;
  min-height: 0;
}

.result-toolbar,
.result-heading,
.result-toolbar-actions,
.revision-box__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.result-heading {
  justify-content: flex-start;
}

.result-heading .result-mark {
  flex: 0 0 auto;
  width: 62px;
  height: 62px;
  margin: 0;
}

.result-toolbar-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.preview-alert {
  margin-top: 18px;
}

.preview-empty {
  margin: 20px 0;
  padding: 32px;
  border: 1px dashed #cbd5e1;
  color: var(--desk-muted);
  text-align: center;
}

.html-preview-stage {
  margin-top: 22px;
  border: 1px solid var(--desk-border);
  background: #111827;
  box-shadow: 0 8px 24px rgba(55, 45, 30, .14);
}

.html-preview-frame {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  min-height: 560px;
  border: 0;
  background: var(--desk-text);
}

.html-preview-stage__caption {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  color: var(--desk-border);
  font-size: 12px;
}

.html-preview-stage__caption span {
  color: #94a3b8;
}

.preview-workbench {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 16px;
  margin-top: 22px;
  min-width: 0;
}

.preview-rail {
  display: grid;
  align-content: start;
  gap: 10px;
  max-height: 700px;
  overflow-y: auto;
  padding-right: 2px;
}

.preview-thumb {
  position: relative;
  display: block;
  width: 100%;
  padding: 3px 3px 18px;
  border: 1px solid var(--desk-border);
  background: #f4efe7;
  cursor: pointer;
}

.preview-thumb.active {
  border-color: var(--desk-accent);
  box-shadow: 0 0 0 2px rgba(184, 49, 38, .14);
}

.preview-thumb__canvas {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  height: auto;
  object-fit: contain;
  background: var(--desk-surface);
}

.preview-thumb > span {
  position: absolute;
  right: 6px;
  bottom: 3px;
  color: var(--desk-muted);
  font-size: 10px;
}

.preview-stage {
  min-width: 0;
}

.preview-stage__canvas-wrap {
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border: 1px solid var(--desk-border);
  background: #e7e1d8;
  box-shadow: 0 8px 24px rgba(55, 45, 30, .14);
}

.preview-canvas {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.preview-stage__caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
  color: var(--desk-muted);
  font-size: 12px;
}

.preview-stage__caption > div {
  display: grid;
  gap: 3px;
}

.preview-stage__caption span {
  color: var(--desk-muted);
}

.preview-stage__hint {
  white-space: nowrap;
}

.preview-editor {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 1fr 1fr 1.6fr auto;
  gap: 10px;
  align-items: start;
  padding: 14px;
  border: 1px solid var(--desk-border);
  background: #f4efe7;
}

.preview-editor__heading {
  display: grid;
  gap: 4px;
  color: var(--desk-text);
  font-size: 13px;
}

.preview-editor__heading span {
  color: var(--desk-muted);
  font-size: 11px;
}

.preview-editor__nav {
  display: flex;
  gap: 6px;
}

.preview-slide {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  padding: 22px 24px 18px;
  background: var(--preview-bg);
  color: var(--preview-text);
  border: 1px solid color-mix(in srgb, var(--preview-accent) 35%, #ffffff 65%);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.12);
}

.preview-slide::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: var(--preview-accent);
}

.preview-slide-index {
  position: absolute;
  top: 10px;
  right: 14px;
  color: color-mix(in srgb, var(--preview-text) 60%, transparent);
  font-size: 10px;
  letter-spacing: .08em;
}

.preview-slide-section {
  color: var(--preview-highlight);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .1em;
  text-transform: uppercase;
}

.preview-slide h3 {
  max-width: 90%;
  margin-top: 12px;
  color: var(--preview-text);
  font-size: clamp(16px, 2.2vw, 27px);
  line-height: 1.15;
}

.preview-slide-headline {
  color: color-mix(in srgb, var(--preview-text) 72%, transparent);
  font-size: 12px;
  line-height: 1.4;
}

.preview-slide-bullets {
  display: grid;
  gap: 5px;
  margin: 14px 0 0;
  padding-left: 17px;
  color: color-mix(in srgb, var(--preview-text) 88%, transparent);
  font-size: 12px;
  line-height: 1.35;
}

.preview-slide-image {
  display: block;
  max-width: 54%;
  max-height: 44%;
  margin: 10px 0 0 auto;
  object-fit: contain;
  border: 1px solid color-mix(in srgb, var(--preview-accent) 35%, transparent);
}

.preview-slide-metrics {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.preview-slide-metrics span {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 6px 9px;
  border: 1px solid color-mix(in srgb, var(--preview-accent) 36%, transparent);
  color: color-mix(in srgb, var(--preview-text) 74%, transparent);
  font-size: 9px;
}

.preview-slide-metrics strong {
  color: var(--preview-accent);
  font-size: 16px;
}

.preview-input {
  position: relative;
  z-index: 1;
  margin-top: 8px;
}

.preview-input--title :deep(.n-input__input-el) {
  font-weight: 700;
}

.revision-box {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--desk-border);
}

.pptd-editor-frame {
  width: 100%;
  height: min(720px, 72vh);
  margin-top: 16px;
  border: 1px solid rgba(148, 163, 184, .3);
  border-radius: 14px;
  background: #090b10;
}

.pptd-editor-frame--expanded {
  height: max(820px, calc(100vh - 92px));
}

.pptd-editor-guide {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 14px;
}

.pptd-editor-guide span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px 6px 7px;
  border: 1px solid #e1e7ef;
  border-radius: 999px;
  color: #526174;
  background: var(--desk-soft);
  font-size: 12px;
}

.pptd-editor-guide b {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: var(--preview-accent);
  font-size: 11px;
}

.pptd-editor-state {
  margin: 12px 0 -4px;
  color: var(--desk-muted);
  font-size: 13px;
}

.revision-box__heading {
  align-items: flex-start;
  margin-bottom: 12px;
}

.revision-box__heading h3 {
  font-size: 18px;
}

.revision-box__heading p {
  font-size: 13px;
}

.result-mark {
  width: 82px;
  height: 82px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: #ecfdf5;
  color: #047857;
  margin-bottom: 18px;
}

.recent-panel {
  padding: 18px;
  position: sticky;
  top: 88px;
}

.recent-header {
  align-items: center;
  margin-bottom: 14px;
}

.recent-header h2 { font-size: 18px; }
.recent-header p { font-size: 13px; color: var(--desk-muted); margin-top: 5px; line-height: 1.6; }
.recent-header :deep(.n-button) { flex-shrink: 0; }

.recent-list {
  display: grid;
  gap: 10px;
}

.recent-item {
  width: 100%; min-width: 0; padding: 13px;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px;
  border: 1px solid var(--desk-border); border-radius: 11px;
  background: var(--desk-surface); text-align: left; cursor: pointer;
  transition: background .2s, border-color .2s;
}
.recent-item[aria-current=true] { border-color: var(--station-teal); }
.recent-item:hover { background: var(--desk-soft); }
.recent-item strong { color: var(--desk-text); font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.recent-time { grid-column: 1 / -1; grid-row: 2; color: var(--desk-muted); font-size: 12px; }
.recent-item :deep(.n-tag) { grid-column: 2; grid-row: 1; justify-self: end; }

.compact-alert {
  margin-bottom: 12px;
}

@media (max-width: 1190px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .recent-panel {
    position: static;
  }
}

@media (max-width: 720px) {
  .container {
    width: calc(100% - 28px);
  }

  .panel {
    padding: 18px;
  }

  .panel-header { flex-direction: column; }

  .ppt-page-header { position: relative; }
  .ppt-page-header h1 { padding-right: 98px; }
  .ppt-page-header .station-action { position: absolute; top: -3px; right: 0; min-height: 38px; padding: 6px 12px; }

  .stage-grid, .generation-options__grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .preference-group--wide .output-format-picker:not(.motion-mode-picker) { grid-template-columns: 1fr; }
  .generation-options__body { padding: 12px; gap: 14px; }
  .preference-group { padding: 12px; }
  .output-setup { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .pages { flex-direction: row; align-items: center; gap: 12px; flex-wrap: wrap; }
  .pages .field-label, .pages small { margin: 0; }
  .pages select { flex: 1; }
  .generation-options__header { display: grid; grid-template-columns: minmax(0, 1fr) 22px; gap: 5px; }
  .generation-options__header small { grid-row: 2; grid-column: 1 / -1; }
  .estimate { flex-basis: 100%; margin-bottom: 4px; }

  .preview-workbench {
    grid-template-columns: 78px minmax(0, 1fr);
    gap: 10px;
  }

  .html-preview-frame {
    min-height: 360px;
  }

  .html-preview-stage__caption {
    align-items: flex-start;
    flex-direction: column;
  }

  .preview-editor {
    grid-template-columns: 1fr;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr;
  }

  .actions :deep(.n-button) {
    width: 100%;
  }

  .progress-title {
    align-items: center;
  }

  .ppt-failure-panel {
    align-items: stretch;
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

  .stage-item {
    justify-content: flex-start;
  }


  .result-toolbar,
  .revision-box__heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .pptd-editor-guide {
    gap: 6px;
  }

  .pptd-editor-guide span {
    width: 100%;
  }

  .pptd-editor-frame {
    height: min(760px, 78vh);
    border-radius: 10px;
  }

  .pptd-editor-frame--expanded {
    height: calc(100vh - 24px);
  }

  .result-toolbar-actions {
    justify-content: flex-start;
  }

  .preview-stage__caption {
    align-items: flex-start;
    flex-direction: column;
  }

  .preview-stage__hint {
    white-space: normal;
  }

  .output-format-card, .file-box { min-height: 44px; }
}

.workspace-main, .recent-panel, .output-format-card, .preference-group { min-width: 0; }
.ppt-page-header .station-action { white-space: nowrap; font-size: 14px; }
@media (max-width: 540px) {
  .panel { padding: 14px; }
  .output-format-card { padding: 10px; overflow-wrap: anywhere; }
  .font-family-control { flex-wrap: wrap; }
  .font-family-control select { width: 100%; min-width: 0; }
  .generation-options__body, .preference-group { padding: 10px; min-width: 0; }
  .actions { flex-wrap: wrap; }
  .prompt-header label { font-size: 17px; }
  .file-box { padding: 8px 9px; font-size: 13px; }
  .pages small { font-size: 12px; }
  .pages { gap: 8px; }
}
</style>
