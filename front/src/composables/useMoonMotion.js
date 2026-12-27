import { computed, onScopeDispose, ref } from 'vue'

const KEY = 'shimmer.moon.still'
const media = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')
const prefersStill = ref(Boolean(media?.matches))
const still = ref(false)
const reducedMotion = computed(() => prefersStill.value || still.value)
let listeners = 0

function readPreference() {
  try { still.value = localStorage.getItem(KEY) === '1' } catch { /* private browsing */ }
  syncMotion()
}

function syncMotion() {
  prefersStill.value = Boolean(media?.matches)
  document.documentElement.classList.toggle('moon-still', reducedMotion.value)
}

function toggleMotion() {
  if (prefersStill.value) return
  still.value = !still.value
  try { localStorage.setItem(KEY, still.value ? '1' : '0') } catch { /* session only */ }
  syncMotion()
}

export function useMoonMotion() {
  if (typeof window !== 'undefined') {
    if (!listeners++) {
      readPreference()
      media?.addEventListener?.('change', syncMotion)
      window.addEventListener('storage', readPreference)
    }
    onScopeDispose(() => {
      if (--listeners === 0) {
        media?.removeEventListener?.('change', syncMotion)
        window.removeEventListener('storage', readPreference)
        document.documentElement.classList.remove('moon-still')
      }
    })
  }
  return { reducedMotion, followsSystem: computed(() => prefersStill.value), toggleMotion }
}
