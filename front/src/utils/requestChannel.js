// One active read per resource. In-flight responses for a previous task must never populate the next one.
export function requestChannel(lifetime) {
  let current
  function cancel() {
    current?.abort()
    current = undefined
  }
  lifetime.addEventListener('abort', cancel, { once: true })
  return {
    cancel,
    begin() {
      cancel()
      current = new AbortController()
      if (lifetime.aborted) current.abort()
      return current.signal
    }
  }
}
