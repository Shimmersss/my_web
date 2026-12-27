// The first request must not pull the full deck and all of its meanings into the app shell.
export function plateUrl(id) {
  return '/tarot/cinema/plates/' + id + '.webp'
}

export function linkedPrint(search) {
  const cards = new URLSearchParams(search).getAll('card')
  if (cards.length !== 1 || !/^major-(?:[01]\d|2[01])(?:-theme-0[1-5])?$/.test(cards[0])) return null
  return plateUrl(cards[0].includes('-theme-') ? cards[0] : cards[0] + '-theme-01')
}

export const frameUrl = '/tarot/layers/relief-frame.webp'
export const reliefCandidates = '/tarot/layers/relief-frame-512.webp 512w, ' +
  '/tarot/layers/relief-frame-720.webp 720w, ' + frameUrl + ' 1024w'
// Mirrors ScreeningRoom's figure widths. The preload and the actual image must agree.
export const gallerySizes = '(max-width: 720px) min(calc(100vw - 100px), clamp(151px, 29svh, 278px)), min(52vw, 43svh, 510px)'
