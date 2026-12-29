// Run against preview:local. All input is from this repo or a fresh browser
// profile. No user photos, accounts or external services are required.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const home = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await home.text(), /src="\/@vite\/client"/)
else assert.equal(home.headers.get('x-shimmer-preview'), 'local', 'Run preview:local first')

const evidence = process.env.SHIMMER_PUZZLE_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const problems = []
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
async function visit(width, height, mobile = false, context, failImage = false) {
  const profile = context ?? await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    locale: 'zh-CN', colorScheme: 'light', reducedMotion: mobile ? 'reduce' : 'no-preference'
  })
  const page = await profile.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', err => problems.push(err.message))
  let rejectedImage
  if (failImage) await page.route('**/bakery*.webp*', route => {
    if (rejectedImage || route.request().resourceType() !== 'image') return route.continue()
    rejectedImage = route.request().url()
    return route.abort()
  })
  page.on('console', msg => {
    if (rejectedImage && msg.location().url === rejectedImage && msg.text().includes('net::ERR_FAILED')) return
    if (['error', 'warning'].includes(msg.type())) problems.push(msg.text().slice(0, 220))
  })
  page.on('request', req => {
    const url = new URL(req.url())
    if (!['blob:', 'data:'].includes(url.protocol) && (url.origin !== base ||
      !['GET', 'HEAD'].includes(req.method()) || url.pathname.includes('untrusted'))) problems.push(req.method() + ' ' + url.pathname)
  })
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    const pending = new Set()
    window.activeImageURLs = () => pending.size
    URL.createObjectURL = blob => {
      const url = create(blob)
      if (blob.type.startsWith('image/')) pending.add(url)
      return url
    }
    URL.revokeObjectURL = url => { pending.delete(url); revoke(url) }
  })
  await page.goto(base + '/puzzle')
  if (failImage) {
    await button(page, '重新载入').click()
    assert.ok(rejectedImage)
  }
  await page.locator('.puzzle .piece:enabled,.puzzle .result').first().waitFor()
  return page
}
function button(page, name) { return page.getByRole('button', { name, exact: true }) }
async function check(page, name) {
  await page.locator('.table').waitFor()
  const state = await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const el = document.documentElement
    return {
      headings: document.querySelectorAll('h1').length,
      main: document.querySelectorAll('main').length,
      overflow: el.scrollWidth - el.clientWidth,
      clipped: [...document.querySelectorAll('.puzzle button:not(.piece), .tray, .easel header, .puzzle dialog')].filter(el =>
        el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.innerText, el.clientWidth, el.scrollWidth])
    }
  })
  assert.deepEqual(state, { headings: 1, main: 1, overflow: 0, clipped: [] }, name + ' ' + JSON.stringify(state))
  if (evidence) await page.screenshot({
    path: path.join(evidence, name + '.png'),
    fullPage: !(await page.locator('.puzzle dialog[open]').count()), animations: 'disabled'
  })
}

const first = page => page.locator('.piece:enabled').first()
const idOf = async piece => Number(await piece.getAttribute('data-piece'))
const cell = (page, id) => page.locator('[data-slot="' + id + '"]')
const countDone = page => page.locator('.cuts .fixed').count()
const saved = (page, key = 'bakery.12') => page.evaluate(k => JSON.parse(localStorage.getItem('shimmer.puzzle.v1.' + k)), key)
const snapshot = page => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('shimmer.puzzle.')))
async function tapPiece(page, touch = false) {
  const spec = first(page)
  const id = await idOf(spec)
  const before = await countDone(page)
  const press = touch ? 'tap' : 'click'
  await spec[press]()
  await cell(page, id)[press]()
  assert.equal(await countDone(page), before + 1)
}

async function stay(page) {
  const before = await countDone(page)
  await page.locator('.identity').click()
  await page.locator('.n-dialog').filter({ hasText: '未拼完的拼图' }).waitFor()
  await button(page, '继续使用').click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.equal(new URL(page.url()).pathname, '/puzzle')
  assert.equal(await countDone(page), before)
}

