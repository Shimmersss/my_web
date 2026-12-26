import { computed, ref, shallowRef, onBeforeUnmount, watch } from 'vue'
import { batchLimit, describe, filterRecords, recordLimit, referenceLine } from './bibliography'
import { isShimmerAndroid, requestAndroidTextSave } from '@/utils/androidBridge'

const sample = `@book{shimmer-coast-2026,
  title = {从车窗看海：海岸观察手册},
  author = {{闪闪小站}},
  year = {2026},
  publisher = {闪闪小站}
}`

export function useLocalShelf(active) {
  const records = shallowRef([])
  const search = ref('')
  const checked = ref(new Set())
  const undo = shallowRef(null)
  const busy = ref('')
  const notice = ref('')
  const error = ref('')
  const fallback = ref('')
  const descriptions = computed(() => records.value.map(describe))
  const visible = computed(() => filterRecords(descriptions.value, search.value))
  const selected = computed(() => records.value.filter(item => checked.value.has(item.id)))
  const all = computed(() => visible.value.length > 0 && visible.value.every(item => checked.value.has(item.label)))
  let worker, timeout, rejectTask
  let revision = 0

  function stop() {
    revision++
    worker?.terminate()
    worker = null
    clearTimeout(timeout)
    rejectTask?.(new Error('cancelled'))
    rejectTask = null
    busy.value = ''
  }
  function process(input) {
    return new Promise((resolve, reject) => {
      worker = new Worker(new URL('./citation.worker.js', import.meta.url), { type: 'module' })
      rejectTask = reject
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data)
      worker.onerror = () => reject(new Error('offline'))
      timeout = setTimeout(() => reject(new Error('timeout')), 12000)
      worker.postMessage(input)
    })
  }
  function resetFeedback() {
    notice.value = error.value = fallback.value = ''
  }
  function savePoint() {
    undo.value = { records: records.value, checked: new Set(checked.value), search: search.value }
  }
  function restore() {
    if (!undo.value || busy.value) return
    resetFeedback()
    records.value = undo.value.records
    checked.value = undo.value.checked
    search.value = undo.value.search
    undo.value = null
    notice.value = '已撤销上次整理。'
  }

  async function add(files, text = '') {
    if (!active() || busy.value || !(files?.length || text.trim())) return false
    const id = ++revision
    resetFeedback()
    if (files?.length > 12 || files?.reduce((n, f) => n + f.size, 0) > batchLimit) {
      error.value = '每次最多 12 份题录文件，合计不超过 1 MB。'
      return false
    }
    if (files?.some(file => !file.size || !/\.(bib|bibtex|ris)$/i.test(file.name))) {
      error.value = '请选择有内容的 .bib、.bibtex 或 .ris 文件。PDF 可到「摘录整理」中打开。'
      return false
    }
    busy.value = '正在读取题录…'
    try {
      const sources = files?.length ? await Promise.all(files.map(file => file.text())) : [text]
      if (id !== revision) return false
      const data = await process({ records: records.value, sources })
      if (id !== revision) return false
      const delta = data.records.length - records.value.length
      if (delta > 0) {
        savePoint()
        records.value = data.records
        search.value = ''
      }
      notice.value = ['新增 ' + delta + ' 条', data.duplicates && '跳过重复 ' + data.duplicates + ' 条',
        data.renamed && '重命名引用键 ' + data.renamed + ' 个'].filter(Boolean).join('，') + '。'
      return true
    } catch (e) {
      if (id !== revision) return false
      error.value = ({
        limit: '每次最多 1 MB，文献夹可容纳 ' + recordLimit + ' 条，请分批处理。',
        timeout: '处理时间过长，请缩小文件或检查格式。',
        offline: '题录解析器加载失败，请刷新后重试。'
      })[e.message] || '题录没有导入。请检查每份文件的 BibTeX 或 RIS 格式，并使用 UTF-8 编码。'
      return false
    } finally {
      if (id === revision) stop()
    }
  }
  function toggleAll() {
    const remove = all.value
    for (const item of visible.value) {
      if (remove) checked.value.delete(item.label)
      else checked.value.add(item.label)
    }
  }
  function removeChosen() {
    if (!checked.value.size || busy.value) return
    resetFeedback()
    savePoint()
    records.value = records.value.filter(item => !checked.value.has(item.id))
    notice.value = '已从文献夹移除 ' + checked.value.size + ' 条。'
    checked.value.clear()
    if (!records.value.length) search.value = ''
  }
  async function copy(items) {
    resetFeedback()
    const text = items.map(referenceLine).join('\n')
    const id = revision
    try {
      await navigator.clipboard.writeText(text)
      if (id === revision) notice.value = '已复制 ' + items.length + ' 条文献信息。'
    } catch {
      if (id === revision) fallback.value = text
    }
  }

  async function exportSelected(format) {
    if (busy.value || !selected.value.length) return
    const id = ++revision
    resetFeedback()
    busy.value = '正在整理引用…'
    try {
      const { text } = await process({ records: selected.value, format })
      if (id !== revision) return
      const extension = format === 'bibtex' ? 'bib' : 'ris'
      const filename = '闪闪小站-文献夹.' + extension
      const mimeType = format === 'bibtex' ? 'application/x-bibtex' : 'application/x-research-info-systems'
      if (isShimmerAndroid() && new TextEncoder().encode(text).length > batchLimit) {
        error.value = '超过 App 单次保存上限，请减少选中的条目。'
        return
      }
      if (requestAndroidTextSave({ text, filename, mimeType })) {
        notice.value = '已交给系统保存，请选择位置。'
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: mimeType + ';charset=utf-8' }))
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        try { link.click() } finally { link.remove(); URL.revokeObjectURL(url) }
        notice.value = '已发起下载，共 ' + selected.value.length + ' 条。'
      }
    } catch {
      if (id === revision) error.value = '导出失败，请检查所选题录或减少条数。'
    } finally {
      if (id === revision) stop()
    }
  }
  watch(active, value => { if (!value) stop() })
  onBeforeUnmount(stop)
  return {
    records, search, checked, undo, busy, notice, error, fallback, visible, all, add, toggleAll, removeChosen,
    restore, exportSelected, example: () => add([], sample), copy, copySelected: () => copy(selected.value.map(describe))
  }
}
