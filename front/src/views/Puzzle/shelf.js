import { ref } from 'vue'
import { levels, readGame } from './puzzle.js'

const prefix = 'shimmer.puzzle.v1.'

// Only fixed station IDs get persistent storage. Private photos never get
// serialized, including their dimensions, names, URLs, progress or selection.
export function createShelf(sceneIds) {
  const available = ref(true)
  const memory = new Map()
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
    set(id + '.' + count, JSON.stringify(game), sceneIds.includes(id))
  }
  return { available, latest, remember, read, save }
}
