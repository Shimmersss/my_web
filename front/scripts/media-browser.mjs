// Writes only to explicitly supplied local test accounts. Run against a
// loopback frontend whose /api proxy points at an isolated test database.
// SHIMMER_MEDIA_PORT=... SHIMMER_MEDIA_ACCOUNTS=... node scripts/media-browser.mjs
// The account directory must contain screen.local and reel.local JSON files
// with username and password. Optional SHIMMER_MEDIA_ROOT=1 uses the sandbox
// preview-admin.local or root.local when testing with a separate account directory.
// SHIMMER_MEDIA_PUBLIC=1 sends a single public test keyword through the API.
// SHIMMER_MEDIA_EVIDENCE optionally saves screenshots in an ignored .run folder.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve, join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const port = Number(process.env.SHIMMER_MEDIA_PORT)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535, 'Set SHIMMER_MEDIA_PORT to your local test port')
assert.ok(process.env.SHIMMER_MEDIA_ACCOUNTS, 'Set SHIMMER_MEDIA_ACCOUNTS to an isolated test account directory')
const base = 'http://127.0.0.1:' + port
const probe = await fetch(base + '/', { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(5000) })
assert.equal(probe.headers.get('x-shimmer-preview'), 'local')
assert.match(probe.headers.get('x-shimmer-profile') || '', /^cinema-(?:check|test-[a-z0-9-]+)$/)
const accounts = resolve(process.env.SHIMMER_MEDIA_ACCOUNTS)
if (basename(accounts).startsWith('cinema-')) assert.equal(basename(accounts), probe.headers.get('x-shimmer-profile'))
const evidence = process.env.SHIMMER_MEDIA_EVIDENCE && resolve(process.env.SHIMMER_MEDIA_EVIDENCE)
if (evidence) {
  assert.ok(evidence.split(/[\\/]/).includes('.run'), 'Keep browser evidence under .run')
  await mkdir(evidence, { recursive: true })
}
const clips = ['tide', 'orbit'].map(id => fileURLToPath(new URL('../public/cinema/' + id + '.mp4', import.meta.url)))
const tag = randomUUID().slice(0, 8)
const title = '潮汐放映集 · ' + tag
const sharedTitle = '星环放映集 · ' + tag
const savedTitle = '航天资料 · ' + tag
const referenceTitle = '月球影像 · ' + tag
const savedUrl = 'https://www.nasa.gov/#local-media-' + tag
const desktop = { width: 1440, height: 920 }
const windows = [desktop, { width: 390, height: 844 }, { width: 320, height: 568 }]
const libraryUrl = base + '/api/media/library'
const faults = []
const withdrawals = new Map()
let phase = 'login'
let pages = 0
const owners = new Set()
let ranges = 0
let chunks = 0
let providers = null
let credits = null
let createdCount = 0
const by = (scope, role, name) => scope.getByRole(role, { name, exact: true })
const btn = (scope, name) => by(scope, 'button', name)
const field = (scope, name) => by(scope, 'textbox', name)
const queue = page => by(page, 'region', '上传列表')
const waitShelf = page => page.waitForResponse(res => res.url() === libraryUrl && res.status() === 200)
const responseData = async res => (await res.json()).data
const objectCount = page => page.evaluate(() => window.mediaObjectCount())
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: 'chrome' })

// Keep URLs, account data and arbitrary console output out of CI logs.
function resource(url) {
  if (url?.startsWith('blob:')) return 'blob'
  const path = url?.split('?')[0]
  return /\/(stream|progress|cover|library|uploads|series|bookmarks|login|logout|session)$/.exec(path)?.[1]
    || /\/(uploads|series|bookmarks)\//.exec(path)?.[1] || 'other'
}

