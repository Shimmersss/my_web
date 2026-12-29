// Browser integration for an isolated preview. No personal session, account
// or remote chess server is used. Pass --dev only to run against local Vite.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { Chess } from 'chess.js'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const home = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await home.text(), /src="\/@vite\/client"/)
else assert.equal(home.headers.get('x-shimmer-preview'), 'local', 'Run preview:local first')

const evidence = process.env.SHIMMER_CHESS_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const errors = []
let workers = 0

const button = (page, name) => page.getByRole('button', { name, exact: true })
const cell = (page, square) => page.locator('[data-square="' + square + '"]')
const moves = page => page.locator('.chess .score .row button').allInnerTexts()
const text = (page, label) => page.getByText(label, { exact: true }).first().waitFor()
const clean = async page => {
  for (let i = 0; i < 50 && page.workers().length; i++) await page.waitForTimeout(30)
  assert.equal(page.workers().length, 0, 'All workers must terminate')
}

async function open(width, height, mobile = false, failures = false) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
    locale: 'zh-CN', colorScheme: 'light', reducedMotion: mobile ? 'reduce' : 'no-preference'
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message.slice(0, 180)))
  page.on('console', msg => { if (['error', 'warning'].includes(msg.type())) errors.push(msg.text().slice(0, 180)) })
  page.on('worker', () => workers++)
  page.on('request', req => {
    const url = new URL(req.url())
    if (!['data:', 'blob:'].includes(url.protocol) && (url.origin !== base || !['GET', 'HEAD'].includes(req.method()))) {
      errors.push(req.method() + ' ' + url.pathname)
    }
  })
  if (failures) await page.addInitScript(() => {
    const real = window.Worker
    window.Worker = new Proxy(real, {
      construct(target, args) {
        window.Worker = real
        throw new DOMException('Blocked for failure test', 'SecurityError')
      }
    })
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('shimmer.chess.')) throw new DOMException('Storage disabled', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await page.goto(base + '/chess')
  await cell(page, 'a1').waitFor()
  assert.equal(await page.locator('.square[data-side]').count(), 32)
  return page
}

async function inspect(page, name) {
  const layout = await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const root = document.documentElement
    const tiles = [...document.querySelectorAll('.chess .square')]
    const first = tiles[0].getBoundingClientRect()
    const last = tiles[63].getBoundingClientRect()
    const figures = [...document.querySelectorAll('.chess linearGradient')].map(el => el.id)
    const frame = document.querySelector('.chess .frame')
    const rim = parseFloat(getComputedStyle(frame).paddingBottom)
    const edge = frame.getBoundingClientRect()
    const grid = frame.querySelector('.squares').getBoundingClientRect()
    const player = document.querySelector('.chess .player.bottom').getBoundingClientRect()
    const labels = [...frame.querySelectorAll('.file, .rank')]
    const inFrame = labels.length === 16 && labels.every(el => {
      const box = el.getBoundingClientRect()
      return box.left >= edge.left - .5 && box.right <= edge.right + .5 &&
        box.top >= edge.top - .5 && box.bottom <= Math.min(edge.bottom + .5, player.top)
    })
    const margins = [grid.left - edge.left, grid.top - edge.top, edge.right - grid.right, edge.bottom - grid.bottom]
    const centered = margins.every(gap => Math.abs(gap - rim) < .5) &&
      Math.abs(last.bottom - grid.bottom) < .5 && Math.abs(last.right - grid.right) < .5
    return {
      main: document.querySelectorAll('main').length, h1: document.querySelectorAll('h1').length,
      overflow: root.scrollWidth - root.clientWidth, squares: tiles.length,
      symmetric: Math.abs(first.width * 8 - last.right + first.left) < 1 && Math.abs(first.height - first.width) < .2,
      duplicatePaint: figures.length - new Set(figures).size, inFrame, centered,
      clipped: [...document.querySelectorAll('.chess button:not(.square),.chess dialog,.chess .player,.chess .panel')].filter(el =>
        el.scrollWidth > el.clientWidth + 1).map(el => el.className)
    }
  })
  assert.deepEqual(layout, { main: 1, h1: 1, overflow: 0, squares: 64, symmetric: true, duplicatePaint: 0, inFrame: true, centered: true, clipped: [] },
    name + ': ' + JSON.stringify(layout))
  if (evidence) {
    const fullPage = page.viewportSize().width <= 850 && !(await page.locator('.chess dialog[open]').count())
    await page.screenshot({ path: path.join(evidence, name + '.png'), fullPage, animations: 'disabled' })
  }
}

