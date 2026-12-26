import { readReferences, writeReferences } from './citationCodec'
import { mergeRecords } from './bibliography'

self.onmessage = ({ data: { sources, records, format } }) => {
  try {
    if (format) self.postMessage({ text: writeReferences(records, format) })
    else self.postMessage(mergeRecords(records, sources.flatMap(readReferences)))
  } catch (error) {
    // Do not echo the file, parser stack or citation content to UI or logs.
    self.postMessage({ error: error.message === 'limit' ? 'limit' : 'invalid' })
  }
}
