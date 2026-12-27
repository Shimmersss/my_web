// Mutating, opt-in regression. Only a loopback cinema-check / cinema-test-* sandbox is permitted.
// Never point this command at the library that is handed to a user.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(new URL('../../backen/package.json',import.meta.url))('playwright-core')
const profile = process.env.SHIMMER_LIBRARY_PROFILE
assert.match(profile || '', /^cinema-(?:check|test-[a-z0-9-]+)$/)
const port = Number(process.env.SHIMMER_PREVIEW_PORT)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535 && port !== 4175)
const root = fileURLToPath(new URL('../../.run/',import.meta.url))
const evidence = process.env.SHIMMER_MOON_EVIDENCE && resolve(process.env.SHIMMER_MOON_EVIDENCE)
if (evidence) {
  assert.ok(evidence.split(/[\\/]/).includes('.run'))
  await mkdir(evidence, { recursive:true })
}
const base = 'http://127.0.0.1:' + port
const check = await fetch(base + '/', { method:'HEAD', redirect:'error' })
assert.equal(check.headers.get('x-shimmer-preview'), 'local')
assert.equal(check.headers.get('x-shimmer-library'), 'persistent')
assert.equal(check.headers.get('x-shimmer-profile'), profile)
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' })
const startup = { viewport:{width:1440,height:940}, serviceWorkers:'block', reducedMotion:'no-preference' }
try {
  const context = await browser.newContext(startup)
  const page = await context.newPage()
  page.setDefaultTimeout(11000)
  const other = await browser.newPage(startup)
  const path = base + '/moonlit-draw'
  const login = async (p, filename) => {
    const data = JSON.parse(await readFile(join(root, profile, filename), 'utf8'))
    const r = await p.request.post(base + '/api/auth/login', {data, maxRedirects:0})
    assert.equal(r.status(),200)
    return (await r.json()).data
  }
  const member = await login(page, 'preview.local')
  const admin = await login(other, 'preview-admin.local')
  assert.ok(!member.root && admin.root)
  const state = async () => {
    const r = await page.request.get(base + '/api/moonlit/state')
    assert.equal(r.status(),200)
    return (await r.json()).data
  }
  const initial = await state()
  assert.ok(initial.credits >= initial.price * 16, 'Use a fresh test profile with sufficient test credits')
  const price = initial.price
  const adminHeaders = {'X-CSRF-Token':admin.csrfToken}
  const readSettings = async () => (await (await other.request.get(base + '/api/admin/accounts')).json()).data.settings
  const settings = await readSettings()
  const changePrice = async value => {
    const r = await other.request.put(base + '/api/admin/accounts/settings', {
      headers:adminHeaders, data:{ ...settings, moonlitCreditPerDraw:value }
    })
    assert.equal(r.status(),200)
  }
  const byLabel = name => page.getByRole('button', {name,exact:true})
  const errors = []
  const posts = []
  const charges = []
  page.on('pageerror',e => errors.push(e.message))
  page.on('request',req => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(base + '/')) errors.push('offsite')
    if (req.method() === 'POST' && req.url().endsWith('/api/moonlit/draw')) {
      const key = req.headers()['x-moonlit-request-id']
      posts.push(key)
      charges.push(req.postDataJSON().count)
    }
  })
  const shot = async name => {
    const layout = await page.evaluate(() => {
      const modal = document.querySelector('dialog[open]')
      return [document.querySelectorAll('main').length, document.querySelectorAll('h1').length,
        document.documentElement.scrollWidth - innerWidth, modal ? modal.scrollWidth - modal.clientWidth : 0]
    })
    assert.deepEqual(layout,[1,1,0,0],name)
    if (evidence) await page.screenshot({path:join(evidence, name + '.jpg'),quality:92})
  }
  const open = async amount => {
    await byLabel(({1:'单抽',5:'五连',10:'十连'})[amount]).click()
    await page.locator('.purchase').click()
    await page.locator('.draw-check[open]').waitFor()
  }
  const accept = async () => {
    await byLabel('确认抽取').evaluate(button => { button.click(); button.click() })
  }
  const resultAndFinish = async () => {
    await page.locator('.draw-results').waitFor()
    await page.waitForTimeout(850)
    await byLabel('回到抽卡').click()
    await page.locator('.purchase:enabled').waitFor()
  }
  await page.goto(path)
  await page.locator('.purchase:enabled').waitFor()
  await page.waitForTimeout(1350)
  await shot('draw-1440')
  await page.locator('.back.chosen').focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('.back.chosen').getAttribute('aria-label'),'选择第 6 张牌背')
  await page.keyboard.press('Home')
  assert.equal(await page.locator('.back.chosen').getAttribute('aria-label'),'选择第 1 张牌背')
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(() => document.querySelectorAll('.backs button').length === 5)
  assert.ok(await page.locator('.back.chosen').evaluate(el => el === document.activeElement))
  await page.setViewportSize(startup.viewport)
  await page.waitForFunction(() => document.querySelectorAll('.backs button').length === 9)
  await open(10)
  await page.keyboard.press('Escape')
  assert.equal(posts.length,0)
  const requestData = { method:'credits', expectedPrice:price, count:1 }
  const unauthorised = await page.request.post(base + '/api/moonlit/draw',{data:requestData})
  assert.equal(unauthorised.status(),403)
  const stale = await other.request.post(base + '/api/moonlit/draw',{
    data:requestData, headers:{ ...adminHeaders, 'X-Moonlit-Owner':String(member.id), 'X-Moonlit-Request-Id':randomUUID() }
  })
  assert.equal(stale.status(),403)
  const owner = { 'X-Moonlit-Owner':String(member.id) }
  const key = { 'X-Moonlit-Request-Id':randomUUID() }
  for (const [headers,data] of [
    [{},requestData], [owner,requestData], [key,requestData],
    [{ ...owner, ...key },{ method:'credits', count:1 }],
    [{ ...owner, ...key },{ method:'credits', expectedPrice:price }]
  ]) {
    const incomplete = await page.request.post(base + '/api/moonlit/draw',{
      data, headers:{ 'X-CSRF-Token':member.csrfToken, ...headers }
    })
    assert.equal(incomplete.status(),400)
  }
  assert.deepEqual(await state(),initial)
  console.log('PASS incomplete confirmation or stripped custom headers make no changes')
  await open(5)
  try {
    await changePrice(price + 1)
    await accept()
    await page.locator('.moon-issue').filter({hasText:'单价已变化'}).waitFor()
    assert.equal((await state()).credits, initial.credits)
    assert.equal(posts.length,1)
  } finally {
    await changePrice(price)
  }
  console.log('PASS cancellation, keyboard selection, wrong owner, CSRF and price change, no debit')
  await page.reload()
  await page.locator('.purchase:enabled').waitFor()
  await open(10)
  await page.waitForTimeout(400)
  await shot('confirm-1440')
  await accept()
  await page.locator('.reveal').waitFor()
  await shot('revealing-1440')
  const back = byLabel('轻触牌背揭示')
  const hitBox = await back.boundingBox()
  await page.waitForTimeout(330)
  assert.deepEqual(await back.boundingBox(), hitBox, 'the animated back must not move its hit area')
  await back.click()
  await page.locator('.turn-face canvas').waitFor()
  await page.waitForTimeout(1400)
  await shot('result-1440')
  assert.equal(posts.length,2)
  assert.equal((await state()).credits,initial.credits - 10 * price)
  const oldKey = posts.at(-1)
  const receipt = id => '/api/moonlit/receipt?requestId=' + encodeURIComponent(id)
  const confirmed = (await (await page.request.get(base + receipt(oldKey))).json()).data
  assert.equal(confirmed.results.length,10)
  const foreign = (await (await other.request.get(base + receipt(oldKey))).json()).data
  assert.deepEqual(foreign,{ confirmed:false })
  for (let i = 0; i < 10; i++) {
    if (i === 1) await page.locator('.draw-results .description button').focus()
    if (i === 2) await page.locator('.slots [aria-pressed=true]').focus()
    if (i === 9) await page.locator('.result-actions .moon-action').press('Enter')
    else if (i) await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('.turn-face .tarot-holo-card').getAttribute('data-variant'), confirmed.results[i].variantId)
    if (i === 1) assert.ok(await page.locator('.draw-results .description button').evaluate(el => el === document.activeElement))
    if (i >= 2 && i < 9) assert.ok(await page.locator('.slots [aria-pressed=true]').evaluate(el => el === document.activeElement))
  }
  assert.ok(await byLabel('查看整组').evaluate(el => el === document.activeElement))
  await page.setViewportSize({width:320,height:644})
  assert.ok(await page.locator('.slots button').evaluateAll(list =>
    list.length === 10 && list.every(el => el.offsetWidth >= 24 && el.offsetHeight >= 44)))
  await page.setViewportSize(startup.viewport)
  await byLabel('查看整组').click()
  await page.waitForTimeout(1330)
  assert.equal(await page.locator('.panorama button').count(),10)
  await shot('overview-1440')
  await page.reload()
  await page.locator('.draw-note').waitFor()
  await byLabel('全部揭示').click()
  await page.locator('.panorama').waitFor()
  assert.ok(await page.locator('.panorama button').evaluateAll(cards =>
    cards.every(el => getComputedStyle(el).animationName === 'none')))
  const restored = await page.locator('.panorama img').evaluateAll(imgs => imgs.map(img => img.getAttribute('src')))
  assert.deepEqual(restored, confirmed.results.map(row => row.image))
  await resultAndFinish()
  assert.equal(posts.length,2)
  console.log('PASS duplicate confirmation, ten actual reveals in order, owner-scoped recovery on reload, no write on restore')

  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(1400)
  await shot('draw-390')
  const drawUrl = base + '/api/moonlit/draw'
  await page.route(drawUrl, async route => {
    const response = await route.fetch()
    assert.equal(response.status(),200)
    await route.abort('failed')
  },{times:1})
  await open(5)
  await accept()
  await page.locator('.draw-note').waitFor()
  await byLabel('逐张揭示').click()
  await page.waitForTimeout(1350)
  assert.ok(await page.locator('.slots button').evaluateAll(list =>
    list.length === 5 && list.every(el => el.offsetWidth >= 42 && el.offsetHeight >= 44)))
  await shot('recovered-390')
  await byLabel('全部揭示').click()
  await page.waitForTimeout(1050)
  await shot('overview-390')
  await resultAndFinish()
  assert.equal(posts.length,3)
  assert.equal((await state()).credits,initial.credits - 15 * price)
  console.log('PASS dropped paid response after server commit, automatic read-only recovery')

  await page.setViewportSize({width:320,height:644})
  await page.waitForTimeout(1400)
  await shot('draw-320')
  await page.route(drawUrl,route => route.abort('failed'),{ times:1 })
  await open(1)
  await accept()
  await byLabel('再次核对').waitFor()
  assert.ok(await byLabel('再次核对').evaluate(el => el === document.activeElement))
  await shot('uncertain-320')
  await byLabel('再次核对').click()
  await byLabel('按原编号重试').click()
  assert.equal(posts.length,4)
  await byLabel('确认重试').click()
  await byLabel('跳过动画').first().click()
  await page.locator('.revelation').waitFor()
  assert.equal(await page.locator('.draw-results .flare').count(),0)
  assert.ok(await page.locator('.turnover, .discovery').evaluateAll(list =>
    list.length === 2 && list.every(el => getComputedStyle(el).animationName === 'none')))
  assert.equal(await page.locator('.draw-note').count(),0)
  await page.waitForTimeout(1250)
  await shot('result-320')
  assert.equal(posts.length,5)
  assert.ok(posts[3] && posts[4] === posts[3])
  await resultAndFinish()
  const latest = await state()
  assert.equal(latest.credits,initial.credits - 16 * price)
  assert.deepEqual(charges,[5,10,5,1,1])
  assert.equal(latest.collection.reduce((n,item) => n + item.count,0),
    initial.collection.reduce((n,item) => n + item.count,0) + 16)
  await byLabel('抽取记录').click()
  await page.locator('.journal li').first().waitFor()
  await page.waitForTimeout(400)
  await shot('journal-320')
  assert.equal(await page.locator('.journal li').count(),latest.history.length)
  await page.keyboard.press('Escape')
  console.log('PASS failed delivery before server commit, explicit same-key retry, history, net 16 cards')
  await open(1)
  const tab = await page.context().newPage()
  await tab.goto(base + '/moonlit-collection')
  await tab.waitForFunction(() => Boolean(localStorage.getItem('csrfToken')))
  await tab.evaluate(async () => {
    const response = await fetch('/api/auth/logout', {
      method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':localStorage.getItem('csrfToken')},body:'{}'
    })
    if (!response.ok) throw new Error('Logout failed')
    localStorage.removeItem('csrfToken')
  })
  await byLabel('登录后抽卡').waitFor()
  assert.equal(await page.locator('.draw-check[open]').count(),0)
  assert.equal(await page.locator('.purse').count(),0)
  assert.equal(posts.length,5)
  assert.deepEqual(errors,[])
  console.log('PASS cross-tab logout closed stale confirmation, no remote requests')
} finally {
  await browser.close()
}
