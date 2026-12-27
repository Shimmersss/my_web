import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useWorkbench } from '@/stores/workbench'
import { stationDay } from '@/utils/stationDay'
import { dailyMail } from './daily'
import { bound, fly, tick } from './flight'
import { route } from './route'
import { usePostScores } from './usePostScores'

export function useDelivery() {
  const desk = useWorkbench()
  const today = computed(() => desk.today)
  const { scores, dailyScore, durable, record } = usePostScores(today)
  const number = ref(Math.max(0, scores.value.indexOf(0)))
  const day = ref('')
  const expired = computed(() => day.value && day.value !== today.value)
  const level = computed(() => day.value ? dailyMail(day.value).level : route[number.value])
  const aim = shallowRef(level.value.start)
  const flight = computed(() => fly(level.value, aim.value))
  const phase = ref('ready')
  const frame = ref(0)
  const attempts = ref(0)
  const assist = ref(false)
  const active = computed(() => phase.value === 'flying' || phase.value === 'paused')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  let request, checkpoint

  function stop() {
    cancelAnimationFrame(request)
    frame.value = 0
    phase.value = 'ready'
  }
  function reset() {
    stop()
    attempts.value = 0
    aim.value = level.value.start
  }
  function choose(index) {
    day.value = ''
    checkpoint = null
    number.value = index
    reset()
  }
  function switchMail() {
    // Pin the day at entry. Midnight must never move an in-flight target.
    pause()
    if (!day.value) {
      checkpoint = { aim: aim.value, phase: phase.value, frame: frame.value, attempts: attempts.value, assist: assist.value }
      day.value = stationDay()
      reset()
      return
    }
    day.value = ''
    aim.value = checkpoint.aim
    phase.value = checkpoint.phase
    frame.value = checkpoint.frame
    attempts.value = checkpoint.attempts
    assist.value = checkpoint.assist
    checkpoint = null
  }
  function adjust(next) {
    if (active.value) return
    const angle = bound('angle', next.angle ?? aim.value.angle)
    const power = bound('power', next.power ?? aim.value.power)
    if (angle === aim.value.angle && power === aim.value.power) return
    stop()
    aim.value = { angle, power }
  }
  function finish() {
    frame.value = flight.value.frames.length - 1
    const score = flight.value.score
    phase.value = score ? 'sent' : 'missed'
    record(score, number.value, day.value)
  }
  function play() {
    if (phase.value === 'flying') return
    if (phase.value !== 'paused') {
      attempts.value++
      frame.value = 0
    }
    phase.value = 'flying'
    const start = performance.now() - frame.value * tick
    function show(now) {
      const at = Math.max(0, Math.floor((now - start) / tick))
      if (still.matches || at >= flight.value.frames.length - 1) return finish()
      frame.value = at
      request = requestAnimationFrame(show)
    }
    show(performance.now())
  }
  function pause() {
    if (phase.value !== 'flying') return
    cancelAnimationFrame(request)
    phase.value = 'paused'
  }
  function hidden() {
    if (document.hidden) pause()
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', pause)
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(request)
    document.removeEventListener('visibilitychange', hidden)
    window.removeEventListener('pagehide', pause)
  })
  return {
    scores, durable, day, expired, dailyScore, number, level, aim, flight, phase, frame, attempts, active, assist,
    play, pause, stop, choose, adjust, switchMail
  }
}
