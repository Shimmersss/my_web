import { defineStore } from 'pinia'
import { nextTick, onScopeDispose, ref, watch } from 'vue'

export const useThemeStore = defineStore('theme', () => {
  let saved = null
  try { saved = localStorage.getItem('theme') } catch { /* Private mode. */ }
  const scheme = window.matchMedia('(prefers-color-scheme: dark)')
  const isDark = ref(saved ? saved === 'dark' : scheme.matches)
  function syncPreference(event) {
    if (event.type === 'storage') {
      if (event.key !== null && event.key !== 'theme') return
      saved = event.newValue
    }
    isDark.value = saved ? saved === 'dark' : scheme.matches
  }
  scheme.addEventListener('change', syncPreference)
  window.addEventListener('storage', syncPreference)
  onScopeDispose(() => {
    scheme.removeEventListener('change', syncPreference)
    window.removeEventListener('storage', syncPreference)
  })

  watch(isDark, value => {
    document.documentElement.classList.toggle('dark', value)
  }, { immediate: true, flush: 'sync' })

  function setTheme(dark) {
    isDark.value = dark
    saved = dark ? 'dark' : 'light'
    try { localStorage.setItem('theme', saved) } catch { /* Keep the in-memory preference. */ }
  }

  let switching = false
  async function toggleTheme(event) {
    if (switching) return
    const dark = !isDark.value
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTheme(dark)
      return
    }
    switching = true
    const box = event?.currentTarget?.getBoundingClientRect()
    const x = box ? box.left + box.width / 2 : window.innerWidth / 2
    const y = box ? box.top + box.height / 2 : 0
    const root = document.documentElement
    root.style.setProperty('--switch-x', x + 'px')
    root.style.setProperty('--switch-y', y + 'px')
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    root.style.setProperty('--switch-radius', Math.ceil(radius) + 'px')
    root.classList.add('theme-wipe')
    try {
      const change = document.startViewTransition(async () => {
        setTheme(dark)
        await nextTick()
        const scene = document.querySelector('.station-landscape img')
        if (scene) await Promise.race([scene.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 180))])
      })
      await change.finished
    } catch {
      setTheme(dark)
    } finally {
      switching = false
      root.classList.remove('theme-wipe')
      root.style.removeProperty('--switch-x')
      root.style.removeProperty('--switch-y')
      root.style.removeProperty('--switch-radius')
    }
  }

  return { isDark, setTheme, toggleTheme }
})
