import day from '@/assets/images/station/day.webp'
import night from '@/assets/images/station/night.webp'
import daySmall from '@/assets/images/station/day-1200.webp'
import dayMedium from '@/assets/images/station/day-1536.webp'
import nightSmall from '@/assets/images/station/night-1200.webp'
import nightMedium from '@/assets/images/station/night-1536.webp'
import { frameUrl, gallerySizes, linkedPrint, reliefCandidates } from '@/data/moonlitPrint'

// Cover crops at the right edge. Select against the taller of the visible
// width and 3 × the height so fine strokes stay sharp on portrait screens.
export const coastSizes = '(max-width:710px) and (max-height:740px) clamp(435px,129vw,630px), ' +
  '(max-width:710px) clamp(561px,183vw,990px), clamp(900px,94vw,1200px)'
const frame = (small,medium,src) => ({ src, srcset:small + ' 1200w, ' + medium + ' 1536w, ' + src + ' 2172w' })
const sunshine = frame(daySmall,dayMedium,day)
const moonlight = frame(nightSmall,nightMedium,night)
export const coast = dark => dark ? moonlight : sunshine

// Start the visible artwork alongside the router's first component import.
// Only public static assets are eligible. No guessing of the user's library.
function preload(src, candidates = '', sizes = '') {
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.fetchPriority = 'high'
  if (candidates) {
    if (!('imageSrcset' in link)) return
    link.imageSizes = sizes
    link.imageSrcset = candidates
  }
  link.href = src
  document.head.append(link)
}

export function preloadSky(path, dark) {
  if (path === '/') {
    const art = coast(dark)
    preload(art.src, art.srcset, coastSizes)
  } else if (['/moonlit-collection','/moonlit-draw','/tarot-reading'].includes(path)) {
    preload('/tarot/cinema/shore.webp')
    if (path === '/moonlit-collection' && !navigator.connection?.saveData) {
      const print = linkedPrint(location.search)
      if (print) {
        preload(print)
        preload(frameUrl, reliefCandidates, gallerySizes)
      }
    }
  }
}

export function preloadPremiere() {
  if (!navigator.connection?.saveData) preload('/cinema/tide.webp')
}
