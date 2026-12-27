import { cardFromQuery } from '../../data/moonlitDeck.js'

// Some browsers allow reads but refuse writes (quota, permission changes).
// After a failed write the last disk snapshot cannot be used as the base for
// another edit. Keep this page's list until the owning view is unmounted.
export function localSelection(key, storage = () => globalThis.localStorage) {
  let ids = []
  let temporary = false
  function read() {
    if (temporary) return ids
    try {
      const list = JSON.parse(storage().getItem(key))
      ids = Array.isArray(list) ? [...new Set(list.filter(id => cardFromQuery(id)?.id === id))] : []
    } catch { /* Retain the last readable list. */ }
    return ids
  }
  function toggle(id) {
    const current = read()
    if (!id || cardFromQuery(id)?.id !== id) return current
    ids = current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    if (!temporary) {
      try { storage().setItem(key, JSON.stringify(ids)) }
      catch { temporary = true }
    }
    return ids
  }
  return { read, toggle, get temporary() { return temporary } }
}
