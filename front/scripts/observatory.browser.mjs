// Run with preview:local, or --dev for the isolated local Vite preview.
// Optional SHIMMER_OBSERVATORY_EVIDENCE points to a screenshot directory.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { patterns, stampKey, starNames } from '../src/views/Observatory/patterns.js'
import { at, catalogue, fields, makeTour, observe, ports } from '../src/views/Observatory/sky.js'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const home = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.ok((await home.text()).includes('src="/@vite/client"'))
else assert.equal(home.headers.get('x-shimmer-preview'), 'local', 'Start preview:local on this port first')

const stars = catalogue(JSON.parse(await readFile(new URL('../src/views/Observatory/hyg.json', import.meta.url))).stars)
const evidence = process.env.SHIMMER_OBSERVATORY_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const reports = []
const faults = []
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })

async function visit(width, height, mobile = false, denyWrites = false) {
  const context = await browser.newContext({
    viewport: { width, height }, locale: 'zh-CN', timezoneId: 'America/Los_Angeles',
    colorScheme: 'light', hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1,
    reducedMotion: mobile ? 'reduce' : 'no-preference'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', err => faults.push(err.stack || err.message))
  page.on('console', msg => { if (['warning', 'error'].includes(msg.type())) faults.push(msg.text().slice(0, 200)) })
  page.on('request', request => {
    const url = new URL(request.url())
    if (!['data:', 'blob:'].includes(url.protocol) && (url.origin !== base || !['GET', 'HEAD'].includes(request.method()))) {
      faults.push(request.method() + ' ' + url.pathname)
    }
  })
  await page.addInitScript(deny => {
    // Record accidental location access and test storage-denied play in one profile.
    const intervals = new Set()
    const schedule = window.setInterval.bind(window)
    const cancel = window.clearInterval.bind(window)
    window.setInterval = (callback, delay, ...args) => {
      const id = schedule(callback, delay, ...args)
      if (delay === 120 || delay === 950) intervals.add(id)
      return id
    }
    window.clearInterval = id => {
      intervals.delete(id)
      return cancel(id)
    }
    window.playbackCount = () => intervals.size
    window.positionRequests = 0
    navigator.geolocation.getCurrentPosition = navigator.geolocation.watchPosition = () => { window.positionRequests++ }
    if (deny) {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('shimmer.sky.')) throw new DOMException('Quota reached', 'QuotaExceededError')
        return write.call(this, key, value)
      }
    }
  }, denyWrites)
  await page.goto(base + '/observatory')
  await page.locator('h1').waitFor()
  assert.equal(await page.locator('h1').innerText(), '海边天文台')
  assert.equal(await page.getByLabel('观测日期').inputValue(), fields(Date.now()).day)
  assert.equal(await page.getByLabel('观测时间').inputValue(), '21:00')
  await page.getByLabel('观测日期').fill('2026-12-27')
  await page.getByLabel('选择天体').selectOption('32349')
  await page.locator('h1').click()
  return page
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const star = (page, id) => page.getByRole('button', { name: new RegExp('，' + starNames[id] + '$') })
const dial = page => page.locator('.dial canvas')
const image = page => dial(page).evaluate(el => el.toDataURL())
const stamps = page => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('shimmer.sky.')))

async function inspect(page, name, shoot = true) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const root = document.documentElement
    const all = selector => [...document.querySelectorAll(selector)]
    const canvases = all('.observatory canvas')
    const sample = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
    const painted = el => {
      sample.clearRect(0, 0, 1, 1)
      sample.drawImage(el, -el.width / 2, -el.height / 2)
      return sample.getImageData(0, 0, 1, 1).data[3] === 255
    }
    return {
      overflow: root.scrollWidth - root.clientWidth,
      h1: all('h1').length, main: all('main').length, geolocation: window.positionRequests,
      clipped: all('.observatory button, .observatory dialog[open], .observatory .caption')
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className),
      canvases: canvases.every(el => el.clientWidth >= 250 && el.clientWidth === el.clientHeight && painted(el))
    }
  })
  assert.deepEqual(result, { overflow: 0, h1: 1, main: 1, geolocation: 0, clipped: [], canvases: true }, name + ' ' + JSON.stringify(result))
  reports.push(name)
  if (evidence && shoot) {
    await page.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled',
      fullPage: !(await page.locator('dialog[open]').count()), scale: 'css' })
  }
}