async function drag(page, touch = false) {
  const piece = first(page)
  const height = (await page.locator('.tray').boundingBox()).height
  const id = await idOf(piece)
  const before = await countDone(page)
  await page.locator('.board').evaluate(node => node.scrollIntoView({ block: 'start' }))
  const center = async el => {
    const { x, y, width, height } = await el.boundingBox()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const from = await center(piece)
  const to = await center(cell(page, id))
  if (touch) {
    const session = await page.context().newCDPSession(page)
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', [from])
    for (const p of [.08, .4, .8, 1]) {
      await send('touchMove', [{ x: from.x * (1-p) + to.x * p, y: from.y * (1-p) + to.y * p }])
    }
    await page.locator('.ghost').waitFor()
    await send('touchEnd', [])
    await session.detach()
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 12 })
    await page.locator('.ghost').waitFor()
    if (evidence) await page.screenshot({ path: path.join(evidence, 'drag.png') })
    await page.mouse.up()
  }
  await page.locator('.ghost').waitFor({ state: 'detached' })
  assert.equal(await countDone(page), before + 1)
  assert.equal((await page.locator('.tray').boundingBox()).height, height, 'Start of play must not shift tray rows')
  await page.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}))
}

async function dragFromOffscreen(page) {
  const tile = page.locator('[data-piece="0"]')
  await tile.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const { x, y, width, height } = await tile.boundingBox()
  assert.ok((await page.locator('.board').boundingBox()).y < -60)
  const session = await page.context().newCDPSession(page)
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', [{ x: x + width/2, y: y + height/2 }])
  await send('touchMove', [{ x: 88, y: 24 }])
  await page.waitForFunction(() => document.querySelector('.board').getBoundingClientRect().top > -2)
  const slot = await cell(page, 0).boundingBox()
  await send('touchMove', [{ x: slot.x + slot.width/2, y: slot.y + slot.height/2 }])
  await send('touchEnd', [])
  await session.detach()
  assert.equal(await countDone(page), 1)
}

async function hitCurvedTab(page) {
  // Choose the projecting tab across the first interior vertical seam.
  const { x, y, id } = await page.locator('.cut').first().evaluate(path => {
    const [w, h] = [1260 / 4, 840 / 3]
    const right = path.isPointInFill(new DOMPoint(1.1 * w, .5 * h))
    const point = new DOMPoint((right ? 1.1 : .9) * w, .5 * h).matrixTransform(path.getScreenCTM())
    return { x: point.x, y: point.y, id: right ? 0 : 1 }
  })
  await page.locator('[data-piece="' + id + '"]').click()
  await page.mouse.click(x, y)
  assert.equal(await countDone(page), 1, 'Tapping a projecting tab must use the curved outline')
}

