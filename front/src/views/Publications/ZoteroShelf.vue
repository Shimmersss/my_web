<template>
  <div class="publications-page">
    <section>
      <div v-if="!unconfigured" class="library-main">
        <div class="page-header">
          <p>同步自 Zotero · 共 {{ total }} 条 · 显示 {{ filtered.length }} 条匹配</p>
          <div class="sync-status" :class="{ warning: syncWarning }">
            <span class="sync-dot" :class="{ active: syncing }"></span>
            {{ syncing ? '正在同步完整文献库…' : `上次同步：${formatUpdatedAt(updatedAt)}` }}
            <span v-if="syncWarning"> · {{ syncWarning }}</span>
          </div>
        </div>

        <n-alert v-if="error" type="error" title="加载失败" style="margin-bottom: 16px">
          {{ error }}
        </n-alert>

        <n-spin :show="loading">
          <div class="layout" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
            <div class="sidebar-slot">
              <aside class="sidebar" :class="{ collapsed: sidebarCollapsed }" aria-label="文献分组">
                <div class="group-heading">
                  <h2>文献分组</h2>
                  <button
                    class="sidebar-toggle"
                    type="button"
                    :aria-expanded="!sidebarCollapsed"
                    :aria-label="sidebarCollapsed ? '展开分组栏' : '折叠分组栏'"
                    :title="sidebarCollapsed ? '展开分组栏' : '折叠分组栏'"
                    @click="sidebarCollapsed = !sidebarCollapsed"
                  >
                    <n-icon size="18">
                      <ChevronForwardOutline v-if="sidebarCollapsed" />
                      <ChevronBackOutline v-else />
                    </n-icon>
                  </button>
                </div>
                <template v-if="!sidebarCollapsed">
                  <n-input
                    v-model:value="treeFilter"
                    aria-label="过滤文献分组"
                    placeholder="过滤分组..."
                    size="small"
                    clearable
                    style="margin-bottom: 12px"
                  />
                  <div class="coll-list">
                    <button
                      type="button"
                      class="coll-item"
                      :class="{ active: selectedKey === null }"
                      :aria-pressed="selectedKey === null"
                      @click="selectedKey = null"
                    >
                      <span class="coll-name">全部</span>
                      <span class="count">{{ total }}</span>
                    </button>
                    <button
                      v-for="c in visibleCollections"
                      :key="c.key"
                      type="button"
                      class="coll-item"
                      :class="{ active: selectedKey === c.key }"
                      :style="{ paddingLeft: 12 + c.depth * 16 + 'px' }"
                      :aria-pressed="selectedKey === c.key"
                      @click="selectedKey = c.key"
                    >
                      <span class="coll-name" :title="c.name">{{ c.name }}</span>
                      <span class="count" title="含所有子分组的去重文献数">{{ countMap[c.key] || 0 }}</span>
                    </button>
                  </div>
                </template>
              </aside>
            </div>

            <div class="content">
              <div class="filter-bar">
                <n-input
                  v-model:value="keyword"
                  aria-label="搜索文献"
                  placeholder="搜索标题 / 作者 / 期刊 / 摘要..."
                  clearable
                  style="max-width: 360px"
                >
                  <template #prefix>
                    <n-icon><SearchOutline /></n-icon>
                  </template>
                </n-input>
                <n-select
                  v-model:value="typeFilter"
                  aria-label="按文献类型筛选"
                  :options="typeOptions"
                  placeholder="文献类型"
                  clearable
                  style="width: 180px"
                />
                <n-checkbox v-if="selectedKey" v-model:checked="includeDescendants">包含子分组</n-checkbox>
                <n-button @click="load(true)" :loading="syncing" size="small">同步 Zotero</n-button>
              </div>

              <div v-if="filtered.length === 0 && !loading" class="empty">
                <n-empty description="该分组下没有匹配的文献" />
              </div>

              <div v-else class="pub-list">
                <div v-for="item in pagedItems" :key="item.key" class="pub-item">
                  <div class="pub-row">
                    <div class="pub-type">{{ typeLabel(item.itemType) }}</div>
                    <div v-if="hasPdf(item)" class="pdf-badge">PDF</div>
                    <n-dropdown :options="exportOptions" trigger="click" @select="opt => doExport(item.key, opt)">
                      <button type="button" class="export-link">
                        <n-icon size="17"><DownloadOutline /></n-icon>导出
                      </button>
                    </n-dropdown>
                  </div>
                  <h3 class="pub-title">
                    <a v-if="/^https?:\/\//i.test(item.url)" :href="item.url" target="_blank" rel="noopener">{{ item.title || '(无标题)' }}</a>
                    <span v-else>{{ item.title || '(无标题)' }}</span>
                  </h3>
                  <div class="pub-meta">
                    <span v-if="formatCreators(item.creators)">{{ formatCreators(item.creators) }}</span>
                    <span v-if="item.publicationTitle"> · <em>{{ item.publicationTitle }}</em></span>
                    <span v-if="item.date"> · {{ item.date }}</span>
                  </div>

                  <div v-if="item.abstractNote" class="pub-abstract">
                    <p :class="{ collapsed: !expanded[item.key] }">{{ item.abstractNote }}</p>
                    <button
                      v-if="item.abstractNote.length > 200"
                      type="button"
                      class="toggle"
                      :aria-expanded="Boolean(expanded[item.key])"
                      @click="expanded[item.key] = !expanded[item.key]"
                    >{{ expanded[item.key] ? '收起' : '展开' }}</button>
                  </div>

                  <div class="pub-foot">
                    <a v-if="item.DOI" :href="`https://doi.org/${item.DOI}`" target="_blank" rel="noopener" class="doi-link">DOI: {{ item.DOI }}</a>
                    <span v-if="itemCollections(item).length" class="item-colls">
                      <n-icon size="14"><FolderOutline /></n-icon>
                      <span
                        v-for="cn in itemCollections(item)"
                        :key="cn"
                        class="item-coll"
                      >{{ cn }}</span>
                    </span>
                    <span v-if="item.tags && item.tags.length" class="tags">
                      <span v-for="t in item.tags" :key="t.tag" class="tag">{{ t.tag }}</span>
                    </span>
                  </div>

                  <div v-if="item.attachments?.length" class="pub-actions">
                    <div v-for="att in item.attachments" :key="att.key" class="attachment"
                      :class="{ showing: opened.get(item.key)?.key === att.key }">
                      <button type="button" class="preview-file" :title="attachmentName(att)"
                        :aria-label="attachmentButtonLabel(item.key, att)" :aria-describedby="'attachment-' + att.key"
                        :aria-expanded="opened.get(item.key)?.key === att.key" @click="toggle(item.key, att)">
                        <n-icon size="21"><DocumentTextOutline /></n-icon>
                        <span>
                          <strong :id="'attachment-' + att.key">{{ attachmentName(att) }}</strong>
                          <small>{{ attachmentButtonLabel(item.key, att) }}</small>
                        </span>
                      </button>
                      <button type="button" class="get-file" :aria-label="'下载 ' + attachmentName(att)"
                        :title="'下载 ' + attachmentName(att)" @click="downloadAttachment(att)">
                        <n-icon size="20"><DownloadOutline /></n-icon>
                      </button>
                      <button v-if="auth.isRoot && att.isPdf" type="button" class="send-file" :disabled="!!translationSubmitting"
                        :aria-describedby="'attachment-' + att.key" @click="submitToTranslation(att)">
                        {{ translationSubmitting === att.key ? '导入中…' : '提交翻译' }}
                      </button>
                    </div>
                  </div>

                  <div
                    v-if="activeDownload(item)"
                    class="attachment-progress"
                    role="status"
                    aria-live="polite"
                  >
                    <div class="attachment-progress__head">
                      <span>{{ downloadProgressText(activeDownload(item)) }}</span>
                      <span>{{ downloadSizeText(activeDownload(item)) }}</span>
                    </div>
                    <n-progress
                      type="line"
                      :percentage="activeDownload(item).percentage"
                      :show-indicator="false"
                    />
                  </div>

                  <div v-for="preview in opened.has(item.key) ? [opened.get(item.key)] : []"
                    :key="preview.key" class="pdf-frame">
                    <article v-if="preview.kind === 'markdown'" class="md-render markdown-body" v-html="preview.body" />
                    <pre v-else-if="preview.kind === 'text'" class="md-render">{{ preview.body }}</pre>
                    <img v-else-if="preview.kind === 'image'" :src="preview.url" :alt="item.title || '文献附件'" />
                    <PdfCanvasPreview v-else-if="!nativePdf" :file="preview.file" source />
                    <iframe v-else :src="preview.url + '#toolbar=1&navpanes=0'" :title="(item.title || '文献') + '附件预览'" />
                  </div>
                </div>
              </div>

              <div v-if="filtered.length > PAGE_SIZE" class="pagination-wrap">
                <n-pagination
                  v-model:page="currentPage"
                  :page-count="totalPages"
                  :page-size="PAGE_SIZE"
                  show-quick-jumper
                  @update:page="scrollToListTop"
                />
              </div>
            </div>
          </div>
        </n-spin>
      </div>
      <div v-else class="offline">
        <n-icon size="32"><LibraryOutline /></n-icon>
        <h2>本站暂未连接 Zotero</h2>
        <p>连接后，站内分组和附件会显示在这里。你也可以先用本地文献夹整理题录。</p>
        <button type="button" class="station-action" :disabled="loading" @click="load()">{{ loading ? "正在检查…" : "重新检查" }}</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { defineAsyncComponent, ref, computed, onMounted, onBeforeUnmount, watch, reactive } from 'vue'
