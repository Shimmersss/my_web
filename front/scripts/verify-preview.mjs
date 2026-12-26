// Against an already-running preview:local instance. Read-only browsing and
// browser-local actions only. No account file, API keys or test database needed.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const response = await fetch(base + '/', { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(5000) })
assert.equal(response.headers.get('x-shimmer-preview'), 'local', 'Start npm run preview:local on this port first')

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: 'chrome' })
try {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, colorScheme: 'light' })
  const faults = []
  const button = name => page.getByRole('button', { name, exact: true })
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => faults.push(error.message))
  page.context().on('request', req => {
    const url = new URL(req.url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return
    if (url.origin !== base || !['GET', 'HEAD'].includes(req.method())) faults.push(req.method() + ' ' + url.pathname)
  })
  const layout = async () => {
    await page.locator('main h1').waitFor({ state: 'attached' })
    const state = await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const root = document.documentElement
      return {
        overflow: root.scrollWidth - root.clientWidth,
        headings: document.querySelectorAll('h1').length,
        main: document.querySelectorAll('main').length
      }
    })
    assert.deepEqual(state, { overflow: 0, headings: 1, main: 1 }, page.url())
  }
  const tasks = await page.request.get(base + '/api/workspace/tasks')
  assert.equal(tasks.status(), 401)
  assert.match(tasks.headers()['cache-control'], /no-store/)
  await page.goto(base + '/')
  await button('摸摸站长猫').click()
  await page.locator('.cat-plane .note').waitFor()
  await layout()
  await button('固定专注列车').click()
  await button('已固定').click()
  await page.waitForFunction(() => document.querySelectorAll('.tool').length === 1)
  await button('切换到深色模式').click()
  await page.locator('html.dark').waitFor()
  console.log('Home, personal pins, theme and private task boundary passed')

  await page.locator('.scene-controls a').click()
  await button('切换到黄昏').click()
  await button('切换到星夜').waitFor()
  await button('开启雨景').click()
  await button('隐藏计时与控制').click()
  await page.mouse.move(480, 370)
  await page.mouse.down()
  await page.mouse.move(940, 530, { steps: 18 })
  await page.mouse.up()
  await button('显示计时与控制').click({ position: { x: 120, y: 500 } })
  await button('拍明信片').click()
  const save = page.getByRole('link', { name: '保存图片' })
  await save.waitFor()
  const captured = await save.evaluate(async element => {
    const image = new Image()
    image.src = element.href
    await image.decode()
    return element.protocol === 'blob:' && image.naturalWidth > 900 && image.naturalHeight > 500
  })
  assert.equal(captured, true)
  const original = await save.getAttribute('href')
  await button('光绘').click()
  const art = page.getByRole('application', { name: '光绘画布' })
  assert.equal(await button('琥珀').evaluate(el => getComputedStyle(el).touchAction), 'manipulation')
  await art.click({ position: { x: 100, y: 80 } })
  await art.press('ArrowUp')
  await art.press('Enter')
  await button('撤销一笔').click()
  await button('重做一笔').click()
  await button('完成光绘').click()
  await save.waitFor()
  const updated = await save.getAttribute('href')
  assert.notEqual(updated, original)
  await button('光绘').click()
  await button('清空笔迹').click()
  await page.keyboard.press('Escape')
  await art.waitFor({ state: 'detached' })
  assert.equal(await save.getAttribute('href'), updated)
  await button('回到车窗').click()
  await button('退出沉浸模式').click()
  await layout()
  console.log('Scene, postcard, light painting, undo, cancel and exit passed')

  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox', { name: '查找工具或功能' })
  await input.fill('极光')
  await input.press('Enter')
  await button('关闭极光').waitFor()
  assert.equal(new URL(page.url()).searchParams.get('sky'), 'aurora')
  await page.setViewportSize({ width: 320, height: 568 })
  await layout()
  await button('开启雨景').click()
  await button('开启极光').click()
  assert.equal(await button('开启雨景').getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('Escape')
  await button('沉浸模式').waitFor()
  assert.equal(await button('沉浸模式').evaluate(element => element === document.activeElement), true)
  console.log('Sky shortcuts, mobile weather controls and keyboard return passed')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/excerpt')
  await button('试读手册').click()
  await page.waitForFunction(() => document.querySelector('#page-words')?.value.includes('从车窗看海'))
  await button('下一页').click()
  await page.waitForFunction(() => document.querySelector('#page-words')?.value.includes('把光画下来'))
  await button('摘取本页').click()
  assert.match(await page.locator('#excerpt-source').inputValue(), /银白色/)
  await button('撤销上次').click()
  assert.equal(await page.locator('#excerpt-source').inputValue(), '')
  await layout()
  await page.goto(base + '/publications')
  await button('试用手册题录').click()
  await page.locator('.folder li').waitFor()
  assert.equal(await page.locator('.folder li').count(), 1)
  await layout()
  console.log('PDF rendering, text extraction, undo and local citation worker passed')

  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(base + '/guestbook')
  await page.locator('.count').waitFor()
  await layout()
  await button('登录后留言').click()
  await page.locator('#shimmer-login-username').waitFor()
  await layout()
  assert.deepEqual(faults, [])
  console.log('Narrow guestbook, login and zero writes or cross-origin requests passed')
} finally {
  await browser.close()
}
