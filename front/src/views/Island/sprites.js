import { item } from './world.js'

// The pen origin is at an object's feet. Ten pen units equal one map cell.
function pen(ctx) {
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function shape(d, fill, stroke, width = 1.6) {
    const path = new Path2D(d)
    if (fill) { ctx.fillStyle = fill; ctx.fill(path) }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(path) }
  }
  function dot(x, y, rx, ry, fill, rotate = 0) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, rotate, 0, 2 * Math.PI)
    ctx.fill()
  }
  return { shape, dot }
}
const wood = '#75402a'
const roof = '#d74c2d'
const gold = '#ffcf54'
const milk = '#fff4c7'
const navy = '#24425b'
const green = '#18563e'

function plant(ctx, id, other) {
  const { shape, dot } = pen(ctx)
  dot(7, 1, 18, 5, '#18443c50', .14)
  shape('M-2 0l-1-26h6L2 0Z', '#945233', '#6d4226')
  if (id === item.pine) {
    const leaf = other ? '#237b57' : '#267160'
    shape('M0-53 Q-7-38-12-34 L-8-34 Q-16-22-18-21 L-11-22 Q-14-14-22-10 Q-4-3 20-11 L12-21 17-20 8-34 11-34Z', green, '#175848')
    shape('M-2-48 -11-32 -6-34 -16-22 -9-24 -19-11 -1-9 12-12 6-20 10-21 2-34 5-33Z', leaf)
    shape('M-1-51 -12-33 -6-35 -16-22 -8-24 -18-12 -6-15 -2-25 -5-24 0-35 -3-35Z', other ? '#87c547' : '#61a54e')
    shape('M-2-48 -8-37 M-8-31 -13-25 M-12-18 -16-13', null, '#c1d96d', 1.8)
    shape('M-6-31 L4-34 M-9-19 L0-23 8-22', null, '#194f40', 1.6)
  } else if (id === item.palm) {
    shape('M-3 0Q3-11-6-32L-2-32 Q6-14 2 1Z', '#c78445', wood)
    shape('M-1-25l2-1M0-18l3-1M1-10h3', null, '#ffe19a')
    shape('M-4-30Q-16-46-24-34L-18-35-17-32-10-34Q-26-34-25-20Q-18-26-16-24L-12-28-8-28Q-16-23-12-14L-4-29Q3-17 12-18L7-25 6-26 13-22 Q19-18 20-13 Q24-29 6-31 Q14-33 18-30Q8-43-4-30Z', '#2a8552', green)
    shape('M-6-31Q-10-43-1-47L-2-37Q7-46 17-38L11-38 8-35 3-35-2-30 Q-19-33-24-22Q-22-34-6-31Z', '#82bf4c')
    shape('M-5-31Q8-32 17-23 M-7-34L-17-37 M-6-31L-11-20', null, '#cde369')
    dot(-5, -27, 3, 3, wood)
    dot(0, -26, 3, 3, '#be7339')
  } else {
    const mid = other ? '#6aa238' : '#488f3e'
    const bright = other ? '#c5d856' : '#93ce51'
    shape('M-1-12l10-11M-2-13l-9-9', null, wood, 3)
    dot(-4, -25, 17, 14, green)
    dot(7, -20, 14, 10, green)
    dot(4, -32, 13, 11, green)
    dot(-9, -25, 13, 11, mid)
    dot(8, -24, 10, 11, mid)
    dot(-1, -33, 14, 12, mid)
    dot(-5, -36, 10, 8, bright)
    dot(-15, -28, 6, 7, bright)
    dot(6, -28, 6, 4, bright)
    shape('M-12-39q5-6 11-3M-17-30l2-2', null, '#dff494', 2.5)
    if (other) for (const [x, y] of [[-8, -25], [4, -33], [13, -23]]) dot(x, y, 2.8, 2.8, '#fe8540')
  }
}

