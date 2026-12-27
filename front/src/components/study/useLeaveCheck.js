import { inject, onBeforeUnmount, provide, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useConfirmation } from '@/composables/useConfirmation'
import { useLocalDraft } from '@/composables/useLocalDraft'

const workspace = Symbol('study workspace')

export function useLeaveCheck(hasChanges, description) {
  useLocalDraft(hasChanges)
  const confirm = useConfirmation()
  // A lesson can be open on top of an edited map or excerpt. Leaving the
  // route discards both, whereas returning to the source only closes one.
  const parent = inject(workspace, null)
  const checks = parent || new Map()
  checks.set(hasChanges, description)
  onBeforeUnmount(() => checks.delete(hasChanges))
  if (!parent) {
    provide(workspace, checks)
    onBeforeRouteLeave(() => {
      // A native modal is above the Vue dialog portal. Preserve its draft
      // and restore the URL on browser Back until the user applies or cancels.
      if (document.querySelector('main dialog[open]')) return false
      const warnings = [...checks].filter(([dirty]) => dirty()).map(([, text]) => text)
      return !warnings.length || confirm('离开当前页面？', warnings.join(' '), '离开', '继续使用')
    })
  }
  function beforeUnload(event) {
    event.preventDefault()
    event.returnValue = ''
  }
  watch(hasChanges, (dirty, _, cleanup) => {
    if (!dirty) return
    window.addEventListener('beforeunload', beforeUnload)
    cleanup(() => window.removeEventListener('beforeunload', beforeUnload))
  }, { immediate: true })
  function mayLeave() {
    return !hasChanges() || confirm('离开当前页面？', description, '离开', '继续使用')
  }
  return mayLeave
}
