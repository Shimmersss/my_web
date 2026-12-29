// Run with the isolated preview. All sessions are fresh browser profiles.
// Chromium uses a virtual microphone. No user device, login or server writes.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodeDeck } from '../src/views/Recall/cards.js'

const { chromium, webkit } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const base = 'http://127.0.0.1:' + port
const home = await fetch(base, { redirect: 'error', signal: AbortSignal.timeout(5000) })
if (process.argv.includes('--dev')) assert.match(await home.text(), /src="\/@vite\/client"/)
else assert.equal(home.headers.get('x-shimmer-preview'), 'local', 'Run preview:local first')
const evidence = process.env.SHIMMER_STUDY_EVIDENCE
if (evidence) await mkdir(evidence, { recursive: true })
const sample = fileURLToPath(new URL('../src/assets/documents/coast-notes.pdf', import.meta.url))
const safari = process.argv.includes('--webkit')
const args = ['--use-fake-device-for-media-stream', '--mute-audio']
if (process.env.SHIMMER_STUDY_SPEECH) args.push('--use-file-for-fake-audio-capture=' + resolve(process.env.SHIMMER_STUDY_SPEECH))
const browser = safari ? await webkit.launch() : await chromium.launch({
  args, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
})
const faults = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const label = (p, name) => p.getByLabel(name, { exact: true })
const heading = (p, name) => p.getByRole('heading', { name, exact: true })
const file = (name, content, mimeType = 'text/plain') => ({ name, mimeType, buffer: Buffer.from(content) })

async function visit(path, width = 1440, context) {
  const mobile = width < 600
  if (!context) {
    context = await browser.newContext({
      viewport: { width, height: mobile ? width === 320 ? 568 : 844 : 900 },
      locale: 'zh-CN', colorScheme: width === 320 ? 'dark' : 'light', hasTouch: mobile, isMobile: mobile,
      reducedMotion: 'reduce'
    })
    context.on('request', request => {
      const url = new URL(request.url())
      if (['blob:', 'data:'].includes(url.protocol)) return
      if (url.origin !== base || !['GET', 'HEAD'].includes(request.method()) ||
          /secret|private|should-not-load/.test(request.url())) faults.push(request.method() + ' ' + url.pathname)
    })
    await context.addInitScript(() => {
      const urls = new Set()
      const create = URL.createObjectURL.bind(URL)
      const revoke = URL.revokeObjectURL.bind(URL)
      window.studyResources = { urls, streams: [] }
      URL.createObjectURL = value => {
        const url = create(value)
        urls.add(url)
        return url
      }
      URL.revokeObjectURL = url => { urls.delete(url); revoke(url) }
      if (navigator.mediaDevices?.getUserMedia) {
        const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        navigator.mediaDevices.getUserMedia = async options => {
          const stream = await getMedia(options)
          window.studyResources.streams.push(stream)
          return stream
        }
      }
    })
  }
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => faults.push(error.message.slice(0, 240)))
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.text().includes('[Vue warn]')) faults.push(msg.text().slice(0, 180))
  })
  await page.goto(base + path)
  await page.locator('main h1').first().waitFor()
  return page
}

async function layout(p, name) {
  const state = await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return {
      headings: document.querySelectorAll('h1').length,
      main: document.querySelectorAll('main').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      clipped: [...document.querySelectorAll('main button, dialog[open]')].filter(el =>
        el.clientWidth && el.scrollWidth > el.clientWidth + 2 && !el.querySelector('.name')
      ).map(el => el.innerText.slice(0, 40))
    }
  })
  assert.deepEqual(state, { headings: 1, main: 1, overflow: 0, clipped: [] }, name)
  const surface = p.locator('main .station-width:is(.mind,.recall,.rehearsal,.passport)')
  assert.equal(await surface.getByRole('img', { name: '', exact: true }).count(), 0, name + ' has unnamed images')
  if (evidence) await p.screenshot({ path: join(evidence, name + '.png'), fullPage: true, animations: 'disabled' })
}
async function download(p, name) {
  const [item] = await Promise.all([p.waitForEvent('download'), button(p, name).click()])
  const data = await readFile(await item.path())
  assert.ok(data.length)
  if (evidence) await writeFile(join(evidence, item.suggestedFilename()), data)
  return data
}
async function homeAndRelease(p, dirty = false) {
  await p.getByRole('link', { name: '闪闪小站首页', exact: true }).first().click()
  if (dirty) await p.locator('.n-dialog').getByRole('button', { name: '离开', exact: true }).click()
  await p.locator('#quick-access').waitFor()
  await p.waitForFunction(() => !studyResources.urls.size)
  assert.equal(await p.evaluate(() => studyResources.streams.some(stream => stream.active)), false)
}