function flowers(ctx, other) {
  const { dot, shape } = pen(ctx)
  dot(3, 1, 15, 4, '#375d2d6f')
  for (const [x, y, c] of [[-9, -9, '#fffcdb'], [0, -15, other ? '#e97ab4' : '#ff8428'], [9, -7, '#fff5ae'], [0, -6, '#ec5a5d']]) {
    shape('M' + x + ' 0v' + y, null, '#488042', 2)
    dot(x - 3, y + 5, 4, 1.7, '#35753a', .5)
    dot(x, y, 5.2, 5, c)
    dot(x, y, 2, 2, '#d78a21')
  }
}

function cottage(ctx, other) {
  const { dot, shape } = pen(ctx)
  dot(10, 1, 45, 10, '#54452254', .12)
  shape('M-32-29 6-27 33-31 32-6 6 1-31-4Z', '#e9bc7a', wood, 2)
  shape('M-31-31 -13-52 7-29 6 0-31-4Z', '#fff1ba', wood)
  shape('M16-45 16-62 24-62 24-44', '#e4af83', wood)
  shape('M14-61h12', null, '#953e32', 4)
  shape('M-38-27 -14-59 18-56 40-30 8-23 -13-50 -33-25Z', other ? '#367d91' : roof, wood, 2.5)
  shape('M-35-28 -14-57 18-54 M-13-56 9-28', null, other ? '#90e6e2' : '#ff9b5a', 3)
  shape('M-1-53 18-28 M8-53 27-29 M2-39 28-42', null, other ? '#1d5266' : '#b0342b', 1.6)
  shape('M-21-2V-20Q-14-27-8-20V-1', '#875442', wood)
  dot(-11, -10, 1.4, 1.4, gold)
  shape('M-9-34a4 4 0 1 1-8 0 4 4 0 1 1 8 0M14-18l12-2v10l-12 2Z', '#67b3bc', wood, 2)
  shape('M20-19v10M14-13l12-2', null, milk, 1.3)
  shape('M-27-3h5M-19 1h14M-20 4h14', null, '#fbda91', 2.4)
  for (const x of [-31, 30]) {
    dot(x, -4, 8, 5, green)
    dot(x - 2, -7, 6, 4, '#8fb43a')
    dot(x - 4, -8, 2, 2, '#fff6d9')
  }
}

function tower(ctx, lighthouse) {
  const { dot, shape } = pen(ctx)
  dot(14, 3, 38, 10, '#29373250', .18)
  if (lighthouse) {
    shape('M-22 0 -12-85H12L22 0Q0 7-22 0Z', milk, navy, 2.3)
    shape('M-15-61Q4-55 15-61L17-46Q4-40-17-46ZM-19-29Q0-23 19-29L21-14Q0-8-21-14Z', roof)
    shape('M5-84H12L22-1 8 2Z', '#8038434d')
    shape('M-17-85H17L14-79H-14Z M-12-84V-101H12V-84Z', navy, navy)
    shape('M-9-87V-99H9V-87Z', gold)
    shape('M-18-101 0-114 18-101Z', roof, navy, 2)
    shape('M0-113V-122L12-118 0-115', '#ff8748', wood)
    shape('M-17-85v-7h34v7 M-5-98v11 M5-98v11', null, navy)
    shape('M-6 2v-11Q0-18 6-11V2 M-3-35v-7h6v7M-3-66v-7h6v7', navy)
    shape('M-17-8 -12-49M-12-54 -9-74', null, '#fffad5ad', 3)
  } else {
    shape('M-28-3 -18-57H18L28-3Q3 5-28-3Z', '#ffe6a9', wood, 2)
    shape('M6-52H18L28-3 10 0Z', '#dba568')
    shape('M-24-54 Q-19-74 0-82 Q21-71 24-54Z', '#365f73', wood, 2)
    shape('M-16-60Q-8-73 0-76 M-24-53H24', null, '#74b9bb', 2.5)
    shape('M-7 0v-15Q0-23 7-15V0 M-4-29V-39H4V-29Z', wood)
    shape('M7-26h7M-17-12h6M-15-32h4M11-14h5', null, '#bb7d45', 2)
  }
}