async function newPage(sibling) {
  const context = sibling ? sibling.context() : await browser.newContext({
    locale: 'zh-CN', viewport: desktop, colorScheme: 'light'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  const number = ++pages
  const fault = message => faults.push(`${phase} page ${number} ${message}`)
  page.on('pageerror', () => fault('uncaught browser error'))
  page.on('console', e => {
    if (e.type() !== 'warning' && e.type() !== 'error') return
    const url = e.location().url
    const code = e.text().match(/\b[45]\d\d\b|net::ERR_[A-Z_]+/)?.[0]
    const denied = withdrawals.get(url)
    // Chromium can report this after the dialog closes. Allow at most one
    // resource error per confirmed HEAD denial, never a second request.
    if (denied?.page === page && !denied.reported && e.type() === 'error' && code === '404'
        && e.text().startsWith('Failed to load resource')) {
      denied.reported = true
      return
    }
    fault([e.type(), resource(url), code].filter(Boolean).join(' '))
  })
  page.on('request', r => {
    const u = new URL(r.url())
    if (u.protocol === 'blob:' || u.protocol === 'data:') return
    if (u.origin !== base) faults.push('unexpected cross-origin request')
    if (!u.pathname.startsWith('/api/media/')) return
    const denied = withdrawals.get(r.url())
    if (denied?.page === page) denied.methods.push(r.method())
    if (r.method() === 'POST' && u.pathname === '/api/media/series') createdCount++
    if (r.resourceType() === 'fetch') {
      const owner = r.headers()['x-media-owner']
      if (!owner) faults.push('missing owner context')
      else owners.add(owner)
    }
    if (r.method() === 'PUT' && u.searchParams.has('offset')) chunks++
  })
  page.on('response', r => {
    if (r.status() >= 400) {
      const denied = withdrawals.get(r.url())
      if (denied?.page !== page || r.request().method() !== 'HEAD' || r.status() !== 404) {
        fault(`${r.request().method()} ${resource(r.url())} HTTP ${r.status()}`)
      }
    }
    if (new URL(r.url()).pathname.endsWith('/stream') && r.status() === 206) ranges++
  })
  // Observe the browser's actual Blob lifecycle without replacing media or
  // network responses. Only the number of active local objects is exposed.
  await page.addInitScript(() => {
    const live = new Set()
    const create = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = file => {
      const url = create(file)
      live.add(url)
      return url
    }
    URL.revokeObjectURL = url => {
      revoke(url)
      live.delete(url)
    }
    window.mediaObjectCount = () => live.size
  })
  return page
}

async function login(page, name) {
  const file = name === 'root' && basename(accounts).startsWith('cinema-') ? 'preview-admin' : name
  const data = JSON.parse(await readFile(join(accounts, file + '.local'), 'utf8'))
  assert.ok(data.username && data.password, 'Missing local account fields')
  await page.goto(base + '/media')
  const prompt = by(page, 'dialog', '账号登录')
  await prompt.waitFor()
  try {
    await field(prompt, '用户名').fill(data.username)
    await field(prompt, '密码').fill(data.password)
  } catch { throw new Error('Could not fill login fields') }
  const ready = waitShelf(page)
  await btn(prompt, '登录').click()
  await by(page, 'heading', '放映馆').waitFor()
  const library = await responseData(await ready)
  await btn(page, '新建剧集').waitFor()
  return library
}

async function logout(page) {
  await page.getByRole('button', { name: /^账号菜单 / }).click()
  await btn(page, '退出登录').click()
  await btn(page, '登录').waitFor()
}

async function shot(page, name) {
  if (!evidence) return
  const dialog = page.locator('dialog.cine-dialog[open]')
  const scope = await dialog.count() ? dialog : page.locator('.cine-room')
  await scope.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' })
}

async function layouts(page, name) {
  for (const viewport of windows) {
    await page.setViewportSize(viewport)
    const state = await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const root = document.documentElement
      const dialogs = [...document.querySelectorAll('dialog[open]')]
      const controls = document.querySelectorAll('.cine-room :is(button,input,textarea,select,a[href])')
      const unnamed = [...controls].filter(el => el.getClientRects().length &&
        !(el.innerText.trim() || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
          || el.labels?.[0]?.textContent.trim()))
      return {
        main: document.querySelectorAll('main').length, title: document.querySelectorAll('main h1').length,
        overflow: root.scrollWidth - root.clientWidth,
        dialogOverflow: dialogs.some(d => d.scrollWidth > d.clientWidth),
        unnamed: unnamed.map(el => el.localName + '.' + el.className)
      }
    })
    assert.deepEqual(state, { main: 1, title: 1, overflow: 0, dialogOverflow: false, unnamed: [] }, name + ' ' + viewport.width)
    await shot(page, name + '-' + viewport.width)
  }
  await page.setViewportSize(desktop)
}

// Use actual media time and seek events, including a loop that ends at the last frame.
async function checkSegments(page) {
  const element = page.locator('video')
  const seek = by(page, 'slider', '播放进度')
  await btn(page, '章节与循环').click()
  const panel = by(page, 'region', '章节与循环')
  await panel.getByText('3 个章节').waitFor()
  await layouts(page, 'chapters')
  await panel.getByRole('button', { name:/^00:06.*金色海岸/ }).click()
  await page.waitForFunction(() => document.querySelector('video').currentTime >= 6 && !document.querySelector('video').paused)
  await btn(page,'暂停').click()
  await seek.press('Home')
  await btn(page,'设为起点 A').click()
  await btn(page,'设为终点 B').click()
  await btn(page,'清除起点').waitFor()
  await page.keyboard.press('l')
  await page.waitForFunction(() => document.querySelector('video').currentTime >= 9)
  await btn(page,'设为终点 B').click()
  await btn(page,'取消循环').waitFor()
  await page.waitForFunction(() => document.querySelector('video').currentTime < 4)
  await seek.press('End')
  await btn(page,'设为起点 A').waitFor()
  await btn(page,'循环章节越过浪尖').click()
  await page.waitForFunction(() => {
    const el = document.querySelector('video')
    return el.currentTime >= 12 && el.currentTime < 15 && !el.seeking
  })
  await element.evaluate(el => { el.currentTime = el.duration - .45 })
  await page.waitForFunction(() => {
    const el = document.querySelector('video')
    return el.src.endsWith('/tide.mp4') && el.currentTime >= 12 && el.currentTime < 15 && !el.paused
  })
  await page.keyboard.press('r')
  await btn(page, '设为起点 A').waitFor()
  await btn(page, '暂停').click()
  await seek.press('Home')
  await btn(page, '收起章节与循环').click()
  console.log('PASS  Chapter cues, A/B range, minimum gap, manual seek outside and loop at end of media')
}

async function captions(page) {
  await btn(page, '字幕设置').click()
  const picker = page.locator('input[aria-label="字幕文件"]')
  const srt = '\uFEFF1\r\n00:00:00,000 --> 00:00:04,100\r\n<b>海面泛起粼光。</b>\r\n\r\n2\r\n00:00:05,500 --> 00:00:17,900\r\n第二段 &amp; 浪花。\r\n'
  await picker.setInputFiles({ name: '观影字幕.srt', mimeType: 'text/plain', buffer: Buffer.from(srt, 'utf16le') })
  await page.waitForFunction(() => document.querySelector('video')?.textTracks[0]?.cues?.length === 2)
  assert.equal(await objectCount(page), 1)
}

