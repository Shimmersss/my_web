// Exercise the real app, browser cache, byte ranges and decoder on loopback.
// Never serialize the authenticated context, request URLs or cookie headers.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { withTestLibrary } from './preview-storage.mjs'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const connection = { offline: false, latency: 85, downloadThroughput: 1550000, uploadThroughput: 600000 }

async function fixtures(address, home, title) {
  return withTestLibrary(address, home, async (call, write, client) => {
    const long = join(home, randomUUID() + '.mp4')
    const clip = new URL('../../front/public/cinema/tide.mp4', import.meta.url)
    const orbit = new URL('../../front/public/cinema/orbit.mp4', import.meta.url)
    await promisify(execFile)('ffmpeg', ['-nostdin', '-loglevel', 'error', '-n', '-stream_loop', '5',
      '-i', fileURLToPath(clip), '-map', '0:v:0', '-an', '-c', 'copy', '-movflags', '+faststart', long])
    const series = await call('POST', '/series', { title, kind: 'series' })
    for (const [file, name, duration] of [[clip, '潮汐', 18], [orbit, '星环', 24], [long, '远海', 108]]) {
      const data = await readFile(file)
      const reservation = await call('POST', '/series/' + series.id + '/uploads', {
        title: name, filename: name + '.mp4', duration, bytes: data.length, requestId: randomUUID()
      })
      await write(reservation, data)
    }
    return client.storageState()
  })
}

// CDP reports an effective 206 even when the on-wire response was a 304.
// Keep those separate, and count only transferred body bytes per observation.
function observe(cdp, runs, errors) {
  const requests = new Map()
  let stage
  cdp.on('Network.requestWillBeSent', ({ requestId, request, type }) => {
    if (!new URL(request.url).pathname.endsWith('/stream')) return
    if (!stage) { errors.push('Opening the shelf fetched an episode'); return }
    const row = { type, method: request.method, range: request.headers.Range || request.headers.range, bytes: 0 }
    requests.set(requestId, row)
    stage.requests.push(row)
  })
  cdp.on('Network.responseReceivedExtraInfo', ({ requestId, statusCode }) => {
    const row = requests.get(requestId)
    if (row) row.wireStatus = statusCode
  })
  cdp.on('Network.dataReceived', ({ requestId, encodedDataLength }) => {
    const row = requests.get(requestId)
    if (row) row.bytes += encodedDataLength
  })
  cdp.on('Network.loadingFailed', ({ requestId, canceled }) => {
    const row = requests.get(requestId)
    if (row) row.interrupted = canceled ? 'cancelled' : 'network'
  })
  return name => {
    stage = { name, requests: [] }
    runs.push(stage)
    return stage
  }
}

