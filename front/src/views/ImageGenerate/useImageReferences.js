import { onBeforeUnmount, ref, shallowRef } from 'vue'

const mb = 1024 * 1024
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const jpeg = [0xff, 0xd8, 0xff]

export function useImageReferences(form, message) {
  const picker = ref(null)
  const checking = ref(false)
  const dragging = ref(false)
  const localReferences = shallowRef([])
  let version = 0
  let pending = []

  function revoke(items) {
    for (const { url } of items) URL.revokeObjectURL(url)
  }
  function apply(items) {
    form.referenceFiles = items.map(item => item.file)
    localReferences.value = items
    form.parentTaskId = ''
  }
  function clearReference() {
    version++
    revoke(pending)
    revoke(localReferences.value)
    pending = []
    checking.value = false
    dragging.value = false
    apply([])
  }
  function removeReference(index) {
    if (checking.value) return
    revoke(localReferences.value.slice(index, index + 1))
    apply(localReferences.value.filter((_, i) => i !== index))
  }
  async function selectFiles(event) {
    dragging.value = false
    const files = Array.from(event.dataTransfer?.files || event.target.files || [])
    if (picker.value) picker.value.value = ''
    if (checking.value || !files.length) return
    const all = [...form.referenceFiles, ...files]
    if (all.length > 4) return message.warning('一次最多上传 4 张参考图。')
    if (files.some(file => !file.size || file.size > 20 * mb)) return message.error('图片内容为空或单张超过 20 MB。')
    if (all.reduce((sum, file) => sum + file.size, 0) > 40 * mb) return message.error('参考图总大小不能超过 40 MB。')

    checking.value = true
    const generation = ++version
    try {
      // Check the selected batch together. A bad file leaves earlier choices intact.
      for (const file of files) {
        const header = new Uint8Array(await file.slice(0, 8).arrayBuffer())
        if (generation !== version) return
        if (![png, jpeg].some(signature => signature.every((byte, i) => byte === header[i]))) {
          throw new Error('参考图仅支持 PNG 或 JPEG。')
        }
        const url = URL.createObjectURL(file)
        pending.push({ file, url })
        const image = new Image()
        await new Promise((resolve, reject) => {
          image.onload = resolve
          image.onerror = () => reject(new Error('有图片无法读取，请检查文件是否完整。'))
          image.src = url
        })
        if (generation !== version) return
        if (image.naturalWidth * image.naturalHeight > 16_000_000) throw new Error('每张参考图最多 1600 万像素。')
      }
      apply([...localReferences.value, ...pending])
      pending = []
    } catch (error) {
      if (generation === version) {
        revoke(pending)
        pending = []
        message.error(error.message || '无法打开这张参考图。')
      }
    } finally { if (generation === version) checking.value = false }
  }
  onBeforeUnmount(clearReference)
  return { picker, checking, dragging, localReferences, clearReference, removeReference, selectFiles }
}