async function checkWindowPlayback(page) {
  const player = page.locator('video')
  const original = await player.elementHandle()
  const before = await player.evaluate(el => el.currentTime)
  await btn(page, '网页全屏').click()
  const surface = page.locator('dialog.windowed .theatre.immersive')
  await surface.locator('.audio-cue').waitFor()
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), false)
  for (const viewport of [desktop, {width: 320, height: 585}, {width: 844, height: 390}, {width: 390, height: 844}]) {
    await page.setViewportSize(viewport)
    await page.waitForFunction(() => {
      const surface = document.querySelector('dialog.windowed .theatre')
      return surface?.clientWidth === innerWidth && surface.clientHeight === innerHeight
    })
    assert.ok(await surface.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))
    await shot(page, 'window-' + viewport.width)
  }
  await btn(page, '章节与循环').click()
  await btn(page, '收起章节与循环').click()
  await page.keyboard.press('Escape')
  await surface.waitFor({ state:'detached' })
  await page.waitForFunction(() => document.querySelector('video')?.textTracks[0]?.mode === 'showing')
  assert.ok(await player.evaluate((el, original) => el === original, original))
  assert.equal(await player.evaluate(el => el.currentTime), before)
  await page.setViewportSize(desktop)
  await player.evaluate(el => el.closest('.theatre').focus())
  await page.keyboard.press('w')
  await surface.waitFor()
  await page.keyboard.press('w')
  await surface.waitFor({ state:'detached' })
  await original.dispose()
  console.log('PASS  In-page fullscreen, rotation, captions, chapters, Esc and W without replacing the media element')
}