async function navigation() {
  const p = await visit('/')
  const names = ['思维导图', '拾贝复习', '演讲排练', '海风投递', '风景拼图', '海边天文台', '海湾棋桌', '口袋海岛', '海岸集章册']
  await p.locator('#quick-access').waitFor()
  for (const name of names) {
    assert.equal(await heading(p, name).count(), 1)
    await button(p, '固定' + name).click()
  }
  await button(p, '已固定').click()
  await p.waitForFunction(n => document.querySelectorAll('.tool-link').length === n, names.length)
  await p.locator('.n-message').first().waitFor({ state: 'detached' })
  await layout(p, 'new-tools')
  await p.reload()
  assert.equal(await p.locator('.tool-link h3').first().innerText(), names.at(-1))
  await button(p, '休闲').last().click()
  await p.waitForFunction(() => !document.querySelector('a.tool-link[href="/recall"]'))
  for (const name of names.slice(3)) assert.equal(await heading(p, name).count(), 1)
  await p.keyboard.press('Control+k')
  const search = p.getByRole('combobox', { name: '查找工具或功能' })
  await search.fill('脑图')
  await search.press('Enter')
  await heading(p, '思维导图').waitFor()
  await p.context().close()
  console.log('Nine new entries, pin persistence, leisure filter and search passed')
}

async function diagram() {
  const p = await visit('/mind-map')
  const map = p.locator('.map-container')
  await map.waitFor()
  assert.equal(await p.locator('.me-tpc').count(), 14)
  await layout(p, 'map')
  await map.press('ArrowDown')
  const selected = label(p, '当前节点')
  assert.equal(await selected.locator('option:checked').innerText().then(t => t.trim()), '选一个观察点')
  await map.press('Insert')
  await label(p, '节点文字').fill('潮水往哪里去')
  await button(p, '确定').click()
  await p.getByText('潮水往哪里去', { exact: true }).first().waitFor()
  await button(p, '撤销').click()
  assert.equal(await p.locator('.me-tpc').count(), 14)
  await button(p, '重做').click()
  assert.equal(await p.locator('.me-tpc').count(), 15)
  // Mind Elixir measures two separate pointer-up instants for double-taps.
  await p.locator('.me-tpc').filter({ hasText: '潮水往哪里去' }).dblclick({ delay: 45 })
  await label(p, '节点文字').fill('记下方位')
  await label(p, '节点文字').press('Enter')
  await button(p, '上移').click()
  await button(p, '升一级').click()
  await button(p, '降一级').click()
  await button(p, '切换到深色模式').click()
  await p.locator('html.dark').waitFor()
  await layout(p, 'map-night')
  const png = await download(p, '存为图片')
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.ok(png.readUInt32BE(16) > 800 && png.readUInt32BE(20) > 350 && png.length > 8000)
  const text = await download(p, '保存大纲')
  assert.match(text.toString(), /记下方位/)
  // Dispatching a download is not proof the user kept it.
  await p.getByRole('link', { name: '闪闪小站首页', exact: true }).first().click()
  await p.locator('.n-dialog').getByText(/导图修改/).waitFor()
  await button(p, '继续使用').click()
  await p.locator('.n-dialog').waitFor({ state: 'detached' })
  await button(p, '编辑大纲').click()
  await label(p, '选择大纲文件').setInputFiles(file('test.txt', text))
  await p.waitForFunction(() => document.querySelector('dialog textarea').value.includes('记下方位'))
  await label(p, '文字大纲').fill('# first\n# other')
  await button(p, '应用大纲').click()
  await p.getByText(/请检查第 2 行/).waitFor()
  await label(p, '文字大纲').fill('潮汐漫谈\n第一问\n  <img src="/should-not-load">\n  观察位置\n第二问\n  记录时间')
  await button(p, '应用大纲').click()
  assert.equal(await p.locator('.me-tpc img').count(), 0)
  assert.equal(await p.locator('.me-tpc').count(), 6)
  await button(p, '生成 3 张复习卡').click()
  await heading(p, '拾贝复习').waitFor()
  assert.equal(await label(p, '卡组名称').inputValue(), '潮汐漫谈')
  await button(p, '返回导图').click()
  await button(p, '去排练').click()
  await heading(p, '演讲排练').waitFor()
  assert.match(await label(p, '提词').inputValue(), /should-not-load/)
  await button(p, '下一段').click()
  assert.equal(await label(p, '段落标题').inputValue(), '第二问')
  await button(p, '返回导图').click()
  await map.waitFor()
  assert.equal(await p.locator('.me-tpc').count(), 6)
  await button(p, '生成 3 张复习卡').click()
  await label(p, '问题').fill('尚未加入的问题')
  await p.getByRole('link', { name: '闪闪小站首页', exact: true }).first().click()
  const guard = p.locator('.n-dialog')
  await guard.getByText(/导图修改.*草稿/).waitFor()
  await button(p, '继续使用').click()
  await guard.waitFor({ state: 'detached' })
  assert.equal(await label(p, '问题').inputValue(), '尚未加入的问题')
  await homeAndRelease(p, true)
  await p.context().close()
  console.log('Diagram edit, undo, keyboard, outline import, PNG and both in-page exercises passed')
}