async function tapSaturn(page, touch) {
  // Choose a real dot by projected coordinates, independently of any label or option.
  const planet = observe(stars, ports[0], at('2026-12-27', 1260)).byId.get('Saturn')
  const size = await dial(page).evaluate(el => el.clientWidth)
  const radius = size / 2 - (size < 450 ? 27 : 32)
  const position = { x: size / 2 + radius * planet.x, y: size / 2 + radius * planet.y }
  if (touch) await dial(page).tap({ position })
  else await dial(page).click({ position })
  assert.equal(await page.getByLabel('选择天体').inputValue(), 'Saturn')
}

async function validateHunt(page, pattern) {
  const modal = page.getByRole('dialog')
  await modal.getByRole('heading', { name: pattern.title }).waitFor()
  const tour = makeTour(stars, pattern, Number((await page.getByLabel('观测日期').inputValue()).slice(0, 4)))
  const rects = await modal.locator('.star').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect()
    const board = node.parentElement.getBoundingClientRect()
    const r = board.width / 2 - 12
    return { x: (box.x + box.width / 2 - board.x - board.width / 2) / r,
      y: (box.y + box.height / 2 - board.y - board.height / 2) / r, width: box.width, r }
  }))
  assert.equal(rects.length, tour.choices.length)
  for (const [index, rect] of rects.entries()) {
    const p = tour.choices[index]
    assert.ok(Math.hypot(rect.x - p.x, rect.y - p.y) * rect.r < 1, 'target and actual star align')
    assert.ok(rect.width >= 26)
    for (const q of rects.slice(0, index)) assert.ok(Math.hypot(rect.x - q.x, rect.y - q.y) * rect.r >= rect.width)
  }
}

async function complete(page, pattern, action) {
  await validateHunt(page, pattern)
  for (const id of pattern.members) {
    const target = star(page, id)
    if (action === 'keyboard') await target.press('Enter')
    else await target[action]()
    assert.ok(await target.isDisabled())
  }
  await button(page, '下一组').waitFor()
  assert.equal(await page.locator('.star.found').count(), pattern.members.length)
}

