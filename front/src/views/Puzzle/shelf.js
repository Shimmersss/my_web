import { reactive, ref } from 'vue'
import { levels, prefix, readGame } from './progress.js'

// Only fixed station IDs get persistent storage. Private photos never get
// serialized, including their dimensions, names, URLs, progress or selection.
export function createShelf(sceneIds) {
  const available = ref(true)
  const memory = new Map()
  // A photo can have several unfinished difficulties. Keep the guard active
  // when its board is unmounted to show a different cut or a built-in scene.
  const unfinished = reactive(new Set())
  function get(key, persist) {
    if (persist && available.value) {
      try {
        const value = localStorage.getItem(prefix + key)
        memory.set(key, value)
        return value
      } catch { available.value = false }
    }
    return memory.get(key)
  }

  function set(key, value, persist) {
    memory.set(key, value)
    if (persist && available.value) {
      try { localStorage.setItem(prefix + key, value) }
      catch { available.value = false }
    }
  }

  function latest() {
    const [id, size] = (get('last', true) || '').split('.')
    const count = Number(size)
    if (sceneIds.includes(id) && levels.some(level => level.count === count)) return { id, count }
  }
  function remember(id, count) {
    if (sceneIds.includes(id)) set('last', id + '.' + count, true)
  }
  function read(id, count) {
    return readGame(get(id + '.' + count, sceneIds.includes(id)), count)
  }
  function save(id, count, game) {
    const key = id + '.' + count
    const persist = sceneIds.includes(id)
    const previous = memory.get(key)
    set(key, JSON.stringify(game), persist)
    const placed = game.placed.length
    if ((persist && available.value) || !placed || placed === count) unfinished.delete(key)
    // A failed timer-only write on an already saved board loses no pieces.
    else if (!persist || readGame(previous, count)?.placed.length !== placed) unfinished.add(key)
  }
  return { available, latest, remember, read, save, get unsaved() { return unfinished.size > 0 } }
}
