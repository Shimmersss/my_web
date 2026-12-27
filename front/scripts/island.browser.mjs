// Real Chrome + the local preview. Run --dev only against an isolated Vite server.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { albumKey, restore } from '../src/views/Island/album.js'
import { height, indexOf, item, width } from '../src/views/Island/world.js'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const home = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await home.text(), /src="\/@vite\/client"/)
else assert.equal(home.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')

const evidence = process.env.SHIMMER_ISLAND_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const issues = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const map = page => page.getByRole('application', { name: '海岛画布' })
const saved = page => page.evaluate(key => localStorage.getItem(key), albumKey)
const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

async function visit(w, h, context, full = false) {
  const mobile = w < 850
  const profile = context || await browser.newContext({
    viewport: { width: w, height: h }, reducedMotion: mobile ? 'reduce' : 'no-preference',
    isMobile: mobile, hasTouch: mobile, locale: 'zh-CN', colorScheme: w === 320 ? 'dark' : 'light'
  })
  const page = await profile.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => issues.push(e.message))
  page.on('console', msg => { if (['error', 'warning'].includes(msg.type())) issues.push(msg.text().slice(0, 220)) })
  page.on('request', r => {
    const url = new URL(r.url())
    if (!['blob:', 'data:'].includes(url.protocol) &&
      (url.origin !== base || !['GET', 'HEAD'].includes(r.method()))) issues.push(r.method() + ' ' + url.pathname)
  })
  await page.addInitScript(({ full, key }) => {
    const make = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    const alive = new Map()
    const ids = new WeakMap()
    let counter = 0
    URL.createObjectURL = blob => {
      const url = make(blob)
      if (blob.type === 'image/png') {
        if (!ids.has(blob)) ids.set(blob, ++counter)
        alive.set(url, ids.get(blob))
      }
      return url
    }
    URL.revokeObjectURL = url => { alive.delete(url); revoke(url) }
    window.currentIslandImages = () => [...alive.entries()]
    const draw = CanvasRenderingContext2D.prototype.drawImage
    window.islandFrames = 0
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.classList.contains('map')) window.islandFrames++
      return draw.apply(this, args)
    }
    if (full) {
      const store = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, value) {
        if (k === key) throw new DOMException('Full', 'QuotaExceededError')
        return store.call(this, k, value)
      }
    }
  }, { full, key: albumKey })
  await page.goto(base + '/island')
  await page.waitForFunction(() => window.islandFrames > 0)
  return page
}
async function check(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
  const state = await page.evaluate(() => ({
    main: document.querySelectorAll('main').length,
    titles: document.querySelectorAll('h1').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cut: [...document.querySelectorAll('.island button, .guest, .palette, .map, dialog[open]')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)
  }))
  assert.deepEqual(state, { main: 1, titles: 1, overflow: 0, cut: [] }, name + ' ' + JSON.stringify(state))
  if (evidence) await page.screenshot({
    path: path.join(evidence, name + '.png'), fullPage: !(await page.locator('dialog[open]').count())
  })
}
async function place(page, tool, x, y) {
  await button(page, tool).click()
  const box = await map(page).boundingBox()
  await map(page).click({ position: { x: (x + .5) / width * box.width, y: (y + .5) / height * box.height } })
}
async function download(page, locator) {
  const pending = page.waitForEvent('download')
  await locator.click()
  const file = await pending
  return readFile(await file.path())
}

