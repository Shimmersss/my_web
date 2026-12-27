// Run against preview:local, or use --dev for an isolated Vite server.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { dailyMail, dailyKey } from '../src/views/PostGame/daily.js'
import { scoreKey, route } from '../src/views/PostGame/route.js'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const response = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await response.text(), /src="\/@vite\/client"/)
else assert.equal(response.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')

const evidence = process.env.SHIMMER_POST_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const faults = []
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const launch = page => page.locator('.sea-post .send').click()
const stop = (page, i) => page.locator('.sea-post .stop').nth(i).click()
const saved = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
const scene = page => page.getByRole('group', { name: '海湾投递场' })
const setAim = async (page, { angle, power }) => {
  await page.locator('#mail-angle').fill(String(angle))
  await page.locator('#mail-power').fill(String(power))
}

async function checkLayout(page) {
  const layout = await page.evaluate(async () => {
    await document.fonts.ready
    const root = document.documentElement
    return {
      overflow: root.scrollWidth - root.clientWidth,
      h1: document.querySelectorAll('h1').length,
      main: document.querySelectorAll('main').length,
      cut: [...document.querySelectorAll('.sea-post button, .letter, .itinerary, .title-row, .game, dialog[open]')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)
    }
  })
  assert.deepEqual(layout, { overflow: 0, h1: 1, main: 1, cut: [] })
}
async function screenshot(page, name) {
  if (!evidence) return
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: path.join(evidence, name + '.png'), fullPage: true })
}
async function visit(width, height, options = {}) {
  const mobile = width < 850
  const context = options.peer ? options.peer.context() : await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale: 'zh-CN',
    reducedMotion: mobile || options.reduce ? 'reduce' : 'no-preference', colorScheme: options.dark ? 'dark' : 'light'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => faults.push(error.message))
  page.on('console', msg => { if (['error', 'warning'].includes(msg.type())) faults.push(msg.text().slice(0, 200)) })
  page.on('request', req => {
    const url = new URL(req.url())
    if (['blob:', 'data:'].includes(url.protocol)) return
    if (url.origin !== base || !['GET', 'HEAD'].includes(req.method())) faults.push(req.method() + ' ' + url.pathname)
  })
  if (options.clock) await page.clock.setFixedTime(new Date(options.clock))
  if (options.noStorage) {
    // Only these two keys fail; the rest of the site keeps normal storage.
    await page.addInitScript(keys => {
      const save = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (keys.includes(name)) throw new DOMException('Full', 'QuotaExceededError')
        return save.call(this, name, value)
      }
    }, [scoreKey, dailyKey])
  }
  await page.goto(base + '/post-game')
  await scene(page).waitFor()
  await checkLayout(page)
  assert.equal(await page.locator('.sea-post .stop').count(), 12)
  return page
}

async function checkArrival(page, targetX) {
  // Seek the real CSS keyframes, including the overshoot, without relying on
  // how many frames the browser can paint while other tests are running.
  const animation = await page.waitForFunction(() => {
    const group = document.querySelector('.scene .arrived')
    const motion = group?.getAnimations()[0]
    if (!motion) return false
    motion.pause()
    const duration = motion.effect.getTiming().duration
    const svg = group.ownerSVGElement
    const frame = svg.getBoundingClientRect()
    const unit = svg.viewBox.baseVal.width / frame.width
    const samples = []
    for (let step = 0; step <= 30; step++) {
      motion.currentTime = duration * step / 30
      const heart = group.querySelector('path').getBoundingClientRect()
      const bounds = group.getBoundingClientRect()
      samples.push({
        t: Math.round(motion.currentTime), x: (heart.left + heart.width / 2 - frame.left) * unit,
        width: heart.width, clipped: bounds.left < frame.left || bounds.right > frame.right ||
          bounds.top < frame.top || bounds.bottom > frame.bottom
      })
    }
    motion.finish()
    return samples
  })
  const samples = await animation.jsonValue()
  await animation.dispose()
  if (evidence) await writeFile(path.join(evidence, 'heart.json'), JSON.stringify(samples, null, 2))
  const widths = samples.map(s => s.width)
  assert.ok(Math.max(...widths) > Math.min(...widths) * 1.5, 'The heart should visibly scale')
  assert.ok(samples.every(s => !s.clipped && Math.abs(s.x - targetX) < 2),
    'The entire animated heart must remain over the postbox and inside the scene')
  console.log('All ' + samples.length + ' sampled heart positions stayed over the postbox')
}

