// Real DOM, image decoding and object URL teardown. Only the loopback preview is allowed.
// --originals also reads the separate high-resolution art set, about 777 MB on loopback.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { moonlitCards } from '../src/data/moonlitDeck.js'

const { chromium } = createRequire(new URL('../../backen/package.json',import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4175)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const probe = await fetch(base + '/', { method:'HEAD', redirect:'error' })
assert.equal(probe.headers.get('x-shimmer-preview'), 'local')
const url = base + '/moonlit-collection?card='
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'})
const errors = []
try {
  const page = await browser.newPage({viewport:{width:1180,height:800},reducedMotion:'no-preference',serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const button = name => page.getByRole('button', {name, exact:true})
  const paths = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {
    const u = new URL(req.url())
    if (['data:', 'blob:'].includes(u.protocol)) return
    if (u.origin !== base || !['HEAD','GET'].includes(req.method())) errors.push('unexpected request ' + u.pathname)
    paths.push(u.pathname)
  })
  await page.addInitScript(() => {
    const live = new Map(), add = URL.createObjectURL, remove = URL.revokeObjectURL
    window.layerUsage = { live, added:0, removed:0 }
    URL.createObjectURL = function (item) {
      const key = add.call(this,item)
      if (item?.type?.startsWith('image/')) {
        live.set(key, item.type)
        window.layerUsage.added++
      }
      return key
    }
    URL.revokeObjectURL = function (key) {
      if (live.delete(key)) window.layerUsage.removed++
      return remove.call(this,key)
    }
  })
  await page.goto(url + moonlitCards[0].id)
  const used = async () => page.evaluate(() => {
    const { added, removed, live } = window.layerUsage
    return [added, removed, live.size]
  })
  const expectLayers = async (id, preset) => {
    const selector = '.showing .depth-layers.ready[data-depth="' + id + '"][data-quality="' + preset + '"]'
    await page.locator(selector).waitFor({timeout:25000})
    const rendered = await page.locator(selector).evaluate(node => {
      const {live} = window.layerUsage
      const images = [...node.querySelectorAll('img')]
      return [
        images.length,live.size,...images.map(img => [live.get(img.src),img.naturalWidth,img.naturalHeight])
      ]
    })
    const ink = ['image/png',1024,1536]
    const art = preset === 'original' ? ink : ['image/webp',864,1296]
    assert.deepEqual(rendered, [5,5,art,art,ink,art,art], id)
  }
  await button('沉浸观赏').click()
  for (const [index,card] of moonlitCards.entries()) {
    await expectLayers(card.id,'webp')
    if (index % 10 === 9) console.log('Lightweight sets decoded:',index+1,'[created, released, live]',await used())
    await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('f')
  await page.locator('.commentary').waitFor()
  assert.deepEqual(await used(),[550,550,0])
  assert.equal(paths.filter(p => /card-config\.json$|assets\/(?!lineart)\w+\.png$/.test(p) && p.startsWith('/tarot/flashcards/')).length,0)

  if (process.argv.includes('--originals')) {
    for (const [index,card] of moonlitCards.entries()) {
      await button('原画景深').click()
      await expectLayers(card.id,'original')
      await page.keyboard.press('ArrowRight')
      if (index % 10 === 9) console.log('Original sets decoded:',index+1)
    }
    await page.locator('.showing [data-variant="' + moonlitCards[0].id + '"]').waitFor()
    assert.deepEqual(await used(),[1100,1100,0])
  }

  // Interrupt the current painting after the first network request. The late
  // response must neither cover the next work nor leak an object URL.
  let entered, release
  const waiting = new Promise(r => {entered = r})
  const held = new Promise(r => {release = r})
  await page.route('**/depth/' + moonlitCards[0].id + '/background.webp', async route => {
    entered()
    await held
    await route.continue().catch(() => {})
  },{times:1})
  await button('沉浸观赏').click()
  await Promise.race([waiting,page.waitForTimeout(5200).then(() => {throw new Error('interception not reached')})])
  await page.keyboard.press('ArrowRight')
  await expectLayers(moonlitCards[1].id,'webp')
  release()
  await page.waitForTimeout(320)
  await expectLayers(moonlitCards[1].id,'webp')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('.depth-layers').waitFor({state:'detached'})
  const [added, removed, alive] = await used()
  assert.equal(added,removed)
  assert.equal(alive,0)
  const start = paths.length
  await page.keyboard.press('ArrowRight')
  await page.locator('.showing [data-variant="' + moonlitCards[2].id + '"]').waitFor()
  await page.waitForTimeout(900)
  assert.equal(paths.slice(start).some(p => p.includes('/depth/') || p.endsWith('/assets/lineart.png')),false)
  assert.deepEqual(errors,[])
  console.log('PASS changing card mid-load and reduced motion. Total issued:',added,'released:',removed,'live:',alive)
} finally { await browser.close() }
