// Re-encode the four original colour planes. The ink is already compact and shared
// by the reading animation, so the two sets intentionally use the same lineart.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { moonlitCards } from '../../front/src/data/moonlitDeck.js'

const exec = promisify(execFile)
const front = fileURLToPath(new URL('../../front/', import.meta.url))
const output = process.argv.includes('--write') ? join(front, 'public/tarot/cinema/depth') :
  resolve(process.env.SHIMMER_PLANES || '.run/cinema-planes')
const manifest = process.argv.includes('--write') ? join(front, 'src/components/moon/depth/optics.json') :
  join(output, 'optics.json')

const quality = { background:80, subject:86, effects:86, text:90 }
const data = {}
let total = 0
for (const card of moonlitCards) {
  const folder = card.viewerUrl.split('?')[0]
  assert.match(folder, /^\/tarot\/flashcards\/v\d+\/major-\d{2}\/theme-0[1-5]\/$/)
  const source = join(front, 'public', folder)
  const config = JSON.parse(await readFile(join(source, 'card-config.json'), 'utf8'))
  assert.equal(config.cardId + '-' + config.themeId, card.id)
  const { backgroundDepth, subjectDepth, effectsDepth, subjectScale } = config.parameters
  assert.ok([backgroundDepth, subjectDepth, effectsDepth, subjectScale].every(Number.isFinite))
  const ink = (await stat(join(source, 'assets/lineart.png'))).size
  let light = ink, full = ink
  const dir = join(output, card.id)
  await mkdir(dir, { recursive:true })
  for (const [name, q] of Object.entries(quality)) {
    const input = join(source, 'assets', name + '.png')
    const dest = join(dir, name + '.webp')
    const png = await readFile(input)
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1024,1536])
    full += png.length
    await exec('cwebp', ['-quiet','-resize','864','1296','-q',String(q),'-alpha_q','90','-m','5','-o',dest,input])
    const length = (await stat(dest)).size
    light += length
    total += length
  }
  const record = { backgroundDepth, subjectDepth, effectsDepth, subjectScale, light, full }
  data[card.id] = record
  console.log(card.id, light, full)
}
assert.equal(Object.keys(data).length,110)
const lines = Object.entries(data).map(([id, config]) => '  "' + id + '": ' + JSON.stringify(config))
await writeFile(manifest, '{\n' + lines.join(',\n') + '\n}\n')
console.log('New WebP bytes:', total)