async function checkCinema(page) {
  if (evidence) await page.locator('.n-message').waitFor({ state: 'hidden' })
  await layouts(page, 'library')
  await btn(page, '切换到深色模式').click()
  await shot(page, 'library-dark')
  const create = btn(page, '新建剧集')
  await create.press('Enter')
  const empty = by(page, 'dialog', '新建剧集')
  await field(empty, '名称').waitFor()
  assert.ok(await field(empty, '名称').evaluate(el => el === document.activeElement))
  await page.keyboard.press('Tab')
  assert.ok(await empty.evaluate(el => el.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  await empty.waitFor({ state: 'hidden' })
  assert.ok(await create.evaluate(el => el === document.activeElement))
  await btn(page, '切换到浅色模式').click()
  if (!await btn(page, '播放潮汐引力').isVisible()) await btn(page, '展示潮汐引力').click()
  await btn(page, '播放潮汐引力').click()
  const video = page.locator('video')
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > .8)
  await page.keyboard.press('k')
  assert.ok(await video.evaluate(el => el.paused))
  await page.keyboard.press('?')
  await page.locator('.hints').waitFor()
  await page.keyboard.press('?')
  await checkSegments(page)
  await captions(page)
  await btn(page, '字幕延迟半秒').click()
  await page.waitForFunction(() => document.querySelector('video').textTracks[0]?.cues?.[0]?.startTime === .5)
  await btn(page, '搜台词').click()
  await by(page, 'searchbox', '搜索字幕').fill('浪花')
  await page.getByRole('button', { name: /第二段/ }).click()
  await page.waitForFunction(() => document.querySelector('video').currentTime === 6)
  await btn(page, '隐藏字幕').click()
  assert.equal(await video.evaluate(el => el.textTracks[0].mode), 'hidden')
  await btn(page, '显示字幕').click()
  await layouts(page, 'subtitles')
  const vtt = 'WEBVTT\n\nSTYLE\n::cue { color: red; }\n\n00:00.000 --> 00:17.000\n<img src=x onerror="window.injected=true"> &lt;script&gt;literal&lt;/script&gt;\n'
  await page.locator('input[aria-label="字幕文件"]').setInputFiles({
    name: 'literal.vtt', mimeType: 'text/vtt', buffer: Buffer.from(vtt)
  })
  await page.waitForFunction(() => document.querySelector('video').textTracks[0]?.cues?.[0]?.text?.includes('literal'))
  assert.equal(await video.evaluate(el => !!el.textTracks[0].cues[0].getCueAsHTML().querySelector('img,script') || !!window.injected), false)
  await btn(page, '收起字幕设置').click()
  await checkWindowPlayback(page)
  if (await btn(page, '全屏').count()) {
    await btn(page,'全屏').click()
    await page.locator('.theatre.immersive .audio-cue').waitFor()
    assert.ok(await page.evaluate(() => document.fullscreenElement === document.querySelector('.theatre')))
    assert.equal(await page.locator('.audio-cue img, .audio-cue script').count(),0)
    await btn(page,'播放').click()
    await page.mouse.move(640,320)
    await page.locator('.theatre.concealed').waitFor()
    await page.mouse.move(730,330)
    await btn(page,'暂停').click()
    await btn(page,'退出全屏').click()
    await page.waitForFunction(() => document.querySelector('video').textTracks[0].mode === 'showing')
  }
  await by(page, 'checkbox', '自动连播').check()
  await btn(page, '剧集列表').click()
  assert.equal(await page.locator('.playlist').count(), 0)
  await btn(page, '剧集列表').click()
  assert.ok(await by(page, 'checkbox', '自动连播').isChecked())
  await btn(page, '播放').click()
  await by(page, 'slider', '播放进度').press('End')
  await page.waitForFunction(() => document.querySelector('video')?.src.endsWith('/orbit.mp4') && document.querySelector('video').currentTime > .2)
  assert.equal(await objectCount(page), 0)
  assert.equal(await video.evaluate(el => el.textTracks.length), 0)
  await btn(page, '暂停').click()
  await layouts(page, 'player')
  if (await btn(page, '全屏').count()) {
    await btn(page, '全屏').click()
    await btn(page, '退出全屏').click()
  }
  await btn(page, '关闭播放器').click()
  console.log('PASS  Short films, keyboard, fullscreen, captions, transcript, automatic next and responsive layout')
}

async function newSeries(page, name, files) {
  await btn(page, '新建剧集').click()
  const dialog = by(page, 'dialog', '新建剧集')
  await field(dialog, '名称').fill(name)
  await field(dialog, '简介').fill('两段小站原创影像，沿着星光追赶日落。')
  await field(dialog, '标签').fill('海洋，太空，原生短片')
  assert.equal(await dialog.getByRole('checkbox').count(), 0)
  await dialog.locator('input[aria-label="上传媒体文件"]').setInputFiles(files)
  await btn(dialog, '从视频截帧').click()
  await dialog.locator('img[alt="预览封面"]').waitFor()
  assert.equal(await objectCount(page), 1)
  return dialog
}

async function checkQueue(page) {
  const dialog = await newSeries(page, title, clips)
  await layouts(page, 'create')
  // Hold the first block of each file briefly to exercise the real pause
  // control. Every block travels to the server and receives a real offset.
  const pattern = /\/api\/media\/uploads\/[\w-]+\?offset=0$/
  const releases = []
  const gates = [0, 1].map(i => new Promise(resolve => { releases[i] = resolve }))
  let firstBlocks = 0
  await page.route(pattern, async route => {
    await gates[firstBlocks++]
    await route.continue()
  })
  try {
    const first = page.waitForRequest(req => pattern.test(req.url()))
    await btn(dialog, '保存并上传 2 集').click()
    await first
    const leader = queue(page).locator('li').filter({ hasText: 'orbit.mp4' })
    await btn(leader, '暂停').click()
    releases[0]()
    await btn(leader, '继续上传').waitFor()
    await queue(page).getByText(/等待前一集继续或移除/).waitFor()
    assert.equal(firstBlocks, 1)
    const second = page.waitForRequest(req => pattern.test(req.url()))
    await btn(leader, '继续上传').click()
    await second
    const row = queue(page).locator('li').filter({ hasText: 'tide.mp4' })
    await btn(row, '暂停').click()
    releases[1]()
    await btn(row, '继续上传').waitFor()
    const bar = await row.locator('progress').evaluate(bar => ({ value: bar.value, max: bar.max }))
    assert.ok(bar.value > 0 && bar.value < bar.max)
    assert.equal(await objectCount(page), 0)
    await shot(page, 'paused')
  } finally {
    releases.forEach(release => release())
    await page.unroute(pattern)
  }
  const onLeave = prompt => prompt.accept()
  page.on('dialog', onLeave)
  try { await page.reload() } finally { page.off('dialog', onLeave) }
  await queue(page).locator('.summary').click()
  const pick = async value => {
    const chooser = page.waitForEvent('filechooser')
    await btn(queue(page), '选择原文件续传').click()
    await (await chooser).setFiles(value)
  }
  await pick(clips[1])
  await queue(page).getByText(/文件名或大小不一致/).waitFor()
  const sent = chunks
  const altered = await readFile(clips[0])
  altered[512 * 1024] ^= 1
  await pick({ name: 'tide.mp4', mimeType: 'video/mp4', buffer: altered })
  await queue(page).getByText(/已传片段与所选文件不一致/).waitFor()
  assert.equal(chunks, sent)
  const checking = /\/api\/media\/uploads\/[\w-]+$/
  let releaseCheck
  let cancelled = false
  const checkGate = new Promise(resolve => { releaseCheck = resolve })
  await page.route(checking, async route => {
    await checkGate
    // Aborting the actual fetch in the page may have already released the
    // Chromium interception. Only tolerate that precise cancellation race.
    try { await route.continue() }
    catch (error) {
      if (!cancelled || !error.message.includes('Route is already handled')) throw error
    }
  })
  try {
    await pick(clips[0])
    await btn(page, '暂停核对').click()
    await btn(queue(page), '继续上传').waitFor()
    cancelled = true
    assert.equal(chunks, sent)
  } finally {
    releaseCheck()
    await page.unroute(checking)
  }
  const resumed = page.waitForRequest(req => req.method() === 'PUT' && /\?offset=[1-9]/.test(req.url()))
  await btn(queue(page), '继续上传').click()
  await resumed
  await queue(page).waitFor({ state: 'hidden' })
  console.log('PASS  Ordered upload, cover capture, pause, reload, middle alteration blocked, proof cancellation and verified resume')
}

async function checkDrag(page) {
  const slider = by(page, 'slider', '播放进度')
  const video = page.locator('.screen video')
  await page.waitForFunction(() => {
    const v = document.querySelector('.screen video')
    return v.paused && !v.seeking && document.querySelector('.buffered')
  })
  const before = await video.evaluate(el => {
    window.dragSeeks = 0
    el.addEventListener('seeking', () => window.dragSeeks++)
    return el.currentTime
  })
  await slider.scrollIntoViewIfNeeded()
  const box = await slider.boundingBox()
  const move = fraction => page.mouse.move(box.x + fraction * box.width, box.y + box.height / 2)
  await move(.07)
  await page.mouse.down()
  for (let i = 1; i <= 21; i++) await move(.07 + .03 * i)
  assert.ok((await slider.evaluate(el => el.valueAsNumber)) > 12)
  assert.match(await slider.getAttribute('aria-valuetext'), /风起/)
  assert.equal(await video.evaluate(el => el.currentTime), before)
  assert.equal(await page.evaluate(() => window.dragSeeks), 0)
  const saved = page.waitForResponse(r => r.url().endsWith('/progress') && r.status() === 200 &&
    r.request().method() === 'PUT' && r.request().postDataJSON().position >= 12)
  await page.mouse.up()
  await saved
  await page.waitForFunction(() => {
    const v = document.querySelector('.screen video')
    return v.currentTime >= 12 && v.currentTime <= 13 && !v.seeking && v.paused
  })
  assert.equal(await page.evaluate(() => window.dragSeeks), 1)
  await layouts(page, 'scrubbed')
  console.log('PASS  22-step scrub previews the chapter, commits one seek and saves the landing point')
}

async function checkEpisodes(page) {
  await btn(page, '管理剧集' + title).click()
  const dialog = by(page, 'dialog', title)
  await btn(dialog, '播放第 1 集 · orbit').waitFor()
  await layouts(page, 'episodes')
  await btn(dialog, '调整顺序').click()
  await btn(dialog, '下移第 1 集').click()
  await btn(dialog, '播放第 1 集 · tide').waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '播放第 2 集 · orbit')
  await btn(dialog, '完成调序').click()
  await btn(dialog, '编辑').click()
  await btn(page, '从视频截帧').click()
  const preview = page.locator('dialog img[alt="预览封面"][src^="blob:"]')
  await preview.waitFor()
  const frame = await preview.getAttribute('src')
  await by(page, 'slider', '截帧时间').press('ArrowRight')
  await page.waitForFunction(previous => document.querySelector('dialog img[alt="预览封面"]')?.src !== previous, frame)
  assert.equal(await objectCount(page), 1)
  await btn(page, '保存修改').click()
  await dialog.waitFor()
  assert.equal(await objectCount(page), 0)
  await btn(dialog, '编辑第 1 集').click()
  await field(page, '单集标题').fill('远望潮汐')
  await field(page, '单集简介').fill('海浪与星光。\n00:00 观潮\n00:11 风起\n01:00 余韵')
  await page.getByText(/已识别 2 个章节/).waitFor()
  await btn(page, '保存修改').click()
  await btn(dialog, '播放第 1 集 · 远望潮汐').click()
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > .5)
  await btn(page, '暂停').click()
  const saved = page.waitForResponse(res => res.url().endsWith('/progress') && res.status() === 200
    && res.request().method() === 'PUT' && res.request().postDataJSON().position > 9)
  await page.keyboard.press('l')
  await saved
  await btn(page, '关闭播放器').click()
  const resume = btn(page, '继续观看' + title + '第1集')
  await resume.waitFor()
  await page.reload()
  await resume.click()
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 9)
  await btn(page,'章节与循环').click()
  await btn(page,'循环章节风起').waitFor()
  await btn(page,'收起章节与循环').click()
  await btn(page, '暂停').click()
  await checkDrag(page)
  await shot(page, 'resumed')
  await btn(page, '关闭播放器').click()
  assert.ok(ranges > 0)
  await layouts(page, 'personal')
  console.log('PASS  Episode reorder, metadata, HTTP 206, seek and persisted progress')
}