async function desktop() {
  const page = await visit(1440, 900)
  const object = page.getByLabel('选择天体')
  const day = page.getByLabel('观测日期')
  const time = page.getByLabel('观测时间')
  const site = page.getByLabel('观测地点')
  await inspect(page, 'desktop')
  await tapSaturn(page, false)
  await page.locator('.dial').press('ArrowRight')
  assert.notEqual(await object.inputValue(), 'Saturn')
  await page.locator('.dial').press('ArrowLeft')
  assert.equal(await object.inputValue(), 'Saturn')
  for (const layer of ['连线', '星名', '网格']) {
    const before = await image(page)
    await button(page, layer).press('Enter')
    assert.equal(await button(page, layer).getAttribute('aria-pressed'), 'false')
    assert.ok(await image(page) !== before, layer + ' changed the map')
    await button(page, layer).click()
  }
  await button(page, '查看月亮').click()
  assert.equal(await object.inputValue(), 'Moon')
  assert.match(await page.locator('.sky-reading').innerText(), /-1.7°/)
  await button(page, '前进一小时').press('Enter')
  assert.equal(await time.inputValue(), '22:00')
  assert.match(await page.locator('.sky-reading').innerText(), /10.6°/)
  await button(page, '退后一小时').click()
  await page.getByLabel('拨动时间').press('End')
  assert.equal(await time.inputValue(), '23:59')
  await button(page, '前进一小时').click()
  assert.equal(await day.inputValue(), '2026-12-28')
  assert.equal(await time.inputValue(), '00:59')
  await day.fill('2026-12-27')
  await day.fill('2101-01-01')
  await time.focus()
  assert.equal(await day.inputValue(), '2026-12-27')
  await time.fill('12:00')
  assert.match(await page.locator('.sky-state').innerText(), /白昼/)
  await inspect(page, 'daylight')
  await page.getByLabel('沿高度曲线选择时间').press('Home')
  assert.equal(await time.inputValue(), '00:00')
  const peak = page.getByRole('button', { name: /看高点/ })
  const peakTime = (await peak.innerText()).slice(-5)
  await peak.click()
  assert.equal(await time.inputValue(), peakTime)
  await button(page, '夜间 21 时').click()
  await object.selectOption('11767')
  await site.selectOption({ label: '珀斯' })
  assert.match(await page.locator('.caption').innerText(), /北极星.*地平线下/)
  await button(page, '自定经纬度').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('纬度').fill('-91')
  await button(page, '查看星空').click()
  assert.ok(await modal.isVisible())
  await modal.getByLabel('纬度').fill('-33.8688')
  await modal.getByLabel('经度').fill('151.2093')
  await button(page, '查看星空').click()
  assert.equal(await site.inputValue(), '自定坐标')
  assert.match(await button(page, '自定经纬度').innerText(), /33.87°S.*151.21°E/)
  assert.deepEqual(await stamps(page), [])
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage).includes('151.2093'))))
  await button(page, '播放星移').click()
  await page.waitForFunction(() => document.querySelector('input[type=time]').value !== '21:00')
  await button(page, '暂停').click()
  await button(page, '此刻').click()
  assert.ok(Math.abs(at(await day.inputValue(), Number(await page.getByLabel('拨动时间').inputValue())) - Date.now()) < 65000)
  await site.selectOption({ label: '厦门' })
  await day.fill('2026-12-27')
  await time.fill('22:00')
  await object.selectOption('Moon')
  await button(page, '切换到深色模式').click()
  await page.locator('html.dark').waitFor()
  await inspect(page, 'night')
  await button(page, '连星挑战').press('Enter')
  await page.keyboard.press('Escape')
  assert.ok(await button(page, '连星挑战').evaluate(el => document.activeElement === el))
  const secondTab = await page.context().newPage()
  secondTab.setDefaultTimeout(9000)
  await secondTab.goto(base + '/observatory')
  await secondTab.getByRole('link', { name: /星印 0/ }).waitFor()
  await page.bringToFront()
  await button(page, '连星挑战').click()
  await star(page, patterns[0].members[1]).click()
  assert.match(await modal.getByRole('status').innerText(), /换一颗/)
  await button(page, '给我提示').click()
  assert.ok(await star(page, patterns[0].members[0]).evaluate(el => el.classList.contains('hinted')))
  assert.doesNotMatch(await modal.getByRole('status').innerText(), /星点 0/)
  await star(page, patterns[0].members[0]).press('Enter')
  await button(page, '重新连').press('Enter')
  assert.equal(await page.locator('.star.found').count(), 0)
  for (const [i, pattern] of patterns.entries()) {
    if (i) await button(page, '下一组').press('Enter')
    await complete(page, pattern, i ? 'click' : 'keyboard')
    assert.match(await modal.getByRole('status').innerText(), /收下新星印/)
  }
  await secondTab.getByRole('link', { name: /星印 8/ }).waitFor()
  await secondTab.close()
  await inspect(page, 'dipper')
  await button(page, '看完整星空').click()
  assert.equal(await day.inputValue(), '2026-04-20')
  assert.equal(await time.inputValue(), '21:00')
  assert.equal(await site.inputValue(), '北京')
  assert.equal(await object.inputValue(), '54061')
  await inspect(page, 'follow')
  await button(page, '查看北斗七星的下一颗星').click()
  assert.equal(await object.inputValue(), '53910')
  await button(page, '查看月亮').click()
  assert.equal(await page.locator('.follow').count(), 0)
  assert.deepEqual((await stamps(page)).sort(), patterns.map(p => [stampKey(p.key), '1']).sort())
  // These observers run after the app's listeners in the outgoing document.
  await page.evaluate(() => {
    window.addEventListener('pagehide', () => {
      sessionStorage.setItem('timersOnPageHide', String(window.playbackCount()))
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sessionStorage.setItem('timersWhenHidden', String(window.playbackCount()))
    })
  })
  await button(page, '播放星移').click()
  assert.equal(await page.evaluate(() => window.playbackCount()), 1)
  await page.reload()
  await page.locator('.tour.collected').first().waitFor()
  assert.deepEqual(await page.evaluate(() => [sessionStorage.timersOnPageHide, sessionStorage.timersWhenHidden]), ['0', '0'])
  assert.equal(await page.locator('.tour.collected').count(), patterns.length)
  await page.getByRole('link', { name: /星印 8/ }).click()
  await page.waitForFunction(() => document.activeElement.id === 'star-book' &&
    document.querySelector('#star-book').getBoundingClientRect().top < innerHeight - 80)
  await inspect(page, 'collected')
  for (const width of [1280, 961, 960, 706, 640, 480, 365]) {
    await page.setViewportSize({ width, height: 740 })
    await inspect(page, 'resize-' + width, false)
  }
  await button(page, '播放星移').click()
  assert.equal(await page.evaluate(() => window.playbackCount()), 1)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForFunction(() => window.playbackCount() === 0)
  await button(page, '播放星移').click()
  assert.equal(await page.evaluate(() => window.playbackCount()), 1)
  await page.getByRole('link', { name: '闪闪小站首页' }).click()
  await page.waitForURL(base + '/')
  await page.waitForFunction(() => !document.querySelector('.observatory') && window.playbackCount() === 0)
  await page.context().close()
}

