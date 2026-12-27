import { cleanTitle, filterEpisodes, pad, sortFiles } from './catalogue.js'

// An explicit season/episode token is required. Plain numbers, dates,
// resolutions and multi-episode releases are not reliable file identifiers.
const markers = /(?:^|[^a-z0-9])(?:s(\d{1,2})[ ._-]*e(?:p)?[ ._]*(\d{1,5})|ep[ ._]*(\d{1,5}))(?![a-z0-9])|(?:第\s*([零〇一二两三四五六七八九十百\d]{1,5})\s*季[ ._-]*)?第\s*([零〇一二两三四五六七八九十百\d]{1,5})\s*[集话話]/gi
const digits = '零一二三四五六七八九'

function ordinal(raw) {
  if (/^\d+$/.test(raw)) return Number(raw)
  const text = raw.replaceAll('〇', '零').replaceAll('两', '二')
  const digit = char => char ? digits.indexOf(char) : 0
  if (/^[零一二三四五六七八九]{1,3}$/.test(text)) return [...text].reduce((n, d) => n * 10 + digit(d), 0)
  const tens = /^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(text)
  if (tens) return (digit(tens[1]) || 1) * 10 + digit(tens[2])
  const hundreds = /^([一二三四五六七八九])百(?:零([一二三四五六七八九])|([一二三四五六七八九])十([一二三四五六七八九]?))?$/.exec(text)
  return hundreds ? 100 * digit(hundreds[1]) + digit(hundreds[2]) + 10 * digit(hundreds[3]) + digit(hundreds[4]) : 0
}

export function episodeCode(season, number) {
  return 'S' + pad(season) + 'E' + pad(number)
}

export function episodeNumber(title, exact = false) {
  const text = String(title || '').normalize('NFKC').trim()
  const matches = [...text.matchAll(markers)]
  if (matches.length !== 1) return null
  const [token, s, e, ep, cnSeason, cnNumber] = matches[0]
  if (exact && token !== text) return null
  const before = text.slice(0, matches[0].index + (ep && !/^ep/i.test(token) ? 1 : 0))
  const after = text.slice(matches[0].index + token.length)
  const implicit = !(s || cnSeason)
  // Avoid turning a partially recognised season, range, decimal or
  // multi-episode label into a confident one-to-one match.
  if (implicit && /(?:^|[^a-z])s\d|第.{1,6}季|season[ ._-]*\d/i.test(before)) return null
  if (/^(?:\.\d|[ ._]*e(?:p)?\d|[ ._]*[-–—~至+、&][ ._]*(?:第|ep?)?\d{1,5}(?![a-z0-9]))/i.test(after)
      && !/^\.\d{3,4}[pi](?![a-z0-9])/i.test(after)) return null
  const season = implicit ? 1 : ordinal(s || cnSeason)
  const number = ordinal(e || ep || cnNumber)
  if (season < 1 || season > 99 || number < 1 || number > 99999 || (number >= 1900 && number <= 2099)) return null
  return { season, number, implicit }
}

const readItem = item => episodeNumber(item.title ?? cleanTitle(item.name))

export function sortSeasonFiles(files) {
  // Start with the existing natural filename order so equal numbers and
  // unrecognised names remain deterministic. Never edit the Files themselves.
  return sortFiles(files).map(file => ({ file, mark: readItem(file) }))
    .sort((a, b) => !a.mark || !b.mark ? Number(!a.mark) - Number(!b.mark)
      : a.mark.season - b.mark.season || a.mark.number - b.mark.number)
    .map(entry => entry.file)
}

export function seasonIndex(items) {
  const marks = new Map()
  const matches = new Map()
  const grouped = new Map()
  const unknown = []
  let implicit = 0
  for (const item of items) {
    const mark = readItem(item)
    if (!mark) { unknown.push(item); continue }
    const { season, number } = mark
    if (mark.implicit) implicit++
    const code = episodeCode(season, number)
    if (!matches.has(code)) matches.set(code, [])
    matches.get(code).push(item)
    marks.set(item, { ...mark, code })
    if (!grouped.has(season)) grouped.set(season, { season, items: [], numbers: new Set() })
    const group = grouped.get(season)
    group.items.push(item)
    group.numbers.add(number)
  }
  let missing = 0
  let repeated = 0
  const groups = [...grouped.values()].sort((a, b) => a.season - b.season).map(group => {
    const gaps = []
    const duplicates = []
    let next = 1
    for (const n of [...group.numbers].sort((a, b) => a - b)) {
      // Store intervals, never allocate all the episodes up to a large index.
      if (n > next) {
        gaps.push(next === n - 1 ? String(next) : next + '–' + (n - 1))
        missing += n - next
      }
      const versions = matches.get(episodeCode(group.season, n))
      if (versions.length > 1) {
        duplicates.push(n + '（' + versions.length + ' 份）')
        repeated++
        for (const item of versions) marks.get(item).duplicate = true
      }
      next = n + 1
    }
    return { value: String(group.season), label: '第 ' + group.season + ' 季', items: group.items, gaps, duplicates }
  })
  const choices = unknown.length ? [...groups, { value: 'unknown', label: '未识别', items: unknown }] : groups
  return { items, marks, matches, groups, choices, unknown, implicit, missing, repeated }
}

export function seasonEpisodes(index, selected, query = '') {
  const group = index.choices.find(choice => choice.value === selected)
  const list = group?.items || index.items
  if (!query.trim()) return list
  const mark = episodeNumber(query, true)
  if (mark && !mark.implicit && index.groups.length) {
    return list.filter(item => index.marks.get(item)?.code === episodeCode(mark.season, mark.number))
  }
  if (group && selected !== 'unknown') {
    const number = mark?.number || Number(/^第?\s*(\d+)\s*[集话話]?$/.exec(query.trim().normalize('NFKC'))?.[1])
    if (number) return list.filter(item => index.marks.get(item).number === number)
  }
  return filterEpisodes(list, query)
}
