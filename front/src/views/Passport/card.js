// Stage units match the exported PNG. Scale all pointer/keyboard gestures
// through this same space so a phone and a desktop make the same postcard.
export const width = 1620
export const height = 1080
export const ids = ['arrival', 'post', 'puzzle', 'sky', 'chess', 'island']
const seats = [
  [1444, 180, 8], [178, 174, -11], [179, 682, -8],
  [1447, 681, 9], [428, 698, 6], [1012, 699, -6]
]
export const defaultLayout = () => seats.map(([x, y, angle], i) => ({
  id: ids[i], x, y, angle, size: 224, visible: true
}))

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
export function position(stamp, changes) {
  const next = { ...stamp, ...changes }
  const size = clamp(next.size, 184, 344)
  const angle = (next.angle % 360 + 540) % 360 - 180
  const radians = angle * Math.PI / 180
  const rim = Math.ceil(size / 2 * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))) + 16
  return {
    ...next, size, angle,
    x: clamp(Math.round(next.x), rim, width - rim),
    y: clamp(Math.round(next.y), rim, height - rim)
  }
}

export function toCard(event, box) {
  return {
    x: (event.clientX - box.left) * width / box.width,
    y: (event.clientY - box.top) * height / box.height
  }
}

const accent = '#ab4330'
const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", serif'
const sans = '"PingFang SC", "Noto Sans CJK SC", sans-serif'
function postmark(ctx, day) {
  ctx.save()
  ctx.translate(1427, 925)
  ctx.rotate(-.106)
  ctx.strokeStyle = ctx.fillStyle = '#ac4531de'
  ctx.lineWidth = 4
  for (const r of [104, 93]) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.lineWidth = 3
  for (const n of [-1, 0, 1]) {
    ctx.beginPath()
    ctx.moveTo(-250, n * 18)
    ctx.bezierCurveTo(-188, n * 18 - 30, -160, n * 18 + 25, -112, n * 18 - 4)
    ctx.stroke()
  }
  for (const y of [-29, 29]) {
    ctx.beginPath()
    ctx.moveTo(-85, y)
    ctx.lineTo(85, y)
    ctx.stroke()
  }
  ctx.textAlign = 'center'
  ctx.font = 'bold 26px ' + serif
  ctx.fillText('闪闪小站', 0, -47)
  ctx.font = 'bold 28px monospace'
  ctx.fillText(day.replaceAll('-', '.'), 0, 10, 164)
  ctx.font = 'bold 24px ' + sans
  ctx.fillText('海岸线', 0, 68)
  ctx.restore()
}

export function background(canvas, image, title, caption, day) {
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = '#fff6e0'
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(15, 14, width - 30, height - 28)
  ctx.clip()
  ctx.lineWidth = 23
  for (let n = 0; n < width + height; n += 57) {
    ctx.beginPath()
    ctx.strokeStyle = n % 114 ? '#32827f' : '#cf5c43'
    ctx.moveTo(n, 0)
    ctx.lineTo(n - height, height)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = '#fff8e7'
  ctx.fillRect(27, 26, width - 54, height - 52)
  // A 2:1 print area gives the fireworks panorama its complete composition.
  const ratio = Math.max(1536 / image.naturalWidth, 768 / image.naturalHeight)
  const w = image.naturalWidth * ratio, h = image.naturalHeight * ratio
  ctx.save()
  ctx.beginPath()
  ctx.rect(42, 42, 1536, 768)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 42 + (1536 - w) * .5, 42 + (768 - h) * .48, w, h)
  ctx.restore()

  ctx.textAlign = 'left'
  ctx.fillStyle = accent
  ctx.font = '600 34px ' + sans
  ctx.fillText('海岸慢车    /    ' + title, 90, 888)
  ctx.fillStyle = '#163e47'
  const fontSize = Math.min(59, Math.floor(1048 / Math.max(1, [...caption].length)))
  ctx.font = '600 ' + fontSize + 'px ' + serif
  ctx.fillText(caption, 87, 986, 1060)
  postmark(ctx, day)
}

export function compose(canvas, pieces) {
  const output = document.createElement('canvas')
  output.width = width
  output.height = height
  const ctx = output.getContext('2d', { alpha: false })
  ctx.drawImage(canvas, 0, 0)
  for (const { stamp, image } of pieces) {
    const { x, y, angle, size } = stamp
    if (!image?.naturalWidth) throw new Error('纪念章还在加载。')
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle * Math.PI / 180)
    ctx.shadowColor = '#44261155'
    ctx.shadowBlur = 9
    ctx.shadowOffsetY = 5
    ctx.drawImage(image, -size / 2, -size / 2, size, size)
    ctx.restore()
  }
  return new Promise((resolve, reject) => output.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成图片。')), 'image/png'))
}