import { useMessage } from 'naive-ui'
import {
  LibraryOutline,
  SearchOutline,
  FolderOutline,
  DocumentTextOutline,
  DownloadOutline,
  ChevronBackOutline,
  ChevronForwardOutline
} from '@vicons/ionicons5'
import { getZoteroSnapshot, submitZoteroAttachmentForTranslation } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { citationText } from '@/utils/embeddedMarkdown'
import { useLibraryAttachments } from './useLibraryAttachments'
import { requestAndroidTextSave, downloadUrl, isShimmerAndroid } from '@/utils/androidBridge'

const PdfCanvasPreview = defineAsyncComponent(() => import('@/components/PdfCanvasPreview.vue'))
const nativePdf = navigator.pdfViewerEnabled && !isShimmerAndroid()
const props = defineProps({ active: Boolean })
const emit = defineEmits(['unconfigured'])
const unconfigured = ref(false)
let lifetime = new AbortController()
let request
const message = useMessage()
const auth = useAuthStore()
const router = useRouter()
const translationSubmitting = ref('')

const items = ref([])
const collectionsRaw = ref([])
const loading = ref(false)
const error = ref('')
const keyword = ref('')
const typeFilter = ref(null)
const treeFilter = ref('')
const selectedKey = ref(null)
const includeDescendants = ref(true)
const syncing = ref(false)
const updatedAt = ref(0)
const syncWarning = ref('')
const sidebarCollapsed = ref(false)
const PAGE_SIZE = 20
const currentPage = ref(1)
const expanded = reactive({})
const { opened, downloads, toggle, release } = useLibraryAttachments(message)
let snapshotRefreshTimer = null
let warmupPollTimer = null