async function puzzle(page, w) {
  const before = await saved(page)
  await button(page, '保存岛图').click()
  const image = page.locator('.island dialog img')
  await image.waitFor()
  const dimensions = await image.evaluate(async el => { await el.decode(); return [el.naturalWidth, el.naturalHeight] })
  assert.deepEqual(dimensions, [1440, 960])
  await check(page, 'preview-' + w)
  const [[original, id]] = await page.evaluate(() => window.currentIslandImages())
  if (w === 1440) {
    const data = await download(page, page.getByRole('link', { name: '下载 PNG' }))
    assert.equal(data.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], dimensions)
    assert.ok(data.length > 250000)
  }
  await button(page, '拼这座岛').click()
  await page.locator('.puzzle .piece:enabled').first().waitFor()
  assert.equal(await map(page).count(), 0)
  assert.equal(await page.locator('.puzzle .easel h2').innerText(), '我的海岛')
  const images = await page.evaluate(() => window.currentIslandImages())
  assert.equal(images.length, 1)
  assert.notEqual(images[0][0], original)
  assert.equal(images[0][1], id, 'The original PNG Blob must supply the puzzle')
  if (w === 1440) {
    // Returning before placing a single piece should never need confirmation.
    await button(page, '返回海岛').click()
    await map(page).waitFor()
    assert.deepEqual(await page.evaluate(() => window.currentIslandImages()), [])
    await button(page, '保存岛图').click()
    await button(page, '拼这座岛').click()
  }
  const piece = page.locator('.puzzle .piece:enabled').first()
  const target = await piece.getAttribute('data-piece')
  await piece.click()
  await page.locator('[data-slot="' + target + '"]').press('Enter')
  await page.locator('.cuts .fixed').first().waitFor()
  if (w === 1440) await check(page, 'island-in-puzzle')
  const active = await page.evaluate(() => window.currentIslandImages())
  await button(page, '返回海岛').click()
  await button(page, '继续使用').click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.cuts .fixed').count(), 1)
  assert.deepEqual(await page.evaluate(() => window.currentIslandImages()), active)
  await button(page, '返回海岛').click()
  await button(page, '离开').click()
  await map(page).waitFor()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  await frames(page)
  assert.equal(await saved(page), before)
  assert.ok(await button(page, '保存岛图').evaluate(el => document.activeElement === el))
  assert.deepEqual(await page.evaluate(() => window.currentIslandImages()), [])
  await check(page, 'returned-' + w)
}

