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
  watch(today, day => {
    const saved = readDaily(read(dailyKey))
    dailyScore.value = saved.day === day ? saved.score : 0
  }, { immediate: true })

  function saveDaily(day, score) {
    // A sleeping tab can finish yesterday's throw after the new day starts.
    const saved = readDaily(read(dailyKey))
    if (day !== stationDay() || day < saved.day) return
    const previous = saved.day === day ? saved.score : 0
    dailyScore.value = Math.max(dailyScore.value, previous, score)
    if (dailyScore.value > previous) save(dailyKey, { day, score: dailyScore.value })
  }
  function mergeScores() {
    const data = read(scoreKey)
    const saved = readScores(data)
    scores.value = scores.value.map((score, i) => Math.max(score, saved[i]))
    if (scores.value.some((score, i) => score > saved[i])) save(scoreKey, scores.value)
  }
  function record(score, index, day) {
    if (!score) return
    if (day) return saveDaily(day, score)
    if (score <= scores.value[index]) return
    scores.value[index] = score
    mergeScores()
  }
  function sync(event) {
    if (event.key !== scoreKey && event.key !== dailyKey) return
    if (!event.newValue || event.newValue !== read(event.key)) return
    if (event.key === scoreKey) mergeScores()
    if (event.key === dailyKey) {
      const saved = readDaily(event.newValue)
      if (saved.day === today.value) saveDaily(saved.day, saved.score)
    }
  }
  onMounted(() => window.addEventListener('storage', sync))
  onBeforeUnmount(() => window.removeEventListener('storage', sync))
  return { scores, dailyScore, durable, record }
}
