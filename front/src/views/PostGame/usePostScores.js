import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { stationDay } from '@/utils/stationDay'
import { dailyKey, readDaily } from './daily'
import { readScores, scoreKey } from './route'

// A daily delivery is independent of the twelve postcards. Neither the
// route checkpoint nor an unfinished throw is part of the saved scores.
export function usePostScores(today) {
  const durable = ref(true)
  function read(key) {
    try { return localStorage.getItem(key) }
    catch { durable.value = false; return null }
  }
  function save(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)) }
    catch { durable.value = false }
  }

  const scores = ref(readScores(read(scoreKey)))
  const dailyScore = ref(0)
  function loadDaily(day) {
    const saved = readDaily(read(dailyKey))
    dailyScore.value = saved.day === day ? saved.score : 0
  }
  watch(today, loadDaily, { immediate: true })

  function saveDaily(day, score) {
    // A sleeping tab can finish yesterday's throw after the new day starts.
    const data = read(dailyKey)
    const saved = readDaily(data)
    if (day !== stationDay() || day < saved.day) return
    if (data === null && durable.value) dailyScore.value = 0
    const previous = saved.day === day ? saved.score : 0
    dailyScore.value = Math.max(dailyScore.value, previous, score)
    if (dailyScore.value > previous) save(dailyKey, { day, score: dailyScore.value })
  }
  function mergeScores(data) {
    const saved = readScores(data)
    scores.value = scores.value.map((score, i) => Math.max(score, saved[i]))
    if (scores.value.some((score, i) => score > saved[i])) save(scoreKey, scores.value)
  }
  function record(score, index, day) {
    if (!score) return
    if (day) return saveDaily(day, score)
    const data = read(scoreKey)
    if (data === null && durable.value) scores.value = readScores(null)
    if (score <= scores.value[index]) return
    scores.value[index] = score
    mergeScores(data)
  }
  function sync({ key, newValue, oldValue }) {
    if (key !== null && key !== scoreKey && key !== dailyKey) return
    // A clear starts a new history. Its originating tab sees only the first
    // write from a peer (oldValue === null), not its own deletion event.
    if (newValue === null || (oldValue === null && durable.value)) {
      if (key !== dailyKey) scores.value = readScores(read(scoreKey))
      if (key !== scoreKey) loadDaily(today.value)
      return
    }
    if (!newValue || newValue !== read(key)) return
    if (key === scoreKey) mergeScores(newValue)
    if (key === dailyKey) {
      const saved = readDaily(newValue)
      if (saved.day === today.value) saveDaily(saved.day, saved.score)
    }
  }
  onMounted(() => window.addEventListener('storage', sync))
  onBeforeUnmount(() => window.removeEventListener('storage', sync))
  return { scores, dailyScore, durable, record }
}