const typeMap = {
  journalArticle: '期刊论文',
  conferencePaper: '会议论文',
  book: '书籍',
  bookSection: '书章节',
  thesis: '学位论文',
  preprint: '预印本',
  webpage: '网页',
  report: '报告',
  manuscript: '手稿',
  document: '文档',
  attachment: '附件'
}

const exportOptions = [
  { label: 'BibTeX', key: 'bibtex' },
  { label: 'RIS', key: 'ris' },
  { label: 'APA 引用（复制）', key: 'apa' }
]

const typeOptions = computed(() => {
  const set = new Set(items.value.map(i => i.itemType).filter(Boolean))
  return Array.from(set).map(t => ({ label: typeLabel(t), value: t })).sort((a, b) => a.label.localeCompare(b.label, 'zh'))
})

const collectionMap = computed(() => {
  const m = {}
  for (const c of collectionsRaw.value) m[c.key] = c
  return m
})

const collectionsTree = computed(() => {
  const map = collectionMap.value
  const out = []
  const visited = new Set()
  const visit = (key, depth) => {
    if (visited.has(key)) return
    const c = map[key]
    if (!c) return
    visited.add(key)
    const parent = c.parentCollection ? map[c.parentCollection] : null
    const parentPath = parent ? out.find(value => value.key === parent.key)?.path : ''
    const path = parentPath ? `${parentPath} / ${c.name}` : c.name
    out.push({ key: c.key, name: c.name, depth, path })
    collectionsRaw.value
      .filter(x => x.parentCollection === key)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
      .forEach(child => visit(child.key, depth + 1))
  }
  collectionsRaw.value
    .filter(c => !c.parentCollection)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    .forEach(root => visit(root.key, 0))
  collectionsRaw.value
    .filter(collection => !visited.has(collection.key))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    .forEach(root => visit(root.key, 0))
  return out
})