async function draftBack() {
  const p = await visit('/rehearsal')
  await p.getByRole('link', { name: '先画一张导图' }).click()
  await button(p, '编辑大纲').click()
  const text = label(p, '文字大纲')
  await text.fill('只在对话框里')
  await p.goBack()
  await p.waitForURL(base + '/mind-map')
  assert.equal(await p.locator('.n-dialog').count(), 0)
  assert.equal(await text.inputValue(), '只在对话框里')
  await button(p, '应用大纲').click()
  assert.equal(await p.locator('.me-tpc').innerText(), '只在对话框里')
  await homeAndRelease(p, true)
  await p.context().close()
  console.log('Back while editing keeps the native dialog actionable without a second overlay')
}

async function readingCards() {
  const p = await visit('/excerpt')
  await label(p, '原文').fill('私人段落\n\n第二段先看海，再看海。\n\n另一段')
  await label(p, '整理结果').evaluate(input => {
    const i = input.value.lastIndexOf('海')
    input.focus()
    input.setSelectionRange(i, i + 1)
  })
  await button(p, '做复习卡').click()
  const passage = label(p, '从段落里选中答案')
  assert.equal(await passage.inputValue(), '第二段先看海，再看海。')
  assert.match(await p.locator('.cloze').innerText(), /先看海，再看【　　】/)
  await layout(p, 'excerpt-cloze')
  await button(p, '加入卡组').click()
  await button(p, '保存到本机').click()
  await button(p, '更新本机').waitFor()
  await button(p, '返回摘录').click()
  assert.match(await label(p, '原文').inputValue(), /私人段落/)
  const stored = await p.evaluate(() => new Promise((resolve, reject) => {
    const db = indexedDB.open('shimmer-recall', 1)
    db.onsuccess = () => {
      const read = db.result.transaction('decks').objectStore('decks').getAll()
      read.onsuccess = () => { db.result.close(); resolve(JSON.stringify(read.result)) }
      read.onerror = reject
    }
    db.onerror = reject
  }))
  assert.doesNotMatch(stored, /私人段落|另一段/)
  assert.match(stored, /先看海/)
  await p.context().close()
  console.log('Excerpt to cloze and return, precise repeated word and no surrounding paragraphs written passed')
}

