// One short-lived transition is shared by both stations and the lazy window.
// Keep navigation independent of motion support, image errors and loading speed.
let sceneReady

export function windowMounted(image) {
  const done = sceneReady
  if (done) image.decode().then(done, done)
}

export function boardTrain(station, enter) {
  const root = document.documentElement
  if (!station || !document.startViewTransition || document.hidden ||
    matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('theme-wipe')) {
    return enter()
  }
  if (root.classList.contains('boarding-train')) return
  const box = station.getBoundingClientRect()
  const inset = [box.top, innerWidth - box.right, innerHeight - box.bottom, box.left]
    .map(px => Math.max(0, Math.round(px)) + 'px').join(' ')
  root.style.setProperty('--platform-clip', 'inset(' + inset + ' round ' + getComputedStyle(station).borderTopLeftRadius + ')')
  root.classList.add('boarding-train')
  let timer, entered = false
  function cleanup() {
    clearTimeout(timer)
    sceneReady = null
    root.classList.remove('boarding-train')
    root.style.removeProperty('--platform-clip')
  }

  try {
    const change = document.startViewTransition(() => {
      const ready = new Promise(resolve => {
        sceneReady = resolve
        timer = setTimeout(resolve, 380)
      })
      entered = true
      enter()
      return ready
    })
    change.finished.then(cleanup, cleanup)
  } catch {
    cleanup()
    if (!entered) enter()
  }
}
