// Compare the effective payload, including File object identity, in memory only.
// A transport failure can leave an accepted job on the server. Reuse its key
// when retrying the same submission and rotate it for edits or a new version.
export function submissionKey() {
  let previous
  let key
  return {
    for(payload) {
      const fields = Object.keys(payload)
      if (!previous || fields.length !== Object.keys(previous).length ||
          fields.some(field => previous[field] !== payload[field])) {
        previous = { ...payload }
        key = globalThis.crypto?.randomUUID?.() || `ppt-${Date.now()}-${Math.random().toString(36).slice(2)}`
      }
      return key
    },
    clear() { previous = key = undefined }
  }
}
