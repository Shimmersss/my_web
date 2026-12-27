// Off-card silhouettes travel through a much wider field than the motifs on the illustrated plate.
// Derive them once from the composition, preserving the grain, breeze and colours of each scene.
import { cycle, fade, illuminate, line, oval, random, sprite, tau } from './motifs.js'

const drifting = new Set(['flake', 'snow', 'maple', 'paper', 'petal', 'leaf', 'feather', 'shard', 'rose', 'rain'])
const rising = new Set(['ember', 'firefly', 'spark', 'bubble', 'seed'])
const flights = new Set(['fish', 'butterfly', 'glyph', 'crane', 'gull', 'meteor', 'star', 'planet'])
const translates = {
  solstice:['flake', 'ember'], season:['maple', 'petal'], water:['bubble'], ink:['paper'],
  sand:['seed'], ash:['ember'], mist:['bubble'], prism:['shard'], spray:['bubble'],
  gear:['glyph'], seal:['glyph'], aurora:['flake'], warp:['meteor'], moon:['star']
}

const sets = new WeakMap()
export function scenery(score) {
  if (sets.has(score)) return sets.get(score)
  const objects = []
  for (const { object } of score.cues) {
    if (drifting.has(object) || rising.has(object) || flights.has(object)) objects.push(object)
    else if (translates[object]) objects.push(...translates[object])
  }
  if (!objects.length) objects.push('star', 'firefly')
  const plan = {
    objects,
    wind: score.cues.find(c => c.kind === 'sky' && c.wind)?.wind || 0,
    orbits: score.cues.some(c => c.kind === 'ring' || c.kind === 'wave'),
    defaultTilt: random(score.seed) > .49 ? 1 : -1
  }
  sets.set(score, plan)
  return plan
}

export function project(ctx, score, time, width, height) {
  const { objects, wind, orbits, defaultTilt } = scenery(score)
  const [main, accent] = score.palette
  const scale = Math.min(width, height, 1300) * .001
  const t = time / score.seconds
  const max = Math.min(72, Math.max(26, Math.round(width / 21)))
  const vane = Math.sign(wind) || defaultTilt
  // A constellation arc comes into view behind the card as the orbit sweeps across the bay.
  if (orbits) {
    ctx.save()
    ctx.translate(width * .5, height * .49)
    ctx.rotate(vane * (.16 + .065 * Math.sin(t * Math.PI)))
    const rx = width * .56, ry = height * .19
    for (let i = 0; i < 3; i++) {
      const a = tau * (t * .34 + i / 3)
      oval(ctx, 0, 0, rx, ry, accent, .24, .9, a, a + 1.26)
      const x = Math.cos(a) * rx, y = Math.sin(a) * ry
      illuminate(ctx, x, y, 53 * scale, main, .34)
      sprite(ctx, 'star', x, y, 7 * scale, '#ffefd7', .83, t * tau)
    }
    ctx.restore()
  }
  for (let i = 0; i < max; i++) {
    const k = score.seed + i * 29
    const kind = objects[i % objects.length]
    const flight = flights.has(kind)
    const z = random(k + 7), lean = random(k + 11)
    const p = cycle(random(k + 2) + t * (.32 + z * .66) * (kind === 'rain' ? 4 : 1))
    const angle = tau * (p + lean)
    const alpha = fade(p) * (.18 + .56 * z) * (.68 + .32 * Math.cos(t * 9 + k))
    const hue = i % 3 ? main : accent
    let x, y, rotation = angle
    if (flight) {
      const dir = i % 3 === 2 ? -vane : vane
      x = (dir === 1 ? p : 1 - p) * width
      y = height * (.11 + .66 * lean + .09 * Math.sin(angle))
      const dy = height * .09 * Math.cos(angle) * tau
      rotation = kind === 'gull' || kind === 'butterfly' ? .14 * Math.cos(angle) : Math.atan2(dy, dir * width)
      if (kind === 'meteor') {
        line(ctx, hue, alpha * .38, .87, x, y, x - 65 * scale * dir, y - dy * 65 * scale / width)
      }
    } else {
      x = width * (lean + Math.sin(angle + k) * .055 + .003 * wind * (p - .5))
      y = height * (rising.has(kind) ? 1 - p : p)
    }
    if (x < 0 || x > width || (x > width * .41 && x < width * .59 && y > height * .18 && y < height * .8)) continue
    if (kind === 'rain') {
      line(ctx, hue, alpha, .7 + z, x, y, x + .18 * wind * scale, y + (14 + z * 14) * scale)
    } else {
      const grain = ['spark', 'ember', 'seed', 'snow', 'firefly'].includes(kind)
      const size = (grain ? 1.4 + z * 2.4 : 4.5 + z * z * 8) * scale
      sprite(ctx, kind, x, y, size, hue, alpha, rotation, time * (flight ? .73 : .12) + lean)
    }
  }
}
