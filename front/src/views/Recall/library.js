import { readDeck } from './cards.js'

// Two preview libraries can assign the same numeric ID on the same port.
// Keep the existing website keys and the shared visitor shelf unchanged.
export function deckOwner(userId, instance) {
  if (!userId) return 'visitor'
  return 'account:' + userId + (instance ? ':preview:' + instance : '')
}

export class LibraryConflict extends Error {
  constructor() { super('这份卡组在其他页面被更新或移除。可以另存一份，保留当前进度。') }
}

function openLibrary() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('shimmer-recall', 1)
    open.onupgradeneeded = () => {
      const decks = open.result.createObjectStore('decks', { keyPath: 'id', autoIncrement: true })
      decks.createIndex('owner', 'owner')
    }
    let blocked = false
    open.onsuccess = () => blocked ? open.result.close() : resolve(open.result)
    open.onerror = () => reject(open.error)
    open.onblocked = () => { blocked = true; reject(new Error('请关掉旧版复习页面后重试。')) }
  })
}

async function transaction(mode, act) {
  const db = await openLibrary()
  try {
    return await new Promise((resolve, reject) => {
      let result
      const tx = db.transaction('decks', mode)
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error || new Error('写入已取消。'))
      const stop = error => { reject(error); tx.abort() }
      act(tx.objectStore('decks'), value => { result = value }, stop)
    })
  } finally { db.close() }
}

// Check each record before the shelf renders counts or computes due dates.
// An unreadable deck stays untouched in the store, including its revision.
export function readLibrary(owner, rows) {
  const decks = []
  let skipped = 0
  for (const row of rows) {
    if (row?.owner !== owner) continue
    const { id, revision, updated } = row
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(revision) || revision < 1 || revision >= Number.MAX_SAFE_INTEGER) {
      skipped++
      continue
    }
    try {
      decks.push({ id, revision, updated: Number.isSafeInteger(updated) ? updated : 0, ...readDeck(row) })
    } catch {
      skipped++
    }
  }
  return { decks: decks.sort((a, b) => b.updated - a.updated), skipped }
}

export async function listDecks(owner) {
  const rows = await transaction('readonly', (store, done) => {
    const request = store.index('owner').getAll(owner)
    request.onsuccess = () => done(request.result)
  })
  return readLibrary(owner, rows)
}

// Check and write inside one IndexedDB transaction. A stale tab may save a new
// copy, but it never overwrites another tab's reviews or recreates a deletion.
function change(owner, existing, deck) {
  return transaction('readwrite', (store, done, stop) => {
    const current = existing ? store.get(existing.id) : store.index('owner').count(owner)
    current.onsuccess = () => {
      if (existing) {
        if (current.result?.owner !== owner || current.result.revision !== existing.revision) {
          stop(new LibraryConflict())
          return
        }
      } else if (current.result >= 40) {
        stop(new RangeError('当前浏览器已有 40 组卡，请先备份并移除不再使用的卡组。'))
        return
      }
      if (!deck) {
        store.delete(existing.id)
        return
      }
      const row = { owner, revision: (existing?.revision || 0) + 1, updated: Date.now(), ...deck }
      if (existing) row.id = existing.id
      const request = existing ? store.put(row) : store.add(row)
      request.onsuccess = () => done({ ...row, id: request.result })
    }
  })
}

export function saveDeck(owner, existing, deck) {
  return change(owner, existing, readDeck(deck))
}

export function deleteDeck(owner, existing) {
  return change(owner, existing, null)
}
