import { episodeCode } from './seasons.js'

// Only canonical, query-free show links qualify. Keep source labels and
// user-entered private notes completely out of the request.
const tvShow = /^https:\/\/www\.tvmaze\.com\/shows\/([1-9]\d{0,9})(?:\/[A-Za-z0-9_-]+)?$/
const subject = /^https:\/\/bgm\.tv\/subject\/([1-9]\d{0,9})$/
const pages = {
  tvmaze: /^https:\/\/www\.tvmaze\.com\/episodes\/[1-9]\d{0,9}(?:\/[A-Za-z0-9_-]{1,180})?$/,
  bangumi: /^https:\/\/bgm\.tv\/ep\/[1-9]\d{0,9}$/
}

export function guideSource(url) {
  if (typeof url !== 'string' || url.length > 2048 || /\s/.test(url)) return null
  const show = tvShow.exec(url)
  const id = (show || subject.exec(url))?.[1]
  if (!id || Number(id) > 2147483647) return null
  return { source: show ? 'tvmaze' : 'bangumi', id }
}

function airdate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const day = new Date(value)
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value ? value : ''
}

export function guidePage(data, source, page) {
  const invalid = () => new Error('分集资料暂时无法核对，请稍后重试。')
  if (!source || !Object.hasOwn(pages, source.source) || !Number.isInteger(page) || page < 1 || page > 100
    || data?.source !== source.source || data.id !== source.id || data.page !== page
    || !Array.isArray(data.items) || data.items.length > 100 || typeof data.hasMore !== 'boolean') throw invalid()
  const seen = new Set()
  const items = data.items.map(row => {
    if (!Number.isInteger(row?.season) || row.season < 1 || row.season > 9999
      || !Number.isInteger(row.number) || row.number < 1 || row.number > 99999) throw invalid()
    const code = episodeCode(row.season, row.number)
    if (seen.has(code)) throw invalid()
    seen.add(code)
    const link = typeof row.url === 'string' && pages[source.source].test(row.url) ? row.url : ''
    return { code, title: typeof row.title === 'string' ? row.title : '', airdate: airdate(row.airdate), link }
  })
  return { page, items, hasMore: data.hasMore && page < 100 }
}

export function compareGuide(items, index) {
  const counts = { single: 0, duplicate: 0, unmatched: 0 }
  const rows = items.map(row => {
    const local = index.matches.get(row.code) || []
    const state = local.length > 1 ? 'duplicate' : local.length ? 'single' : 'unmatched'
    counts[state]++
    return { ...row, state, local }
  })
  return { counts, rows }
}
