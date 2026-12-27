import { progressKey, readStudies } from '../Chess/studies.js'
import { albumKey, restore } from '../Island/album.js'
import { patterns, stampKey } from '../Observatory/patterns.js'
import { readScores, scoreKey } from '../PostGame/route.js'
import { levels, prefix, readGame, sceneList } from '../Puzzle/progress.js'

// Only the six built-in scenes have durable saves. Never enumerate storage
// or follow the last-played pointer to discover pictures.
const puzzles = sceneList.map(({ id }) => levels.map(({ count }) => ({
  key: prefix + id + '.' + count, count
})))
const stars = patterns.map(({ key }) => stampKey(key))
const keys = new Set([scoreKey, progressKey, albumKey, ...stars, ...puzzles.flat().map(game => game.key)])

export const isProgressKey = key => key === null || keys.has(key)

export function readProgress(getItem = key => localStorage.getItem(key)) {
  try {
    const post = getItem(scoreKey)
    const counts = {
      post: typeof post === 'string' && post.length <= 256 ? readScores(post).filter(Boolean).length : 0,
      puzzle: puzzles.filter(games => games.some(({ key, count }) => readGame(getItem(key), count)?.best)).length,
      sky: stars.filter(key => getItem(key) === '1').length,
      chess: readStudies(getItem(progressKey)).length,
      island: restore(getItem(albumKey)) ? 1 : 0
    }
    return { available: true, counts }
  } catch {
    return { available: false, counts: { post: 0, puzzle: 0, sky: 0, chess: 0, island: 0 } }
  }
}