async function manualLink(page) {
  await btn(page, '收藏夹').click()
  await btn(page, '添加链接').click()
  const dialog = by(page, 'dialog', '添加链接')
  await field(dialog, '标题').fill(savedTitle)
  await field(dialog, '来源页网址').fill('http://127.0.0.1/')
  await btn(dialog, '保存链接').click()
  await dialog.getByRole('alert').waitFor()
  await field(dialog, '来源页网址').fill(savedUrl)
  await field(dialog, '备注').fill('这段私人备注不应包含在剧集里。')
  await btn(dialog, '保存链接').click()
  await by(page, 'link', savedTitle).waitFor()
}

async function beginReference(page, card, url) {
  await card.locator('button.create').click()
  const dialog = by(page, 'dialog', '用资料建剧集')
  await dialog.waitFor()
  assert.equal(await dialog.locator('.reference a').getAttribute('href'), url)
  assert.equal(await field(dialog, '备注').inputValue(), '')
  assert.equal(await dialog.locator('video,img').count(), 0)
  assert.equal(await dialog.getByRole('checkbox').count(), 0)
  await dialog.getByText('仅自己可见', { exact: true }).waitFor()
  return dialog
}

async function checkBookmarks(page) {
  await manualLink(page)
  await layouts(page, 'bookmarks')
  const before = createdCount
  const cancelled = await beginReference(page, page.locator('.entry').filter({ has: by(page, 'link', savedTitle) }), savedUrl)
  assert.equal(await field(cancelled, '名称').inputValue(), savedTitle)
  await field(cancelled, '名称').fill(title)
  await cancelled.getByText(/片库已有同名作品/).waitFor()
  await btn(cancelled, '取消').click()
  assert.equal(createdCount, before)
  await btn(page, '全网搜索').click()
  await layouts(page, 'sources')
  assert.equal(await btn(page, '本机片单').count(), 0)
  if (process.env.SHIMMER_MEDIA_PUBLIC === '1') {
    const search = page.waitForResponse(r => new URL(r.url()).pathname === '/api/media/discover', { timeout: 26000 })
    await by(page, 'searchbox', '资源关键词').fill('moon')
    assert.equal(await page.locator('.hops a[referrerpolicy="no-referrer"]').count(),6)
    await btn(page, '搜索').click()
    const data = await responseData(await search)
    assert.equal(data.sources.length, 5)
    assert.ok(data.sources.every(s => s.id !== 'desktop'))
    providers = data.sources.map(s => s.id + '=' + (s.state === 'ok' ? s.count : s.state))
    assert.ok(data.items.length > 0, 'All public providers were empty or unavailable')
    await page.locator('.entry').first().waitFor()
    const tv = page.locator('.entry').filter({ hasText: 'TVmaze' }).first()
    if (await tv.count()) assert.match(await tv.innerText(), /CC BY-SA/)
    const options = page.locator('.entry').filter({ has: page.locator('button[aria-label^="收藏"]:enabled') })
    const tvOptions = options.filter({ hasText: 'TVmaze' })
    const entry = (await tvOptions.count() ? tvOptions : options).first()
    const link = entry.locator('h3 a')
    const url = await link.getAttribute('href')
    assert.equal(new URL(url).protocol, 'https:')
    assert.equal(await link.getAttribute('referrerpolicy'), 'no-referrer')
    // Lazy pictures, unsupported formats and missing covers all have a local
    // sleeve. The heading and controls should not move when a thumbnail fails.
    const illustrated = await page.locator('.entry .image').evaluateAll(nodes => nodes.map(node =>
      node.clientHeight > 0 && Boolean(node.querySelector('.stock')?.clientWidth || node.querySelector('img')?.naturalWidth)))
    assert.equal(illustrated.length, data.items.length)
    assert.ok(illustrated.every(Boolean))
    await layouts(page, 'discovery')
    if (data.items.length > 1) {
      let repeats = 0
      const check = r => { if (new URL(r.url()).pathname === '/api/media/discover') repeats++ }
      page.on('request',check)
      await btn(page,'精简列表').click()
      await page.locator('.entry.compact').first().waitFor()
      await by(page,'combobox','本页排序与范围').selectOption('oldest')
      await by(page,'searchbox','在本页结果中查找').fill('never-present-' + tag)
      await btn(page,'清除筛选').click()
      assert.equal(await page.locator('.entry.compact').count(),data.items.length)
      await layouts(page,'compact-results')
      await btn(page,'精简列表').click()
      page.off('request', check)
      assert.equal(repeats,0)
    }
    const sourceItem = data.items.find(item => item.url && new URL(item.url).href === url)
    assert.ok(sourceItem)
    const draft = await beginReference(page, entry, url)
    assert.ok(sourceItem.title.startsWith(await field(draft, '名称').inputValue()))
    await field(draft, '名称').fill(referenceTitle)
    await field(draft, '备注').fill('先看第一集。')
    await layouts(page, 'catalogue-draft')
    const created = page.waitForResponse(r => new URL(r.url()).pathname === '/api/media/series' && r.request().method() === 'POST')
    await btn(draft, '保存私有剧集').click()
    const result = await responseData(await created)
    credits = result.source
    assert.deepEqual(Object.keys(credits).sort(), ['license', 'name', 'title', 'url'])
    assert.equal(credits.url, url)
    assert.equal(credits.license, sourceItem.license || '')
    assert.equal(result.shared, false)
    assert.equal(result.description, '先看第一集。')
    assert.ok(!result.coverUrl && !result.episodes.length)
    await by(page, 'dialog', referenceTitle).waitFor()
    await btn(page, '关闭剧集窗口').click()
    await btn(page, '全网搜索').click()
    await entry.locator('button[aria-label^="收藏"]').click()
    const selected = page.locator('.entry:visible').filter({ has: page.locator('h3 a[href=' + JSON.stringify(url) + ']') })
    await selected.locator('button[aria-label^="已收藏"]').waitFor()
    await btn(page, '收藏夹').click()
    const matches = page.locator('.entry:visible').filter({ has: page.locator('h3 a[href=' + JSON.stringify(url) + ']') })
    const duplicate = await beginReference(page, matches, url)
    if (credits.license) assert.equal(await duplicate.locator('.terms').textContent(), credits.license)
    await field(duplicate, '名称').fill(referenceTitle)
    await duplicate.getByText(/片库已有同名作品/).waitFor()
    await btn(duplicate, '取消').click()
    await matches.locator('button[aria-label^="移除收藏"]').click()
    await matches.locator('button[aria-label^="确认移除"]').click()
    await matches.waitFor({ state: 'hidden' })
  }
  await btn(page, '片库').click()
  console.log('PASS  Bookmark validation, saved source and search interface', providers || '(public requests not selected)')
}