async function desktop() {
  const page = await visit(1440, 900)
  await page.waitForFunction(() => window.islandFrames >= 3)
  await page.setViewportSize({ width: 1440, height: 300 })
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
  await frames(page)
  assert.ok(await map(page).evaluate(el => el.getBoundingClientRect().bottom < 0))
  const outOfView = await page.evaluate(() => window.islandFrames)
  await page.waitForTimeout(180)
  assert.equal(await page.evaluate(() => window.islandFrames), outOfView, 'Animation must stop off screen')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForFunction(before => window.islandFrames > before, outOfView)
  await button(page, '暂停动效').click()
  await check(page, 'desktop')
  const stopped = await page.evaluate(() => window.islandFrames)
  await frames(page)
  assert.equal(await page.evaluate(() => window.islandFrames), stopped)
  await map(page).press('2')
  await map(page).press('Space')
  assert.ok(restore(await saved(page)).altitude[indexOf(72, 48)] < 0)
  await map(page).press('Control+z')
  const baseMap = await saved(page)
  assert.ok(restore(baseMap).altitude[indexOf(72, 48)] > 0)
  await map(page).press('Control+Shift+z')
  assert.notEqual(await saved(page), baseMap)
  await button(page, '撤销').click()
  const box = await map(page).boundingBox()
  await page.mouse.move(box.x + box.width * .4, box.y + box.height * .4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .56, box.y + box.height * .56, { steps: 5 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await saved(page), baseMap, 'Escape cancels a whole in-progress stroke')

  await place(page, '造陆', 12, 87)
  await place(page, '造陆', 132, 62)
  await place(page, '风车', 72, 35)
  await place(page, '小屋', 84, 31)
  await place(page, '小屋', 107, 69)
  await button(page, '花田').click()
  await button(page, '大').click()
  await place(page, '花田', 72, 34)
  await place(page, '帆船', 40, 90)
  await place(page, '灯塔', 130, 61)
  assert.equal(await page.locator('.guest.here').count(), 4)
  const artwork = await saved(page)
  assert.equal(restore(artwork).objects[indexOf(130, 61)], item.beacon)
  await check(page, 'all-guests')
  await button(page, '涨潮').click()
  assert.equal(restore(await saved(page)).tide, 16)
  await button(page, '平潮').click()
  assert.equal(await saved(page), artwork)
  await button(page, '星夜').click()
  await check(page, 'lights')
  await puzzle(page, 1440)
  await button(page, '撤销').click()
  assert.equal(await saved(page), artwork)

  const file = await download(page, button(page, '导出存档'))
  assert.equal(file.toString(), artwork)
  const seed = page.locator('#island-seed')
  await seed.press('Enter')
  assert.equal(await saved(page), baseMap, 'Submitting the same seed restores its initial layout')
  await button(page, '撤销').click()
  assert.equal(await saved(page), artwork)
  await seed.fill('<img>')
  await seed.press('Enter')
  assert.match(await page.locator('.island .hint').innerText(), /种子限/)
  assert.equal(await saved(page), artwork)
  await seed.fill('月牙岛-17')
  await seed.press('Enter')
  const changed = await saved(page)
  assert.equal(restore(changed).seed, '月牙岛-17')
  const input = page.locator('input[type=file]')
  const upload = buffer => input.setInputFiles({ name: 'island.json', mimeType: 'application/json', buffer })
  await upload(Buffer.from('{"version":1,"seed":"<img>"}'))
  await page.locator('.file-note', { hasText: '未能识别' }).waitFor()
  await upload(Buffer.alloc(40001))
  await page.locator('.file-note', { hasText: '文件太大' }).waitFor()
  assert.equal(await saved(page), changed)
  await upload(file)
  await page.locator('.file-note', { hasText: '已载入' }).waitFor()
  assert.equal(await saved(page), artwork)
  await button(page, '撤销').click()
  assert.equal(await saved(page), changed)
  await button(page, '重做').click()
  await page.reload()
  await map(page).waitFor()
  assert.equal(await page.locator('.guest.here').count(), 4)
  assert.equal(await saved(page), artwork)
  const peer = await visit(1440, 900, page.context())
  await button(peer, '晚霞').click()
  const fromPeer = await saved(peer)
  await page.bringToFront()
  await page.locator('.conflict').waitFor()
  await button(page, '星夜').click()
  assert.equal(await saved(page), fromPeer, 'An old tab cannot overwrite newer edits')
  await button(page, '载入存档').click()
  assert.equal(await button(page, '晚霞').getAttribute('aria-pressed'), 'true')
  await page.getByRole('link', { name: '闪闪小站首页' }).click()
  await map(page).waitFor({ state: 'detached' })
  await frames(page)
  const ended = await page.evaluate(() => window.islandFrames)
  await frames(page)
  assert.equal(await page.evaluate(() => window.islandFrames), ended)
  await page.context().close()
  console.log('Desktop keyboard, terrain, four guests, tide, PNG to playable puzzle, JSON round trip, undo and tab conflicts passed')
}

async function mobile(w, h) {
  const page = await visit(w, h, null, w === 568)
  assert.equal(await button(page, '开启动效').count(), 1)
  await check(page, 'start-' + w)
  await button(page, '挖水').tap()
  await map(page).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await map(page).boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, fraction) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: fraction ? [{ x: box.x + box.width * fraction, y: box.y + box.height * .5 }] : []
  })
  await touch('touchStart', .31)
  await touch('touchMove', .47)
  await touch('touchEnd')
  if (w === 568) await page.locator('.warn', { hasText: '无法保存' }).waitFor()
  else {
    const changed = restore(await saved(page))
    for (let x = 45; x <= 66; x++) assert.ok(changed.altitude[indexOf(x, 48)] < 0)
  }
  await button(page, '撤销').tap()
  assert.ok(await button(page, '撤销').isDisabled())
  await button(page, '晚霞').tap()
  await puzzle(page, w)
  await page.context().close()
  console.log(w + '×' + h + ': touch, grouped undo, reduced motion, image and puzzle round trip passed')
}

try {
  await desktop()
  await mobile(390, 844)
  await mobile(320, 568)
  await mobile(568, 320)
  assert.deepEqual(issues, [], 'Unexpected external requests, errors or browser warnings')
} finally { await browser.close() }
