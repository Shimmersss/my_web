import {
  createEmptyCard, default_learning_steps, default_relearning_steps, fsrs, Rating, S_MAX, S_MIN, State
} from 'ts-fsrs'
import { passageSeed } from '../../utils/recallPassage.js'

export const limits = { title: 60, front: 600, back: 1800, count: 300, total: 120000, bytes: 1024 * 1024 }
export const ratings = [
  { value: Rating.Again, title: '忘了' },
  { value: Rating.Hard, title: '有点难' },
  { value: Rating.Good, title: '记住了' },
  { value: Rating.Easy, title: '很轻松' }
]
const maxInterval = 365
const scheduler = fsrs({ enable_fuzz: false, maximum_interval: maxInterval })
const signature = 'shimmer-cards/1'
const day = 86400000
const time = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export const sampleDeck = {
  name: '海岸观察手记',
  cards: [
    ['在同一个位置，怎样记录潮水涨了多少？', '选一块不会移动的礁石作参照。记下时间和水线的高度，隔一段时间回来看。'],
    ['记录云朵移动时，除了方向，还要记下什么？', '两次观察的时间，以及用来对照的固定地标。'],
    ['“远处灯塔的光忽明忽暗”和“灯塔坏了”，哪句是观察记录？', '前一句记录眼前的变化。后一句是猜测，还需要更多证据。'],
    ['拍摄同一处海湾的四季，怎样让照片便于比较？', '尽量用相同的机位、焦距和取景范围，注明拍摄日期与时刻。'],
    ['描写海边的声音，怎样把“很响”写得更具体？', '选一个可以比较的声音。比如“浪打到岸边时，我听不见站台的广播”。'],
    ['收好观察手记之前，还可以给明天留点什么？', '留一个可以回来验证的问题，例如“傍晚，同一块礁石还有多少露在水面上？”']
  ].map(([front, back]) => ({ front, back, plan: null }))
}

function field(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || value.includes('\0')) {
    throw new Error(label + '需要 1 至 ' + max + ' 个字符。')
  }
  return value.trim()
}

// Keep the backup format independent of JS Date serialization, Vue, and any
// imported object properties. Only reviewed cards contain a schedule.
function readPlan(input) {
  if (input === null) return null
  const plan = {}
  function take(key, min, max, integer = true) {
    const value = input?.[key]
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) {
      throw new Error('卡片中的复习进度无效。')
    }
    plan[key] = value
  }
  take('last_review', 0, Date.UTC(2500, 0))
  take('due', plan.last_review, plan.last_review + (maxInterval + 3) * day)
  take('stability', S_MIN, S_MAX, false)
  take('difficulty', 1, 10, false)
  take('elapsed_days', 0, 200000)
  take('state', State.Learning, State.Relearning)
  const learning = plan.state === State.Learning
  const reviewing = plan.state === State.Review
  const steps = learning ? default_learning_steps : default_relearning_steps
  take('learning_steps', 0, reviewing ? 0 : steps.length - 1)
  // The scheduler keeps Hard < Good < Easy even when all hit the ceiling.
  take('scheduled_days', reviewing ? 1 : 0, reviewing ? maxInterval + 2 : 0)
  // Planned reviews are at least a minute apart. Free practice never counts.
  take('reps', 1, 1 + Math.floor(plan.last_review / 60000))
  take('lapses', plan.state === State.Relearning ? 1 : 0, learning ? 0 : plan.reps - 1)
  return plan
}

export function readDeck(input) {
  const name = field(input?.name, limits.title, '卡组名称')
  if (!Array.isArray(input.cards) || !input.cards.length || input.cards.length > limits.count) {
    throw new Error('每组可以放 1 至 ' + limits.count + ' 张卡。')
  }
  let size = 0
  // Structured clones in IndexedDB can have sparse arrays, unlike JSON.
  const cards = Array.from(input.cards, (card, index) => {
    const front = field(card?.front, limits.front, '第 ' + (index + 1) + ' 张卡的问题')
    const back = field(card?.back, limits.back, '第 ' + (index + 1) + ' 张卡的答案')
    size += front.length + back.length
    if (size > limits.total) throw new Error('卡组超过 12 万字符，请分成几组。')
    return { front, back, plan: readPlan(card.plan) }
  })
  return { name, cards }
}