async function checkAccountSwitch(page) {
  const sibling = await newPage(page)
  await sibling.goto(base + '/media')
  await btn(sibling, '管理剧集' + title).waitFor()
  await btn(page, '继续观看' + title + '第1集').click()
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 9)
  const checkpoint = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT'
    && r.status() === 200 && r.request().postDataJSON().position > 9)
  await btn(page, '暂停').click()
  await checkpoint
  await captions(page)
  await logout(sibling)
  await btn(page, '登录后打开片库').waitFor()
  const assertGone = async () => {
    assert.equal(await objectCount(page), 0)
    assert.equal(await page.locator('video,track,dialog.cine-dialog,.transfers').count(), 0)
    assert.equal(await page.getByText(title, { exact: true }).count(), 0)
  }
  await assertGone()
  const switched = waitShelf(page)
  await login(sibling, 'reel')
  const other = await responseData(await switched)
  assert.ok(!other.series.some(s => s.title === title))
  assert.ok(!other.bookmarks.some(b => b.title === savedTitle))
  await btn(page, '新建剧集').waitFor()
  await assertGone()
  await newSeries(page, '未提交的封面', [clips[1]])
  await logout(sibling)
  await btn(page, '登录后打开片库').waitFor()
  await assertGone()
  const restored = waitShelf(page)
  await login(sibling, 'screen')
  const back = await responseData(await restored)
  assert.ok(back.series.find(s => s.title === title)?.episodes[0]?.progress?.position > 9)
  assert.ok(back.bookmarks.some(b => b.title === savedTitle))
  if (credits) assert.deepEqual(back.series.find(s => s.title === referenceTitle)?.source, credits)
  assert.ok(owners.size >= 2)
  await sibling.close()
  await btn(page, '管理剧集' + title).waitFor()
  await btn(page, '收藏夹').click()
  await btn(page, '移除收藏' + savedTitle).click()
  await btn(page, '确认移除' + savedTitle).click()
  await by(page, 'link', savedTitle).waitFor({ state: 'hidden' })
  await btn(page, '片库').click()
  console.log('PASS  Cross-tab logout and login, private library and progress isolation, subtitle and cover URL disposal')
}

