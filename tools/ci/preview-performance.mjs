// Repeatable production-build comparison. Only run inside preview-check's fresh account.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const profiles = [
  { width:1440, height:900, dpr:1, cpu:1 },
  { width:390, height:844, dpr:2, cpu:3 },
  { width:320, height:667, dpr:2, cpu:3 }
]
const paths = ['/', '/moonlit-collection', '/moonlit-collection?card=major-18-theme-02', '/moonlit-draw', '/tarot-reading', '/media']
const percentile = (values,p) => [...values].sort((a,b) => a-b)[Math.ceil(values.length * p) - 1]
const rounded = value => Math.round(value * 10) / 10
const latency = 75, downloadThroughput = 1600000

async function sample(browser, profile, pagePath, baseURL, storageState) {
  const { width,height,dpr,cpu } = profile
  const context = await browser.newContext({
    baseURL, storageState, viewport:{width,height}, locale:'zh-CN', deviceScaleFactor:dpr,
    serviceWorkers:'block', reducedMotion:'no-preference'
  })
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline:false, latency, downloadThroughput, uploadThroughput:600000
    })
    await cdp.send('Emulation.setCPUThrottlingRate',{ rate:cpu })
    await cdp.send('Performance.enable')
    await page.addInitScript(() => {
      window.measures = { lcp:0, blocked:0, worst:0, layout:0 }
      const perf = window.measures
      for (const [type,apply] of [
        ['largest-contentful-paint', item => {
          perf.lcp = item.startTime
          perf.element = item.element?.tagName + '.' + (item.element?.className || '').toString().slice(0,46)
        }],
        ['longtask', item => { perf.blocked += Math.max(0,item.duration-50); perf.worst = Math.max(perf.worst,item.duration) }],
        ['layout-shift', item => { if (!item.hadRecentInput) perf.layout += item.value }]
      ]) new PerformanceObserver(list => list.getEntries().forEach(apply)).observe({type, buffered:true})
    })
    const errors = []
    page.on('pageerror', err => errors.push(err.name))
    page.on('request', req => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(baseURL)) errors.push('unexpected origin')
    })
    await page.goto(pagePath, {waitUntil:'domcontentloaded'})
    await page.locator('main h1').first().waitFor({state:'attached'})
    if (pagePath.includes('?card')) await page.waitForFunction(() => document.querySelector('.showing img.tarot-art')?.naturalWidth === 864)
    if (pagePath === '/media') await page.locator('.premiere .watch button').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(550)
    const report = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
      const kib = list => Math.round(list.reduce((total,res) => total + res.transferSize,0) / 1024)
      const sum = pattern => kib(resources.filter(item => pattern.test(new URL(item.name).pathname)))
      return {
        ...window.measures, fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        requests:resources.length, kib:kib(resources), js:sum(/\.js$/), fonts:sum(/\.woff2?$/),
        images:sum(/\.(?:webp|png|jpg|avif|svg)$/), media:sum(/\.(?:mp4|webm|mp3|m4a)$/),
        longEdge:document.documentElement.scrollWidth - innerWidth,
        largest:resources.toSorted((a,b) => b.transferSize - a.transferSize).slice(0,10).map(item => [
          new URL(item.name).pathname,Math.round(item.transferSize/1024),Math.round(item.startTime),Math.round(item.responseEnd)
        ])
      }
    })
    assert.equal(report.longEdge,0)
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name,m.value]))
    const memory = async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      const m = await metrics()
      return { heapMiB:rounded(m.JSHeapUsedSize / 1048576), nodes:m.Nodes, listeners:m.JSEventListeners }
    }
    report.initial = await memory()
    if (pagePath.startsWith('/moonlit') || pagePath === '/tarot-reading') {
      const before = await metrics()
      const frames = await page.evaluate(() => new Promise(resolve => {
        let start, last
        const times = []
        function frame(t) {
          if (last != null) times.push(t - last)
          last = t
          start ??= t
          if (t - start < 2000) requestAnimationFrame(frame)
          else resolve(times)
        }
        requestAnimationFrame(frame)
      }))
      const after = await metrics()
      report.frameP95 = rounded(percentile(frames,.95))
      report.framesOver34ms = frames.filter(d => d > 34).length
      report.mainMsPerSecond = Math.round(1000*(after.TaskDuration - before.TaskDuration)/(after.Timestamp-before.Timestamp))
    }
    if (pagePath.includes('?card')) {
      report.turns = []
      for (let i = 0; i < 10; i++) {
        report.turns.push(Math.round(await page.evaluate(async () => {
          const card = () => document.querySelector('.showing .tarot-holo-card')
          const id = card().dataset.variant
          const start = performance.now()
          document.querySelector('.screening').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight', bubbles:true}))
          const frame = () => new Promise(requestAnimationFrame)
          while (card()?.dataset.variant === id || !card()?.querySelector('img.tarot-art')?.naturalWidth) {
            if (performance.now() - start > 8000) throw new Error('Card switch timeout')
            await frame()
          }
          await card().querySelector('img.tarot-art').decode()
          await frame()
          await frame()
          return performance.now() - start
        })))
        await page.waitForTimeout(440)
      }
      report.switchMedian = percentile(report.turns,.5)
      report.switchP95 = percentile(report.turns,.95)
      await page.keyboard.press('Escape')
      await page.locator('.screening').waitFor({ state:'detached' })
      await page.waitForTimeout(800)
      report.returned = await memory()
    }
    if (pagePath === '/media') {
      await page.evaluate(() => {
        document.querySelector('.premiere .watch button').addEventListener('click', () => {
          const start = performance.now()
          window.firstFrame = new Promise(resolve => {
            function find() {
              const video = document.querySelector('video')
              if (video) video.requestVideoFrameCallback(() => resolve(performance.now() - start))
              else if (performance.now() - start < 12000) requestAnimationFrame(find)
              else resolve(-1)
            }
            find()
            setTimeout(() => resolve(-1),15000)
          })
        },{once:true})
      })
      await page.locator('.premiere .watch button').click()
      report.videoFirstFrameMs = Math.round(await page.evaluate(() => window.firstFrame))
      assert.ok(report.videoFirstFrameMs > 0)
    }
    assert.deepEqual(errors,[])
    return { width, pagePath, ...report }
  } finally { await context.close() }
}

export async function measurePreview(baseURL, home, output) {
  assert.match(baseURL,/^http:\/\/127\.0\.0\.1:\d+\/$/)
  assert.match(home,/[\\/]cinema-test-[a-f0-9]{18}$/)
  assert.ok(resolve(output).split(/[\\/]/).includes('.run') && output.endsWith('.json'))
  const credentials = JSON.parse(await readFile(join(home,'preview.local'),'utf8'))
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' })
  const results = []
  const config = { chrome:browser.version(), profiles, latency, downloadThroughput }
  try {
    const session = await browser.newContext({ baseURL })
    const login = await session.request.post('/api/auth/login',{data:credentials,maxRedirects:0})
    assert.equal(login.status(),200)
    const storageState = await session.storageState()
    await session.close()
    for (const profile of profiles) {
      for (const pagePath of paths) {
        const record = await sample(browser,profile,pagePath,baseURL,storageState)
        results.push(record)
        console.log(profile.width, pagePath, record.kib + 'KiB', Math.round(record.lcp) + 'ms LCP',
          record.mainMsPerSecond ?? '-',record.switchMedian ?? '-',record.videoFirstFrameMs ?? '-')
        await writeFile(output, JSON.stringify({ config,results },null,2) + '\n', { mode:0o600 })
      }
    }
  } finally { await browser.close() }
}