async function exercise(context, contextAddress, title, runs) {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', connection)
  const errors = []
  const begin = observe(cdp, runs, errors)
  page.on('pageerror', e => errors.push(e.name))
  page.on('request', r => {
    const url = new URL(r.url())
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== new URL(contextAddress).origin) errors.push('external request')
  })
  await page.addInitScript(() => {
    window.sampling = { seeks: 0 }
    addEventListener('seeking', e => { if (e.target.tagName === 'VIDEO') window.sampling.seeks++ }, true)
    addEventListener('ended', e => { if (e.target.tagName === 'VIDEO') window.sampling.end = performance.now() }, true)
    addEventListener('playing', e => {
      if (!window.sampling.end || e.target.tagName !== 'VIDEO') return
      e.target.requestVideoFrameCallback(() => {
        window.sampling.transition ??= Math.round(performance.now() - window.sampling.end)
      })
    }, true)
  })
  const button = name => page.getByRole('button', { name, exact: true }).first()
  const cover = page.locator('.posters .cover').and(button('播放' + title))
  const video = page.locator('.screen video')
  async function frame(duration, at) {
    await page.waitForFunction(([duration, at]) => {
      const el = document.querySelector('.screen video')
      return el && Math.abs(el.duration - duration) < .1 && !el.paused && !el.seeking &&
        el.videoWidth > 0 && el.currentTime >= at && el.readyState >= 2
    }, [duration, at])
    const presented = await video.evaluate(el => new Promise(resolve => {
      const timer = setTimeout(() => resolve(-1), 6000)
      el.requestVideoFrameCallback((_, details) => { clearTimeout(timer); resolve(details.mediaTime) })
    }))
    assert.ok(presented >= at - .15, 'Wrong presentation time: ' + presented)
    return Math.round(1000 * presented)
  }

  await page.goto('/media')
  let resume = .01
  for (const name of ['cold', 'repeat', 'reload']) {
    if (name === 'reload') await page.reload()
    await cover.waitFor()
    const run = begin(name)
    const start = performance.now()
    await cover.click()
    run.frameAtMs = await frame(18, resume)
    run.firstMs = Math.round(performance.now() - start)
    if (name === 'cold') {
      await page.waitForFunction(() => {
        const el = document.querySelector('.screen video')
        return el.buffered.length && el.buffered.end(el.buffered.length - 1) > 17.8
      })
    } else await page.waitForTimeout(1000)
    await button('暂停').click()
    resume = await video.evaluate(el => el.currentTime)
    assert.ok(resume > .5 && resume < 15)
    await page.waitForTimeout(300)
    if (name === 'reload') break
    await button('关闭播放器').click()
    await video.waitFor({ state: 'detached' })
  }

  const transition = begin('continuous')
  await video.evaluate(el => { el.currentTime = 13 })
  await page.getByRole('checkbox', { name: '自动连播' }).check()
  await button('播放').click()
  await page.waitForFunction(() => window.sampling.transition > 0)
  transition.gapMs = await page.evaluate(() => window.sampling.transition)
  await frame(24, .01)
  const hints = transition.requests.filter(r => r.type === 'Fetch' && r.method === 'GET')
  assert.ok(hints.length <= 1)
  for (const hint of hints) {
    assert.equal(hint.range, 'bytes=0-524287')
    assert.ok(hint.bytes <= 524288)
  }
  await page.getByRole('checkbox', { name: '自动连播' }).uncheck()
  const long = begin('long')
  const start = performance.now()
  await button('下一集').click()
  await frame(108, .01)
  long.firstMs = Math.round(performance.now() - start)
  await button('暂停').click()

  const slider = page.getByRole('slider', { name: '播放进度', exact: true })
  await slider.scrollIntoViewIfNeeded()
  const box = await slider.boundingBox()
  await page.evaluate(() => { window.sampling.seeks = 0 })
  const scrub = begin('scrub')
  const move = t => page.mouse.move(box.x + box.width * t, box.y + box.height / 2)
  await move(.11)
  await page.mouse.down()
  for (let i = 0; i < 21; i++) { await move(.12 + i * .036); await page.waitForTimeout(45) }
  await page.mouse.up()
  await page.waitForFunction(() => {
    const el = document.querySelector('.screen video')
    return el.currentTime > 88 && !el.seeking && el.readyState >= 2 && el.paused
  })
  await page.waitForTimeout(400)
  scrub.position = await video.evaluate(el => el.currentTime)
  scrub.seeks = await page.evaluate(() => window.sampling.seeks)

  const recovery = begin('recovery')
  await button('播放').click()
  await frame(108, scrub.position)
  await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
  await video.evaluate(el => { el.currentTime = 36 })
  await page.waitForTimeout(1800)
  const reconnect = performance.now()
  await cdp.send('Network.emulateNetworkConditions', connection)
  recovery.frameAtMs = await frame(108, 36.1)
  recovery.recoveredMs = Math.round(performance.now() - reconnect)
  if (process.argv.includes('--reconnect')) {
    const manual = begin('manual')
    await button('字幕设置').click()
    await page.locator('input[aria-label="字幕文件"]').setInputFiles({
      name: '海潮.srt', mimeType: 'text/plain',
      buffer: Buffer.from('1\n00:00:01,000 --> 00:01:45,000\n依然在海边\n')
    })
    await page.waitForFunction(() => document.querySelector('.screen video').textTracks[0]?.activeCues?.length === 1)
    await button('收起字幕设置').click()
    await page.getByRole('combobox', { name: '播放速度' }).selectOption('1.5')
    await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
    await video.evaluate(el => { el.currentTime = 65 })
    const retry = page.getByRole('button', { name: /^重新(连接|加载)$/ })
    await retry.waitFor({ timeout: 22000 })
    await retry.focus()
    await cdp.send('Network.emulateNetworkConditions', { ...connection, latency: 400 })
    await page.keyboard.press('Enter')
    manual.frameAtMs = await frame(108, 65.1)
    const state = await video.evaluate(el => [el.textTracks[0]?.mode, el.textTracks[0]?.activeCues?.length, el.playbackRate])
    assert.deepEqual(state, ['showing', 1, 1.5])
  }
  await button('关闭播放器').click()
  assert.deepEqual(errors, [])
}

export async function measurePlayback(address, home, output) {
  assert.ok(resolve(output).split(/[\\/]/).includes('.run') && output.endsWith('.json'))
  const title = '放映验证 ' + randomUUID().slice(0, 8)
  const storageState = await fixtures(address, home, title)
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
  const report = { chrome: browser.version(), connection, runs: [] }
  try {
    const context = await browser.newContext({ baseURL: address, storageState, viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-CN' })
    await exercise(context, address, title, report.runs)
  } finally {
    await browser.close()
    for (const run of report.runs) {
      run.bodyBytes = run.requests.reduce((total, request) => total + request.bytes, 0)
      console.log(run.name, run.requests.length, 'requests', run.bodyBytes, 'bytes',
        run.firstMs ?? run.gapMs ?? run.recoveredMs ?? '-', 'ms', run.seeks ?? '-', 'seeks')
    }
    await writeFile(output, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  }
  return report
}
