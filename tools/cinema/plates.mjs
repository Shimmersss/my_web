// Render the site's own static depth view as responsive covers. Requires the separately
// distributed 1024 × 1536 originals and a loopback preview. Never loads production URLs.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { moonlitCards } from '../../front/src/data/moonlitDeck.js'
const { chromium } = createRequire(import.meta.url)('../../backen/node_modules/playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4175)
const base = 'http://127.0.0.1:' + port
const ids = process.argv.slice(2).filter(s => !s.startsWith('--'))
const selections = ids.length ? moonlitCards.filter(c => ids.includes(c.id)) : moonlitCards
assert.ok(selections.length === (ids.length || 110), 'Expected valid, unique theme IDs')
const output = process.argv.includes('--write')
  ? fileURLToPath(new URL('../../front/public/tarot/cinema/plates',import.meta.url))
  : resolve(process.env.SHIMMER_PLATES || '.run/cinema-plates')
const check = await fetch(base + '/', { method:'HEAD', redirect:'error' })
assert.equal(check.headers.get('x-shimmer-preview'), 'local')
await mkdir(output, { recursive:true })

async function webp(png) {
  const enc = spawn('cwebp', ['-quiet','-q','82','-m','5','-o','-','--','-'], { stdio:['pipe','pipe','inherit'] })
  const data = []
  enc.stdin.on('error', error => { if (error.code !== 'EPIPE') enc.emit('error', error) })
  enc.stdout.on('data', b => data.push(b))
  enc.stdin.end(png)
  const [code] = await once(enc, 'close')
  assert.equal(code,0)
  return Buffer.concat(data)
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel:'chrome' })
try {
  const page = await browser.newPage({ viewport:{ width:2200, height:1600 }, reducedMotion:'reduce', serviceWorkers:'block' })
  page.setDefaultTimeout(15000)
  const root = '.screening .showing'
  await page.route('**/*',route => {
    const u = new URL(route.request().url())
    if (u.origin !== base || route.request().method() !== 'GET') return route.abort()
    return route.continue()
  })
  const open = id => page.goto(base + '/moonlit-collection?card=' + id)
  // Export only the artwork. The card surface, live effects, foil and shadows remain runtime elements.
  const css = `
    .screening .projection-body { position:absolute; inset:125px auto auto 80px; padding:0; margin:0; }
    .screening .projection-body .views { width:864px; height:1296px; }
    .screening .views .showing { filter:none !important; width:864px !important; }
    .screening .showing :is(.tarot-holo-card,.card-surface) {
      transform:none !important; border:0 !important; border-radius:0 !important; box-shadow:none !important;
    }
    .screening .showing .card-surface > :not(.depth-layers) { visibility:hidden !important; }
    .screening .showing .depth-layers { opacity:1 !important; background:#111726; }`
  let total = 0
  for (const [i, card] of selections.entries()) {
    if (i === 0 || ids.length) {
      await open(card.id)
      await page.addStyleTag({ content:css })
    } else {
      await page.keyboard.press('ArrowRight')
    }
    await page.locator(root + ' [data-variant="' + card.id + '"]').waitFor()
    await page.getByRole('button',{name:'原画景深',exact:true}).click()
    const scene = page.locator(root + ' .depth-layers.ready[data-depth="' + card.id + '"]')
    await scene.waitFor({ timeout:30000 })
    assert.equal(await scene.locator('img').count(),5)
    const preview = await scene.screenshot({ type:'png', animations:'disabled' })
    assert.deepEqual([preview.readUInt32BE(16),preview.readUInt32BE(20)],[864,1296])
    const plate = await webp(preview)
    await writeFile(join(output,card.id + '.webp'),plate)
    total += plate.length
    console.log(card.id, plate.length)
  }
  console.log('Covers:', selections.length, 'bytes:', total)
} finally { await browser.close() }
