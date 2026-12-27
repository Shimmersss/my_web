// Optional WebKit rendering gate. Use the same PLAYWRIGHT_BROWSERS_PATH as
// the backen Playwright installation. Individual game scripts cover gameplay.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { webkit } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const root = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.ok((await root.text()).includes('src="/@vite/client"'))
else assert.equal(root.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')

const evidence = process.env.SHIMMER_WEBKIT_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const surfaces = [
  ['post-game', '.sea-post .scene > svg', 1000 / 562],
  ['puzzle', '.puzzle .places', 3 / 2],
  ['observatory', '.observatory .dial canvas', 1],
  ['chess', '.chess .squares', 1],
  ['island', '.island canvas.map', 3 / 2]
]

async function geometry(surface, ratio, name) {
  const main = surface.page().getByRole('main')
  assert.equal(await main.getByRole('img', { name: '', exact: true }).count(), 0, name + ' has unnamed images')
  const state = await surface.evaluate(async node => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const root = document.documentElement
    const rect = node.getBoundingClientRect()
    const all = selector => [...document.querySelectorAll(selector)]
    const failures = []
    if (root.scrollWidth > root.clientWidth) failures.push('horizontal overflow')
    if (all('h1').length !== 1 || all('main').length !== 1) failures.push('page landmarks')
    if (rect.left < -1 || rect.right > root.clientWidth + 1 || rect.width < 240) failures.push('surface bounds')
    if (node instanceof HTMLCanvasElement) {
      const sample = document.createElement('canvas').getContext('2d')
      sample.drawImage(node, 0, 0, 1, 1)
      if (!sample.getImageData(0, 0, 1, 1).data[3]) failures.push('unpainted canvas')
    }
    // A percentage-height grid inside a padded square used to cover the player.
    if (node.matches('.chess .squares')) {
      const bottom = document.querySelector('.chess .player.bottom').getBoundingClientRect()
      const labels = all('.chess .file')
      if (labels.length !== 8 || labels.some(el => el.getBoundingClientRect().bottom > bottom.top)) {
        failures.push('chess coordinates overlap player')
      }
    }
    return { width: rect.width, height: rect.height, failures }
  })
  assert.deepEqual(state.failures, [], name + ' ' + JSON.stringify(state))
  assert.ok(Math.abs(state.width - state.height * ratio) < 2, name + ' distorted ' + JSON.stringify(state))
}

// The delivery animation used to scale the SVG translation as well as the
// heart. An end-state screenshot cannot detect the clipped frames.
async function delivery(page, press, name) {
  await page.locator('.sea-post .send')[press]()
  const heart = await page.waitForFunction(() => document.querySelector('.scene.sent .arrived'))
  const overflow = await heart.evaluate(async node => {
    const svg = node.ownerSVGElement
    const deadline = performance.now() + 1500
    let worst = 0
    do {
      const frame = svg.getBoundingClientRect()
      const heart = node.getBoundingClientRect()
      worst = Math.max(worst, frame.left - heart.left, frame.top - heart.top,
        heart.right - frame.right, heart.bottom - frame.bottom)
      await new Promise(resolve => requestAnimationFrame(resolve))
    } while (performance.now() < deadline && node.getAnimations().some(a => a.playState === 'running'))
    return worst
  })
  await heart.dispose()
  assert.ok(overflow < 1, name + ' heart clipped by ' + overflow.toFixed(1) + 'px')
}

const faults = []
const browser = await webkit.launch()
try {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
    const mobile = width < 800
    const press = mobile ? 'tap' : 'click'
    const context = await browser.newContext({
      viewport: { width, height }, locale: 'zh-CN', colorScheme: 'light', hasTouch: mobile,
      isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1, reducedMotion: width === 320 ? 'reduce' : 'no-preference'
    })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', e => faults.push(e.message))
    page.on('console', msg => {
      if (['warning', 'error'].includes(msg.type())) faults.push(msg.text().slice(0, 200))
    })
    page.on('request', req => {
      const url = new URL(req.url())
      if (!['blob:', 'data:'].includes(url.protocol) && (url.origin !== base || !['GET', 'HEAD'].includes(req.method()))) {
        faults.push(req.method() + ' ' + url.pathname)
      }
    })
    for (const [route, selector, ratio] of surfaces) {
      const name = route + '-' + width
      await page.goto(base + '/' + route)
      const surface = page.locator(selector)
      await surface.waitFor()
      await geometry(surface, ratio, name + ' light')
      await page.getByRole('button', { name: '切换到深色模式' })[press]()
      await page.locator('html.dark').waitFor()
      if (route === 'post-game') await delivery(page, press, name)
      await geometry(surface, ratio, name + ' dark')
      if (evidence) await page.screenshot({ path: join(evidence, name + '.png'), scale: 'css', fullPage: true })
      await page.getByRole('button', { name: '切换到浅色模式' })[press]()
      await page.locator('html:not(.dark)').waitFor()
      assert.deepEqual(faults, [], name + ' ' + JSON.stringify(faults))
    }
    await context.close()
    console.log('WebKit ' + browser.version() + ' · ' + width + 'px · all five leisure views passed')
  }
} finally {
  await browser.close()
}
