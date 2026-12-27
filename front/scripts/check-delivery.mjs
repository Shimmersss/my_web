// Verify the assets actually shipped to a clean installation. This check
// does not require source PNG layers or any developer-specific dependencies.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
import { moonlitCards, coverCandidates } from '../src/data/moonlitDeck.js'
import { reliefCandidates } from '../src/data/moonlitPrint.js'

const read = file => readFileSync(new URL('../dist/' + file, import.meta.url))

// The original manifest also covers private, locally retained masters. Only
// require the catalogue, redirect, covers and outlines in a clean checkout.
function verifyPortableArtwork() {
  const root = 'tarot/flashcards/'
  const hashes = new Map()
  for (const line of read(root + 'SHA256SUMS').toString().trimEnd().split(/\r?\n/)) {
    assert.match(line,/^[0-9a-f]{64}  [\w./-]+$/)
    const path = line.slice(66)
    assert.ok(!hashes.has(path),'Duplicate artwork entry: ' + path)
    hashes.set(path,line.slice(0,64))
  }
  const files = new Set(['catalog.json','index.html'])
  for (const card of moonlitCards) {
    const folder = card.viewerUrl.split('?')[0]
    assert.match(folder,/^\/tarot\/flashcards\/v\d+\/major-\d{2}\/theme-0[1-5]\/$/)
    assert.equal(card.image,'/' + root + 'covers/' + card.id + '.jpg')
    files.add(card.image.slice(root.length + 1))
    files.add(folder.slice(root.length + 1) + 'assets/lineart.png')
  }
  assert.equal(files.size,2 + moonlitCards.length * 2)
  for (const path of files) {
    assert.ok(hashes.has(path),'Missing artwork entry: ' + path)
    const actual = createHash('sha256').update(read(root + path)).digest('hex')
    assert.equal(actual,hashes.get(path),'Original artwork checksum mismatch: ' + path)
  }
  console.log('Verified',files.size,'portable files against the original artwork manifest')
}
verifyPortableArtwork()

function candidates(text) {
  for (const item of text.split(', ')) {
    const [url,width] = item.split(' ')
    assert.match(url,/^\/tarot\/(?:cinema\/thumbs\/|layers\/|flashcards\/covers\/)[\w-]+\.(webp|jpg)$/)
    const data = read(url.slice(1))
    if (url.endsWith('.jpg')) {
      assert.equal(data.readUInt16BE(0),0xffd8)
      continue
    }
    assert.equal(data.toString('ascii',8,12),'WEBP')
    assert.equal(data.readUInt32LE(4) + 8,data.length)
    const type = data.toString('ascii',12,16)
    assert.ok(type === 'VP8X' || type === 'VP8 ',url)
    const actual = type === 'VP8X' ? data.readUIntLE(24,3) + 1 : data.readUInt16LE(26) & 0x3fff
    const height = type === 'VP8X' ? data.readUIntLE(27,3) + 1 : data.readUInt16LE(28) & 0x3fff
    assert.equal(actual + 'w',width,url)
    assert.ok(height > actual && height <= actual * 2,url)
  }
}

for (const card of moonlitCards) candidates(coverCandidates(card))
candidates(reliefCandidates)
for (const id of ['tide','orbit']) {
  assert.ok(read('cinema/' + id + '-320.webp').length < read('cinema/' + id + '.webp').length)
}
const assets = readdirSync(new URL('../dist/assets/', import.meta.url))
const packed = assets.filter(file => file.endsWith('.br'))
assert.ok(packed.length > 0, 'Missing compressed application bundles')
for (const file of packed) {
  assert.match(file,/^[\w.-]+-[\w-]{8}\.(js|css)\.br$/)
  const original = read('assets/' + file.slice(0,-3))
  assert.ok(brotliDecompressSync(read('assets/' + file)).equals(original),file)
}
const html = read('index.html').toString()
const entry = html.match(/<script[^>]+src="\/(assets\/index-[\w-]+\.js)"/)?.[1]
assert.ok(entry && read(entry + '.br').length < 115 * 1024, 'Check initial JS size')
const deck = assets.filter(file => /^moon-cards-[\w-]+\.js$/.test(file))
assert.equal(deck.length,1,'Keep shared artwork in one lazy chunk')
assert.ok(!html.includes(deck[0]),'Do not preload the entire deck on the homepage')
assert.ok(read('assets/' + deck[0] + '.br').length < 32 * 1024, 'Check shared artwork code size')
const heading = assets.find(file => /^first-[\w-]+\.woff2$/.test(file))
assert.ok(heading && read('assets/' + heading).length < 64 * 1024, 'Check initial heading font size')
for (const file of assets.filter(file => file.endsWith('.woff2'))) {
  const font = read('assets/' + file)
  assert.equal(font.toString('ascii',0,4),'wOF2')
  assert.equal(font.readUInt32BE(8),font.length)
}
console.log('Verified', moonlitCards.length, 'cover sets, display fonts, entry budget and',packed.length,'Brotli bundles')
