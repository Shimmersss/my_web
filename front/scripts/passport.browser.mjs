// Fresh visitor, one real tab per stop. No seeded achievements or application APIs.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium, webkit } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const response = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await response.text(), /src="\/@vite\/client"/)
else assert.equal(response.headers.get('x-shimmer-preview'), 'local', 'Start preview:local first')
const evidence = process.env.SHIMMER_PASSPORT_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const shoot = (page, name) => evidence && page.screenshot({ path: join(evidence, name + '.png'), fullPage: true, animations: 'disabled' })
const button = (page, name) => page.getByRole('button', { name, exact: true })

const stops = [
  ['海风投递', 'shimmer.sea-post.v1', async page => {
    await page.locator('.sea-post .send').click()
    await page.locator('.scene.sent').waitFor()
  }],
  ['风景拼图', 'shimmer.puzzle.v1.bakery.6', async page => {
    await button(page, '6 块').click()
    const piece = page.locator('.piece:enabled').first()
    for (let i = 0; i < 6; i++) {
      const id = await piece.getAttribute('data-piece')
      await piece.click()
      await page.locator('[data-slot="' + id + '"]').click()
    }
    await page.locator('.puzzle .result').waitFor()
  }],
  ['海边天文台', 'shimmer.sky.stamp.v1.winter', async page => {
    await button(page, '连星挑战').click()
    for (const star of ['天狼星', '南河三', '参宿四']) {
      await page.getByRole('button', { name: new RegExp('，' + star + '$') }).click()
    }
    await button(page, '下一组').waitFor()
  }],
  ['海湾棋桌', 'shimmer.chess.mates.v1', async page => {
    await button(page, '残局挑战').click()
    await page.locator('[data-square="c1"]').click()
    await page.locator('[data-square="c8"]').click()
    await page.getByText('将死，解开了！', { exact: true }).waitFor()
  }],
  ['口袋海岛', 'shimmer.island.v1', async page => {
    const map = page.getByRole('application', { name: '海岛画布' })
    await map.press('2')
    await map.press('Space')
    assert.ok(await button(page, '撤销').isEnabled())
  }]
]

const browser = process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
)
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 940 }, locale: 'zh-CN', reducedMotion: 'reduce' })
  context.setDefaultTimeout(12000)
  const faults = []
  context.on('page', page => page.on('pageerror', error => faults.push(error.message)))
  context.on('request', request => {
    const url = new URL(request.url())
    if (!['blob:', 'data:'].includes(url.protocol) && (url.origin !== base || !['GET', 'HEAD'].includes(request.method()))) {
      faults.push(request.method() + ' ' + url.pathname)
    }
  })
  const book = await context.newPage()
  const festival = button(book, '花火')
  async function check(count) {
    await book.getByRole('heading', { name: '海岸集章册' }).waitFor()
    await book.waitForFunction(n => document.querySelectorAll('.stops li.earned').length === n &&
      document.querySelectorAll('.postcard .sticker').length === n + 1, count)
    assert.equal(await book.locator('.stops .section-title b').innerText(), String(count))
    assert.equal(await festival.isEnabled(), count === 5)
    assert.equal(await book.locator('#greeting').inputValue(), '')
  }

  await book.goto(base + '/passport')
  await check(0)
  await book.locator('.postcard[aria-busy=false]').waitFor()
  await shoot(book, 'departure')
  for (const [index, [name, , play]] of stops.entries()) {
    const link = book.getByRole('link', { name: '去' + name, exact: true })
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click()])
    await tab.bringToFront()
    await play(tab)
    await shoot(tab, 'stop-' + (index + 1))
    await tab.close()
    await book.bringToFront()
    await check(index + 1)
    assert.ok(await book.locator('li.earned').filter({ has: link }).getByText('已集').isVisible())
    console.log(name, index + 1, '/ 5')
  }

  // Compare exactly the five achievements earned here, never the rest of storage.
  const snapshot = () => book.evaluate(keys => Object.fromEntries(
    keys.map(key => [key, localStorage.getItem(key)])
  ), stops.map(stop => stop[1]))
  const scores = await snapshot()
  assert.ok(Object.values(scores).every(Boolean))
  await book.reload()
  await check(5)
  assert.deepEqual(await snapshot(), scores)
  if (evidence) await writeFile(join(evidence, 'scores.json'), JSON.stringify(scores, null, 2))
  await festival.click()
  await book.locator('.postcard[aria-busy=false] canvas[aria-label^="花火明信片"]').waitFor()
  const first = button(book, '移动出发章')
  const left = () => first.evaluate(el => parseFloat(el.style.left))
  const start = await left()
  await first.focus()
  for (const i of [1, 2]) {
    await book.keyboard.press('ArrowRight')
    assert.ok(await first.evaluate(el => document.activeElement === el))
    assert.ok(Math.abs(await left() - start - i * 12 * 100 / 1620) < .001)
  }
  await button(book, '重新排列').click()
  assert.equal(await left(), start)
  await shoot(book, 'festival')
  const [download] = await Promise.all([book.waitForEvent('download'), button(book, '保存明信片').click()])
  const png = await readFile(await download.path())
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1620, 1080])
  if (evidence) await download.saveAs(join(evidence, 'postcard.png'))
  assert.deepEqual(faults, [])
  console.log('Five real stamps survived reload, unlocked fireworks and exported a 1620 × 1080 PNG.')
} finally { await browser.close() }