async function removeFixture(page, name) {
  assert.ok([title, sharedTitle, referenceTitle].includes(name))
  const manage = btn(page, '管理剧集' + name)
  await manage.click()
  await btn(by(page, 'dialog', name), '编辑').click()
  await btn(page, '删除剧集').click()
  const confirm = by(page, 'dialog', '删除整部剧集')
  assert.ok((await confirm.innerText()).includes(name))
  await btn(confirm, '确认删除').click()
  await manage.waitFor({ state: 'hidden' })
  await confirm.waitFor({ state: 'hidden' })
}

// Twelve seconds of 16 kHz mono silence. Exercise an actual second decoder
// without requiring a system encoder in the extracted Windows distribution.
function silentWav() {
  const bytes = 12 * 16000 * 2
  const buffer = Buffer.alloc(44 + bytes)
  buffer.write('RIFF')
  buffer.writeUInt32LE(36 + bytes, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16000, 24)
  buffer.writeUInt32LE(32000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(bytes, 40)
  return { name: 'silence.wav', mimeType: 'audio/wav', buffer }
}

async function checkWithdrawn(page, url, trigger) {
  withdrawals.set(url, { page, methods: [], reported: false })
  const denied = page.waitForResponse(r => r.url() === url && r.request().method() === 'HEAD')
  await trigger.click()
  assert.equal((await denied).status(), 404)
  await page.getByText(/这一集已删除或分享已撤回/).waitFor()
  assert.equal(await page.locator('.screen video').evaluate(el => el.currentSrc || el.src || el.poster), '')
  assert.equal(await page.locator('.screen .sound-art img').count(), 0)
  await btn(page, '关闭播放器').click()
}

async function checkShared(page) {
  const admin = await newPage()
  const initial = await login(admin, 'root')
  assert.equal(initial.uploads.length, 0, 'Use a dedicated test account with an empty upload queue')
  assert.ok(!initial.series.some(s => s.title === title))
  const sourceConfig = admin.waitForResponse(r => r.url().endsWith('/media/discover/sources'))
  await btn(admin, '全网搜索').click()
  await by(admin, 'heading', '查找公开资源').waitFor()
  const config = await responseData(await sourceConfig)
  if (config.desktop) await btn(admin, '本机片单').waitFor()
  else assert.equal(await btn(admin, '本机片单').count(), 0)
  await manualLink(admin)
  const dialog = await beginReference(admin, admin.locator('.entry').filter({ has: by(admin, 'link', savedTitle) }), savedUrl)
  await field(dialog, '名称').fill(sharedTitle)
  await dialog.locator('input[aria-label="上传媒体文件"]').setInputFiles([
    { name: 'orbit.mp4', mimeType: 'video/mp4', buffer: await readFile(clips[1]) }, silentWav()
  ])
  await dialog.locator('input[aria-label="封面文件"]').setInputFiles(
    fileURLToPath(new URL('../public/cinema/orbit.webp', import.meta.url)))
  await dialog.locator('img[alt="预览封面"]').waitFor()
  await btn(dialog, '保存并上传 2 集').click()
  await btn(admin, '管理剧集' + sharedTitle).waitFor()
  await queue(admin).waitFor({ state: 'hidden' })
  await btn(admin, '管理剧集' + sharedTitle).click()
  await btn(admin, '编辑').click()
  const edit = by(admin, 'dialog', '编辑剧集')
  assert.equal(await edit.locator('.reference a').getAttribute('href'), savedUrl)
  await edit.getByRole('checkbox', { name: /站内分享/ }).check()
  assert.ok(await btn(edit, '保存修改').isDisabled())
  await edit.getByRole('checkbox', { name: /我有权分享/ }).check()
  await btn(edit, '保存修改').click()
  await by(admin, 'dialog', sharedTitle).waitFor()
  await btn(admin, '关闭剧集窗口').click()
  await btn(page, '刷新片库').click()
  await btn(page, '查看剧集' + sharedTitle).click()
  const detail = by(page, 'dialog', sharedTitle)
  await detail.locator('.reference').waitFor()
  assert.equal(await detail.locator('.reference a').count(), 0)
  assert.match(await detail.locator('.reference .head').innerText(), /手动添加/)
  assert.ok(!(await detail.locator('.reference').innerText()).includes(new URL(savedUrl).hostname))
  assert.ok(!(await detail.innerText()).includes('这段私人备注'))
  assert.equal(await btn(detail, '编辑').count(), 0)
  assert.equal(await btn(detail, '上传分集').count(), 0)
  const access = page.waitForResponse(r => r.url().endsWith('/stream') && r.request().method() === 'HEAD')
  await btn(detail, '播放第 1 集 · orbit').click()
  const allowed = await access
  assert.equal(allowed.status(), 200)
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > .7)
  const progressed = page.waitForResponse(r => r.url().endsWith('/progress') && r.status() === 200)
  await btn(page, '暂停').click()
  await progressed
  const video = await page.locator('.screen video').elementHandle()
  const nextAccess = page.waitForResponse(r => r.url().endsWith('/stream') && r.request().method() === 'HEAD')
  await btn(page, '下一集').click()
  const audio = await nextAccess
  assert.equal(audio.status(), 200)
  assert.ok(audio.url() !== allowed.url())
  await page.waitForFunction(() => document.querySelector('.sound-art img')?.naturalWidth > 0 &&
    document.querySelector('.screen video')?.currentTime > .7)
  assert.ok(await video.evaluate(el => !el.hasAttribute('src') && !el.hasAttribute('poster')))
  await video.dispose()
  const audioProgress = page.waitForResponse(r => r.url().endsWith('/progress') && r.status() === 200)
  await btn(page, '暂停').click()
  await audioProgress
  await btn(page, '关闭播放器').click()
  const refreshed = waitShelf(admin)
  await btn(admin, '刷新片库').click()
  const current = await responseData(await refreshed)
  assert.ok(current.series.find(s => s.title === sharedTitle).episodes.every(ep => !ep.progress))
  await removeFixture(admin, sharedTitle)
  // Do not refresh the viewer yet. Even previously decoded bytes must not
  // let a stale card reopen a removed share from the browser's memory.
  phase = 'withdrawal'
  await checkWithdrawn(page, audio.url(), btn(page, '播放' + sharedTitle))
  await btn(page, '查看剧集' + sharedTitle).click()
  await checkWithdrawn(page, allowed.url(), btn(detail, '播放第 1 集 · orbit'))
  console.log('PASS  Shared video and WAV playback, poster release and revoked access without reattaching sources')
  await btn(admin, '收藏夹').click()
  await btn(admin, '移除收藏' + savedTitle).click()
  await btn(admin, '确认移除' + savedTitle).click()
  await by(admin, 'link', savedTitle).waitFor({ state: 'hidden' })
  await admin.close()
  await btn(page, '刷新片库').click()
  await btn(page, '查看剧集' + sharedTitle).waitFor({ state: 'hidden' })
  console.log('PASS  Publisher-only sharing, viewer read-only controls, independent progress and share removal')
}

