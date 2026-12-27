// Read-only verification on the integrated preview. The private browser has no credentials.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createRequire } from 'node:module'
import { moonlitCards } from '../src/data/moonlitDeck.js'
import { scores } from '../src/components/moon/effects/scores.js'

const { chromium } = createRequire(new URL('../../backen/package.json',import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4175)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const probe = await fetch(base + '/', { method:'HEAD', redirect:'error' })
assert.equal(probe.headers.get('x-shimmer-preview'), 'local')
const dir = process.env.SHIMMER_MOON_EVIDENCE && resolve(process.env.SHIMMER_MOON_EVIDENCE)
if (dir) {
  assert.ok(dir.split(/[\\/]/).includes('.run'))
  await mkdir(dir, { recursive:true })
}
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'})
const errors = []
try {
  const context = await browser.newContext({ viewport:{ width:1440, height:940 }, reducedMotion:'no-preference', serviceWorkers:'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const url = base + '/moonlit-collection'
  const byLabel = name => page.getByRole('button', { name, exact:true })
  const checkLayout = async label => {
    await page.waitForFunction(() => document.fonts.status === 'loaded')
    const state = await page.evaluate(() => {
      const root = document.querySelector('dialog[open]') || document.documentElement
      return [
        document.querySelectorAll('main').length,document.querySelectorAll('h1').length,
        document.documentElement.scrollWidth - innerWidth, root.scrollWidth - root.clientWidth,
        ...[...root.querySelectorAll('button,input,a')].filter(el => {
          if (!el.getClientRects().length || el.matches('.skip-link')) return false
          const box = el.getBoundingClientRect()
          return box.right > innerWidth + 2 || box.left < -2
        }).map(el => el.getAttribute('aria-label') || el.textContent.trim())
      ]
    })
    assert.deepEqual(state, [1,1,0,0], label)
    if (dir) await page.screenshot({path:join(dir, label + '.jpg'), quality:90})
  }
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(base + '/')) errors.push('unexpected origin')
    if (req.method() !== 'GET' && req.method() !== 'HEAD') errors.push('unexpected write')
  })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname) })
  await page.goto(url + '?card=major-00-theme-01')
  const selector = '.screening .showing'
  const assertFrame = async card => {
    await page.waitForFunction(({ selector, id, title, src }) => {
      const el = document.querySelector(selector)
      const art = el?.querySelector('img.tarot-art')
      const film = el?.querySelector('canvas.card-movement')
      return el?.querySelector('.tarot-holo-card')?.dataset.variant === id && art?.naturalWidth === 864 &&
        art.currentSrc.endsWith('/tarot/cinema/plates/' + id + '.webp') && art.naturalHeight === 1296 &&
        art.getAttribute('src') === src && film?.dataset.effect === title && film?.width > 0 &&
        film.getContext('2d').getImageData(0,0,film.width,film.height).data.some((value,i) => i % 4 === 3 && value > 12)
    }, { selector, id:card.id, title:scores.get(card.id).label, src:card.image })
    assert.equal(new URL(page.url()).searchParams.get('card'), card.id)
  }
  for (const [i, card] of moonlitCards.entries()) {
    await assertFrame(card)
    if (i === 0) {
      const paths = await page.evaluate(() => performance.getEntriesByType('resource')
        .map(resource => new URL(resource.name).pathname))
      assert.deepEqual(paths.filter(name => name.startsWith('/tarot/cinema/plates/')),
        ['/tarot/cinema/plates/' + card.id + '.webp'], 'Load the selected print once')
      assert.equal(paths.some(name => /^\/tarot\/(?:cinema\/depth|flashcards\/v\d+)\//.test(name)), false)
      assert.equal(paths.some(name => name.startsWith('/tarot/cinema/thumbs/') &&
        !name.startsWith('/tarot/cinema/thumbs/' + card.cardId + '-theme-')), false, 'Avoid the hidden wall')
    }
    if (dir && process.argv.includes('--plates')) {
      await page.locator(selector).screenshot({path:join(dir,card.id + '.jpg'), quality:90, animations:'disabled'})
    }
    if ((i + 1) % 10 === 0) console.log('Canvas + original cover + deep link:', i + 1)
    await page.keyboard.press('ArrowRight')
  }
  await assertFrame(moonlitCards[0])
  const activeTheme = page.locator('.theme-strip [aria-pressed=true]')
  await activeTheme.focus()
  for (const [key, i] of [['ArrowDown',5],['ArrowRight',6],['ArrowLeft',5],['ArrowUp',0]]) {
    await page.keyboard.press(key)
    await assertFrame(moonlitCards[i])
    assert.ok(await activeTheme.evaluate(el => el === document.activeElement))
  }
  // Delay a permission denial without reading or writing the system clipboard.
  // Move away and back to the same card before the first request rejects.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable:true,
      value:{ writeText: () => new Promise((_, reject) => {
        window.denyCopy = () => reject(new DOMException('Denied', 'NotAllowedError'))
      }) }
    })
  })
  await byLabel('复制链接').click()
  await page.keyboard.press('ArrowRight')
  await assertFrame(moonlitCards[1])
  await page.keyboard.press('ArrowLeft')
  await assertFrame(moonlitCards[0])
  await page.evaluate(() => window.denyCopy())
  const manual = page.getByRole('textbox', { name:'请手动复制牌面链接' })
  assert.equal(await manual.count(),0)
  await byLabel('复制链接').click()
  await page.evaluate(() => window.denyCopy())
  await manual.waitFor()
  assert.equal(await manual.inputValue(), url + '?card=' + moonlitCards[0].id)
  assert.ok(await manual.evaluate(el => el === document.activeElement && el.selectionEnd === el.value.length))
  await page.evaluate(() => { delete navigator.clipboard; delete window.denyCopy })
  await activeTheme.focus()
  await page.keyboard.press('ArrowLeft')
  await assertFrame(moonlitCards.at(-1))
  assert.equal(await manual.count(),0)
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({state:'detached'})
  assert.equal(page.url(), url)
  await page.getByRole('searchbox').fill('鲸背云航')
  await page.locator('.library-tile').click()
  await assertFrame(moonlitCards[1])
  await byLabel('留在选集').click()
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox').fill('')
  await byLabel('本机选集').click()
  assert.equal(await page.locator('.library-tile').count(), 1)
  const tab = await page.context().newPage()
  await tab.goto(url + '?card=major-19-theme-02')
  await tab.getByRole('button', { name:'留在选集', exact:true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.library-tile').length === 2)
  await tab.close()
  await byLabel('放映我的选集').click()
  await assertFrame(moonlitCards[1])
  await byLabel('停止放映').click()
  await page.keyboard.press('ArrowLeft')
  await assertFrame(moonlitCards[96])
  await page.keyboard.press('ArrowLeft')
  await assertFrame(moonlitCards[1])
  await page.keyboard.press('Escape')
  await page.locator('.commentary').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({state:'detached'})
  await page.locator('.library-tile').first().press('Enter')
  await byLabel('移出选集').click()
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({state:'detached'})
  assert.equal(await page.locator('.library-tile').count(),1)
  assert.ok(await byLabel('本机选集').evaluate(el => el === document.activeElement))
  await byLabel('全部').click()
  assert.equal(await page.locator('.library-tile').count(),22)

  for (const [width,height] of [[1440,940],[1024,768],[820,780],[720,930],[390,844],[320,650]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(() => window.scrollTo(0,0))
    await page.waitForTimeout(320)
    await checkLayout('gallery-' + width)
    await byLabel('进入展厅').click()
    await page.locator('.showing canvas').waitFor()
    await page.waitForTimeout(750)
    await checkLayout('exhibit-' + width)
    await byLabel('沉浸观赏').click()
    await page.locator('.marquee').waitFor()
    await page.waitForTimeout(1010)
    await checkLayout('immersive-' + width)
    await page.keyboard.press('f')
    await page.locator('.commentary').waitFor()
    const depth = page.getByRole('button',{name:/^(原画|分层)景深$/})
    if (process.argv.includes('--depth') && [390,1440].includes(width)) {
      await depth.click()
      await page.locator('.showing .depth-layers.ready').waitFor({timeout:30000})
      await page.waitForTimeout(750)
      await checkLayout('depth-' + width)
      await depth.click()
      assert.equal(await page.locator('.depth-layers').count(),0)
    }
    await byLabel('同牌对照').click()
    await page.locator('.views figure:nth-of-type(2) canvas').waitFor()
    await page.waitForTimeout(770)
    assert.equal(await page.locator('.views canvas').count(), 2)
    await checkLayout('compare-' + width)
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').waitFor({state:'detached'})
    assert.equal(page.url(),url)
  }
  await byLabel('月下动态效果').click()
  await page.locator('.card-movement').waitFor({state:'detached'})
  await byLabel('进入展厅').click()
  await page.locator('.showing img').first().waitFor()
  assert.equal(await page.locator('.card-movement').count(),0)
  await page.keyboard.press('Escape')
  await byLabel('月下动态效果').click()
  await page.locator('.card-movement').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('.card-movement').waitFor({state:'detached'})
  assert.ok(await byLabel('月下动态效果').isDisabled())
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.locator('.card-movement').waitFor()
  await page.route('**/plates/major-00-theme-01.webp', route => route.abort('failed'),{times:1})
  await page.goto(url + '?card=major-00-theme-01')
  await page.waitForFunction(() => {
    const art = document.querySelector('.showing img.tarot-art')
    return art?.naturalWidth > 0 && art.currentSrc.endsWith('/covers/major-00-theme-01.jpg')
  })
  assert.equal(await page.locator('.showing canvas.card-movement').count(),1)
  assert.deepEqual(errors,[])
  console.log('PASS gallery, 110 HD plates and fallback, prev/next wrap, keyword, cross-tab selection and projection, six viewports, comparison, reduced motion, no external requests')
} finally {
  await browser.close()
}
