// Use Mind Elixir's actual layout, including wrapping, branch order, folding
// and left/right direction. Text is painted as text, never serialized HTML.
export async function drawPicture(engine, root) {
  const area = engine.nodes.getBoundingClientRect()
  const scale = engine.scaleVal
  const width = Math.ceil(area.width / scale)
  const height = Math.ceil(area.height / scale)
  const ratio = Math.min(2, Math.sqrt(8000000 / (width * height)), 8000 / Math.max(width, height))
  if (!Number.isFinite(ratio) || ratio < .55) throw new Error('导图过大，请折叠部分分支后再试。')
  const paper = document.createElement('canvas')
  paper.width = Math.ceil(width * ratio)
  paper.height = Math.ceil(height * ratio)
  const ctx = paper.getContext('2d')
  if (!ctx) throw new Error('当前设备无法生成图片，请保存大纲。')
  ctx.scale(ratio, ratio)
  const variables = getComputedStyle(engine.container)
  ctx.fillStyle = variables.getPropertyValue('--desk-surface').trim()
  ctx.fillRect(0, 0, width + 1, height + 1)
  const nodes = []
  function branch(node, parent, depth, color) {
    const el = engine.findEle(node.id)
    const box = el.getBoundingClientRect()
    const x = (box.left - area.left) / scale, w = box.width / scale
    const y = (box.top - area.top) / scale, h = box.height / scale
    const item = { x, y, w, h, mid: y + h / 2, el, color, depth }
    nodes.push(item)
    if (parent) {
      const from = parent.x + (x > parent.x ? parent.w : 0)
      const to = x + (x > parent.x ? 0 : w)
      const mid = (from + to) / 2
      ctx.beginPath()
      ctx.moveTo(from, parent.mid)
      ctx.bezierCurveTo(mid, parent.mid, mid, item.mid, to, item.mid)
      ctx.lineWidth = depth === 1 ? 3 : 1.6
      ctx.strokeStyle = color
      ctx.stroke()
    }
    if (node.expanded !== false) {
      const palette = engine.theme.palette
      node.children.forEach((child, i) => branch(child, item, depth + 1, color ?? palette[i % palette.length]))
    }
  }
  branch(root, null, 0, null)
  const range = document.createRange()
  for (const { el, depth, x, y, w, h, color } of nodes) {
    const css = getComputedStyle(el)
    if (depth <= 1) {
      ctx.fillStyle = css.backgroundColor
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, depth ? 10 : 15)
      ctx.fill()
      if (depth) {
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }
    const text = el.querySelector('.text').firstChild
    ctx.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily
    ctx.fillStyle = css.color
    ctx.textBaseline = 'middle'
    let line = '', top = -1, left, baseline, offset = 0
    for (const char of text.data) {
      range.setStart(text, offset)
      offset += char.length
      range.setEnd(text, offset)
      const box = range.getBoundingClientRect()
      if (Math.abs(box.top - top) > parseFloat(css.fontSize) * scale * .5 || !line) {
        if (line) ctx.fillText(line, left, baseline, w)
        line = ''
        left = (box.left - area.left) / scale
        top = box.top
        baseline = (box.top - area.top + box.height / 2) / scale
      }
      line += char
    }
    if (line) ctx.fillText(line, left, baseline, w)
  }
  const image = await new Promise(resolve => paper.toBlob(resolve, 'image/png'))
  paper.width = paper.height = 0
  if (!image) throw new Error('图片生成失败，请保存大纲。')
  return image
}
