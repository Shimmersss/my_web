import { defineStore } from 'pinia'
import { computed, ref, onScopeDispose } from 'vue'
import { nextStationDay, stationDay } from '@/utils/stationDay'
import { visibleTools, tools } from '@/utils/navigation'
import { isAndroidMobileWeb } from '@/utils/androidBridge'
import { useAuthStore } from './auth'

const pinKey = 'shimmer.pins.v1'

function readPins() {
  try {
    const list = JSON.parse(localStorage.getItem(pinKey))
    return Array.isArray(list) ? [...new Set(list.filter(key => tools.some(tool => tool.key === key)))] : []
  } catch { return [] }
}

export const useWorkbench = defineStore('workbench', () => {
  const auth = useAuthStore()
  const today = ref(stationDay())
  let midnight
  function syncDay() {
    clearTimeout(midnight)
    const current = stationDay()
    if (today.value !== current) {
      today.value = current
      // Waking from sleep can skip more than one midnight. Read once, never claim.
      if (auth.isLoggedIn) auth.refresh({ force: true }).catch(() => {})
    }
    midnight = window.setTimeout(syncDay, Math.max(1000, nextStationDay() - Date.now() + 300))
  }
  function onVisible() {
    if (!document.hidden) syncDay()
  }
  syncDay()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pageshow', syncDay)
  onScopeDispose(() => {
    clearTimeout(midnight)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pageshow', syncDay)
  })

  const searchOpen = ref(false)
  const pins = ref(readPins())
  const entries = computed(() => visibleTools(auth, isAndroidMobileWeb()))
  const byKey = computed(() => new Map(entries.value.map(tool => [tool.key, tool])))
  const sorted = computed(() => [
    ...pins.value.map(key => byKey.value.get(key)).filter(Boolean),
    ...entries.value.filter(tool => !pins.value.includes(tool.key))
  ])

  function togglePin(key) {
    pins.value = pins.value.includes(key) ? pins.value.filter(item => item !== key) : [key, ...pins.value]
    try { localStorage.setItem(pinKey, JSON.stringify(pins.value)) } catch { return false }
    return true
  }

  return { today, searchOpen, pins, entries, byKey, sorted, togglePin }
})
