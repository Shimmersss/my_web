// Regenerate only the smaller web encodings. Inputs always stay at their original paths.
import { execFileSync } from 'node:child_process'
import { chmod, mkdir, readFile, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'

const repo = fileURLToPath(new URL('../../',import.meta.url))
const output = process.argv.includes('--write') ? join(repo,'front') : resolve(repo,'.run/responsive-review')
const source = file => join(repo,'front',file)
const deck = JSON.parse(await readFile(source('src/data/moonlitVariants.json'),'utf8'))
let total = 0, files = 0
async function encode(original,dest,width,quality) {
  const target = join(output,dest)
  assert.notEqual(target,source(original))
  await mkdir(dirname(target),{recursive:true})
  execFileSync('cwebp',['-quiet','-m','6','-q',String(quality),'-sharp_yuv','-resize',String(width),'0',
    source(original),'-o',target])
  await chmod(target,0o644)
  const size = (await stat(target)).size
  assert.ok(size > 0 && size < (await stat(source(original))).size, 'Check compression for ' + dest)
  total += size
  files++
}

assert.equal(deck.cards.length,110)
for (const card of deck.cards) {
  assert.match(card.variantId,/^major-\d{2}-theme-0[1-5]$/)
  assert.equal(card.image,'/tarot/flashcards/covers/' + card.variantId + '.jpg')
  for (const width of [208,352]) {
    await encode('public' + card.image,'public/tarot/cinema/thumbs/' + card.variantId + '-' + width + '.webp',width,87)
  }
}
for (const name of ['day','night']) {
  const scene = 'src/assets/images/station/' + name
  for (const width of [1200,1536]) await encode(scene + '.webp',scene + '-' + width + '.webp',width,86)
}
for (const name of ['tide','orbit']) {
  await encode('public/cinema/' + name + '.webp','public/cinema/' + name + '-320.webp',320,87)
}
await encode('public/tarot/layers/relief-frame.webp','public/tarot/layers/relief-frame-512.webp',512,94)
await encode('public/tarot/layers/relief-frame.webp','public/tarot/layers/relief-frame-720.webp',720,91)
console.log('PASS',files,'responsive assets,',total,'bytes. Originals retained.')