function sail(ctx, other) {
  const { shape } = pen(ctx)
  shape('M-32 2Q-12 14 32 4M-18 10h24', null, '#e0fff4cd', 2.1)
  shape('M-29-11Q1-6 30-13L20-1Q0 4-24-3Z', other ? '#8f4527' : '#bc4a2f', navy, 2)
  shape('M-27-9Q0-5 27-11', null, '#ffca71', 2)
  shape('M-3-9V-56', null, wood, 2.5)
  shape('M-1-50Q8-29 27-17L0-14Z M-6-45-26-14-6-15Z', '#fff8db', '#8f6d52', 1.5)
  shape('M-4-57L-20-51-4-49Z', other ? '#f4753f' : '#ffbf33')
  shape('M-4-44V-14L-12-14Z', '#dec994')
}

export function blades(ctx, rotation, sky = 0) {
  const { shape, dot } = pen(ctx)
  ctx.save()
  ctx.rotate(rotation)
  for (let blade = 0; blade < 4; blade++) {
    shape('M0 0V-43', null, '#603d2c', 3)
    shape('M0-42H10L7-13H0Z', sky === 2 ? '#bcafb5' : '#fff2c2', '#824b31')
    shape('M1-34H9M1-25H8M1-17H7', null, '#b57b43', 1.4)
    ctx.rotate(Math.PI / 2)
  }
  dot(0, 0, 5, 5, wood)
  dot(-1, -1, 3, 3, gold)
  ctx.restore()
}

function draw(ctx, id, other) {
  if (id <= item.palm) plant(ctx, id, other)
  else if (id === item.flowers) flowers(ctx, other)
  else if (id === item.house) cottage(ctx, other)
  else if (id === item.mill || id === item.beacon) tower(ctx, id === item.beacon)
  else if (id === item.sail) sail(ctx, other)
}

// Cache small sprites on separate transparent surfaces. Repainting a brush
// stroke costs one drawImage per tree, without rebuilding individual paths.
export function createSprites(size, sky) {
  const atlas = new Map()
  return (ctx, id, x, y, other, factor = 1) => {
    const key = id * 2 + Number(other)
    if (!atlas.has(key)) {
      const sheet = document.createElement('canvas')
      sheet.width = 12 * size
      sheet.height = 16 * size
      const brush = sheet.getContext('2d')
      brush.translate(6 * size, 13 * size)
      brush.scale(size / 10, size / 10)
      draw(brush, id, other)
      if (sky) {
        brush.globalCompositeOperation = 'source-atop'
        brush.fillStyle = sky === 1 ? '#ef641634' : '#14264a96'
        brush.fillRect(-60, -130, 120, 160)
        brush.globalCompositeOperation = 'source-over'
        const { dot } = pen(brush)
        if (id === item.house) {
          dot(-13, -34, 3, 3, '#ffe18a')
          dot(20, -14, 5, 4, '#ffce5d')
        }
        if (id === item.mill) dot(0, -34, 3.5, 4.5, '#ffdd73')
        if (id === item.beacon) dot(0, -93, 9, 7, '#ffea90')
      }
      atlas.set(key, sheet)
    }
    ctx.drawImage(atlas.get(key), x - 6 * factor, y - 13 * factor, 12 * factor, 16 * factor)
  }
}