const visibleCollections = computed(() => {
  const f = treeFilter.value.trim().toLowerCase()
  if (!f) return collectionsTree.value
  const visibleKeys = new Set()
  for (const collection of collectionsTree.value) {
    if (!collection.path.toLowerCase().includes(f)) continue
    let current = collectionMap.value[collection.key]
    const seen = new Set()
    while (current && !seen.has(current.key)) {
      seen.add(current.key)
      visibleKeys.add(current.key)
      current = current.parentCollection ? collectionMap.value[current.parentCollection] : null
    }
  }
  return collectionsTree.value.filter(collection => visibleKeys.has(collection.key))
})

const total = computed(() => items.value.length)

const descendantMap = computed(() => {
  const children = {}
  for (const collection of collectionsRaw.value) {
    if (collection.parentCollection) (children[collection.parentCollection] ||= []).push(collection.key)
  }
  const result = {}
  const collect = (key, seen = new Set()) => {
    if (seen.has(key)) return []
    seen.add(key)
    return [key, ...(children[key] || []).flatMap(child => collect(child, seen))]
  }
  for (const collection of collectionsRaw.value) result[collection.key] = collect(collection.key)
  return result
})

const countMap = computed(() => {
  const result = {}
  for (const collection of collectionsRaw.value) {
    const keys = new Set(descendantMap.value[collection.key] || [collection.key])
    result[collection.key] = items.value.filter(item => (item.collections || []).some(key => keys.has(key))).length
  }
  return result
})

function itemMatchesPdfFirst(a, b) {
  const ap = hasPdf(a) ? 1 : 0
  const bp = hasPdf(b) ? 1 : 0
  if (bp !== ap) return bp - ap
  const dateCompare = String(b.date || '').localeCompare(String(a.date || ''), undefined, { numeric: true })
  return dateCompare || String(a.title || '').localeCompare(String(b.title || ''), 'zh')
}

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const selectedKeys = selectedKey.value && includeDescendants.value
    ? new Set(descendantMap.value[selectedKey.value] || [selectedKey.value])
    : null
  const list = items.value.filter(item => {
    if (selectedKey.value && !(item.collections || []).some(key => selectedKeys ? selectedKeys.has(key) : key === selectedKey.value)) return false
    if (typeFilter.value && item.itemType !== typeFilter.value) return false
    return !kw || itemMatchesSearch(item, kw)
  })
  return [...list].sort(itemMatchesPdfFirst)
})

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))

const pagedItems = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filtered.value.slice(start, start + PAGE_SIZE)
})

watch([keyword, typeFilter, selectedKey, includeDescendants], () => {
  currentPage.value = 1
})

watch(totalPages, pages => {
  if (currentPage.value > pages) currentPage.value = pages
})

function scrollToListTop() {
  const top = document.querySelector('.content')?.getBoundingClientRect().top
  if (top === undefined) return
  window.scrollTo({ top: window.scrollY + top - 100, behavior: 'smooth' })
}

function typeLabel(t) {
  return typeMap[t] || t || '未知'
}

function formatCreators(creators) {
  if (!Array.isArray(creators) || creators.length === 0) return ''
  return creators
    .map(c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name)
    .filter(Boolean)
    .join(', ')
}

function itemCollections(item) {
  return (item.collections || []).map(k => collectionPath(k)).filter(Boolean)
}

function collectionPath(key) {
  const names = []
  const seen = new Set()
  let current = collectionMap.value[key]
  while (current && !seen.has(current.key)) {
    seen.add(current.key); names.unshift(current.name); current = collectionMap.value[current.parentCollection]
  }
  return names.join(' / ')
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function acronymOf(value) {
  return normalizeSearchText(value)
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word[0])
    .join('')
}

function itemMatchesSearch(item, query) {
  const fields = [
    item.title,
    item.publicationTitle,
    formatCreators(item.creators),
    item.abstractNote,
    item.DOI,
    item.url,
    ...(item.tags || []).map(tag => typeof tag === 'string' ? tag : tag?.tag),
    ...itemCollections(item)
  ].filter(Boolean)
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true

  return fields.some(field => {
    const normalizedField = normalizeSearchText(field)
    if (normalizedField.includes(normalizedQuery)) return true
    // 例如 “You Only Look Once” 的标题缩写为 YOLO。
    return normalizedQuery.length >= 2 && acronymOf(field).includes(normalizedQuery)
  })
}

