import { Chess } from 'chess.js'

export const pieces = { k: '王', q: '后', r: '车', b: '象', n: '马', p: '兵' }
export const values = { k: 0, q: 9, r: 5, b: 3, n: 3, p: 1 }
export const colorName = color => color === 'w' ? '白' : '黑'
export const other = color => color === 'w' ? 'b' : 'w'
export const pieceName = piece => colorName(piece.color) + pieces[piece.type]
export const levels = [
  { id: 'easy', label: '轻松', depth: 1, ms: 160, nodes: 160 },
  { id: 'steady', label: '稳健', depth: 2, ms: 450, nodes: 1800 },
  { id: 'hard', label: '挑战', depth: 4, ms: 1150, nodes: 8200 }
]

export { studies } from './studies.js'

export function outcome(game) {
  if (game.isCheckmate()) return { kind: 'mate', text: colorName(other(game.turn())) + '方将死对手' }
  if (game.isStalemate()) return { kind: 'stalemate', text: '和棋 · 无子可动' }
  if (game.isInsufficientMaterial()) return { kind: 'material', text: '和棋 · 子力不足' }
  if (game.isThreefoldRepetition()) return { kind: 'repeat', text: '和棋 · 三次重复局面' }
  if (game.isDrawByFiftyMoves()) return { kind: 'fifty', text: '和棋 · 五十回合规则' }
  return null
}

export function describe(move) {
  const prefix = colorName(move.color)
  if (move.isKingsideCastle()) return prefix + '方短易位'
  if (move.isQueensideCastle()) return prefix + '方长易位'
  let text = prefix + pieces[move.piece] + ' ' + move.from + ' → ' + move.to
  if (move.isEnPassant()) text += '，吃过路兵'
  else if (move.captured) text += '，吃' + pieces[move.captured]
  if (move.promotion) text += '，升为' + pieces[move.promotion]
  return text
}

export function counterplay(move) {
  const position = new Chess(move.after)
  if (outcome(position)) return '这会让双方和棋。试试另一种走法。'
  const reply = position.moves({ verbose: true })[0]
  return (position.isCheck() ? '虽将军，对方还能走' : '还没将死，对方能走') + describe(reply) + '。'
}

export function undoLength(line, mode, human) {
  if (!line.length) return 0
  if (mode !== 'coach') return 1
  if (line.at(-1).color === human) return 1
  return line.length > 1 ? 2 : 0
}

export function recordRows(line) {
  const rows = []
  line.forEach((move, i) => {
    const n = Number(move.before.split(' ')[5])
    if (rows.at(-1)?.n !== n) rows.push({ n })
    rows.at(-1)[move.color] = { move, index: i + 1 }
  })
  return rows
}
