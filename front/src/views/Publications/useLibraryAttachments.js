import { onBeforeUnmount, reactive, shallowReactive } from 'vue'
import { embeddedMarkdown } from '@/utils/embeddedMarkdown'

function attachmentType(attachment, contentType) {
  const name = attachment.filename || attachment.title || ''
  if (attachment.isPdf || contentType === 'application/pdf') return 'pdf'
  if (/\.(md|markdown)$/i.test(name) || contentType === 'text/markdown') return 'markdown'
  if (/\.(txt|csv|json|xml|html?)$/i.test(name) || contentType.startsWith('text/')) return 'text'
  if (/^image\/(png|jpeg|webp|gif)$/.test(contentType)) return 'image'
  throw new Error('该格式不支持在线预览，请下载查看。')
}

export function useLibraryAttachments(message) {
  const jobs = new Map()
  const opened = shallowReactive(new Map())
  const downloads = reactive(new Map())

  function close(key) {
    const job = jobs.get(key)
    if (job) {
      jobs.delete(key)
      job.controller.abort()
      downloads.delete(job.key)
    }
    const item = opened.get(key)
    if (item?.url) URL.revokeObjectURL(item.url)
    opened.delete(key)
  }
  function release(hidden = () => true) {
    for (const key of [...jobs.keys(), ...opened.keys()]) {
      if (hidden(key, jobs.get(key)?.key || opened.get(key)?.key)) close(key)
    }
  }

  async function toggle(itemKey, attachment) {
    const { key } = attachment
    const repeat = jobs.get(itemKey)?.key === key || opened.get(itemKey)?.key === key
    close(itemKey)
    if (repeat) return
    const controller = new AbortController()
    const { signal } = controller
    jobs.set(itemKey, { key, controller })
    const startedAt = Date.now()
    downloads.set(key, { loaded: 0, total: 0, percentage: 0, bytesPerSecond: 0 })
    try {
      const res = await fetch('/api/zotero/file/' + encodeURIComponent(key), { signal })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const mime = (res.headers.get('content-type') || attachment.contentType || '').split(';')[0].trim().toLowerCase()
      const kind = attachmentType(attachment, mime)
      const limit = kind === 'markdown' || kind === 'text' ? 4 : 120
      const total = Number(res.headers.get('content-length')) || 0
      const tooBig = new Error('附件超过 ' + limit + ' MB，请下载后查看。')
      if (total > limit * 1024 * 1024) throw tooBig
      const reader = res.body?.getReader()
      if (!reader) throw new Error('当前浏览器无法预览，请下载查看。')
      const chunks = []
      let loaded = 0
      while (!signal.aborted) {
        const { done, value } = await reader.read()
        if (done || signal.aborted) break
        loaded += value.byteLength
        if (loaded > limit * 1024 * 1024) throw tooBig
        chunks.push(value)
        downloads.set(key, {
          loaded, total, percentage: total ? Math.min(99.9, loaded / total * 100) : 0,
          bytesPerSecond: loaded / Math.max(.001, (Date.now() - startedAt) / 1000)
        })
      }
      if (signal.aborted) return
      const file = new Blob(chunks, { type: kind === 'pdf' ? 'application/pdf' : mime })
      if (kind === 'markdown' || kind === 'text') {
        const content = await file.text()
        if (signal.aborted) return
        const body = kind === 'markdown' ? embeddedMarkdown(content) : content
        opened.set(itemKey, { key, kind, body })
      } else {
        if (kind === 'pdf' && !(await file.slice(0, 1024).text()).includes('%PDF-')) {
          throw new Error('文件没有可识别的 PDF 文件头。')
        }
        if (signal.aborted) return
        opened.set(itemKey, { key, kind, file, url: URL.createObjectURL(file) })
      }
    } catch (error) {
      if (!signal.aborted) {
        controller.abort()
        message.error('附件预览失败，' + error.message)
      }
    } finally {
      if (jobs.get(itemKey)?.controller === controller) {
        jobs.delete(itemKey)
        downloads.delete(key)
      }
    }
  }

  onBeforeUnmount(() => release())
  return { opened, downloads, toggle, release }
}