function hasPdf(item) {
  return (item.attachments || []).some(a => a.isPdf)
}

async function submitToTranslation(att) {
  if (!auth.isRoot || !att?.key || translationSubmitting.value) return
  const { signal } = lifetime
  translationSubmitting.value = att.key
  try {
    const result = await submitZoteroAttachmentForTranslation(att.key, att.filename || att.title || 'zotero-attachment.pdf', signal)
    if (signal.aborted) return
    if (!result.data?.taskId) throw new Error('翻译预览任务创建失败')
    message.success('已导入翻译配置，请选择页码和参数')
    router.push({ path: '/translate', query: { taskId: result.data.taskId, source: 'zotero' } })
  } catch (e) { if (!signal.aborted) message.error(e.message || '提交翻译失败') }
  finally { translationSubmitting.value = '' }
}

function attachmentName(att) {
  return att.filename || att.title || (att.isPdf ? 'PDF 原文' : '附件 ' + att.key)
}

function attachmentLabel(att) {
  if (att.isPdf) return '查看 PDF'
  const fn = att.filename || att.title || ''
  if (/\.md$/i.test(fn)) return '查看 Markdown'
  if (/\.(txt|csv|json|xml|html?)$/i.test(fn)) return '查看文件'
  return '查看附件'
}

function attachmentButtonLabel(itemKey, att) {
  if (downloads.has(att.key)) return '取消下载'
  return opened.get(itemKey)?.key === att.key ? '收起' : attachmentLabel(att)
}

function activeDownload(item) {
  return (item.attachments || [])
    .map(att => downloads.get(att.key)).find(Boolean)
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / (1024 ** unit)).toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

function downloadProgressText(download) {
  if (download.loaded === 0) return '正在连接附件服务器'
  return download.total > 0 ? `正在下载附件 ${download.percentage.toFixed(1)}%` : '正在下载附件'
}

function downloadSizeText(download) {
  if (download.loaded === 0) return '等待首批数据'
  const size = download.total > 0
    ? `${formatBytes(download.loaded)} / ${formatBytes(download.total)}`
    : `${formatBytes(download.loaded)} 已下载`
  return download.bytesPerSecond > 0 ? `${size} · ${formatBytes(download.bytesPerSecond)}/s` : size
}

function downloadAttachment(att) {
  const rawName = att.filename || att.title || ('shimmer-' + att.key)
  const filename = att.isPdf && !/\.pdf$/i.test(rawName) ? rawName + '.pdf' : rawName
  downloadUrl('/api/zotero/file/' + encodeURIComponent(att.key), filename, att.isPdf ? 'application/pdf' : att.contentType)
}

watch(pagedItems, list => {
  const onPage = new Map(list.map(item => [item.key, item]))
  release((key, attachment) => !onPage.get(key)?.attachments?.some(att => att.key === attachment))
})

async function doExport(itemKey, opt) {
  const { signal } = lifetime
  const isApa = opt === 'apa'
  const format = isApa ? 'bibliography' : opt
  try {
    const res = await fetch(`/api/zotero/items/${encodeURIComponent(itemKey)}/export?format=${format}&style=apa`, { signal })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const text = await res.text()
    if (signal.aborted) return
    if (isApa) {
      const stripped = citationText(text)
      await navigator.clipboard.writeText(stripped)
      message.success('APA 引用已复制到剪贴板')
    } else {
      const filename = `${itemKey}.${opt === 'bibtex' ? 'bib' : 'ris'}`
      // MIME 必须与扩展名匹配，否则 Android SAF 会把保存名改写成 .bib.txt
      const mimeType = opt === 'bibtex' ? 'application/x-bibtex' : 'application/x-research-info-systems'
      if (requestAndroidTextSave({ text, filename, mimeType })) {
        message.success(`${opt.toUpperCase()} 已交给系统保存`)
        return
      }
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      message.success(`${opt.toUpperCase()} 已下载`)
    }
  } catch (e) {
    if (!signal.aborted) message.error('导出失败：' + e.message)
  }
}

function applyCollections(collections) {
  const nextCollections = collections.map(c => c.data || c)
  collectionsRaw.value = nextCollections
  if (selectedKey.value && !nextCollections.some(c => c.key === selectedKey.value)) {
    selectedKey.value = null
  }
}

