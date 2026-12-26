import { plugins } from '@citation-js/core'
import '@citation-js/plugin-bibtex'
import '@citation-js/plugin-ris'
import { batchLimit, recordLimit } from './bibliography.js'

// Ordinary Cite input detection includes a URL loader. Use only fixed text
// parsers, then the corresponding data converters. No URL or HTML detection.
plugins.input.remove('@else/url')
const parse = plugins.input.data
const config = plugins.config.get('@bibtex')
// The ASCII-only default drops Chinese text. Shelf keys are validated before
// export so punctuation in existing stable identifiers can be preserved.
Object.assign(config.format, { asciiOnly: false, useIdAsLabel: true, checkLabel: false })

export function readReferences(raw) {
  const source = raw.trim().replace(/\r\n?/g, '\n')
  if (!source || source.includes('\ufffd')) throw new Error('encoding')
  if (new TextEncoder().encode(raw).length > batchLimit) throw new RangeError('limit')
  let records
  if (/^TY  - /m.test(source)) {
    const count = source.match(/^TY  - /gm).length
    if (count > recordLimit) throw new RangeError('limit')
    if (count !== source.match(/^ER  -(?: |$)/gm)?.length) throw new Error('incomplete')
    records = parse(source + '\n', '@ris/file').map(entry => parse(entry, '@ris/record'))
    if (records.length !== count) throw new Error('incomplete')
  } else if (/@[A-Za-z]+\s*[({]/.test(source)) {
    const entries = parse(source, '@biblatex/text')
    if (entries.length > recordLimit) throw new RangeError('limit')
    records = parse(entries, '@biblatex/entries+list')
  }
  if (!records?.length || records.some(r => !r.title && !r.author?.length && !r.DOI && !r.editor?.length)) {
    throw new Error('invalid')
  }
  return records
}

export function writeReferences(records, format) {
  if (!records.length || !['bibtex', 'ris'].includes(format)) throw new Error('invalid')
  return plugins.output.format(format, records, { format: 'text' }).trimEnd() + '\n'
}
