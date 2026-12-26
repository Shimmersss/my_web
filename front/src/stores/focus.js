import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { clockLabel, createClock, dayKey, readClock, remainingMs, settle, toggleClock } from '@/utils/focusClock'

const key = 'shimmer.focus.v1'

export const useFocus = defineStore('focus', () => {
  const now = ref(Date.now())
  const persistent = ref(true)
  const clock = shallowRef(load())
  const active = computed(() => ['running', 'paused'].includes(clock.value.phase))
  const remaining = computed(() => remainingMs(clock.value, now.value))
  const label = computed(() => clockLabel(remaining.value))
  const today = computed(() => clock.value.tally.day === dayKey(now.value) ? clock.value.tally : { count: 0, minutes: 0 })

  function load() {
    try { return readClock(JSON.parse(localStorage.getItem(key))) }
    catch (error) {
      if (!(error instanceof SyntaxError)) persistent.value = false
      return createClock()
    }
  }

  function save(next) {
    clock.value = next
    try {
      localStorage.setItem(key, JSON.stringify(next))
      persistent.value = true
    } catch { persistent.value = false }
  }

  function tick() {
    now.value = Date.now()
    const next = settle(clock.value, now.value)
    if (next !== clock.value) save(next)
  }

  function select(minutes, mode) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return
    tick()
    save(createClock(minutes, mode, clock.value.tally))
  }

  function toggle() {
    now.value = Date.now()
    save(toggleClock(clock.value, now.value))
  }

  function sync(event) {
    if (event.key === key || event.key === null) { clock.value = load(); tick() }
  }

  watch(() => clock.value.phase, (phase, _, cleanup) => {
    if (phase !== 'running') return
    const timer = window.setInterval(tick, 1000)
    cleanup(() => window.clearInterval(timer))
  }, { immediate: true })
  window.addEventListener('storage', sync)
  document.addEventListener('visibilitychange', tick)
  onScopeDispose(() => {
    window.removeEventListener('storage', sync)
    document.removeEventListener('visibilitychange', tick)
  })
  tick()
  return { clock, active, persistent, today, remaining, label, toggle, select, tick }
})
