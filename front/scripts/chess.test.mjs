import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION, validateFen } from 'chess.js'
import { studies, levels, counterplay, describe, other, outcome, recordRows, undoLength } from '../src/views/Chess/chess.js'
import { analyse } from '../src/views/Chess/search.js'

const play = (...moves) => {
  const game = new Chess()
  for (const san of moves) game.move(san)
  return game
}

test('all original diagrams have exactly one legal mate, including castling, en passant and knight promotion', () => {
  const solutions = ['Rc8#', 'Qg1#', 'Nf7#', 'Bc2#', 'Bf2#', 'O-O#', 'exd6#', 'e8=N#']
  assert.equal(new Set(studies.map(s => s.id)).size, solutions.length)
  studies.forEach(({ fen }, i) => {
    assert.equal(validateFen(fen).ok, true)
    const game = new Chess(fen)
    const enemyKing = game.findPiece({ type: 'k', color: other(game.turn()) })[0]
    assert.equal(game.isAttacked(enemyKing, game.turn()), false)
    assert.equal(outcome(game), null)
    const moves = game.moves({ verbose: true })
    assert.deepEqual(moves.filter(m => m.san.endsWith('#')).map(m => m.san), [solutions[i]])
    for (const alternative of moves.filter(m => !m.san.endsWith('#'))) {
      assert.match(counterplay(alternative), /还能走|对方能走|和棋/)
    }
    const answer = game.move(analyse(fen, 'easy'))
    assert.equal(answer.san, solutions[i])
    assert.equal(outcome(game).kind, 'mate')
    assert.equal(game.undo().san, solutions[i])
    assert.equal(game.fen(), fen)
  })
})

test('castling transfers the rook, restores rights on undo, and may not cross check', () => {
  const game = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
  assert.equal(describe(game.move('O-O')), '白方短易位')
  assert.equal(game.get('f1').type, 'r')
  assert.equal(describe(game.move('O-O-O')), '黑方长易位')
  assert.equal(game.get('d8').type, 'r')
  game.undo()
  game.undo()
  assert.equal(game.getCastlingRights('w').k, true)
  game.put({ color: 'b', type: 'r' }, 'f6')
  assert.equal(game.moves().includes('O-O'), false)
  assert.equal(game.moves().includes('O-O-O'), true)
})

test('en passant lasts one reply, and all four promotions have distinct effects', () => {
  const game = play('e4', 'a6', 'e5', 'd5')
  const ep = game.move('exd6')
  assert.equal(ep.isEnPassant(), true)
  assert.match(describe(ep), /吃过路兵/)
  assert.equal(game.get('d5'), undefined)
  game.undo()
  game.move('Nf3')
  game.move('Nf6')
  assert.ok(!game.moves().includes('exd6'))
  const end = new Chess(studies.at(-1).fen)
  for (const promotion of ['q','r','b','n']) {
    const move = end.move({ from: 'e7', to: 'e8', promotion })
    assert.equal(end.get('e8').type, promotion)
    assert.equal(end.isCheckmate(), promotion === 'n')
    assert.match(describe(move), /升为/)
    end.undo()
  }
})

test('checkmate, stalemate, insufficient material and fifty-move draws are distinct', () => {
  const mate = play('f3', 'e5', 'g4', 'Qh4#')
  assert.deepEqual(outcome(mate), { kind: 'mate', text: '黑方将死对手' })
  assert.equal(analyse(mate.fen(), 'steady'), null)
  assert.equal(outcome(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).kind, 'stalemate')
  assert.equal(outcome(new Chess('7k/8/6K1/8/8/8/4B3/8 w - - 0 1')).kind, 'material')
  assert.equal(outcome(new Chess('7k/8/6K1/8/8/8/4R3/8 w - - 100 61')).kind, 'fifty')
})

test('threefold repetition requires the live history, and undo reopens play', () => {
  const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
  const game = play(...cycle, ...cycle)
  assert.equal(outcome(game).kind, 'repeat')
  assert.equal(outcome(new Chess(game.fen())), null)
  game.undo()
  assert.equal(outcome(game), null)
})

test('history rows and undo respect color, unanswered moves and games starting with black', () => {
  const game = new Chess()
  const line = []
  assert.equal(undoLength(line, 'coach', 'w'), 0)
  line.push(game.move('d4'))
  assert.equal(undoLength(line, 'coach', 'b'), 0)
  assert.equal(undoLength(line, 'coach', 'w'), 1)
  line.push(game.move('d5'))
  assert.equal(undoLength(line, 'local', 'w'), 1)
  assert.equal(undoLength(line, 'coach', 'w'), 2)
  line.push(game.move('c4'))
  assert.equal(undoLength(line, 'coach', 'b'), 2)
  assert.equal(recordRows(line)[1].w.index, 3)
  const black = new Chess(studies[1].fen)
  const [row] = recordRows([black.move('Qg1#')])
  assert.equal(row.n, 31)
  assert.equal(row.w, undefined)
  assert.equal(row.b.move.san, 'Qg1#')
})

test('every coaching level respects the node and depth budgets and chooses legal moves', () => {
  for (const level of levels) {
    const analysis = analyse(DEFAULT_POSITION, level.id)
    assert.ok(analysis.depth <= level.depth)
    assert.ok(analysis.nodes <= level.nodes)
    const game = new Chess()
    assert.ok(game.move(analysis))
    const attack = play('e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6')
    assert.equal(attack.move(analyse(attack.fen(), level.id)).san, 'Qxf7#')
  }
  const hanging = new Chess('4k3/8/8/3q4/4P3/8/8/6K1 w - - 0 20')
  assert.equal(hanging.move(analyse(hanging.fen(), 'steady')).san, 'exd5')
})