try {
  const page = await visit(1440, 900)
  await check(page, 'desktop')
  await drag(page)
  const another = first(page)
  const id = await idOf(another)
  const wrong = Number(await page.locator('.piece').nth(1).getAttribute('data-piece'))
  await another.click()
  await cell(page, wrong).click()
  await page.locator('.cuts .wrong').waitFor()
  assert.equal(await countDone(page), 1)
  await button(page, '提示').click()
  assert.equal(await page.locator('.cuts .wrong').count(), 0)
  await check(page, 'hint')
  await cell(page, id).click()
  await button(page, '暂停计时').click()
  const pausedAt = await page.getByRole('timer').innerText()
  await page.waitForTimeout(1150)
  assert.equal(await page.getByRole('timer').innerText(), pausedAt)
  await button(page, '继续拼图').click()
  await button(page, '原图').click()
  await page.keyboard.press('Escape')
  await button(page, '原图').waitFor()
  await button(page, '底图').click()
  await page.locator('.board.plain').waitFor()
  await button(page, '底图').click()
  await button(page, '换幅风景').click()
  await check(page, 'album')
  await page.keyboard.press('Escape')
  await page.reload()
  await first(page).waitFor()
  assert.equal(await countDone(page), 2)
  const game = await saved(page)
  assert.equal(game.misses, 1)
  assert.equal(game.hints, 1)
  console.log('Actual drag, mismatch, hint, pause, preview, and restored progress passed')

  const other = await visit(1440, 900, false, page.context())
  await tapPiece(page)
  await tapPiece(page)
  const beforeConflict = await saved(page)
  await tapPiece(other)
  await button(other, '载入最新进度').click()
  assert.equal(await countDone(other), 4)
  assert.deepEqual(await saved(page), beforeConflict)
  await other.close()
  await button(page, '重来').click()
  await page.locator('.n-dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.equal(await countDone(page), 4)
  await button(page, '重来').click()
  await button(page, '重新开始').click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.equal(await countDone(page), 0)
  await hitCurvedTab(page)
  console.log('Two real tabs, stale writes, cancel, explicit restart and curved hit testing passed')

  await button(page, '6 块').click()
  await first(page).waitFor()
  await first(page).press('Enter')
  await page.keyboard.press('Escape')
  assert.equal(await first(page).evaluate(el => el === document.activeElement), true)
  await page.waitForFunction(() => document.querySelector('.time').innerText.trim() !== '00:00')
  for (let i = 0; i < 6; i++) {
    const selected = page.locator('.piece:focus')
    const slot = await idOf(selected)
    await page.keyboard.press('Enter')
    const cursor = Number(await page.locator('[data-slot]:focus').getAttribute('data-slot'))
    const dx = (slot % 3) - (cursor % 3)
    const dy = Math.floor(slot / 3) - Math.floor(cursor / 3)
    for (let j = 0; j < Math.abs(dx); j++) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft')
    for (let j = 0; j < Math.abs(dy); j++) await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp')
    await page.keyboard.press('Enter')
    assert.equal(await countDone(page), i + 1)
  }
  await page.locator('.puzzle .result').waitFor()
  await check(page, 'keyboard-win')
  const best = (await saved(page, 'bakery.6')).best
  assert.ok(best > 0)
  await page.reload()
  await button(page, '再来一局').click()
  await first(page).waitFor()
  assert.equal((await saved(page, 'bakery.6')).best, best)
  console.log('Keyboard-only completion, saved best and fresh cuts passed')

  await button(page, '切换到深色模式').click()
  await page.locator('html.dark').waitFor()
  await button(page, '换幅风景').click()
  await page.getByText('已收集 1 / 24 枚', { exact: false }).waitFor()
  await page.getByRole('button', { name: /初雪来信/ }).click()
  await button(page, '35 块').click()
  await first(page).waitFor()
  await button(page, '下一盘').click()
  await button(page, '只看边缘').click()
  await button(page, '重新排列剩余拼块').click()
  for (let i = 0; i < 35; i++) {
    if (i === 19) await check(page, 'winter-35')
    await tapPiece(page)
  }
  await page.locator('.puzzle .result').waitFor()
  await check(page, 'winter-win')
  console.log('Dark palette, 35-piece completion through filtering and trays passed')

  await button(page, '12 块').click()
  await first(page).waitFor()
  await button(page, '用自己的照片').click()
  const picker = page.locator('input[aria-label="选择拼图照片"]')
  await picker.setInputFiles({ name: 'invalid.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg><image href="/untrusted"/></svg>') })
  await page.getByRole('alert').filter({ hasText: '格式' }).waitFor()
  await picker.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(12*1024*1024+1) })
  await page.getByRole('alert').filter({ hasText: '12 MB' }).waitFor()
  await picker.setInputFiles({ name: 'damaged.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255,216,255,0]) })
  await page.getByRole('alert').filter({ hasText: '无法读取' }).waitFor()
  const before = await snapshot(page)
  const photo = await readFile(new URL('../src/assets/images/station/day.webp', import.meta.url))
  const pick = () => picker.setInputFiles({ name: 'my-private-picture.webp', mimeType: 'image/webp', buffer: photo })
  await pick()
  await page.getByRole('slider').fill('82')
  await check(page, 'photo-crop')
  await button(page, '用这张拼').click()
  await page.getByRole('heading', { name: '我的照片' }).waitFor()
  assert.deepEqual(await page.locator('.board image').evaluate(async node => {
    const image = new Image()
    image.src = node.href.baseVal
    await image.decode()
    return [image.naturalWidth, image.naturalHeight, image.src.startsWith('blob:')]
  }), [1260, 840, true])
  await tapPiece(page)
  const closePrompt = page.waitForEvent('dialog').then(async dialog => {
    const type = dialog.type()
    await dialog.dismiss()
    assert.equal(type, 'beforeunload')
  })
  await Promise.all([closePrompt, page.close({ runBeforeUnload: true })])
  assert.equal(await countDone(page), 1)
  await button(page, '24 块').click()
  await first(page).waitFor()
  await stay(page)
  await tapPiece(page)
  await button(page, '12 块').click()
  await first(page).waitFor()
  assert.equal(await countDone(page), 1)
  await button(page, '用自己的照片').click()
  await pick()
  await button(page, '替换并开始').click()
  await first(page).waitFor()
  assert.equal(await countDone(page), 0)
  assert.equal(await page.evaluate(() => window.activeImageURLs()), 1)
  assert.deepEqual(await snapshot(page), before)
  await page.locator('.identity').click()
  await page.locator('.puzzle').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => window.activeImageURLs()), 0)
  await page.close()
  console.log('Photo validation, crop, close/leave protection, replacement, isolation and URL cleanup passed')

  for (const [width,height] of [[390,844], [320,568]]) {
    const mobile = await visit(width,height,true)
    await check(mobile, 'touch-' + width)
    await drag(mobile,true)
    await tapPiece(mobile,true)
    await button(mobile, '换幅风景').tap()
    await check(mobile,'album-' + width)
    await button(mobile, '关闭风景册').tap()
    await button(mobile, '24 块').tap()
    await first(mobile).waitFor()
    for (let i = 0; i < 24; i++) {
      if (i === 8) {
        await mobile.setViewportSize({width:height,height:width})
        await check(mobile, 'rotated-' + width)
        await mobile.setViewportSize({width,height})
      }
      await tapPiece(mobile,true)
    }
    await check(mobile, 'touch-win-' + width)
    await mobile.close()
    console.log(width + 'px touch drag, tap, rotation, reduced motion and 24-piece completion passed')
  }
  const landscape = await visit(568, 320, true)
  await dragFromOffscreen(landscape)
  await landscape.close()
  console.log('Short landscape touch drag auto-scroll passed')

  // Explicit fault injection for image/network errors and blocked storage.
  const failures = await browser.newContext({ viewport: { width: 1280, height: 850 } })
  await failures.addInitScript(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('shimmer.puzzle.')) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  const recovered = await visit(1280, 850, false, failures, true)
  await tapPiece(recovered)
  await recovered.getByText('当前浏览器无法保存进度', { exact: false }).waitFor()
  await button(recovered, '24 块').click()
  await button(recovered, '12 块').click()
  await first(recovered).waitFor()
  assert.equal(await countDone(recovered), 1)
  assert.deepEqual(await snapshot(recovered), [])
  await stay(recovered)
  await recovered.locator('.identity').click()
  await button(recovered, '离开').click()
  await recovered.locator('.puzzle').waitFor({ state: 'detached' })
  await failures.close()
  console.log('Failed image retry, blocked storage, cancel and explicit leave passed')
  assert.deepEqual(problems, [])
  console.log('No JavaScript faults, user data requests, third-party requests or remote writes')
} finally { await browser.close() }
