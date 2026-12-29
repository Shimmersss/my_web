// Opt-in: pass only this preview's workbench-XXXXXX directory name.
// Uses the generated non-admin H2 account. Never accepts a username, token,
// real password, arbitrary host or account file on the command line.
import assert from 'node:assert/strict'
import { lstat, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { previewRunRoot } from './preview-profile.mjs'
const { chromium, webkit } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const response = await fetch(base, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(5000) })
assert.equal(response.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')
assert.equal(response.headers.get('x-shimmer-library'), 'temporary', 'Use a disposable test library')
assert.equal(response.headers.get('x-shimmer-profile'), 'temporary')
const home = process.argv[2]
assert.ok(/^workbench-[a-zA-Z0-9]{6}$/.test(home), 'Pass only the directory name from the local preview')
const dir = join(previewRunRoot(), home)
const path = join(dir, 'preview.local')
assert.ok((await lstat(dir)).isDirectory() && (await lstat(path)).isFile())
const account = JSON.parse(await readFile(path, 'utf8'))
assert.ok(account.username === 'station' && /^[a-f0-9]{32}$/.test(account.password))

const browser = process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
)
try {
  const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce', serviceWorkers: 'block' })
  context.setDefaultTimeout(12000)
  const withoutStorage = process.argv.includes('--without-storage')
  if (withoutStorage) {
    // Keep IndexedDB and the real cookie session available. With no storage
    // events, the peer tabs must receive the change via BroadcastChannel.
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage unavailable', 'SecurityError') }
      })
    })
  }
  const faults = []
  context.on('page', page => page.on('pageerror', error => faults.push(error.name)))
  await context.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (['blob:', 'data:'].includes(url.protocol) || (url.origin === base && (
      ['HEAD', 'GET'].includes(request.method()) ||
      (request.method() === 'POST' && ['/api/auth/login', '/api/auth/logout'].includes(url.pathname))
    ))) return route.continue()
    faults.push('Unexpected request')
    return route.abort()
  })
  const deck = await context.newPage()
  const other = await context.newPage()
  const button = (page, name) => page.getByRole('button', { name, exact: true }).first()
  const field = name => deck.getByLabel(name, { exact: true })
  const shelf = name => deck.getByText(name, { exact: true })
  async function make(name) {
    await button(deck, '新建卡组').click()
    await field('卡组名称').fill(name)
    await field('问题').fill('在海边看到什么')
    await field('答案').fill('一条船')
    await button(deck, '加入卡组').click()
    await button(deck, '保存到本机').click()
    await deck.getByText('已保存到此浏览器。', { exact: true }).waitFor()
    await button(deck, '所有卡组').click()
    await shelf(name).waitFor()
  }
  async function login() {
    await button(other, '登录').click()
    await other.locator('#shimmer-login-username').fill(account.username)
    try { await other.locator('#shimmer-login-password').fill(account.password) }
    catch { throw new Error('Could not enter the local preview credentials') }
    await other.locator('.auth-form button[type=submit]').click()
    await other.locator('.station-nav .profile').waitFor()
  }
  async function logout() {
    await other.locator('.station-nav .profile').click()
    await button(other, '退出登录').click()
    await button(other, '登录').waitFor()
  }
  await deck.goto(base + '/recall')
  if (withoutStorage) {
    assert.equal(await deck.evaluate(() => {
      try { window.localStorage.getItem('theme') } catch (error) { return error.name }
    }), 'SecurityError')
  }
  await make('游客的卡组')
  await other.goto(base + '/')
  await login()
  await deck.getByText('这里会收好你保存的卡组', { exact: true }).waitFor()
  assert.equal(await shelf('游客的卡组').count(), 0)
  await make('会员的卡组')

  // Opening the price confirmation must never submit a draw. The context
  // rejects all non-login mutations, including uploads and paid requests.
  const draw = await context.newPage()
  const media = await context.newPage()
  await draw.goto(base + '/moonlit-draw')
  await draw.locator('.purchase').click()
  await draw.locator('.draw-check[open]').waitFor()
  await media.goto(base + '/media')
  await media.locator('.room-tabs').waitFor()

  // Drop the first identity read in each tab. A second notification for
  // the same logout must not race the failed read or expose old contents.
  const workspaces = [deck, draw, media]
  const checks = workspaces.map(() => 0)
  for (const [i, page] of workspaces.entries()) {
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/api/auth/me') checks[i]++
    })
    await page.route('**/api/auth/me', route => route.abort(), { times: 1 })
  }
  await logout()
  const shield = deck.getByRole('dialog', { name: '确认当前账号' })
  await button(shield, '重新确认').waitFor()
  await deck.keyboard.press('Escape')
  assert.ok(await shield.evaluate(el => el.matches(':modal')))
  await draw.locator('.draw-check[open]').waitFor({ state: 'detached' })
  await media.locator('.room-tabs').waitFor({ state: 'detached' })
  assert.deepEqual(checks, [1, 1, 1])
  await button(draw, '重试').click()
  await button(media, '重试').click()
  await button(draw, '登录后抽卡').waitFor()
  await button(media, '登录后打开片库').waitFor()
  await button(shield, '重新确认').click()
  await shelf('游客的卡组').waitFor()
  assert.equal(await shelf('会员的卡组').count(), 0)
  assert.equal(await shield.count(), 0)

  await login()
  await shelf('会员的卡组').waitFor()
  await media.locator('.room-tabs').waitFor()
  await draw.locator('.purchase:enabled').waitFor()
  assert.equal(await draw.locator('.draw-check[open]').count(), 0)
  assert.equal(await shelf('游客的卡组').count(), 0)
  await logout()
  await shelf('游客的卡组').waitFor()
  await button(media, '登录后打开片库').waitFor()
  await button(draw, '登录后抽卡').waitFor()
  assert.equal(await shelf('会员的卡组').count(), 0)
  assert.deepEqual(faults, [])
  console.log('Separate decks, draw confirmation and library across tabs, interrupted read and recovery passed',
    withoutStorage ? '(localStorage unavailable)' : '(normal storage)')
} finally { await browser.close() }