async function desktop() {
  const page = await visit(1440, 900)
  await screenshot(page, 'desktop')
  await scene(page).press('ArrowRight')
  await scene(page).press('ArrowUp')
  assert.equal(await page.locator('#mail-angle').inputValue(), '43')
  assert.equal(await page.locator('#mail-power').inputValue(), '68')
  await page.locator('.sea-post .retry').click()
  await scene(page).press('Space')
  await page.locator('.scene.flying').waitFor()
  await page.keyboard.press('Space')
  await page.locator('.scene.paused').waitFor()
  const trail = page.locator('.scene .line polyline').first()
  const paused = await trail.getAttribute('points')
  await page.locator('.sea-post .daily').click()
  await page.locator('.sea-post .daily').click()
  await page.locator('.scene.paused').waitFor()
  assert.equal(await trail.getAttribute('points'), paused)
  await Promise.all([checkArrival(page, route[0].box.x), launch(page)])
  await page.locator('.scene.sent').waitFor()
  assert.match(await page.locator('.sea-post .attempts').innerText(), /^1 /)
  assert.equal((await saved(page, scoreKey))[0], 3)
  await launch(page)
  await page.getByRole('checkbox', { name: '完整轨迹' }).check()
  assert.match(await page.locator('.scene .assistance').innerText(), /飞过头/)
  await launch(page)
  await page.locator('.scene.missed').waitFor()
  assert.match(await page.locator('.sea-post .message').innerText(), /飞过头/)
  await page.emulateMedia({ reducedMotion: 'reduce' })

  const solutions = [[42, 67], [62, 65], [31, 72], [52, 66], [47, 47], [47, 52],
    [24, 50], [68, 39], [47, 76], [67, 45], [69, 38], [71, 45]]
  for (const [index, [angle, power]] of solutions.entries()) {
    if (!index) continue
    assert.equal(await page.locator('#harbour-name').innerText(), route[index].name)
    await setAim(page, { angle, power })
    assert.match(await page.locator('.scene .assistance').innerText(), /3 星/)
    if (index === 6) await screenshot(page, 'sunset-aim')
    await launch(page)
    assert.match(await page.locator('.sea-post .message').innerText(), /获得 3 星/)
    if (index + 1 < solutions.length) await launch(page)
  }
  assert.deepEqual(await saved(page, scoreKey), route.map(() => 3))
  await screenshot(page, 'full-route')
  await launch(page)
  const book = page.getByRole('dialog', { name: '海岸回信' })
  await book.waitFor()
  assert.match(await book.innerText(), /灯塔站/)
  await page.getByRole('button', { name: '下一封回信' }).click()
  assert.match(await book.innerText(), /白帆湾/)
  await page.keyboard.press('Escape')
  await book.waitFor({ state: 'detached' })
  await page.reload()
  await scene(page).waitFor()
  assert.match(await page.locator('.route-head strong').innerText(), /36 \/ 36/)
  await setAim(page, { angle: 15, power: 90 })
  await launch(page)
  assert.match(await page.locator('.sea-post .message').innerText(), /获得 1 星/)
  assert.equal((await saved(page, scoreKey))[0], 3)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await stop(page, 11)
  await launch(page)
  await page.getByRole('link', { name: '闪闪小站首页' }).click()
  await page.locator('.sea-post').waitFor({ state: 'detached' })
  await page.context().close()
  console.log('Desktop: animation, pause, keyboard, switching modes, all 12 three-star routes, replies and replay passed')
}