async function recall() {
  const p = await visit('/recall')
  await layout(p, 'recall')
  await label(p, '选择卡组备份').setInputFiles(file('bad.json', '{"format":"test"}'))
  await p.getByText(/请选择从拾贝复习/).waitFor()
  await button(p, '新建卡组').click()
  await label(p, '卡组名称').fill('本机小试')
  await label(p, '问题').fill('第一张')
  await label(p, '答案').fill('日出')
  await button(p, '加入卡组').click()
  await button(p, '批量制卡').click()
  const textarea = label(p, '一行一组问答')
  await textarea.fill('第二张 => 礁石\n第一张 => 日出')
  await button(p, '批量添加').click()
  await p.locator('.composer .error').waitFor()
  assert.equal(await p.locator('.collection li').count(), 1)
  await textarea.fill('第二张 => 礁石\n第三张\t灰鲸')
  await button(p, '批量添加').click()
  await button(p, '移除第 1 张卡').click()
  await button(p, '编辑第 1 张卡').click()
  await label(p, '答案').fill('海边的礁石')
  await button(p, '撤销移除').click()
  await heading(p, '编辑第 2 张').waitFor()
  await button(p, '完成修改').click()
  assert.equal(await p.locator('.collection li').count(), 3)
  assert.deepEqual(await p.locator('.collection summary').allTextContents(), ['第一张', '第二张', '第三张'])
  assert.deepEqual(await p.locator('.collection .answer').allTextContents(), ['日出', '海边的礁石', '灰鲸'])
  await button(p, '复习 3 张').click()
  await button(p, '查看答案').waitFor()
  await p.keyboard.press('Space')
  await p.keyboard.press('1')
  await heading(p, '第二张').waitFor()
  await p.keyboard.press('z')
  await heading(p, '第一张').waitFor()
  await layout(p, 'recall-flip')
  await p.keyboard.press('4')
  for (const rating of ['1', '3']) {
    await button(p, '查看答案').waitFor()
    await p.keyboard.press('Space')
    await p.keyboard.press(rating)
  }
  await heading(p, '本轮完成').waitFor()
  await button(p, '保存到本机').click()
  await p.getByText('已保存到此浏览器。', { exact: true }).waitFor()
  const backup = await download(p, '导出备份')
  const checked = decodeDeck(backup.toString())
  assert.equal(checked.cards[0].plan.reps, 1)
  assert.ok(checked.cards[0].plan.due > checked.cards[1].plan.due)
  await button(p, '再练难卡').click()
  await heading(p, '第二张').waitFor()
  await button(p, '查看答案').click()
  await button(p, '记住了').click()
  await button(p, '查看卡组').click()
  assert.deepEqual(await download(p, '导出备份'), backup)
  const second = await visit('/recall', 1440, p.context())
  await second.locator('.decks .open').first().click()
  await label(p, '卡组名称').fill('第一次更新')
  await button(p, '更新本机').click()
  await p.getByText('已保存到此浏览器。', { exact: true }).waitFor()
  await label(second, '卡组名称').fill('保留另一个版本')
  await button(second, '更新本机').click()
  await button(second, '另存一份').click()
  await second.getByText('已保存到此浏览器。', { exact: true }).waitFor()
  await button(second, '所有卡组').click()
  await second.getByText('第一次更新', { exact: true }).waitFor()
  assert.equal(await second.locator('.decks li').count(), 2)
  await button(second, '删除本机卡组 保留另一个版本').click()
  await button(second, '删除卡组').click()
  await second.waitForFunction(() => document.querySelectorAll('.decks li').length === 1)
  await label(second, '选择卡组备份').setInputFiles(file('cards.json', backup, 'application/json'))
  assert.equal(await label(second, '卡组名称').inputValue(), '本机小试')
  await button(second, '编辑第 1 张卡').click()
  await label(second, '答案').fill('修改后要重新复习')
  await button(second, '完成修改').click()
  await button(second, '复习 1 张').waitFor()
  await button(second, '所有卡组').click()
  await button(second, '继续使用').click()
  assert.equal(await second.locator('.collection li').count(), 3)
  await homeAndRelease(p)
  await p.context().close()
  console.log('FSRS, undo, free retry, two-tab IndexedDB conflict, deletion, backup round trip and leave guard passed')
}

