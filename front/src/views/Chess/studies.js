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

export const progressKey = 'shimmer.chess.mates.v1'
export function readStudies(raw) {
  if (typeof raw !== 'string' || raw.length > 1024) return []
  try {
    const ids = JSON.parse(raw)
    if (Array.isArray(ids)) return studies.filter(s => ids.includes(s.id)).map(s => s.id)
  } catch { /* Ignore an invalid completion list. */ }
  return []
}