async function midnight() {
  const page = await visit(1280, 830, { reduce: true, clock: '2028-02-29T23:59:59.900+08:00' })
  const toggle = page.locator('.sea-post .daily')
  await stop(page, 4)
  await setAim(page, { angle: 56, power: 40 })
  await toggle.click()
  await setAim(page, dailyMail('2028-02-29').aim)
  await launch(page)
  assert.deepEqual(await saved(page, dailyKey), { day: '2028-02-29', score: 3 })
  assert.equal(await saved(page, scoreKey), null)
  await page.locator('.sea-post .retry').click()
  await page.clock.setFixedTime(new Date('2028-03-01T00:00:01.000+08:00'))
  await page.locator('.privacy', { hasText: '已跨日' }).waitFor()
  assert.equal(await page.locator('.sea-post .issue').innerText(), '02/29')
  const peer = await visit(1280, 830, { peer: page })
  await peer.locator('.sea-post .daily').click()
  assert.equal(await peer.locator('.sea-post .issue').innerText(), '03/01')
  await setAim(peer, dailyMail('2028-03-01').aim)
  await launch(peer)
  await launch(peer)
  await launch(peer)
  await page.bringToFront()
  await launch(page)
  assert.match(await page.locator('.sea-post .message').innerText(), /跨日/)
  assert.deepEqual(await saved(page, dailyKey), { day: '2028-03-01', score: 3 })
  await launch(page)
  assert.equal(await page.locator('#harbour-name').innerText(), '跳跳滩')
  assert.equal(await page.locator('#mail-angle').inputValue(), '56')
  assert.equal(await page.locator('#mail-power').inputValue(), '40')
  assert.match(await page.locator('.route-head strong').innerText(), /3 \/ 36/)
  assert.match(await toggle.innerText(), /3 星/)
  await page.reload()
  await scene(page).waitFor()
  assert.equal(await page.locator('#harbour-name').innerText(), '风筝岬')
  // Only this fresh test context is cleared. The deleting tab must not
  // merge its forgotten first stop into a new win from the other tab.
  await peer.evaluate(key => localStorage.removeItem(key), scoreKey)
  await page.locator('.route-head strong', { hasText: '0 / 36' }).waitFor()
  assert.match(await toggle.innerText(), /3 星/)
  await setAim(page, { angle: 62, power: 65 })
  await launch(page)
  await peer.getByRole('button', { name: /第 2 封，风筝岬，3 星/ }).waitFor()
  assert.deepEqual(await saved(page, scoreKey), route.map((_, i) => i === 1 ? 3 : 0))
  await peer.evaluate(() => localStorage.clear())
  await page.locator('.route-head strong', { hasText: '0 / 36' }).waitFor()
  assert.doesNotMatch(await toggle.innerText(), /星/)
  await stop(page, 0)
  await launch(page)
  await peer.getByRole('button', { name: /第 1 封，白帆湾，3 星/ }).waitFor()
  assert.deepEqual(await saved(page, scoreKey), route.map((_, i) => i ? 0 : 3))
  assert.equal(await saved(page, dailyKey), null)
  await page.context().close()
  console.log('Beijing midnight, daily stars, cross-tab removal, clear, replay and route checkpoint passed')
}

async function mobile(width, height) {
  const page = await visit(width, height, { dark: width === 320, noStorage: width === 568 })
  const stage = scene(page)
  const send = page.locator('.sea-post .send')
  if (height > width) {
    const rect = await send.boundingBox()
    assert.ok(rect.y + rect.height <= height, width + ' first launch must fit')
  }
  const box = await stage.boundingBox()
  const x = box.x + box.width * 0.27
  const y = box.y + box.height * 0.57
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 50, y: y - 30 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.ok(Number(await page.locator('#mail-angle').inputValue()) > 42)
  assert.ok(Number(await page.locator('#mail-power').inputValue()) > 67)
  await page.locator('.sea-post .retry').tap()
  await send.tap()
  await page.locator('.scene.sent').waitFor()
  const after = await stage.boundingBox()
  assert.ok(after.y >= 0 && after.y + after.height <= height, 'Full scene remains visible after launch')
  if (width === 568) assert.match(await page.locator('.privacy').innerText(), /无法保存/)
  await page.locator('.sea-post .journal').tap()
  await page.locator('.sea-post dialog[open]').waitFor()
  await checkLayout(page)
  if (width === 390) await screenshot(page, 'reply-390')
  await page.getByRole('button', { name: '关闭回信' }).tap()
  await page.locator('.sea-post dialog').waitFor({ state: 'detached' })
  await page.locator('.sea-post .daily').tap()
  await checkLayout(page)
  await screenshot(page, 'daily-' + width)
  await stop(page, 11)
  await checkLayout(page)
  await screenshot(page, 'night-' + width)
  await page.context().close()
  console.log(width + '×' + height + ': touch drag, reduced motion, reply, daily and layout passed')
}

try {
  await desktop()
  await midnight()
  await mobile(390, 844)
  await mobile(320, 568)
  await mobile(568, 320)
  assert.deepEqual(faults, [], 'Unexpected requests, errors or console warnings')
} finally {
  await browser.close()
}
