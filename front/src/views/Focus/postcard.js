import { paintInk } from './lightInk.js'

// Capture the current frame, including a partially completed sky transition.
// No DOM screenshots or device camera access. The two painting layers use the
// same cover crop as the window, and ink, weather and scenery are one canvas.
export function windowFrame(scene, sky, other, night, rain, aurora = false) {
  if (!sky.naturalWidth || !scene.width || !scene.height) throw new Error('Window is not ready')
  const frame = document.createElement('canvas')
  const scale = 1800 / Math.max(scene.width, scene.height)
  const width = frame.width = Math.max(1, Math.round(scene.width * scale))
  const height = frame.height = Math.max(1, Math.round(scene.height * scale))
  const pen = frame.getContext('2d', { alpha: false })
  for (const image of [sky, other]) {
    if (!image?.naturalWidth) continue
    const style = getComputedStyle(image)
    const ratio = Math.max(width / image.naturalWidth, height / image.naturalHeight)
    const w = image.naturalWidth * ratio, h = image.naturalHeight * ratio
    pen.save()
    pen.globalAlpha = Number(style.opacity)
    pen.filter = style.filter
    pen.drawImage(image, (width - w) * .67, (height - h) * .59, w, h)
    pen.restore()
  }
  if (rain && !('filter' in pen)) {
    pen.fillStyle = '#21314242'
    pen.fillRect(0, 0, width, height)
  }
  pen.drawImage(scene, 0, 0, width, height)
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  return { frame, date, night, rain, aurora }
}

function postmark(ctx, x, y, radius) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-.18)
  ctx.scale(radius / 52, radius / 52)
  const ink = '#ac412be6'
  ctx.strokeStyle = ctx.fillStyle = ink
  ctx.lineWidth = 2.1
  ctx.lineCap = 'round'
  for (const r of [51, 45]) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, 2 * Math.PI)
    ctx.stroke()
  }
  for (let j = -1; j <= 1; j++) {
    ctx.beginPath()
    ctx.moveTo(-130, j * 10)
    ctx.bezierCurveTo(-98, -12 + j * 10, -90, 12 + j * 10, -56, j * 10)
    ctx.stroke()
  }
  // A little two-window train and its rails, drawn in cancellation ink.
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(-8, -23)
  ctx.lineTo(-2, -29)
  ctx.lineTo(6, -23)
  ctx.moveTo(-21, 17)
  ctx.lineTo(-12, 8)
  ctx.lineTo(12, 8)
  ctx.lineTo(21, 17)
  ctx.moveTo(-16, 13)
  ctx.lineTo(16, 13)
  ctx.stroke()
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(-19, -23, 38, 31, 7)
  else ctx.rect(-19, -23, 38, 31)
  ctx.stroke()
  ctx.fillRect(-15, -17, 13, 12)
  ctx.fillRect(2, -17, 13, 12)
  for (const x of [-12, 12]) {
    ctx.beginPath()
    ctx.arc(x, 1, 2.75, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('海 岸 线', 0, 30)
  ctx.restore()
}

export function greeting({ rain, night, aurora }) {
  if (aurora) return '借一束极光，照亮你的夜。'
  return rain ? '把雨声，寄给远方。' : night ? '今晚的星光，见字如面。' : '请收下这片橘子海。'
}

export function paintCard(canvas, capture, caption, lines = []) {
  const { frame, date, night, rain } = capture
  // Keep the note legible on portrait screens and bound the output size even
  // when the source is a very wide desktop or narrow split view.
  const width = frame.width
  const margin = Math.round(width * .029)
  const photoWidth = width - 2 * margin
  const photoHeight = Math.round(photoWidth * frame.height / frame.width)
  const portrait = frame.height > frame.width
  const footer = Math.round(width * (portrait ? .193 : .145))
  canvas.width = width
  canvas.height = margin + photoHeight + footer
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = '#fff9ed'
  ctx.fillRect(0, 0, width, canvas.height)
  ctx.drawImage(frame, margin, margin, photoWidth, photoHeight)
  if (lines.length) {
    ctx.save()
    ctx.translate(margin, margin)
    ctx.scale(photoWidth / frame.width, photoHeight / frame.height)
    paintInk(ctx, lines, frame.width, frame.height)
    ctx.restore()
  }
  ctx.translate(0, margin + photoHeight)
  const unit = width / 1000
  ctx.scale(unit, unit)
  ctx.fillStyle = '#252f32'
  ctx.font = '600 ' + (portrait ? 46 : 32) + 'px "Songti SC", "Noto Serif CJK SC", serif'
  ctx.fillText(caption.trim() || greeting(capture), 37, portrait ? 81 : 60, 714)
  ctx.font = '500 ' + (portrait ? 26 : 19) + 'px sans-serif'
  ctx.fillStyle = '#5f726f'
  const place = (capture.aurora ? '极光' : night ? '星夜' : '黄昏') + (rain ? '小雨' : '海岸')
  ctx.fillText('闪闪小站    /    ' + place + '    ·    ' + date.replaceAll('-', '.'), 38, portrait ? 146 : 107, 710)
  postmark(ctx, 895, portrait ? 94 : 71, portrait ? 68 : 56)
}
