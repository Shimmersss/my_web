import { cardForResult } from '../../data/moonlitDeck.js'

const validKey = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const storageKey = owner => 'shimmer.moon.receipt.' + owner + (globalThis.document?.documentElement?.dataset?.shimmerInstance || '')

// Store only enough information to query the authenticated server for this tab's unfinished batch.
// Neither card identities nor an account credential are a part of this checkpoint.
export function readConfirmation(owner) {
  if (!owner) return null
  try {
    const item = JSON.parse(sessionStorage.getItem(storageKey(owner)))
    if (item?.owner === owner && [1, 5, 10].includes(item.count) &&
      Number.isSafeInteger(item.price) && item.price > 0 && validKey.test(item.requestId)) {
      return { owner, count: item.count, price: item.price, requestId: item.requestId }
    }
  } catch { /* blocked storage */ }
  return null
}
export function rememberConfirmation(item) {
  try { sessionStorage.setItem(storageKey(item.owner), JSON.stringify(item)) } catch { /* recover via history */ }
}
export function forgetConfirmation(item) {
  if (item && readConfirmation(item.owner)?.requestId === item.requestId) {
    try { sessionStorage.removeItem(storageKey(item.owner)) } catch { /* unavailable */ }
  }
}
export function unpackDraw(data, count) {
  const rows = Array.isArray(data?.results) ? data.results : [data]
  if (rows.length !== count || !Number.isSafeInteger(data?.credits) ||
      rows.some(row => !row?.drawId || !cardForResult(row) || !Number.isSafeInteger(row.count) || row.count < 1) ||
      new Set(rows.map(row => row.drawId)).size !== count) return null
  return rows.map(row => ({ ...row, card: cardForResult(row) }))
}