export function guest(ctx, type, flap = 0) {
  const { dot, shape } = pen(ctx)
  if (type === 'butterfly') {
    const w = 1 - .35 * Math.abs(flap)
    for (const direction of [-1, 1]) {
      dot(direction * 10 * w, -8, 9 * w, 14, '#74295a', direction * .7)
      dot(direction * 10 * w, -8, 7 * w, 11, '#ff8cbb', direction * .7)
      dot(direction * 8 * w, 6, 7 * w, 7, '#c44480')
      dot(direction * 13 * w, -12, 3, 3, milk)
    }
    shape('M0 8V-7L6-13M0-7L-6-13', null, navy, 2.1)
  } else if (type === 'whale') {
    shape('M-29 5Q-35-16-10-18Q7-20 18-2Q24 0 24-7Q17-10 19-17Q25-18 30-12Q33-18 40-18Q42-6 32-5Q29 17-7 18Q-23 18-29 5Z', '#488bc1', navy, 2.2)
    shape('M-28 5Q-18 9-8 6Q2 16 15 13Q-16 25-28 5Z', '#cbeae2')
    dot(-17, -4, 2.5, 2.5, navy)
    dot(-18, -5, 1, 1, '#fffdf6')
    shape('M-6-19Q-3-36 6-30 M-7-20Q-8-32-15-28 M-32 10h10 M20 11h14', null, '#8be4f1', 2.8)
  } else if (type === 'balloon') {
    shape('M-13 11 -6 29H6L13 11M0 14V29', null, wood, 2)
    shape('M-8 26H8L6 37H-6Z', '#c98645', wood, 2)
    shape('M-5 20Q-29-1-20-19A23 22 0 0 1 20-19Q29-1 5 20Z', '#e95439', wood, 2)
    shape('M-4 19Q-25-28 0-31Q25-28 4 19Z', milk)
    shape('M-1 19Q-9-30 0-31Q9-30 1 19Z', '#ef8c3b')
    shape('M-20-4q5 5 10 0 5 5 10 0 5 5 10 0 5 5 10 0', null, wood)
  } else if (type === 'lantern') {
    shape('M-10 16Q-21-6-15-19Q0-23 15-19Q20-6 10 16Q0 24-10 16Z', '#fe7434', '#b7412b', 2.5)
    shape('M-6 16Q-11-9-7-20H7Q11-10 6 16Z', gold)
    dot(0, 16, 10, 4, '#ae4222')
    dot(0, 11, 4, 7, '#fff8c3')
  }
}

export function drawIcon(canvas, key) {
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.translate(canvas.width * .5, canvas.height * .5)
  ctx.scale(canvas.width / 100, canvas.height / 100)
  const { shape, dot } = pen(ctx)
  const symbol = item[key]
  if (symbol && symbol !== item.trail) {
    const scale = { tree: 1.95, flowers: 2.65, house: 1.08, mill: .88, beacon: .71, sail: 1.36 }[key]
    ctx.scale(scale, scale)
    ctx.translate(0, { tree: 19, flowers: 9, house: 25, mill: 44, beacon: 58, sail: 22 }[key])
    draw(ctx, symbol, false)
    if (key === 'mill') {
      ctx.translate(0, -60)
      blades(ctx, .58)
    }
  } else if (key === 'water') {
    shape('M-41 9 Q-33-36 5-33 Q29-31 25-14 Q10-23 7-7 Q9 14 39 5 Q42 32 5 33 Q-22 36-41 9Z', '#68cddd', '#216788', 4)
    shape('M-34 8 Q-24-14-10-16Q-14 16 28 18Q6 34-34 8Z', '#2c8dbc')
    shape('M-25 10Q-22 0-18-1M-4 14l13 5', null, milk, 4)
  } else if (key === 'land') {
    dot(0, 18, 44, 18, '#65c9cc')
    shape('M-39 14Q-29-1-25-2L-4-29Q4-39 14-22L35 9Q41 26-9 24Q-30 24-39 14Z', '#f5d28b', '#7d683b', 3)
    shape('M-34 9L-5-28Q2-37 10-22L29 4Q22 12 1 8L-16 15Z', '#70b749')
    shape('M-6-23 -22 1M-25 20h10M21 14h8', null, '#fff6bb', 4)
  } else if (key === 'trail') {
    dot(0, 7, 43, 30, '#84be52')
    shape('M16-29Q-36-12 1 1T-18 35', null, '#a77732', 21)
    shape('M16-29Q-36-12 1 1T-18 35', null, '#ffe293', 16)
    shape('M-27 0l-4-9M-26 0l4-12M26 16l3-11', null, green, 4)
  } else if (key === 'clear') {
    shape('M-36 5 -1-29Q6-36 15-29L34-10Q40-4 34 3L8 30H-14L-36 15Q-41 10-36 5Z', '#ffa993', wood, 4)
    shape('M-12-18 21 15 8 30H-14L-36 15Q-41 10-36 5Z', '#fff2c4', wood, 3)
    shape('M-21 0 -30 10M24 29h16M32 20h8', null, '#d7926f', 5)
  } else {
    const scale = { butterfly: 2.1, whale: 1.2, balloon: 1.25, lantern: 1.9 }[key]
    ctx.scale(scale, scale)
    guest(ctx, key)
  }
  ctx.restore()
}