async function pdf() {
  const p = await visit('/rehearsal', 320)
  await layout(p, 'rehearsal-night')
  const picker = label(p, '选择排练 PDF')
  await picker.setInputFiles(file('bad.pdf', '%PDF-1.5\nbad', 'application/pdf'))
  await p.getByText(/PDF 打开或渲染失败/).waitFor()
  await button(p, '更换材料').click()
  await picker.setInputFiles(sample)
  const canvas = p.locator('.presentation canvas')
  await p.locator('.canvas-shell[aria-busy=false] canvas').waitFor()
  assert.equal(await p.locator('#talk-section option').count(), 4)
  const width = (await canvas.boundingBox()).width
  await button(p, '放大').click()
  await p.waitForFunction(value => document.querySelector('.presentation canvas').clientWidth > value, width * 1.4)
  await button(p, '整页').click()
  await label(p, '提词').fill('开场')
  await button(p, '下一段').tap()
  await label(p, '提词').fill('第二页提词')
  await label(p, '本段计划秒数').fill('42')
  const notes = await download(p, '导出讲稿')
  await label(p, '提词').fill('等待恢复')
  const cues = label(p, '选择讲稿文件')
  await cues.setInputFiles(file('short.txt', '只有一段'))
  await p.getByText(/PDF 有 4 页/).waitFor()
  assert.equal(await label(p, '提词').inputValue(), '等待恢复')
  await cues.setInputFiles(file('notes.txt', notes))
  await button(p, '载入').click()
  await p.waitForFunction(() => document.querySelector('#talk-notes').value === '第二页提词')
  assert.equal(await label(p, '本段计划秒数').inputValue(), '42')
  await p.locator('.n-message').first().waitFor({ state: 'detached' })
  await layout(p, 'pdf-plan-320')
  await button(p, '开始排练').tap()
  await p.getByText('开场', { exact: true }).waitFor()
  await button(p, '下一段').tap()
  await p.locator('.canvas-shell[aria-busy=false] canvas[aria-label*="2 页"]').waitFor()
  await p.getByText('第二页提词', { exact: true }).waitFor()
  await layout(p, 'pdf-live-320')
  const geometry = await canvas.evaluate(el => {
    const fit = el.closest('.canvas-shell').getBoundingClientRect()
    const page = el.getBoundingClientRect()
    return page.left >= fit.left - 1 && page.top >= fit.top - 1 && page.right <= fit.right + 1 && page.bottom <= fit.bottom + 1
  })
  assert.ok(geometry, 'fit page must include the entire PDF')
  const cuesVisible = await p.evaluate(() => {
    const cues = document.querySelector('.prompter').getBoundingClientRect()
    const controls = document.querySelector('.controls').getBoundingClientRect()
    return cues.top >= 0 && cues.bottom <= controls.top && controls.bottom <= innerHeight + 1
  })
  assert.ok(cuesVisible, 'PDF controls must leave the current slide and cues visible')
  await button(p, '结束排练').click()
  await button(p, '单练第 2 段').click()
  await p.locator('.canvas-shell[aria-busy=false] canvas[aria-label*="2 页"]').waitFor()
  await button(p, '开始排练').tap()
  assert.equal(await p.locator('#talk-section').isDisabled(), true)
  await button(p, '完成排练').click()
  await heading(p, '每段用了多久').waitFor()
  await layout(p, 'pdf-result-320')
  for (let i = 0; i < 30 && p.workers().length; i++) await p.waitForTimeout(100)
  assert.equal(p.workers().length, 0)
  await p.context().close()
  console.log('Malformed PDF recovery, 4 real pages, magnification, whole-page fit, single-page retry and worker cleanup passed')
}