function applySnapshot(data) {
  if (data.code !== 200) throw new Error(data.message || '读取文献失败')
  unconfigured.value = data.configured === false && !updatedAt.value
  emit('unconfigured', unconfigured.value)
  if (unconfigured.value) {
    syncing.value = false
    return
  }
  if (data.configured === false) throw new Error('Zotero 已断开连接，保留上次成功同步的文献。')
  if (data.items || data.collections || data.updatedAt !== updatedAt.value) {
    if (!Array.isArray(data.items) || !Array.isArray(data.collections)) throw new Error('未收到完整文献库，请稍后重试。')
    items.value = data.items
    applyCollections(data.collections)
    updatedAt.value = data.updatedAt
  }
  syncWarning.value = data.syncWarning || ''
  syncing.value = Boolean(data.refreshing || (!data.warmedUp && !syncWarning.value))
}

async function fetchSnapshot(refresh = false, background = false) {
  if (!props.active || lifetime.signal.aborted) return
  request?.abort()
  request = new AbortController()
  const { signal } = request
  clearTimeout(warmupPollTimer)
  loading.value = !background
  if (refresh) syncing.value = true
  error.value = ''
  try {
    const data = await getZoteroSnapshot({ refresh, known: updatedAt.value, signal })
    if (signal.aborted) return
    applySnapshot(data)
    if (syncing.value) warmupPollTimer = window.setTimeout(() => fetchSnapshot(false, true), 1500)
  } catch (e) {
    if (signal.aborted) return
    error.value = e.name === 'AbortError' ? '读取文献超时，请稍后重试。' : e.message || '网络错误'
    syncing.value = false
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function load(refresh = false) { return fetchSnapshot(refresh) }

function suspend() {
  lifetime.abort()
  request?.abort()
  clearTimeout(warmupPollTimer)
  loading.value = syncing.value = false
  release()
}

watch(() => props.active, active => {
  if (active) {
    lifetime = new AbortController()
    load()
  } else suspend()
})

function handleVisibilityChange() {
  if (!document.hidden && props.active && !unconfigured.value) fetchSnapshot(true, true)
}

function formatUpdatedAt(value) {
  if (!value) return syncing.value ? '首次同步中' : '尚未完成'
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value))
}

