export const kinds = { series: '剧集', film: '电影', audio: '音频', course: '课程' }
export const mediaTypes = '.mp4,.m4v,.webm,.mp3,.m4a,.ogg,.wav'
export const artworkTypes = ['image/jpeg', 'image/png', 'image/webp']
export const nativeFileLimit = 256 * 1024 ** 2

export const shorts = [
  { id: 'tide', title: '潮汐引力', duration: 18, description: '海面随引力起伏，浪峰向远方铺开。\n00:00 破晓\n00:06 金色海岸\n00:12 越过浪尖' },
  { id: 'orbit', title: '星环航行', duration: 24, description: '离开地平线，沿着星环飞向太空深处。\n00:00 远星\n00:08 卫星掠过\n00:16 环带之上' }
].map((clip, i) => ({
  ...clip, order: i + 1, mime: 'video/mp4',
  streamUrl: '/cinema/' + clip.id + '.mp4',
  poster: '/cinema/' + clip.id + '.webp'
}))

export const reel = { id: 'cinema-shorts', title: '小站短片', kind: 'film', sample: true, episodes: shorts }

export const pad = n => String(n).padStart(2, '0')
export const percent = (n, total) => total > 0 ? Math.min(100, Math.max(0, (Number(n) || 0) / total * 100)) : 0
export const elapsed = seconds => {
  const t = Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(seconds)) : 0
  return (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + pad(Math.floor(t / 60) % 60) + ':' + pad(t % 60)
}
export function size(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const i = Math.max(0, Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3))
  return Number((bytes / (1024 ** i)).toFixed(i < 2 ? 0 : 1)) + ' ' + ['B', 'KB', 'MB', 'GB'][i]
}
export function date(value) {
  return Number.isFinite(value) && value > 0
    ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(value) : ''
}

export function kindTitle(kind) { return kinds[kind] || '剧集' }
export function duration(ep) { return Number(ep?.progress?.duration || ep?.duration || 0) }
export function watched(ep) {
  return ep?.progress?.finished ? 100 : percent(ep?.progress?.position, duration(ep))
}
export function position(ep) {
  if (!ep?.progress || ep.progress.finished) return 0
  return Math.max(0, Math.min(Number(ep.progress.position) || 0, duration(ep) || Infinity))
}

export function resumeFor(series) {
  const episodes = series?.episodes || []
  let newest
  let unfinished
  for (const ep of episodes) {
    if (ep.progress && (!newest || ep.progress.updatedAt > newest.progress.updatedAt)) newest = ep
    if (ep.progress && !ep.progress.finished && (!unfinished || ep.progress.updatedAt > unfinished.progress.updatedAt)) unfinished = ep
  }
  if (!newest) return null
  const ep = newest.progress.finished
    ? episodes.slice(episodes.indexOf(newest) + 1).find(item => !item.progress?.finished) || unfinished
    : newest
  return ep ? { series, ep, updated: newest.progress.updatedAt } : null
}

export function episodeTitle(ep) {
  return '第 ' + ep.order + ' 集 · ' + ep.title
}

export function filterEpisodes(episodes, query) {
  const term = query.trim().normalize('NFKC').toLowerCase()
  if (!term) return episodes
  const order = Number(/^第?\s*(\d+)\s*集?$/.exec(term)?.[1])
  return episodes.filter(ep => ep.order === order || [ep.title, ep.description]
    .some(value => value?.normalize('NFKC').toLowerCase().includes(term)))
}

export function cleanTitle(filename) {
  return String(filename).replace(/\.[^.]*$/, '').trim().slice(0, 100).replace(/[\uD800-\uDBFF]$/, '') || '未命名'
}

export function parseTags(raw) {
  return [...new Set(String(raw).split(/[，,、\n]/).map(s => s.trim()).filter(Boolean))]
}

const natural = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
export function sortFiles(files) {
  return Array.from(files).sort((a, b) => natural.compare(a.name, b.name))
}
export function sortTitle(a, b) { return natural.compare(a.title, b.title) }

export function fileProblem(file, quota, native = false) {
  if (!file?.size) return '文件为空'
  if (native && file.size > nativeFileLimit) return '安卓应用单个文件不能超过 256 MiB，请改用浏览器'
  if (file.size > quota.maxFileBytes) return '单个文件不能超过 ' + size(quota.maxFileBytes)
  if (file.name.length > 255) return '文件名过长，请缩短后重试'
  if (/[\/\\\u0000-\u001f\u007f]/.test(file.name)) return '文件名含有不可用字符，请重命名'
  if (!/\.(mp4|webm|m4v|mp3|wav|m4a|ogg)$/i.test(file.name)) return '暂不支持该格式'
  return ''
}

export function matches(series, term) {
  const needle = String(term).trim().normalize('NFKC').toLowerCase()
  return !needle || [series.title, series.description, series.source?.name, series.source?.title,
    ...series.tags, ...series.episodes.map(e => e.title)]
    .some(field => String(field || '').normalize('NFKC').toLowerCase().includes(needle))
}

// The media service only returns paths on this site. Never load untrusted
// discovery metadata as an arbitrary video, image, or a URL with credentials.
export function localResource(path, prefix = '/api/media/') {
  if (typeof path !== 'string' || !path.startsWith(prefix) || /[\\\s#\u0000-\u001f]|%(?:2e|2f|5c)|\/\.\.?\//i.test(path)) return ''
  try {
    const url = new URL(path, 'https://station.invalid')
    return url.origin === 'https://station.invalid' && url.pathname.startsWith(prefix)
      ? url.pathname + url.search : ''
  } catch { return '' }
}

export function externalLink(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/]/i.test(value) || /[\\\s\u0000-\u001f\u007f]/.test(value)) return ''
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port === '0' || url.href.length > 2048
      || !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(url.hostname)
      || url.hostname.split('.').some(part => !part || part.startsWith('-') || part.endsWith('-') || part.length > 63)
      || /\.(local|internal|localhost)$/.test(url.hostname)) return ''
    return url.href
  } catch { return '' }
}

export function messageFor(error) {
  if (error?.status === 401) return '登录已失效，请重新登录后再试。'
  if (error?.status === 413) return '文件超过上传限制。'
  if (error?.name === 'AbortError') return '连接超时，请重试。'
  if (error instanceof TypeError) return '网络连接中断，请检查网络后重试。'
  if (error?.message && !/^HTTP error!/.test(error.message)) return error.message
  return '暂时无法完成操作，请稍后重试。'
}