async function script() {
  const p = await visit('/rehearsal', 390)
  await button(p, '试讲 3 分钟').tap()
  const notes = await download(p, '导出讲稿')
  await button(p, '更换材料').tap()
  await label(p, '选择讲稿文件').setInputFiles(file('逐段练习.txt', notes))
  await label(p, '提词').waitFor()
  assert.match(await label(p, '提词').inputValue(), /\n\n给听众/)
  assert.equal(await p.locator('#talk-section option').count(), 3)
  assert.equal(await label(p, '本段计划秒数').inputValue(), '60')
  await button(p, '更换材料').tap()
  await p.locator('.n-message').first().waitFor({ state: 'detached' })
  const writing = label(p, '分段讲稿')
  await writing.fill('段落\n\n'.repeat(161))
  await p.getByText(/讲稿最多分成/).waitFor()
  await writing.fill('潮汐\n看海的人\n\n海边\n第二段提示')
  await button(p, '安排时间').tap()
  await label(p, '总分钟数').fill('121')
  assert.ok(await button(p, '开始排练').isDisabled())
  await button(p, '均分到各段').tap()
  await p.locator('.plan .error').waitFor()
  assert.ok(await button(p, '开始排练').isDisabled())
  await button(p, '保留现有分配').tap()
  assert.ok(await button(p, '开始排练').isEnabled())
  await label(p, '总分钟数').fill('0.1')
  await button(p, '均分到各段').tap()
  assert.equal(await label(p, '本段计划秒数').inputValue(), '3')
  await label(p, '本段计划秒数').fill('1')
  await layout(p, 'talk-plan-390')
  await button(p, '开始排练').tap()
  await p.getByText('超时', { exact: true }).waitFor()
  await p.keyboard.press('Space')
  await button(p, '继续').waitFor()
  const elapsed = await p.locator('.total b').innerText()
  await p.waitForTimeout(1100)
  assert.equal(await p.locator('.total b').innerText(), elapsed)
  await button(p, '继续').tap()
  await p.keyboard.press('ArrowRight')
  await p.getByText('第二段提示', { exact: true }).waitFor()
  await layout(p, 'talk-390')
  await p.keyboard.press('ArrowLeft')
  await p.getByText('看海的人', { exact: true }).waitFor()
  await button(p, '结束排练').tap()
  await heading(p, '每段用了多久').waitFor()
  assert.match((await download(p, '导出用时')).toString(), /潮汐/)
  assert.equal(await p.evaluate(() => studyResources.streams.length), 0)
  await button(p, '再练整场').tap()
  await button(p, '开始排练').tap()
  await button(p, '结束排练').tap()
  await p.locator('.previous').waitFor()
  await layout(p, 'talk-compare-390')
  await p.context().close()
  console.log('Text rehearsal, duration validation, overtime, pause, keyboard, export and previous-run comparison passed')
}

async function delayedPermission() {
  const p = await visit('/rehearsal')
  await p.context().grantPermissions(['microphone'], { origin: base })
  await button(p, '试讲 3 分钟').click()
  await label(p, '本轮录音').check()
  // Control delivery time only. Both streams come from Chromium and must
  // actually be stopped if permission arrives after cancellation or exit.
  await p.evaluate(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await open(options)
      await new Promise(resolve => { studyResources.deliver = resolve })
      return stream
    }
  })
  for (const exit of [false, true]) {
    await button(p, '开始有声排练').click()
    await button(p, '取消麦克风请求').waitFor()
    await p.waitForFunction(() => studyResources.deliver && studyResources.streams.at(-1)?.active)
    if (exit) {
      await p.getByRole('link', { name: '闪闪小站首页', exact: true }).first().click()
      await p.locator('#quick-access').waitFor()
    } else await button(p, '取消麦克风请求').click()
    await p.evaluate(() => { studyResources.deliver(); delete studyResources.deliver })
    await p.waitForFunction(() => studyResources.streams.every(stream => !stream.active))
    assert.equal(await button(p, '暂停').count(), 0)
  }
  assert.equal(await p.evaluate(() => studyResources.streams.length), 2)
  await p.context().close()
  console.log('Both late microphone grants stop their real tracks after cancellation and unmount')
}