async function mobile(width, height) {
  const page = await visit(width, height, true, width === 320)
  await inspect(page, 'mobile-' + width)
  await tapSaturn(page, true)
  await button(page, '自定经纬度').tap()
  await inspect(page, 'location-' + width)
  await button(page, '取消').tap()
  await button(page, '播放星移').tap()
  await page.waitForFunction(() => document.querySelector('input[type=time]').value === '21:30')
  await button(page, '连星挑战').tap()
  await button(page, '给我提示').tap()
  assert.equal(await page.locator('.star.hinted').evaluate(el => getComputedStyle(el, '::before').animationName), 'none')
  await inspect(page, 'hint-' + width)
  await button(page, '退出连星挑战').tap()
  assert.ok(await button(page, '播放星移').isVisible())
  await button(page, '北斗七星，开始连星').tap()
  await complete(page, patterns.at(-1), 'tap')
  await inspect(page, 'reward-' + width)
  await button(page, '看完整星空').tap()
  await inspect(page, 'follow-' + width)
  await button(page, '查看北斗七星的下一颗星').tap()
  assert.equal(await page.getByLabel('选择天体').inputValue(), '53910')
  assert.equal(await page.locator('.tour.collected').count(), 1)
  if (width === 320) {
    assert.match(await page.locator('.privacy').innerText(), /无法保存/)
    assert.deepEqual(await stamps(page), [])
  } else {
    assert.deepEqual(await stamps(page), [[stampKey('dipper'), '1']])
  }
  await page.context().close()
}

try {
  await desktop()
  await mobile(390, 844)
  await mobile(320, 568)
  assert.deepEqual(faults, [])
  console.log(JSON.stringify({ status: 'ok', reports, faults }, null, 2))
} finally {
  await browser.close()
}