async function checkRemoval(page) {
  if (credits) await removeFixture(page, referenceTitle)
  await btn(page, '管理剧集' + title).click()
  await btn(page, '清除第 1 集观看记录').click()
  await btn(page, '确认清除').click()
  await btn(page, '编辑第 1 集').waitFor()
  assert.equal(await btn(page, '清除第 1 集观看记录').count(), 0)
  await btn(page, '编辑第 2 集').click()
  await btn(page, '删除本集').click()
  await btn(page, '确认删除').click()
  await btn(page, '编辑第 1 集').waitFor()
  assert.equal(await btn(page, '编辑第 2 集').count(), 0)
  await btn(page, '关闭剧集窗口').click()
  await removeFixture(page, title)
  // The outgoing page can still be reconciling its shelf after deletion.
  // Observe only the new document's first library response, even on slow runners.
  await page.goto('about:blank')
  const read = waitShelf(page)
  await page.goto(base + '/media')
  const final = await responseData(await read)
  assert.ok(!final.series.some(s => [title, sharedTitle, referenceTitle].includes(s.title)))
  assert.ok(!final.bookmarks.some(b => b.title === savedTitle))
  assert.equal(final.uploads.length, 0)
  console.log('PASS  Clear progress and remove only this run’s episodes, series and links')
}

try {
  const page = await newPage()
  const initial = await login(page, 'screen')
  assert.equal(initial.uploads.length, 0, 'Use a dedicated test account with an empty upload queue')
  for (const check of [checkCinema, checkQueue, checkEpisodes, checkBookmarks, checkAccountSwitch, checkShared]) {
    if (check === checkShared && process.env.SHIMMER_MEDIA_ROOT !== '1') continue
    phase = check.name
    await check(page)
  }
  phase = 'removal'
  await checkRemoval(page)
  for (const denied of withdrawals.values()) assert.deepEqual(denied.methods, ['HEAD'])
  assert.deepEqual(faults, [])
  console.log(JSON.stringify({ status: 'pass', widths: windows.map(v => v.width), owners: owners.size, ranges, chunks, providers }))
} finally {
  await browser.close()
}