async function voice() {
  const p = await visit('/rehearsal')
  await layout(p, 'rehearsal')
  await p.context().grantPermissions(['microphone'], { origin: base })
  await button(p, '试讲 3 分钟').click()
  await label(p, '本轮录音').check()
  assert.equal(await p.evaluate(() => studyResources.streams.length), 0)
  await button(p, '开始有声排练').click()
  await p.getByText('录音中', { exact: true }).waitFor()
  // Playwright normally forces all tabs to stay focused. Let Chromium
  // deliver a real window blur, then verify the disabled track and clock.
  const session = await p.context().newCDPSession(p)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  const other = await p.context().newPage()
  await other.bringToFront()
  await p.waitForFunction(() => !document.hasFocus() && !studyResources.streams[0].getAudioTracks()[0].enabled, null, { polling: 100 })
  const time = await p.locator('.total b').innerText()
  await other.waitForTimeout(1100)
  await p.bringToFront()
  assert.equal(await p.locator('.total b').innerText(), time)
  await button(p, '继续').click()
  await other.close()
  await session.detach()
  assert.equal(await p.evaluate(() => studyResources.streams[0].getAudioTracks()[0].enabled), true)
  for (const name of ['登录', '查找工具']) {
    await button(p, name).first().click()
    await p.locator(name === '登录' ? '#shimmer-login-password' : '.finder[open]').waitFor()
    await p.waitForFunction(() => !studyResources.streams[0].getAudioTracks()[0].enabled)
    await p.keyboard.press('Escape')
    await p.locator('.n-modal, .finder[open]').waitFor({ state: 'detached' })
    assert.ok(await button(p, '继续').isVisible())
    await button(p, '继续').click()
  }
  await p.waitForTimeout(1300)
  await button(p, '暂停').click()
  assert.equal(await p.evaluate(() => studyResources.streams[0].getAudioTracks()[0].enabled), false)
  await p.waitForTimeout(400)
  await button(p, '继续').click()
  assert.equal(await p.evaluate(() => studyResources.streams[0].getAudioTracks()[0].enabled), true)
  await button(p, '下一段').click()
  await p.waitForTimeout(1350)
  await button(p, '下一段').click()
  await p.waitForTimeout(1300)
  await button(p, '完成排练').click()
  const slider = label(p, '回听进度')
  await slider.waitFor()
  const length = Number(await slider.getAttribute('max'))
  assert.ok(length > 3 && length < 10, 'unexpected decoded length ' + length)
  assert.equal(await p.evaluate(() => studyResources.streams.some(stream => stream.active)), false)
  await layout(p, 'recording')
  await button(p, '播放录音').click()
  await button(p, '暂停回听').waitFor()
  await p.waitForFunction(() => Number(document.querySelector('.seek').value) > .12)
  await button(p, '暂停回听').click()
  await p.getByRole('button', { name: /第 2 段 ·/ }).click()
  await p.waitForFunction(() => Number(document.querySelector('.seek').value) > 1)
  await button(p, '播放录音').waitFor()
  const sound = await download(p, '保存录音')
  assert.ok(sound.length > 12000)
  await homeAndRelease(p, true)
  await p.context().close()

  const denied = await visit('/rehearsal')
  await denied.context().grantPermissions([], { origin: base })
  await button(denied, '试讲 3 分钟').click()
  await label(denied, '本轮录音').check()
  await button(denied, '开始有声排练').click()
  await denied.getByText(/没有获得麦克风权限/).waitFor()
  await label(denied, '本轮录音').uncheck()
  await button(denied, '开始排练').click()
  await button(denied, '暂停').waitFor()
  await button(denied, '结束排练').click()
  await heading(denied, '每段用了多久').waitFor()
  assert.equal(await denied.locator('.playback').count(), 0)
  await denied.context().close()
  console.log('Real MediaRecorder and WaveSurfer on a virtual microphone, track states, replay, download, denial and URL release passed')
}

