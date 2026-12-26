// Only the bibliographic fields below are used in the local shelf. They are
// always displayed as text. The structured record is retained for re-export.
export const recordLimit = 500
export const batchLimit = 1024 * 1024

const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const fold = value => text(value).normalize('NFKC').toLowerCase()
const doiPrefix = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i
const keyPattern = /^[a-zA-Z0-9][a-zA-Z0-9.+:_/-]{0,79}$/

export function describe(record) {
  const authors = (record.author?.length ? record.author : record.editor) || []
  const byline = authors.map(person => text(person.literal) ||
    [person.given, person['non-dropping-particle'], person.family, person.suffix].map(text).filter(Boolean).join(' ')
  ).filter(Boolean).join('、')
  const year = String(record.issued?.['date-parts']?.[0]?.[0] || '')
  const title = text(record.title) || text(record['title-short'])
  const doi = text(record.DOI).replace(doiPrefix, '')
  const source = text(record['container-title']) || text(record.publisher)
  const label = String(record.id || '')
  const keywords = fold([byline, year, title, source, label, doi, record.keyword, record.abstract].join(' '))
  return { title: title || '未命名文献', label, year, byline, source, doi, keywords }
}

function fingerprint({ doi, title, byline, year }) {
  if (/^10\.\d{4,9}\/\S+$/i.test(doi)) return 'doi:' + fold(doi)
  // Don't merge anonymous fragments or papers with different DOI values.
  if (!doi && title !== '未命名文献' && byline && year) {
    return JSON.stringify([fold(title), fold(byline), year])
  }
  return ''
}

export function mergeRecords(previous, batch) {
  const records = [...previous]
  let duplicates = 0, renamed = 0
  const labels = new Set(records.map(item => item.id))
  const known = new Set(records.map(record => fingerprint(describe(record))))
  for (const item of batch) {
    const info = describe(item)
    const digest = fingerprint(info)
    if (digest && known.has(digest)) {
      duplicates++
      continue
    }
    if (records.length >= recordLimit) throw new RangeError('limit')
    const base = keyPattern.test(info.label) ? info.label : 'ref' + (records.length + 1)
    let id = base
    for (let i = 2; labels.has(id); i++) id = base.slice(0, 72) + '-' + i
    if (info.label && info.label !== id) renamed++
    labels.add(id)
    known.add(digest)
    records.push({ ...item, id, 'citation-key': id })
  }
  if (JSON.stringify(records).length > batchLimit * 4) throw new RangeError('limit')
  return { records, duplicates, renamed }
}

export function filterRecords(records, search) {
  const terms = fold(search).split(/\s+/)
  return records.filter(item => terms.every(term => item.keywords.includes(term)))
}

export function referenceLine({ byline, year, title, source, doi }) {
  return [byline, year && '(' + year + ')', title, source, doi && 'https://doi.org/' + doi].filter(Boolean).join(' · ')
}