async function play(page, sequence, touch = false) {
  const action = touch ? 'tap' : 'click'
  for (const step of sequence.split(' ')) {
    await cell(page, step.slice(0, 2))[action]()
    await cell(page, step.slice(2))[action]()
  }
}
async function drag(page, from, to, touch = false) {
  const center = async square => {
    const { x, y, width, height } = await cell(page, square).boundingBox()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const a = await center(from)
  const b = await center(to)
  const ghost = page.locator('.chess .ghost')
  if (touch) {
    const session = await page.context().newCDPSession(page)
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', [a])
    for (const p of [.3, .65, 1]) {
      await send('touchMove', [{ x: a.x * (1-p) + b.x * p, y: a.y * (1-p) + b.y * p }])
    }
    await ghost.waitFor()
    await send('touchEnd', [])
    await session.detach()
  } else {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(b.x, b.y, { steps: 8 })
    await ghost.waitFor()
    await page.mouse.up()
  }
  await ghost.waitFor({ state: 'detached' })
  assert.equal(await cell(page, from).getAttribute('data-side'), null)
  assert.ok(await cell(page, to).getAttribute('data-side'))
}
async function coaching(page) {
  const start = workers
  await button(page, '挑战').click()
  await cell(page, 'e2').press('ArrowDown')
  await page.keyboard.press('Home')
  assert.ok(await cell(page, 'a1').evaluate(el => document.activeElement === el))
  await page.keyboard.press('End')
  assert.ok(await cell(page, 'h1').evaluate(el => document.activeElement === el))
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Space')
  assert.ok(await cell(page, 'g1').evaluate(el => el.getAttribute('aria-pressed') === 'true'))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.chess .square.picked').count(), 0)
  await cell(page, 'e2').press('Enter')
  assert.equal(await page.locator('.chess .dot').count(), 2)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await text(page, '陪练思考中…')
  await button(page, '悔棋').click()
  await clean(page)
  await page.waitForTimeout(1250)
  assert.deepEqual(await moves(page), [])
  assert.equal(await cell(page, 'e2').getAttribute('data-side'), 'w')
  await button(page, '稳健').click()
  await drag(page, 'e2', 'e4')
  await text(page, '轮到你了')
  await clean(page)
  const history = await moves(page)
  assert.equal(history.length, 2)
  assert.equal(history[0], 'e4')
  const model = new Chess()
  for (const san of history) model.move(san)
  await button(page, '提示').click()
  await page.locator('.chess .arrow').waitFor()
  const from = await page.locator('.square.picked').getAttribute('data-square')
  const to = await page.locator('.square.suggested').getAttribute('data-square')
  assert.ok(model.move({ from, to }))
  await inspect(page, 'hint')
  await button(page, '收起').click()
  await button(page, '回到开局').click()
  assert.equal(await cell(page, 'd2').isDisabled(), true)
  await cell(page, 'd2').press('Enter')
  assert.equal(await page.locator('.square.picked').count(), 0)
  await button(page, '下一步').click()
  assert.equal(await cell(page, 'e4').getAttribute('data-side'), 'w')
  await button(page, '上一步').click()
  await button(page, '回到棋局').click()
  assert.deepEqual(await moves(page), history)
  await button(page, '悔棋').click()
  assert.deepEqual(await moves(page), [])
  await button(page, '翻转').click()
  assert.equal(await page.locator('.square').first().getAttribute('data-square'), 'h1')
  await button(page, '轻松').click()
  await button(page, '黑方后手').click()
  await text(page, '轮到你了')
  assert.equal((await moves(page)).length, 1)
  assert.equal(await button(page, '悔棋').isDisabled(), true)
  await button(page, '同屏双人').click()
  await page.locator('.n-dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.equal((await moves(page)).length, 1)
  await button(page, '同屏双人').click()
  await button(page, '开始新局').click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  assert.ok(workers - start >= 4)
  await clean(page)
  console.log('Real worker play and hints, keyboard, undo during search, drag, review, black seat and switch confirmation passed')
}

async function localGame(page) {
  await play(page, 'e2e5')
  assert.equal((await moves(page)).length, 0)
  await text(page, '这里不能落子，看看标出的格子。')
  await page.keyboard.press('Escape')
  await play(page, 'f2f3 e7e5 g2g4 d8h4')
  await text(page, '黑方将死对手')
  assert.equal(await cell(page, 'e1').evaluate(el => el.classList.contains('checked')), true)
  assert.deepEqual(await moves(page), ['f3', 'e5', 'g4', 'Qh4#'])
  await inspect(page, 'mate')
  await page.locator('.score .row button').nth(1).click()
  await text(page, '回看第 2 / 4 步')
  await inspect(page, 'review')
  await button(page, '回到棋局').click()
  await button(page, '悔棋').click()
  assert.equal((await moves(page)).length, 3)
  await play(page, 'd8h4')
  await button(page, '新一局').click()
  await play(page, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')
  await text(page, '和棋 · 三次重复局面')
  await button(page, '新一局').click()
  await text(page, '轮到白方')
  console.log('Illegal move, local multiplayer, mate, undo after mate and threefold draw passed')
}

async function longScore(page) {
  // Exercise scrolling and crowded captured-piece strips with an original
  // legal sequence of 46 plies containing 26 captures.
  await play(page, [
    'g1f3 c7c5 f3e5 d7d5 e5f7 e8f7 h2h4 b7b5 g2g4 c8g4 c2c4 g4e2',
    'f1e2 d5c4 e2c4 b5c4 b2b4 d8d2 b1d2 c5b4 d2c4 a7a5 c4a5 a8a5',
    'c1d2 a5a2 a1a2 e7e5 d2b4 f8b4 a2d2 b4d2 d1d2 e5e4 d2e3 g8f6',
    'e3e4 f6e4 h1g1 e4f2 e1f2 h7h6 g1g7 f7g7 f2f3 g7g6'
  ].join(' '))
  assert.equal((await moves(page)).length, 46)
  assert.equal(await page.locator('.captures .figure').count(), 26)
  assert.equal(await page.locator('.score').evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 5), true)
  await page.setViewportSize({ width: 320, height: 568 })
  await inspect(page, 'history-320')
  assert.equal(await page.locator('.score').evaluate(el => {
    const active = el.querySelector('[aria-current=step]')
    return active.offsetTop >= el.scrollTop && active.offsetTop + active.offsetHeight <= el.scrollTop + el.clientHeight + 1
  }), true, 'The active move must stay in view after a viewport change')
  await button(page, '回到开局').click()
  assert.equal(await page.locator('.score').evaluate(el => el.scrollTop), 0)
  await button(page, '当前局面').click()
  assert.equal(await page.locator('.square[data-side]').count(), 6)
  await page.setViewportSize({ width: 1440, height: 900 })
  await button(page, '新一局').click()
  await button(page, '开始新局').click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  console.log('Long history, capture strips at 320px, and review to the start and back passed')
}

async function solve(page) {
  await button(page, '残局挑战').click()
  await play(page, 'c1c2')
  await page.getByText(/还没将死/).waitFor()
  assert.equal(await cell(page, 'c1').getAttribute('data-side'), 'w')
  await button(page, '提示').click()
  await inspect(page, 'study')
  await cell(page, 'c8').click()
  await text(page, '将死，解开了！')
  for (const move of ['e3g1', 'd6f7', 'd1c2', 'e3f2', 'e1g1', 'e5d6', 'e7e8']) {
    await button(page, '继续挑战').click()
    await play(page, move)
    if (move === 'e7e8') {
      await text(page, '兵的升变')
      await inspect(page, 'promote')
      await page.keyboard.press('Escape')
      await cell(page, 'e8').click()
      await button(page, '升为后').click()
      assert.equal(await cell(page, 'e7').getAttribute('data-side'), 'w')
      await play(page, move)
      await button(page, '升为马').click()
      assert.match(await cell(page, 'e8').getAttribute('aria-label'), /白马/)
    }
    await text(page, '将死，解开了！')
    if (move === 'e1g1') assert.match(await cell(page, 'f1').getAttribute('aria-label'), /白车/)
    if (move === 'e5d6') assert.equal(await cell(page, 'd5').getAttribute('data-side'), null)
  }
  await text(page, '8 / 8 题已解开')
  await inspect(page, 'completed')
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('shimmer.chess.')))
  assert.deepEqual(keys, ['shimmer.chess.mates.v1'])
  await page.reload()
  await button(page, '残局挑战').click()
  await text(page, '8 / 8 题已解开')
  console.log('All eight mate-in-one challenges, incorrect alternatives, promotion cancel, special moves and persisted stamps passed')
}

