export const pageSize = 24

export function episodeWindow(episodes, page) {
  const pages = Math.max(1, Math.ceil(episodes.length / pageSize))
  const current = Math.max(1, Math.min(page, pages))
  const start = (current - 1) * pageSize
  return { pages, current, start, items: episodes.slice(start, start + pageSize) }
}
