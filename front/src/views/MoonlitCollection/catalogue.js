import { moonlitCards, moonlitCardGroups, shortTitle } from '../../data/moonlitDeck.js'
import { scores } from '../../components/moon/effects/scores.js'

const keywords = new Map(moonlitCards.map(c => [
  c.id, [moonlitCardGroups[c.sourceId].name, c.name, shortTitle(c), c.themeName, ...c.keywordsZh, c.meaning, scores.get(c.id)?.label, c.number].join(' ').toLowerCase()
]))

export function matchingGroups({ counts, saved, filter, term, history }) {
  const search = term.trim().toLowerCase().split(/\s+/)
  const result = []
  const recent = new Map()
  if (filter === 'recent') {
    history.forEach(({ card }, rank) => {
      if (!recent.has(card.id)) recent.set(card.id, rank)
    })
  }
  for (const group of moonlitCardGroups) {
    let matches = group.themes.filter(c => search.every(text => keywords.get(c.id).includes(text)))
    if (filter === 'saved') matches = matches.filter(c => saved.includes(c.id))
    if (filter === 'owned') matches = matches.filter(c => counts[c.id])
    if (filter === 'missing') matches = matches.filter(c => !counts[c.id])
    if (filter === 'recent') matches = matches.filter(c => recent.has(c.id)).sort((a, b) => recent.get(a.id) - recent.get(b.id))
    if (!matches.length) continue
    const cover = filter === 'all' && !term ? matches.find(c => counts[c.id]) || matches[0] : matches[0]
    result.push({ group, cover, matches, marked: matches.some(c => saved.includes(c.id)) })
  }
  if (filter === 'recent') result.sort((a, b) => recent.get(a.cover.id) - recent.get(b.cover.id))
  return result
}
