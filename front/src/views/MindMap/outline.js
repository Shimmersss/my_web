export const limits = { count: 160, length: 120, depth: 8, input: 48000 }
export const example = [
  '# 第一次海岸观察',
  '- 选一个观察点',
  '  - 能看清海平线',
  '  - 找到固定的参照物',
  '  - 留下机位照片',
  '- 留意水面的变化',
  '  - 水线与礁石',
  '  - 浪花的方向',
  '- 听听周围的声音',
  '  - 近处的风和脚步',
  '  - 远处的汽笛声',
  '- 写下明天的问题',
  '  - 同一时刻再来',
  '  - 对照两张照片'
].join('\n')

let sequence = 0
export function createNode(text) {
  return { id: 'coast' + ++sequence, topic: topic(text), children: [] }
}

function topic(text) {
  if (typeof text !== 'string' || !text.trim() || text.trim().length > limits.length ||
      /[\0\r\n\uD800-\uDFFF]/u.test(text)) {
    throw new Error('每个节点需要 1 至 120 个字符，不能换行。')
  }
  return text.trim()
}

// A document is a tree of literal labels. Never pass Markdown, HTML, foreign
// IDs, URLs or arbitrary object properties from an import to the engine.
export function readTree(root) {
  const seen = new Set()
  function read(node, depth) {
    if (depth > limits.depth) throw new Error('导图最多 8 层，请先调整分支。')
    if (seen.size >= limits.count) throw new Error('导图最多 160 个节点。')
    if (!/^coast\d+$/.test(node?.id) || seen.has(node.id)) throw new Error('节点重复或不存在。')
    seen.add(node.id)
    const children = (node.children ?? []).map(child => read(child, depth + 1))
    const result = { id: node.id, topic: topic(node.topic), children }
    if (children.length && depth > 1 && node.expanded === false) result.expanded = false
    return result
  }
  return read(root, 1)
}

export function parseOutline(input) {
  if (typeof input !== 'string' || input.length > limits.input) throw new Error('大纲最多 48,000 个字符。')
  let root, count = 0
  const headings = [], stack = []
  for (const [index, line] of input.replace(/^\uFEFF/, '').split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    try {
      if (++count > limits.count) throw new Error('导图最多 160 个节点。')
      const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim())
      const label = heading ? heading[2] : line.trim().replace(/^(?:[-*+•]|\d+[.)、])\s+/, '')
      const node = createNode(label)
      if (!root) {
        root = node
        headings.push({ level: heading?.[1].length || 1, node })
        continue
      }
      if (heading) {
        const level = heading[1].length
        while (headings.length && headings.at(-1).level >= level) headings.pop()
        if (!headings.length) throw new Error('只保留一个总标题，其余标题可用 ## 开头。')
        headings.at(-1).node.children.push(node)
        headings.push({ level, node })
        stack.length = 0
      } else {
        const indent = line.match(/^\s*/)[0].replaceAll('\t', '  ').length
        while (stack.length && stack.at(-1).indent >= indent) stack.pop()
        if (headings.length + stack.length >= limits.depth) throw new Error('导图最多 8 层。')
        const parent = stack.at(-1) || headings.at(-1)
        parent.node.children.push(node)
        stack.push({ indent, node })
      }
    } catch (error) {
      throw new Error('请检查第 ' + (index + 1) + ' 行。' + error.message)
    }
  }
  if (!root) throw new Error('写一个标题，每个要点另起一行。')
  return readTree(root)
}

export function entries(root) {
  const rows = []
  function visit(node, ancestors, index) {
    rows.push({ node, ancestors, parent: ancestors.at(-1), index })
    node.children.forEach((child, i) => visit(child, [...ancestors, node], i))
  }
  visit(root, [], 0)
  return rows
}

export function outlineText(root) {
  return entries(root).map(({ node, ancestors }) =>
    (ancestors.length ? '  '.repeat(ancestors.length - 1) + '- ' : '# ') + node.topic
  ).join('\n')
}

export function modify(root, id, operation, value) {
  const copy = readTree(root)
  const row = entries(copy).find(item => item.node.id === id)
  if (!row) throw new Error('请先选中节点。')
  const { node, parent, index, ancestors } = row
  ancestors.forEach(item => { delete item.expanded })
  let selection = id
  if (operation === 'edit') node.topic = topic(value)
  else if (operation === 'add' || operation === 'sibling') {
    const child = createNode(value)
    if (operation === 'add') {
      node.children.push(child)
      delete node.expanded
    } else if (parent) parent.children.splice(index + 1, 0, child)
    else throw new Error('中心主题没有同级节点。')
    selection = child.id
  } else if (operation === 'toggle' && parent && node.children.length) node.expanded = node.expanded === false
  else if (operation === 'show') { /* Reveal ancestors only. */ }
  else if (parent && operation === 'remove') {
    parent.children.splice(index, 1)
    selection = parent.id
  } else if (parent && (operation === 'up' || operation === 'down')) {
    const target = index + (operation === 'up' ? -1 : 1)
    if (!parent.children[target]) throw new Error('无法再向这个方向移动。')
    parent.children.splice(index, 1)
    parent.children.splice(target, 0, node)
  } else if (parent && operation === 'indent' && index > 0) {
    const previous = parent.children[index - 1]
    parent.children.splice(index, 1)
    delete previous.expanded
    previous.children.push(node)
  } else if (operation === 'outdent' && ancestors.length > 1) {
    const grand = ancestors.at(-2)
    parent.children.splice(index, 1)
    grand.children.splice(grand.children.indexOf(parent) + 1, 0, node)
  } else throw new Error('这个节点暂时不能这样调整。')
  return { root: readTree(copy), selection }
}

// Include folded branches in both exercises. Very wide branches split at
// child boundaries so a card can always be saved without clipping its answer.
export function cardSeed(root) {
  const cards = []
  for (const { node, ancestors } of entries(root)) {
    if (!node.children.length) continue
    const parts = []
    let answer = ''
    for (const child of node.children) {
      if (answer.length + child.topic.length + 1 > 1800) {
        parts.push(answer)
        answer = ''
      }
      answer += (answer ? '\n' : '') + child.topic
    }
    parts.push(answer)
    const path = [...ancestors.slice(-2), node].map(item => item.topic).join(' › ')
    parts.forEach((back, i) => cards.push({
      front: path + '，有哪些要点？' + (parts.length > 1 ? '（' + (i + 1) + '/' + parts.length + '）' : ''),
      back, plan: null
    }))
  }
  if (!cards.length) throw new Error('先给主题加一个分支，就能生成问答卡。')
  return { origin: '导图', name: root.topic.length <= 60 ? root.topic : '导图复习卡', cards }
}

export function talkSeed(root) {
  const branches = root.children.length ? root.children : [root]
  const sections = branches.map(node => ({
    title: node.topic,
    notes: outlineText(node).split('\n').slice(1).join('\n')
  }))
  return { origin: '导图', title: root.topic, sections }
}