onMounted(() => {
  load(false)
  snapshotRefreshTimer = window.setInterval(() => {
    if (props.active && !document.hidden && !unconfigured.value && !loading.value && !syncing.value) fetchSnapshot(false, true)
  }, 60 * 1000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  if (snapshotRefreshTimer) window.clearInterval(snapshotRefreshTimer)
  suspend()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.publications-page {
  background: var(--desk-bg);
}

.offline { border: 1px dashed var(--desk-border); background: var(--desk-surface); border-radius: var(--desk-radius); padding: 52px 20px; text-align: center; }
.offline .n-icon { color: var(--station-teal); }
.offline h2 { font-size: 20px; margin: 12px 0; }
.offline p { margin: 0 auto 20px; color: var(--desk-muted); line-height: 1.75; }
.pdf-frame img { display: block; max-width: 100%; margin: auto; }
.pdf-frame pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.pdf-frame iframe { border: 0; }
.page-header { margin-bottom: 24px; }
.page-header p { color: var(--desk-muted); margin: 0; }
.sync-status { display:flex; align-items:center; gap:6px; margin-top:9px; color:var(--desk-muted); font-size:12px; }
.sync-status.warning { color:var(--desk-accent); }
.sync-dot { width:7px; height:7px; border-radius:50%; background:#7c9a7f; box-shadow:0 0 0 3px rgba(124,154,127,.13); }
.sync-dot.active { background:var(--desk-accent); animation:sync-pulse 1.2s ease-in-out infinite; }
@keyframes sync-pulse { 50% { opacity:.35; transform:scale(.75); } }

.layout {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 24px;
  align-items: start;
  transition: grid-template-columns 0.2s ease;
}

.layout.sidebar-collapsed {
  grid-template-columns: 48px 1fr;
}

.sidebar-slot {
  min-width: 0;
  position: sticky;
  top: 20px;
  align-self: start;
}
.group-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.group-heading h2 { font-size: 16px; font-weight: 600; }
.collapsed .group-heading { margin-bottom: 0; }
@media(min-width: 721px) { .collapsed .group-heading h2 { display: none; } }


.sidebar {
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius);
  padding: 16px;
  box-shadow: var(--desk-shadow);
  width: 100%;
  max-height: calc(100vh - 48px);
  overflow-y: auto;
}

.sidebar.collapsed {
  padding: 8px;
  overflow: hidden;
}

.sidebar-toggle {
  width: 30px;
  height: 30px;
  margin: 0 0 0 auto;
  border: 0;
  border-radius: 6px;
  color: var(--desk-muted);
  background: var(--desk-soft);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s, color 0.15s;
}

.sidebar-toggle:hover {
  color: var(--station-teal);
  background: var(--station-teal-soft);
}

.coll-list { display: flex; flex-direction: column; }

.coll-item {
  appearance: none;
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  padding: 8px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  transition: background 0.15s;
}

.coll-item:hover { background: var(--desk-soft); }
.coll-item:focus-visible,
.sidebar-toggle:focus-visible,
.toggle:focus-visible {
  outline: 3px solid rgba(22, 119, 255, 0.28);
  outline-offset: 2px;
}
.coll-item.active { background: var(--desk-tint); color: var(--desk-accent); font-weight: 500; }

.coll-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.count {
  font-size: 12px;
  color: var(--desk-subtle);
  background: var(--desk-soft);
  padding: 1px 8px;
  border-radius: 10px;
  flex-shrink: 0;
}

.coll-item.active .count { background: var(--desk-surface); color: var(--desk-accent); }

.content {
  min-width: 0;
  overflow-wrap: anywhere;
  background: transparent;
}

.filter-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
  align-items: center;
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  padding: 12px 16px;
  border-radius: var(--desk-radius);
  box-shadow: var(--desk-shadow);
}

.filter-bar :deep(.n-input),
.filter-bar :deep(.n-select) {
  min-width: 0;
}

.empty { padding: 48px 0; }

.pub-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pub-item {
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  border-radius: var(--desk-radius);
  padding: 20px 24px;
  box-shadow: var(--desk-shadow);
  transition: box-shadow 0.2s;
}

.pub-item:hover {
  box-shadow: var(--desk-shadow-raised);
}

.pub-row, .export-link, .attachment, .attachment button {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pub-row { margin-bottom: 8px; }
.pub-type, .pdf-badge {
  padding: 3px 10px; font-size: 12px; font-weight: 600; border-radius: 7px;
}
.pub-type { background: var(--station-teal-soft); color: var(--station-teal); }
.pdf-badge { background: var(--desk-tint); color: var(--desk-accent); }
.export-link, .attachment button {
  border: none; cursor: pointer; background: transparent; font: inherit; color: var(--desk-muted); min-height: 40px;
}
.export-link { margin-left: auto; color: var(--desk-accent); font-size: 14px; padding: 4px 7px; }

.pub-title {
  font-size: 19px;
  margin: 0 0 8px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pub-title a {
  color: var(--desk-text);
  text-decoration: none;
}

.pub-title a:hover { color: var(--station-teal); }

.pub-meta {
  color: var(--desk-muted);
  font-size: 14px;
  margin-bottom: 10px;
}

.pub-abstract {
  position: relative;
  margin: 8px 0 12px;
}

.pub-abstract p {
  color: var(--desk-muted);
  font-size: 13px;
  line-height: 1.7;
  margin: 0;
}

.pub-abstract p.collapsed {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.toggle {
  appearance: none;
  border: 0;
  padding: 0;
  background: transparent;
  font: inherit;
  display: inline-block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--station-teal);
  cursor: pointer;
}

.pub-foot {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--desk-subtle);
  margin-bottom: 12px;
}

.doi-link { color: var(--station-teal); text-decoration: none; overflow-wrap: anywhere; }

.item-colls {
  display: inline-flex;
  flex-wrap: wrap;
  min-width: 0;
  align-items: center;
  gap: 4px;
}

.item-coll {
  background: var(--desk-soft);
  padding: 1px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.tags { display: flex; gap: 6px; flex-wrap: wrap; }

.tag {
  background: var(--station-teal-soft);
  color: var(--station-teal);
  padding: 1px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.pub-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(270px, 100%), 1fr));
  gap: 8px;
  margin-top: 16px;
}
.attachment {
  min-width: 0; gap: 1px; border: 1px solid var(--desk-border); background: var(--desk-bg); border-radius: 12px;
  transition: border-color .25s, background .25s;
}
.attachment.showing { border-color: var(--station-teal); background: var(--station-teal-soft); }
.attachment .preview-file { flex: 1; text-align: left; gap: 10px; min-width: 0; padding: 9px 6px 9px 12px; }
.preview-file :is(span,strong,small) { display: block; min-width: 0; }
.preview-file strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--desk-text); font-size: 14px; font-weight: 500; }
.preview-file small { font-size: 12px; margin-top: 2px; }
.preview-file .n-icon, .preview-file small { color: var(--station-teal); }
.attachment button { border-radius: 10px; }
.attachment .get-file { justify-content: center; width: 42px; margin-right: 4px; }
.attachment .send-file { font-size: 13px; margin-right: 8px; padding: 4px; color: var(--desk-accent); }
.attachment button:hover { background: var(--desk-soft); }
.attachment button:disabled { opacity: .5; }
@media(prefers-reduced-motion: no-preference) {
  .pdf-frame { animation: unveil .36s var(--desk-ease); }
}
@keyframes unveil { from { opacity: 0; transform: translateY(-6px); } }