async function progressReset() {
  // Both tabs solve the challenges in a fresh context, isolated from user data.
  const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' })
  context.setDefaultTimeout(10000)
  const page = await context.newPage()
  const peer = await context.newPage()
  const key = 'shimmer.chess.mates.v1'
  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
  for (const tab of [page, peer]) {
    tab.on('pageerror', error => errors.push(error.message))
    await tab.goto(base + '/chess')
    await button(tab, '残局挑战').click()
  }
  await play(page, 'c1c8')
  await text(peer, '1 / 8 题已解开')
  await button(peer, '下一题').click()
  await play(peer, 'e3g1')
  await text(page, '2 / 8 题已解开')
  assert.deepEqual(await saved(), ['quay', 'west'])
  await peer.evaluate(k => localStorage.removeItem(k), key)
  await text(page, '0 / 8 题已解开')
  await button(page, '继续挑战').click()
  await play(page, 'e3g1')
  await text(peer, '1 / 8 题已解开')
  assert.deepEqual(await saved(), ['west'])
  await peer.evaluate(() => localStorage.clear())
  await text(page, '0 / 8 题已解开')
  await button(page, '继续挑战').click()
  await play(page, 'd6f7')
  await button(peer, '第 3 题，海马回旋，已解开').waitFor()
  assert.deepEqual(await saved(), ['pony'])
  await context.close()
  console.log('Cross-tab study merge, single-key removal, clear and replay passed')
}

