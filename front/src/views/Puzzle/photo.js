import { width, height } from './puzzle.js'

// Work from raster signatures, not a filename or a supplied MIME type. In
// particular, never let SVG documents or external references into the board.
export function rasterType(bytes) {
  const match = (...magic) => magic.every((n, i) => bytes[i] === n)
  if (match(255, 216, 255)) return 'image/jpeg'
  if (match(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png'
  if (match(82, 73, 70, 70) && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return 'image/webp'
  return ''
}

export async function openPhoto(file, signal) {
  if (!file?.size || file.size > 12 * 1024 * 1024) throw new Error('请选择一张不超过 12 MB 的照片。')
  const type = rasterType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!type) throw new Error('请使用 JPG、PNG 或 WebP 格式的照片。')
  if (signal.aborted) return
  const image = new Image()
  const url = URL.createObjectURL(file.slice(0, file.size, type))
  signal.addEventListener('abort', () => {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }, { once: true })
  image.src = url
  await image.decode()
  if (image.naturalWidth * image.naturalHeight > 24000000) {
    throw new Error('图片超过 2400 万像素，请先缩小尺寸。')
  }
  return { image, url }
}

export function cropArea(w, h, percent) {
  const scale = Math.min(w / width, h / height)
  const sw = width * scale
  const sh = height * scale
  return [(w - sw) * percent / 100, (h - sh) * percent / 100, sw, sh]
}

// Keep one bounded, static crop in memory, even for animated WebP/PNG input.
// The preview uses object-fit: cover with the same content position.
export async function framePhoto(image, percent) {
  const source = cropArea(image.naturalWidth, image.naturalHeight, percent)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  try {
    context.fillStyle = '#fffefa'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, ...source, 0, 0, width, height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .94))
    if (!blob) throw new Error()
    return blob
  } finally {
    canvas.width = canvas.height = 0
  }
}
