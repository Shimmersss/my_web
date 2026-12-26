// A souvenir, not an account receipt. Only public card labels and its day
// are printed. No membership identifiers or reward data are part of the image.
export function ticketLabel(day, card) {
  const stamped = Boolean(day && day === card?.date && card.name)
  return {
    day, stamped,
    title: stamped ? card.name : '今日车票',
    edition: stamped && card.themeName ? card.themeName : '海岸线',
  }
}

const tau = Math.PI * 2
const print = '"PingFang SC", "Microsoft YaHei", sans-serif'
const headline = '"Songti SC", "Noto Serif SC", "STSong", serif'
const mono = 'ui-monospace, Menlo, monospace'

function line(ctx, x, y, endX, endY) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(endX, endY)
  ctx.stroke()
}

function star(ctx, x, y, radius) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(radius, radius)
  ctx.beginPath()
  ctx.moveTo(0, -1.15)
  for (const [cx, cy, px, py] of [[.13, -.16, .94, 0], [.13, .16, 0, 1.15], [-.13, .16, -.94, 0], [-.13, -.16, 0, -1.15]]) {
    ctx.quadraticCurveTo(cx, cy, px, py)
  }
  ctx.fill()
  ctx.restore()
}

function box(ctx, x, y, w, h, radius) {
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius)
  else ctx.rect(x, y, w, h)
}

function engine(ctx) {
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = 8
  ctx.beginPath()
  box(ctx, -72, -99, 144, 156, 25)
  ctx.stroke()
  ctx.beginPath()
  box(ctx, -53, -64, 106, 65, 9)
  ctx.stroke()
  line(ctx, 0, -64, 0, 1)
  line(ctx, -12, -81, 12, -81)
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(side * 43, 30, 10, 0, tau)
    ctx.fill()
    line(ctx, side * 42, 58, side * 71, 102)
  }
  line(ctx, -58, 85, 58, 85)
  ctx.restore()
}

export function printPass(canvas, photo, night, label) {
  const ctx = canvas.getContext('2d')
  const paper = night ? '#152b43' : '#ffeaca'
  const stub = night ? '#203c50' : '#fff2da'
  const pen = night ? '#fff2d6' : '#192f39'
  const accent = night ? '#ffd3a1' : '#a63720'
  const rule = night ? '#83acb8' : '#976f46'
  ctx.save()
  ctx.scale(canvas.width / 1680, canvas.height / 560)
  ctx.clearRect(0, 0, 1680, 560)
  ctx.beginPath()
  box(ctx, 2, 2, 1676, 556, 36)
  ctx.clip()
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 1680, 560)
  if (photo?.naturalWidth) {
    ctx.drawImage(photo, -302, 0, 1680, 560)
    const mist = ctx.createLinearGradient(80, 0, 828, 0)
    mist.addColorStop(0, paper + 'b9')
    mist.addColorStop(.68, paper + 'e9')
    mist.addColorStop(1, paper + '00')
    ctx.fillStyle = mist
    ctx.fillRect(0, 0, 830, 560)
  } else {
    ctx.fillStyle = accent
    star(ctx, 1010, 315, 95)
    star(ctx, 1112, 192, 39)
    star(ctx, 1178, 260, 16)
  }
  ctx.fillStyle = stub
  ctx.fillRect(1340, 0, 340, 560)
  ctx.strokeStyle = rule
  ctx.lineWidth = 3
  ctx.strokeRect(31, 31, 1618, 498)
  ctx.setLineDash([12, 13])
  line(ctx, 1340, 0, 1340, 560)
  ctx.setLineDash([])
  ctx.fillStyle = ctx.strokeStyle = accent
  star(ctx, 102, 116, 23)
  star(ctx, 126, 86, 10)
  ctx.font = '600 53px ' + print
  ctx.fillText('闪闪小站', 154, 130)
  line(ctx, 393, 81, 393, 133)
  ctx.font = '500 49px ' + print
  ctx.fillText(label.edition, 423, 129, 327)
  ctx.fillStyle = pen
  ctx.font = 'bold 132px ' + headline
  ctx.fillText(label.title, 82, 328, 635)
  ctx.font = '600 61px ' + mono
  ctx.fillText(label.day.replaceAll('-', ' . '), 89, 460, 577)
  ctx.fillStyle = ctx.strokeStyle = night ? '#99dacc' : '#116361'
  ctx.textAlign = 'center'
  ctx.font = 'bold 41px ' + mono
  ctx.fillText('SHIMMER', 1509, 112)
  ctx.font = '500 44px ' + print
  ctx.fillText('纪 念 票', 1509, 482)
  if (!label.stamped) {
    ctx.translate(1509, 278)
    engine(ctx)
    ctx.translate(-1509, -278)
  }

  // Actual cuts in the stock stay transparent in a saved PNG.
  ctx.globalCompositeOperation = 'destination-out'
  for (const y of [0, 560]) {
    ctx.beginPath()
    ctx.arc(1340, y, 38, 0, tau)
    ctx.fill()
  }
  ctx.restore()
}

// A separate ink impression lets the paper stay still as the seal lands.
export function pressSeal(canvas, night) {
  const ctx = canvas.getContext('2d')
  ctx.save()
  ctx.clearRect(0, 0, 300, 300)
  ctx.translate(150, 150)
  ctx.rotate(-.2)
  ctx.fillStyle = ctx.strokeStyle = night ? '#ffb290' : '#b63521'
  for (const r of [139, 125]) {
    ctx.beginPath()
    ctx.lineWidth = r === 139 ? 8 : 3
    ctx.arc(0, 0, r, 0, tau)
    ctx.stroke()
  }
  ctx.lineWidth = 4
  for (const y of [-43, 43]) line(ctx, -111, y, 111, y)
  ctx.textAlign = 'center'
  ctx.font = 'bold 67px ' + print
  ctx.fillText('已签到', 0, 25, 219)
  for (const y of [-79, 79]) {
    star(ctx, 0, y, 23)
    star(ctx, 49, y, 11)
    star(ctx, -49, y, 11)
  }
  ctx.restore()
}

export function stampedPrint(paper, seal) {
  const result = document.createElement('canvas')
  result.width = 1680
  result.height = 560
  const context = result.getContext('2d')
  context.drawImage(paper, 0, 0, result.width, result.height)
  context.drawImage(seal, 1359, 128)
  return result
}
