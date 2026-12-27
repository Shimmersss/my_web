import catalogue from './moonlitVariants.json' with { type: 'json' }

// Immutable catalogue metadata is shared. User counts, read positions and receipts are not.
export const moonlitCards = catalogue.cards.map(card => ({
  ...card, id: card.variantId, number: String(card.sourceId).padStart(2, '0') + ' · ' + card.themeId.slice(-2),
  meaning: card.meaningZh
}))
const index = new Map(moonlitCards.map(card => [card.id, card]))

export function coverCandidates(card) {
  const thumb = '/tarot/cinema/thumbs/' + card.id
  return thumb + '-208.webp 208w, ' + thumb + '-352.webp 352w, ' + card.image + ' 440w'
}

export { plateUrl } from './moonlitPrint.js'

export const moonlitCardGroups = [...new Set(moonlitCards.map(card => card.cardId))].map(id => {
  const themes = moonlitCards.filter(card => card.cardId === id)
  return { id, name: themes[0].name, number: String(themes[0].sourceId).padStart(2, '0'), themes }
})
export function cardForResult(result) {
  // Old daily snapshots and draw history may carry a base ID in either field.
  // Resolve its original artwork for display only, without granting a new acquisition.
  return cardFromQuery(result?.variantId || result?.cardId)
}
export function collectionCounts(rows = []) {
  const counts = {}
  for (const { variantId, count } of rows) {
    if (index.has(variantId) && Number.isSafeInteger(count) && count > 0) counts[variantId] = count
  }
  return counts
}
export function cardFromQuery(id) {
  if (typeof id !== 'string') return null
  return index.get(id) || index.get(id + '-theme-01') || null
}
export function neighbors(card, delta) {
  const position = moonlitCards.findIndex(item => item.id === card.id)
  const length = moonlitCards.length
  return moonlitCards[((position + delta) % length + length) % length]
}
// The legacy display name for the second Moon is generic. Its printed title is in the original guidance.
export function shortTitle(card) {
  return card.id === 'major-18-theme-02' ? '深海幻月' : card.themeName
}
