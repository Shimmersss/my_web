import { Chess } from 'chess.js'
import { levels, other, values } from './chess.js'

const mate = 100000
const limit = Symbol('limit')

function priority(move) {
  return (move.san.endsWith('#') ? mate : 0) + (move.san.endsWith('+') ? 8 : 0) +
    (move.captured ? 10 * values[move.captured] - values[move.piece] : 0) +
    (move.promotion ? 10 * values[move.promotion] : 0)
}

function ordered(game, vary = false) {
  const moves = game.moves({ verbose: true })
  // Vary equal top-level choices across games without perturbing evaluation.
  if (vary) {
    for (let i = moves.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[moves[i], moves[j]] = [moves[j], moves[i]]
    }
  }
  return moves.sort((a, b) => priority(b) - priority(a))
}

// Centipawns from the perspective of the side now on move. The final capture
// allowance discourages leaving a valuable piece hanging just past the horizon.
function value(game, last) {
  const turn = game.turn()
  let score = 0
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece) continue
      const { type, color, square } = piece
      const x = square.charCodeAt(0) - 97
      const y = color === 'w' ? Number(square[1]) - 1 : 8 - Number(square[1])
      const center = 7 - Math.abs(x - 3.5) - Math.abs(y - 3.5)
      let bonus = 0
      if (type === 'p') {
        bonus = 5 * y + 3 * center + (y > 3 ? 6 * (y - 3) ** 2 : 0)
        if ((x === 3 || x === 4) && y >= 3) bonus += 12
      }
      if (type === 'n') bonus = 9 * center
      if (type === 'b') bonus = 4 * center + (y > 0 ? 9 : 0)
      if (type === 'r') bonus = y === 6 ? 18 : 0
      if (type === 'q') bonus = center
      if (type === 'k') bonus = y === 0 && (x === 6 || x === 2) ? 40 : -3 * center
      score += (color === turn ? 1 : -1) * (values[type] * 100 + bonus)
    }
  }
  const piece = last.promotion || last.piece
  const cost = values[piece]
  if (cost && game.isAttacked(last.to, turn)) {
    const defended = game.isAttacked(last.to, other(turn))
    const risk = defended ? Math.max(0, cost - Math.min(...game.attackers(last.to, turn).map(s => values[game.get(s).type]))) : cost
    score += 80 * risk
  }
  return score
}

// Iterative deepening retains the last fully searched root. A deadline, node
// count and depth limit apply independently, including on slower mobile CPUs.
export function analyse(fen, level) {
  const settings = levels.find(item => item.id === level)
  const deadline = performance.now() + settings.ms
  const game = new Chess(fen)
  if (game.isGameOver()) return null
  let roots = ordered(game, true)
  let choice = roots[0]
  let depth = 0
  let nodes = 0

  function scoreMove(move, remaining, alpha, beta, ply) {
    if (nodes >= settings.nodes || performance.now() >= deadline) throw limit
    nodes++
    if (move.san.endsWith('#')) return mate - ply
    game.move(move)
    try {
      if (game.isInsufficientMaterial() || game.isThreefoldRepetition() || game.isDrawByFiftyMoves()) return 0
      if (remaining === 0) return game.isStalemate() ? 0 : -value(game, move)
      const replies = ordered(game)
      if (!replies.length) return 0
      let worst = Infinity
      for (const reply of replies) {
        worst = Math.min(worst, -scoreMove(reply, remaining - 1, -beta, -alpha, ply + 1))
        beta = Math.min(beta, worst)
        if (beta <= alpha) break
      }
      return worst
    } finally { game.undo() }
  }

  for (let d = 1; d <= settings.depth; d++) {
    let alpha = -Infinity
    const ranked = []
    try {
      for (const move of roots) {
        const score = scoreMove(move, d - 1, alpha, Infinity, 0)
        ranked.push({ move, score })
        alpha = Math.max(alpha, score)
        if (score >= mate) break
      }
    } catch (error) {
      if (error === limit) break
      throw error
    }
    ranked.sort((a, b) => b.score - a.score)
    choice = ranked[0].move
    depth = d
    if (alpha >= mate - d) break
    if (level === 'easy') {
      const near = ranked.filter(candidate => candidate.score >= alpha - 60)
      choice = near[Math.floor(Math.random() * near.length)].move
    }
    roots = ranked.map(candidate => candidate.move)
  }
  const { from, to, promotion } = choice
  return { from, to, promotion, depth, nodes }
}
