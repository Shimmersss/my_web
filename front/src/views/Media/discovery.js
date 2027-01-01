import { externalLink } from './catalogue.js'

export const directories = [
  { id: 'bangumi', name: '番组计划', text: '动画与番剧', term: '星际' },
  { id: 'tvmaze', name: 'TVmaze', text: '海外剧集', term: 'Cosmos' },
  { id: 'nasa', name: 'NASA', text: '航天影像', term: 'Saturn' },
  { id: 'commons', name: '维基共享', text: '共享媒体', term: '海洋' },
  { id: 'archive', name: 'Internet Archive', text: '历史影像', term: 'Silent films' }
]

export function destinationLinks(term) {
  const q = encodeURIComponent(term.trim().replace(/[\ud800-\udfff]/gu, ''))
  if (!q) return []
  return [
    ['必应视频', 'https://www.bing.com/videos/search?q='],
    ['Google', 'https://www.google.com/search?q='],
    ['哔哩哔哩', 'https://search.bilibili.com/all?keyword='],
    ['豆瓣电影', 'https://search.douban.com/movie/subject_search?search_text='],
    ['YouTube', 'https://www.youtube.com/results?search_query='],
    ['IMDb', 'https://www.imdb.com/find/?q=']
  ].map(([name, url]) => ({ name, url: url + q }))
}

const normalize = text => String(text || '').normalize('NFKC').toLowerCase().trim()
const year = record => /^\d{4}$/.test(record.year) ? Number(record.year) : 0

// Preserve the provider's order among ties. Identically named works from
// different catalogues can have different rights, dates and episode guides.
export function selectResults(items, { query, within, order, saved }) {
  const keyword = normalize(query)
  const words = normalize(within).split(/\s+/).filter(Boolean)
  const matches = items.filter(item => {
    if (!words.length) return true
    const index = normalize([item.title, item.sourceName, item.kind, item.year, item.description, item.license].join(' '))
    return words.every(word => index.includes(word))
  })
  function priority(item) {
    const name = normalize(item.title)
    if (name === keyword) return 0
    if (name.startsWith(keyword)) return 1
    return name.includes(keyword) ? 2 : 3
  }
  if (order === 'newest') return matches.sort((a,b) => year(b) - year(a))
  if (order === 'oldest') return matches.sort((a,b) => (year(a) || Infinity) - (year(b) || Infinity))
  if (order === 'videos') return matches.filter(item => !!item.videoId)
  if (order === 'unsaved') return matches.filter(item => !saved.has(externalLink(item.url)))
  if (order === 'title') return matches.sort((a,b) => priority(a) - priority(b))
  return matches
}

export function trimInput(text, limit) {
  const value = String(text || '').trim()
  return value.length > limit ? value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '') : value
}

const providerNames = new Set([...directories.map(entry => entry.name), 'Bangumi', 'Wikimedia Commons', '维基共享资源'])
export function sourceLabel(item) {
  const label = item.sourceName || directories.find(s => s.id === item.source)?.name || item.source
  return providerNames.has(label) ? label : '手动添加'
}

// Accept only a small set of public catalogue fields. A source is a credit,
// not an instruction to copy an image, a synopsis or a remote media file.
export function catalogueSource(item) {
  if (!item || item.source === 'desktop' || item.source === '本机片单' || item.sourceName === '本机片单' || item.kind === '本机资源') return null
  const url = externalLink(item.url)
  const title = trimInput(item.title, 200)
  if (!url || !title) return null
  return { name: sourceLabel(item), title, url, license: trimInput(item.license, 200) }
}

export function resultBookmark(item) {
  const source = catalogueSource(item)
  if (!source) return null
  return {
    title: source.title, url: source.url, source: source.name, license: source.license,
    description: [trimInput(item.year, 16), trimInput(item.kind, 40)].filter(Boolean).join(' · ')
  }
}

export function sameTitle(series, value, except) {
  const clean = text => String(text || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
  const name = clean(value)
  return name && series.find(work => work.id !== except && clean(work.title) === name)
}
