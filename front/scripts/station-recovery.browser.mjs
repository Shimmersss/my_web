// Simulate an unavailable lazy chunk by interrupting its real network request.
// Only run against the production bundle served by the local preview.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { chromium, webkit } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const response = await fetch(base, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(5000) })
assert.equal(response.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')

const assets = new URL('../dist/assets/', import.meta.url)
async function asset(extension, marker) {
  const matches = []
  for (const name of await readdir(assets)) {
    if (name.endsWith(extension) && (await readFile(new URL(name, assets), 'utf8')).includes(marker)) matches.push(name)
  }
  assert.equal(matches.length, 1)
  return base + '/assets/' + matches[0]
}
const script = await asset('.js', '海岸集章册-')
const stylesheet = await asset('.css', '.print-desk')
const safari = process.argv.includes('--webkit')
const browser = safari ? await webkit.launch() : await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
)
const faults = []
async function interrupted(url) {
  const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => faults.push(error.message.slice(0, 90)))
  await page.route(url, route => route.abort())
  return page
}
async function failedEntry(url) {
  const first = await interrupted(url)
  await first.goto(base + '/passport')
  await first.getByRole('heading', { name: '这一页没能打开' }).waitFor()
  await first.unroute(url)
  return first
}
function button(page, name) {
  return page.getByRole('button', { name, exact: true })
}
async function searchFor(page, name) {
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: '查找工具或功能' })
  await search.fill(name)
  await search.press('Enter')
}
async function makeDraft(page) {
  await button(page, '新建').click()
  await page.getByLabel('新导图的中心主题').fill('暂存的草稿')
  await button(page, '创建导图').click()
  const root = page.locator('.me-root')
  await root.filter({ hasText: '暂存的草稿' }).waitFor()
  return root
}
try {
  for (const url of [script, stylesheet]) {
    const first = await failedEntry(url)
    await button(first, '重新加载').click()
    await first.getByRole('heading', { name: '海岸集章册' }).waitFor()
    assert.equal(first.context().pages().length, 1)
    await first.context().close()
  }

  // Hold the retry open while the visitor uses the header to reach a
  // working tool. Finishing the old request must never reload that tool.
  const delayed = await failedEntry(script)
  const documents = []
  delayed.on('request', request => { if (request.isNavigationRequest()) documents.push(request.url()) })
  let release
  const hold = new Promise(resolve => { release = resolve })
  await delayed.route(script, async route => { await hold; await route.continue() })
  try {
    await Promise.all([
      delayed.waitForRequest(request => request.url() === script && request.resourceType() === 'fetch'),
      button(delayed, '重新加载').click()
    ])
    assert.ok(await button(delayed, '正在重新加载…').isDisabled())
    await searchFor(delayed, '思维导图')
    await delayed.getByRole('heading', { name: '思维导图' }).waitFor()
  } finally { release() }
  await makeDraft(delayed)
  assert.equal(delayed.url(), base + '/mind-map')
  assert.deepEqual(documents, [])
  await delayed.context().close()

  const page = await interrupted(script)
  await page.goto(base + '/mind-map')
  const root = await makeDraft(page)
  let navigations = 0
  page.on('framenavigated', () => navigations++)
  await searchFor(page, '海岸集章册')
  await button(page, '离开').click()
  await page.getByText(/页面资源暂时无法载入/).waitFor()
  assert.equal(page.url(), base + '/mind-map')
  assert.equal(navigations, 0)
  assert.equal(await root.innerText(), '暂存的草稿')
  await button(page, '加分支').click()
  await page.getByLabel('节点文字').waitFor()
  assert.deepEqual(faults, [])
  console.log('Same-tab JS and CSS retry, navigation during recovery, and draft preservation passed')
} finally { await browser.close() }
