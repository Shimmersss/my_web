import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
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

  return { searchOpen, pins, entries, byKey, sorted, togglePin }
})
