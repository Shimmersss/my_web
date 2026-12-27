// Run only against a dedicated local H2/MySQL test account. This checks the real
// app, server and public-provider episode guide. No network results are mocked.
// SHIMMER_MEDIA_PORT=... SHIMMER_MEDIA_ACCOUNTS=... SHIMMER_MEDIA_PUBLIC=1 node front/scripts/media-seasons.browser.mjs
// Optional SHIMMER_MEDIA_GUIDE=bangumi (default tvmaze), SHIMMER_MEDIA_EVIDENCE and CHROME_PATH.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
const port = Number(process.env.SHIMMER_MEDIA_PORT)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535, 'Loopback frontend port required')
assert.equal(process.env.SHIMMER_MEDIA_PUBLIC, '1', 'Explicitly allow public guide queries')
assert.ok(process.env.SHIMMER_MEDIA_ACCOUNTS, 'Path to isolated test accounts required')
const base = 'http://127.0.0.1:' + port
const probe = await fetch(base + '/', { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(5000) })
assert.equal(probe.headers.get('x-shimmer-preview'), 'local')
assert.match(probe.headers.get('x-shimmer-profile') || '', /^cinema-(?:check|test-[a-z0-9-]+)$/)
const source = process.env.SHIMMER_MEDIA_GUIDE || 'tvmaze'
assert.ok(['tvmaze', 'bangumi'].includes(source))
const id = source === 'tvmaze' ? '526' : '975'
const url = source === 'tvmaze' ? 'https://www.tvmaze.com/shows/526' : 'https://bgm.tv/subject/975'
const date = source === 'tvmaze' ? '2005-03-24' : '1999-10-20'
const evidence = process.env.SHIMMER_MEDIA_EVIDENCE && resolve(process.env.SHIMMER_MEDIA_EVIDENCE)
if (evidence) {
  assert.ok(evidence.split(/[\\/]/).includes('.run'))
  await mkdir(evidence, { recursive: true })
}
const account = JSON.parse(await readFile(join(process.env.SHIMMER_MEDIA_ACCOUNTS, 'screen.local'), 'utf8'))
const tag = randomUUID().slice(0, 8)
const book = '分集资料 · ' + tag
const name = '海湾双季 · ' + tag
const names = ['A S02E03', 'Z EP01', 'R 第1季第3集', 'Y 第一季第三话', '0 2024 1080p', 'T S02E01']
const order = [1, 2, 3, 5, 0, 4].map(i => names[i])
// Original eight-second silent PCM, small enough for both test profiles.
const pcm = Buffer.alloc(44 + 8 * 8000 * 2)
pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8)
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22)
pcm.writeUInt32LE(8000, 24); pcm.writeUInt32LE(16000, 28); pcm.writeUInt16LE(2, 32)
pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(pcm.length - 44, 40)
const files = names.map(title => ({ name: title + '.wav', mimeType: 'audio/wav', buffer: pcm }))
const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1440, height: 920 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(24000)
const errors = []
const guideReads = []
const routePath = '/api/media/discover/episodes'
let changes = 0
page.on('pageerror', () => errors.push('uncaught'))
page.on('console', message => { if (message.type() === 'warning') errors.push('browser warning') })
page.on('request', req => {
  const u = new URL(req.url())
  if (u.protocol.startsWith('http') && u.origin !== base) errors.push('cross-origin')
  if (u.pathname.endsWith('/order')) changes++
  if (u.pathname !== routePath) return
  const params = [...u.searchParams.keys()].sort().join(',')
  if (req.method() !== 'GET' || req.postData() || !req.headers()['x-media-owner']
      || params !== 'id,page,source' || u.searchParams.get('source') !== source
      || u.searchParams.get('id') !== id || !/^[1-9]\d?$/.test(u.searchParams.get('page'))) errors.push('unexpected guide query')
  guideReads.push(Number(u.searchParams.get('page')))
})
const find = (role, name, parent = page) => parent.getByRole(role, { name, exact: true })
const btn = (name, parent) => find('button', name, parent)
const field = (name, parent) => find('textbox', name, parent)
const libraryRead = () => page.waitForResponse(r => r.url() === base + '/api/media/library' && r.status() === 200)
async function views(label) {
  const dialog = page.locator('dialog.cine-dialog[open]')
  for (const [width, height] of [[1440, 920], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height })
    const overflow = await dialog.evaluate(async node => {
      await document.fonts.ready
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      return [document.documentElement, node, ...node.querySelectorAll('.guide ol,.file-picker ol,.playlist ol')]
        .some(el => el.scrollWidth > el.clientWidth + 1)
    })
    assert.equal(overflow, false, label + '/' + width)
    if (evidence) await dialog.screenshot({ path: join(evidence, source + '-' + label + '-' + width + '.png'), animations: 'disabled' })
  }
  await page.setViewportSize({ width: 1440, height: 920 })
}
const manage = btn('管理剧集' + name)
const detail = find('dialog', name)
const guide = find('region', '分集核对')
const guideList = find('list', '本页分集核对结果')
const filter = () => find('combobox', '按季筛选分集')
async function readGuide(action, n) {
  const sent = page.waitForResponse(r => new URL(r.url()).pathname === routePath && new URL(r.url()).searchParams.get('page') === String(n))
  await btn(action, guide).click()
  const r = await sent
  assert.equal(r.status(), 200, 'Upstream guide unavailable')
  const data = (await r.json()).data
  assert.equal(data.page, n)
  assert.equal(data.source, source)
  assert.equal(data.id, id)
  assert.ok(data.items.length > 0 && data.items.length <= 100)
  await guideList.waitFor()
  await guide.getByRole('heading', { name: new RegExp('第 ' + n + ' 页$') }).waitFor()
}
async function removeFixtures() {
  // Only the random, source-matched items created by this run may be removed.
  const read = libraryRead()
  await page.reload()
  const current = (await (await read).json()).data
  const series = current.series.find(s => s.title === name)
  if (series) {
    assert.ok(series.mine && series.source.url === url && series.episodes.every(ep => names.includes(ep.title)))
    assert.ok(!current.uploads.some(u => u.seriesId === series.id), 'Local upload incomplete, retain for inspection')
    await manage.click()
    await btn('编辑', detail).click()
    await btn('删除剧集').click()
    const confirm = find('dialog', '删除整部剧集')
    assert.ok((await confirm.innerText()).includes(name))
    await btn('确认删除', confirm).click()
    await confirm.waitFor({ state: 'hidden' })
  }
  const saved = current.bookmarks.find(b => b.title === book)
  if (saved) {
    assert.equal(saved.url, url)
    await btn('收藏夹').click()
    await btn('移除收藏' + book).click()
    await btn('确认移除' + book).click()
    await find('link', book).waitFor({ state: 'hidden' })
  }
}
let started = false
try {
  await page.goto(base + '/media')
  const login = find('dialog', '账号登录')
  await login.waitFor()
  try {
    await field('用户名', login).fill(account.username)
    await field('密码', login).fill(account.password)
  } catch { throw new Error('Could not fill local login') }
  const signedIn = libraryRead()
  await btn('登录', login).click()
  const initial = (await (await signedIn).json()).data
  assert.ok(!initial.uploads.length, 'Use a test account with no pending uploads')
  assert.ok(!initial.bookmarks.some(b => b.url === url || b.title === book), 'Use an account without this guide bookmark')
  assert.ok(!initial.series.some(s => s.title === name))
  started = true
  await btn('收藏夹').click()
  await btn('添加链接').click()
  const add = find('dialog', '添加链接')
  await field('标题', add).fill(book)
  await field('来源页网址', add).fill(url)
  await field('备注', add).fill('本地备注不可写入公开查询。')
  await btn('保存链接', add).click()
  await btn('用资料建剧集 ' + book).click()
  const create = find('dialog', '用资料建剧集')
  await field('名称', create).fill(name)
  await create.locator('input[aria-label="上传媒体文件"]').setInputFiles(files)
  const sort = find('combobox', '本批顺序')
  assert.equal(await sort.inputValue(), 'name')
  await sort.selectOption('season')
  const rawNames = await create.locator('.file-picker .name .cine-trim').allTextContents()
  assert.deepEqual(rawNames, order.map(n => n + '.wav'))
  await create.locator('.season-summary summary').click()
  assert.match(await create.locator('.season-summary').innerText(), /重号 1/)
  await create.locator('.file-picker').scrollIntoViewIfNeeded()
  await views('batch')
  await btn('保存并上传 6 集').click()
  await manage.waitFor()
  await page.locator('.transfers').waitFor({ state: 'hidden', timeout: 48000 })
  await manage.click()
  await detail.waitFor()
  await btn('核对分集', guide).waitFor()
  const epTitles = () => detail.locator('.episodes .ep strong').allTextContents()
  assert.deepEqual(await epTitles(), order)
  await detail.locator('.season-summary summary').click()
  await filter().selectOption('2')
  assert.deepEqual(await epTitles(), order.slice(3, 5))
  await views('season-two')
  await filter().selectOption('unknown')
  assert.deepEqual(await epTitles(), [order[5]])
  await filter().selectOption('1')
  await btn('调整顺序').click()
  assert.deepEqual(await epTitles(), order)
  await btn('完成调序').click()
  assert.deepEqual(await epTitles(), order.slice(0, 3))
  assert.deepEqual(guideReads, [])
  // Exercise cancellation while the actual request is pending. Never
  // replace the response with a fabricated page.
  const pattern = '**/api/media/discover/episodes?*'
  let release
  const gate = new Promise(resolve => { release = resolve })
  let aborted = false
  await page.route(pattern, async route => {
    await gate
    try { await route.continue() }
    catch (error) { if (!aborted || !error.message.includes('Route is already handled')) throw error }
  })
  try {
    const sent = page.waitForRequest(req => new URL(req.url()).pathname === routePath)
    await btn('核对分集', guide).click()
    await sent
    await btn('取消', guide).click()
    await btn('核对分集', guide).waitFor()
    aborted = true
  } finally { release(); await page.unroute(pattern) }
  await readGuide('核对分集', 1)
  assert.equal(await guideList.locator('time').first().getAttribute('datetime'), date)
  assert.equal(await guide.locator('.credit a').getAttribute('href'), url)
  assert.equal(await guide.locator('.credit a').getAttribute('referrerpolicy'), 'no-referrer')
  if (source === 'tvmaze') assert.match(await guide.locator('.credit').innerText(), /CC BY-SA/)
  assert.equal(await guideList.locator('.versions').count(), 1)
  await views('guide')
  await readGuide('下一页', 2)
  await readGuide('上一页', 1)
  const versions = guideList.locator('.versions')
  await versions.locator('summary').click()
  assert.equal(await versions.locator('button').count(), 2)
  await guide.locator('.counts button').filter({ hasText: '未匹配' }).click()
  assert.equal(await guideList.locator('.play').count(), 0)
  await guide.locator('.counts button').filter({ hasText: '已入库' }).click()
  await guideList.getByRole('button', { name: /^播放已入库的 S01E01/ }).click()
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > .2)
  await btn('暂停').click()
  await filter().selectOption('2')
  assert.deepEqual(await page.locator('.playlist li strong').allTextContents(), order.slice(3, 5))
  await views('player')
  await btn('关闭播放器').click()
  assert.deepEqual(guideReads, [1, 1, 2, 1])
  assert.equal(changes, 0)
  assert.deepEqual(errors, [])
  console.log('PASS ' + source + ' public guide pages, cancellation, match playback, S1/S2, duplicate and gap, original order, 1440/390/320')
} finally {
  try { if (started) await removeFixtures() } finally { await browser.close() }
}
