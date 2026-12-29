import { onBeforeUnmount } from 'vue'
import { useMessage } from 'naive-ui'
import { isShimmerAndroid, requestAndroidTextSave } from '@/utils/androidBridge'

// Object URLs never enter history or component state. Let the browser finish
// dispatching a download before revoking, including when it opens a save sheet.
export function useLocalExport() {
  const message = useMessage()
  const pending = new Map()
  function release(url) {
    clearTimeout(pending.get(url))
    URL.revokeObjectURL(url)
    pending.delete(url)
  }
  let disposed = false
  onBeforeUnmount(() => {
    disposed = true
    for (const url of pending.keys()) release(url)
  })

  return function saveFile(data, filename, mimeType = 'text/plain') {
    if (disposed) return false
    try {
      if (isShimmerAndroid()) {
        if (typeof data !== 'string') {
          message.info('请在浏览器里保存此文件。')
          return false
        }
        if (new Blob([data]).size > 1024 * 1024 ||
            !requestAndroidTextSave({ text: data, filename, mimeType })) throw new Error()
        return true
      }
      const blob = typeof data === 'string' ? new Blob([data], { type: mimeType + ';charset=utf-8' }) : data
      const url = URL.createObjectURL(blob)
      pending.set(url, setTimeout(() => release(url), 15000))
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      try { link.click() } finally { link.remove() }
      return true
    } catch {
      message.error('无法发起保存，请检查浏览器下载权限。')
      return false
    }
  }
}
