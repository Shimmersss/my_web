import { computed, shallowReactive, watch } from 'vue'

// Keep only the fact that a workspace has temporary material. A detached
// editor, its data and its component instance must never reach the header.
const owners = shallowReactive(new Set())
export const hasLocalDraft = computed(() => owners.size > 0)

export function useLocalDraft(hasChanges) {
  const key = Symbol()
  watch(hasChanges, (changed, _, cleanup) => {
    if (!changed) return
    owners.add(key)
    cleanup(() => owners.delete(key))
  }, { immediate: true })
}