async function postcard(width) {
  const p = await visit('/passport', width)
  const card = p.locator('.postcard[aria-busy=false]')
  const train = button(p, '移动出发章')
  const position = () => train.evaluate(el => ['left', 'top', 'width'].map(key => parseFloat(el.style[key])))
  await card.waitFor()
  assert.equal(await p.locator('.sticker').count(), 1)
  assert.ok(await button(p, '花火').isDisabled())
  await layout(p, 'passport-' + width)
  const start = await position()
  await train.focus()
  await p.keyboard.press('Shift+ArrowLeft')
  assert.ok(Math.abs((await position())[0] - start[0] + 54 * 100 / 1620) < .001)
  await button(p, '放大印章').click()
  assert.ok((await position())[2] > start[2])
  await button(p, '顺时针旋转').click()
  assert.match(await train.getAttribute('style'), /rotate\(23deg\)/)
  await button(p, '收起印章').click()
  assert.equal(await train.count(), 0)
  await button(p, '放回印章').click()
  await train.waitFor()
  await button(p, '重新排列').click()
  assert.deepEqual(await position(), start)
  await button(p, '撤销摆放').click()
  assert.ok((await position())[2] > start[2])
  if (width === 1440) {
    const area = await card.boundingBox()
    const box = await train.boundingBox()
    const grip = async () => {
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await p.mouse.down()
      await p.mouse.move(area.x + area.width * .35, area.y + area.height * .4, { steps: 8 })
    }
    const before = await position()
    await grip()
    await p.keyboard.press('Escape')
    await p.mouse.up()
    assert.deepEqual(await position(), before)
    await grip()
    await p.mouse.up()
    assert.ok(Math.abs((await position())[0] - 35) < 1)
  }
  for (const name of ['晚霞', '月夜', '初雪']) {
    await button(p, name).click()
    await card.locator('canvas[aria-label^="' + name + '明信片"]').waitFor()
  }
  const box = await card.boundingBox()
  const point = { position: { x: box.width / 2, y: box.height / 2 } }
  if (width < 600) await card.tap(point)
  else await card.click(point)
  const [x, y] = await position()
  assert.ok(Math.abs(x - 50) < 1 && Math.abs(y - 50) < 1)
  await label(p, '明信片寄语').fill('秘密海湾 · private')
  await layout(p, 'custom-card-' + width)
  const png = await download(p, '保存明信片')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1620, 1080])
  // Decode the actual download and compare it with the unmarked preview.
  // The design must be baked into the file, not just floating above it.
  const ink = await p.evaluate(async data => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const output = document.createElement('canvas')
    output.width = image.naturalWidth
    output.height = image.naturalHeight
    const ctx = output.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const base = document.querySelector('.postcard canvas').getContext('2d')
    function changed(cx, cy) {
      const a = base.getImageData(cx, cy, 140, 140).data
      const b = ctx.getImageData(cx, cy, 140, 140).data
      return a.filter((v, i) => Math.abs(v - b[i]) > 20).length
    }
    return [changed(740, 470), changed(180, 130)]
  }, png.toString('base64'))
  assert.ok(ink[0] > 1200 && ink[1] === 0, String(ink))
  await p.getByText(/已请求保存 1620/).waitFor()
  await button(p, '缩小印章').click()
  assert.equal(await p.getByText(/已请求保存 1620/).count(), 0)
  await homeAndRelease(p, true)
  await p.context().close()
  console.log(width + 'px stamp controls, layout and rendered postcard PNG passed')
}

async function narrow(width) {
  const p = await visit('/mind-map', width)
  await p.locator('.map-container').waitFor()
  await layout(p, 'map-' + width)
  await p.waitForFunction(() => {
    const frame = document.querySelector('.drawing').getBoundingClientRect()
    const panel = document.querySelector('.view-controls').getBoundingClientRect()
    const nodes = [...document.querySelectorAll('.me-tpc')]
    return nodes.length === 14 && nodes.every(node => {
      const r = node.getBoundingClientRect()
      return r.left >= frame.left && r.right <= frame.right && r.top >= frame.top && r.bottom <= panel.top
    })
  })
  await button(p, '新建').tap()
  await label(p, '新导图的中心主题').fill('星空观察')
  await button(p, '创建导图').tap()
  await button(p, '加分支').tap()
  await label(p, '节点文字').fill('看月亮')
  await button(p, '确定').tap()
  await button(p, '生成 1 张复习卡').tap()
  await layout(p, 'map-cards-' + width)
  await button(p, '自由练习').tap()
  await button(p, '查看答案').tap()
  await layout(p, 'map-answer-' + width)
  await button(p, '记住了').tap()
  await button(p, '查看卡组').tap()
  await button(p, '返回导图').tap()
  await p.locator('.map-container').waitFor()
  await button(p, '去排练').tap()
  await layout(p, 'map-talk-' + width)
  await button(p, '返回导图').tap()
  await p.locator('.map-container').waitFor()
  assert.equal(await p.locator('.me-tpc').count(), 2)
  await p.context().close()
  console.log(width + 'px touch map, cards, flip, rehearsal, back and layout passed')
}

try {
  console.log(browser.browserType().name(), browser.version())
  await navigation()
  await diagram()
  await draftBack()
  await readingCards()
  await recall()
  await pdf()
  await script()
  if (!safari) {
    await delayedPermission()
    await voice()
  }
  for (const width of [1440, 390, 320]) await postcard(width)
  for (const width of [390, 320]) await narrow(width)
  assert.deepEqual(faults, [])
  console.log('No JavaScript errors, unexpected writes or external requests')
} finally {
  if (faults.length) console.error(faults)
  await browser.close()
}
