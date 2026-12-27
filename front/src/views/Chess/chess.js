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

// Locally composed problems. Every position has a single mate in one. The
// solution is derived from chess.js so all legal special moves work normally.
export const studies = [
  {
    id: 'quay', title: '潮线尽头', fen: '6k1/p4ppp/8/r7/1P6/8/5PKP/2R5 w - - 0 32',
    clue: '黑王身前有三面盾牌，也正是它们堵住了退路。',
    lesson: '底线将死。白车横扫第八横线，三枚黑兵恰好堵住了黑王。'
  },
  {
    id: 'west', title: '风从西来', fen: '6k1/5p1p/8/2b5/8/4q3/RP4PP/5N1K b - - 0 31',
    clue: '角落里的白王已经无路可走。谁能在黑象掩护下靠近它？',
    lesson: '黑后贴身将军，c5 的黑象一路斜看 g1，白王无法吃后。'
  },
  {
    id: 'pony', title: '海马回旋', fen: '6rk/6pp/3N4/P7/1p6/8/5PP1/5K2 w - - 0 46',
    clue: '黑王被自己的棋子包围。找一枚能越过防线的棋子。',
    lesson: '闷杀。马能跳过屏障，将军也无法被垫子挡住。'
  },
  {
    id: 'sail', title: '斜帆入港', fen: 'R7/5K1k/7p/8/8/2P5/8/3B4 w - - 0 42',
    clue: '白车已经封住第八横线，再从斜线发起进攻。',
    lesson: '白象沿 c2 到 h7 的长斜线将军，白车、白王和黑兵封死其余出口。'
  },
  {
    id: 'wave', title: '双重浪涌', fen: '4r1k1/8/8/8/8/4b2n/3P4/2NRKR2 b - - 0 37',
    clue: '只让黑车将军，白马就能挡住。怎样让两枚棋子一同将军？',
    lesson: '双将。象让开 e 线，同时贴近白王，h3 的黑马还保护着它。'
  },
  {
    id: 'lanterns', title: '双灯齐明', fen: '8/8/8/8/6p1/2N1pkp1/8/4K2R w K - 0 46',
    clue: '白王和右侧的车都没动过。只走车，黑王还能逃到 g2。',
    lesson: '短易位。把白王移到 g1 的同时，白车到 f1 将军，白王正好控制 g2。'
  },
  {
    id: 'tide', title: '退潮一瞬', fen: '8/4N3/7p/R2pP2k/5K1p/8/8/8 w - d6 0 51',
    clue: '黑兵刚从 d7 走到 d5。能否一步挪开挡在白车前的两枚兵？',
    lesson: '吃过路兵。白兵斜进 d6，移除 d5 的黑兵，一下让出整条第五横线。'
  },
  {
    id: 'leap', title: '最后一跃', fen: '5nbr/4Ppkp/8/6K1/8/8/8/8 w - - 0 56',
    clue: '白兵只差一步到底。最强的棋子未必能直接攻击黑王。',
    lesson: '低升变。升为马才能从 e8 将军，白王封住了黑王往下的出口。'
  }
]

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