async function touch(width, height) {
  const page = await open(width, height, true)
  await inspect(page, 'touch-' + width)
  await button(page, '同屏双人').tap()
  await page.locator('.frame').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await drag(page, 'e2', 'e4', true)
  if (width === 390) {
    await play(page, 'a7a6 e4e5 d7d5 e5d6', true)
    assert.equal(await cell(page, 'd5').getAttribute('data-side'), null)
    assert.equal((await moves(page)).at(-1), 'exd6')
    await button(page, '悔棋').tap()
    assert.equal(await cell(page, 'd5').getAttribute('data-side'), 'b')
  } else {
    await play(page, 'e7e5 g1f3 b8c6 f1c4 f8c5 e1g1', true)
    assert.equal((await moves(page)).at(-1), 'O-O')
    assert.match(await cell(page, 'f1').getAttribute('aria-label'), /白车/)
  }
  await button(page, '翻转').tap()
  await inspect(page, 'flipped-' + width)
  await page.setViewportSize({ width: height, height: width })
  await inspect(page, 'rotated-' + width)
  await page.setViewportSize({ width, height })
  await button(page, '玩法图鉴').tap()
  await inspect(page, 'guide-' + width)
  await button(page, '关闭').tap()
  await button(page, '残局挑战').tap()
  await button(page, '开始新局').tap()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
  await button(page, '上一题').tap()
  await play(page, 'e7e8', true)
  await text(page, '兵的升变')
  await inspect(page, 'promote-' + width)
  await button(page, '升为马').tap()
  await text(page, '将死，解开了！')
  await inspect(page, 'study-' + width)
  await page.close()
  console.log(width + 'px reduced-motion touch drag, special moves, flip, rotate, guide, promotion and solved challenge passed')
}

try {
  await progressReset()
  const page = await open(1440, 900)
  await inspect(page, 'desktop')
  await page.setViewportSize({ width: 1280, height: 720 })
  await inspect(page, 'laptop')
  await page.setViewportSize({ width: 1440, height: 900 })
  await button(page, '玩法图鉴').click()
  await button(page, '兵').click()
  assert.equal(await page.locator('.sample .legal').count(), 3)
  await page.locator('.chess details summary').nth(1).click()
  await inspect(page, 'guide')
  await page.keyboard.press('Escape')
  await coaching(page)
  await localGame(page)
  await longScore(page)
  await button(page, '切换到深色模式').click()
  await page.locator('html.dark').waitFor()
  await solve(page)
  await button(page, '本机陪练').click()
  await button(page, '挑战').click()
  await button(page, '黑方后手').click()
  await text(page, '陪练思考中…')
  await button(page, '玩法图鉴').click()
  await clean(page)
  await button(page, '关闭').click()
  await text(page, '陪练思考中…')
  await button(page, '同屏双人').click()
  await text(page, '轮到白方')
  await clean(page)
  await button(page, '本机陪练').click()
  await text(page, '陪练思考中…')
  await page.locator('.identity').click()
  await page.locator('.chess').waitFor({ state: 'detached' })
  await clean(page)
  await page.close()
  console.log('Worker teardown on opening the guide, changing mode and leaving the route passed')
  await touch(390, 844)
  await touch(320, 568)

  // Inject only the two failure conditions. A retry must run a real worker.
  const failure = await open(1280, 840, false, true)
  await play(failure, 'e2e4')
  await text(failure, '陪练暂时无法计算')
  await button(failure, '重试计算').click()
  await text(failure, '轮到你了')
  assert.equal((await moves(failure)).length, 2)
  await button(failure, '残局挑战').click()
  await button(failure, '开始新局').click()
  await play(failure, 'c1c8')
  await text(failure, '浏览器未允许保存，解题进度仅留在本页。')
  await clean(failure)
  await failure.close()
  assert.deepEqual(errors, [])
  console.log('Worker retry and blocked storage passed. Real workers started: ' + workers + '. No unexpected requests or browser errors.')
} finally { await browser.close() }
