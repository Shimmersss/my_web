import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { album, albumKey, restore, serialize } from './album'
import { createIsland } from './world'
import { useLeaveCheck } from '@/components/study/useLeaveCheck'

export function useAlbum() {
  const durable = ref(true)
  const conflict = ref(false)
  const unsaved = ref(false)
  useLeaveCheck(() => unsaved.value, '本页海岛尚未自动保存。离开前，请确认已导出想保留的作品。')
  let known = null
  try { known = localStorage.getItem(albumKey) }
  catch { durable.value = false }
  const initial = restore(known)
  const damaged = ref(Boolean(known && !initial))
  const history = album(initial || createIsland())
  const current = shallowRef(history.world)
  const undoable = ref(false)
  const redoable = ref(false)
  function sync() {
    current.value = history.world
    undoable.value = history.undoable
    redoable.value = history.redoable
  }

  // Keep edits in memory until the user chooses which copy to retain.
  function save(force = false) {
    unsaved.value = true
    try {
      const data = serialize(history.world)
      const latest = localStorage.getItem(albumKey)
      if (!force && latest !== known && latest !== data) {
        conflict.value = true
        return
      }
      localStorage.setItem(albumKey, data)
      known = data
      durable.value = true
      unsaved.value = false
      damaged.value = false
      conflict.value = false
    } catch { durable.value = false }
  }
  function change(action, next) {
    history[action](next)
    sync()
    save()
  }
  function loadOther() {
    try {
      const latest = localStorage.getItem(albumKey)
      const other = restore(latest)
      if (!other) return false
      history.commit(other)
      sync()
      known = latest
      conflict.value = false
      durable.value = true
      unsaved.value = false
      damaged.value = false
      return true
    } catch { durable.value = false; return false }
  }
  function check(event) {
    if (event.key === albumKey || event.key === null) conflict.value = event.newValue !== known
  }
  onMounted(() => window.addEventListener('storage', check))
  onBeforeUnmount(() => window.removeEventListener('storage', check))
  return { current, undoable, redoable, change, durable, conflict, damaged, loadOther, save }
}