.attachment-progress {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--desk-border);
  border-radius: 12px;
  background: var(--desk-soft);
}

.attachment-progress__head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 7px;
  color: var(--desk-muted);
  font-size: 12px;
}

.pdf-frame {
  margin-top: 14px;
  border: 1px solid var(--desk-border);
  border-radius: 8px;
  overflow: hidden;
}

.pdf-frame iframe {
  width: 100%;
  height: 720px;
  display: block;
}

.md-render {
  padding: 24px 28px;
  background: var(--desk-surface);
  max-height: 720px;
  overflow: auto;
  font-size: 14px;
  line-height: 1.7;
  color: var(--desk-text);
}
.md-render :deep(:is(h4, h5, h6)) {
  margin: 1.2em 0 0.6em;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.md-render :deep(h4) { font-size: 1.45em; border-bottom: 1px solid var(--desk-border); padding-bottom: .3em; }
.md-render :deep(h5) { font-size: 1.28em; }
.md-render :deep(h6) { font-size: 1.15em; }
.md-render :deep(p) { margin: 0.6em 0; }
.md-render :deep(ul),
.md-render :deep(ol) { padding-left: 1.6em; margin: 0.6em 0; }
.md-render :deep(code) {
  background: var(--desk-soft);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'SF Mono', Consolas, monospace;
  font-size: 0.9em;
}
.md-render :deep(pre) {
  background: var(--desk-text);
  color: var(--desk-border);
  padding: 14px 16px;
  border-radius: 6px;
  overflow-x: auto;
  margin: 0.8em 0;
}
.md-render :deep(pre code) {
  background: transparent;
  color: inherit;
  padding: 0;
}
.md-render :deep(blockquote) {
  border-left: 4px solid #d1d5db;
  padding-left: 12px;
  color: #6b7280;
  margin: 0.6em 0;
}
.md-render :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin: 0.8em 0;
}
.md-render :deep(th),
.md-render :deep(td) {
  border: 1px solid var(--desk-border);
  padding: 6px 10px;
}
.md-render :deep(a) { color: var(--station-teal); text-decoration: none; }
.md-render :deep(a:hover) { text-decoration: underline; }
.md-render :deep(img) { max-width: 100%; }

.pagination-wrap {
  display: flex;
  justify-content: center;
  margin: 32px 0;
}

@media (max-width: 720px) {
  .layout,
  .layout.sidebar-collapsed {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .sidebar-slot { position: static; }
  .group-heading h2 { padding-left: 4px; }
  .sidebar-toggle { width: 38px; height: 38px; }
  .sidebar {
    position: relative;
    z-index: 2;
    max-height: 50vh;
    width: 100%;
  }

  .sidebar.collapsed {
    width: 100%;
    height: auto;
  }

  .filter-bar {
    display: grid;
    grid-template-columns: 1fr;
    padding: 12px;
  }

  .filter-bar :deep(.n-input),
  .filter-bar :deep(.n-select),
  .filter-bar :deep(.n-button) {
    width: 100% !important;
    max-width: none !important;
  }

  .pub-item {
    padding: 16px;
  }

  .pub-title { font-size: 17px; }
  .attachment { padding-inline: 0; }

  .pdf-frame iframe {
    height: 62vh;
    min-height: 360px;
  }

  .md-render {
    padding: 16px;
    max-height: 62vh;
  }

  .pagination-wrap :deep(.n-pagination) {
    flex-wrap: wrap;
    justify-content: center;
  }
}
</style>