export function encodeDeck(deck) {
  return JSON.stringify({ format: signature, ...readDeck(deck) })
}

export function decodeDeck(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > limits.bytes) {
    throw new Error('备份不能超过 1 MB。')
  }
  let data
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { /* report as invalid backup */ }
  if (data?.format !== signature) throw new Error('请选择从拾贝复习导出的卡组备份。')
  return readDeck(data)
}

export function parsePairs(text) {
  const cards = []
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue
    const mark = /\t|=>/.exec(raw)
    if (!mark || !raw.slice(0, mark.index).trim() || !raw.slice(mark.index + mark[0].length).trim()) {
      throw new Error('第 ' + (i + 1) + ' 行需要用 => 或制表符分开问题和答案。')
    }
    cards.push({ front: raw.slice(0, mark.index), back: raw.slice(mark.index + mark[0].length), plan: null })
    if (cards.length > limits.count) throw new Error('一次最多添加 ' + limits.count + ' 张卡。')
  }
  return readDeck({ name: '批量制卡', cards }).cards
}

// Offsets come from textarea.selectionStart/End (UTF-16). Mask just the range
// that the reader chose, including when the same word occurs more than once.
export function makeCloze(text, start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || end <= start) return null
  const { range, passage } = passageSeed(text, start, end)
  if (!range) return null
  const [from, to] = range
  const back = passage.slice(from, to)
  if (/[\uD800-\uDFFF]/u.test(back)) return null
  return { front: (passage.slice(0, from) + '【　　】' + passage.slice(to)).trim(), back, plan: null }
}

export function addCards(existing, added, replace = -1) {
  const next = existing.slice()
  if (replace >= 0) next.splice(replace, 1)
  const key = ({ front, back }) => JSON.stringify([front, back])
  const known = new Set(next.map(key))
  for (const card of readDeck({ name: '制卡', cards: added }).cards) {
    if (known.has(key(card))) throw new Error('有相同的问题和答案，请检查重复卡片。')
    known.add(key(card))
    if (replace < 0) next.push(card)
    else next.splice(replace, 0, card)
  }
  return readDeck({ name: '卡组', cards: next }).cards
}

export function queueFor(cards, now, free = false) {
  const indices = cards.map((_, i) => i)
  if (free) return indices
  return indices.filter(i => !cards[i].plan || cards[i].plan.due <= now)
    .sort((a, b) => (cards[a].plan?.due ?? Number.MAX_VALUE) - (cards[b].plan?.due ?? Number.MAX_VALUE))
}

function asCard(plan, now) {
  if (!plan) return createEmptyCard(new Date(now))
  return { ...plan, due: new Date(plan.due), last_review: new Date(plan.last_review) }
}

export function forecast(plan, now) {
  const at = Math.max(plan?.last_review || 0, now)
  const result = scheduler.repeat(asCard(plan, at), new Date(at))
  return ratings.map(rating => {
    const ms = result[rating.value].card.due.getTime() - at
    const interval = ms < 3600000 ? Math.max(1, Math.round(ms / 60000)) + ' 分钟'
      : ms < day ? Math.round(ms / 3600000) + ' 小时' : Math.round(ms / day) + ' 天'
    return { ...rating, interval }
  })
}

export function grade(plan, rating, now) {
  if (!ratings.some(r => r.value === rating)) throw new Error('请选择记忆程度。')
  const at = Math.max(plan?.last_review || 0, now)
  const { card } = scheduler.next(asCard(plan, at), new Date(at), rating)
  return readPlan({ ...card, due: card.due.getTime(), last_review: card.last_review.getTime() })
}

export function dueLabel(plan, now) {
  if (!plan) return '新卡'
  if (plan.due <= now) return '待复习'
  return time.format(plan.due)
}
