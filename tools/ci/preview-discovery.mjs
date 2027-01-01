// Explicit live check. The regular CI suite stays independent of external catalogs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { withTestLibrary } from './preview-storage.mjs'

const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const sha = data => createHash('sha256').update(data).digest('hex')
const button = (page, name) => page.getByRole('button', { name, exact: true })
const title = 'Fern Creek Falls'
const source = 'archive:FernCreekFalls'

async function play(browser, address, client, remote) {
  const page = await browser.newPage({
    locale: 'zh-CN', serviceWorkers: 'block', storageState: await client.storageState()
  })
  const unexpected = []
  page.on('pageerror', e => unexpected.push(e.name))
  page.on('request', req => {
    if (req.url().startsWith('http') && !req.url().startsWith(address)) unexpected.push('external request')
    if (!remote && req.url().includes('/api/media/discover/')) unexpected.push('remote lookup')
    if (remote && req.url().endsWith('/progress')) unexpected.push('unsaved progress')
  })
  try {
    await page.goto(address + 'media')
    await button(page, '新建剧集').waitFor()
    if (remote) {
      await button(page, '全网搜索').click()
      await button(page, '溪谷瀑布').click()
      const card = page.locator('article.entry').filter({ has: page.getByRole('link', { name: title, exact: true }) })
      await page.getByLabel('省流优先', { exact: true }).check()
      await button(card, '在线播放').click()
    } else {
      await button(page, '播放' + title).click()
    }
    const player = page.locator('.screening[open]')
    await player.waitFor({ timeout: 50000 })
    await page.waitForFunction(() => {
      const video = document.querySelector('dialog[open] video')
      return video?.videoWidth && video.readyState >= 2 && video.currentTime > .15 && !video.paused
    }, null, { timeout: 45000 })
    const video = player.locator('video')
    assert.equal(await video.evaluate(v => v.currentSrc.includes('/discover/videos/')), remote)
    await video.evaluate(v => { v.currentTime = v.duration * .7 })
    await page.waitForFunction(() => {
      const v = document.querySelector('dialog[open] video')
      return v && !v.seeking && v.readyState >= 2 && v.currentTime >= v.duration * .69
    }, null, { timeout: 25000 })
    if (remote) {
      await button(player, '缓存到片库').click()
      await button(page, '开始缓存').waitFor()
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 820 })
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('html,dialog[open]')].every(
          box => box.scrollWidth <= box.clientWidth + 1)), true)
      }
      await button(page, '关闭片源详情').click()
    }
    await button(player, '关闭播放器').click()
    assert.deepEqual(unexpected, [])
  } finally { await page.close() }
}

export async function checkDiscovery(address, home, restart) {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--mute-audio']
  })
  try {
    const draft = await withTestLibrary(address, home, async (call, write, client) => {
      assert.equal((await call('GET', '/discover/sources')).video, true)
      const hits = await call('GET', '/discover?source=video&q=' + encodeURIComponent(title))
      assert.deepEqual(hits.sources.map(row => row.id), ['nasa', 'commons', 'archive'])
      assert.ok(hits.items.every(row => row.videoId))
      const item = hits.items.find(row => row.id === source)
      assert.ok(item, 'The public Archive test film was unavailable')
      const route = '/discover/videos/' + item.videoId
      const { streamUrl, video } = await call('GET', route + '?compact=true')
      assert.equal(video.sourceId, source)
      assert.match(video.license, /^CC BY /)
      assert.match(video.credit, /Don Whitaker/)
      assert.ok(video.bytes > 2 * 1024 ** 2 && video.bytes < 8 * 1024 ** 2)
      assert.ok(streamUrl.startsWith('/api/media' + route + '/stream?'))
      await play(browser, address, client, true)
      assert.equal((await call('GET', '/library')).copies.length, 0)
      const head = await client.head(streamUrl)
      assert.equal(head.status(), 200)
      assert.equal(Number(head.headers()['content-length']), video.bytes)
      const suffix = await client.get(streamUrl, { headers: { Range: 'bytes=-1024' } })
      assert.equal(suffix.status(), 206)
      const full = await client.get(streamUrl, { timeout: 60000 })
      assert.equal(full.status(), 200)
      const bytes = await full.body()
      assert.equal(bytes.length, video.bytes)
      assert.deepEqual(await suffix.body(), bytes.subarray(-1024))
      const begin = route + '/cache?compact=true&v=' + video.revision
      const copy = await call('POST', begin, {})
      assert.equal((await call('POST', begin, {})).id, copy.id)
      const path = '/discover/videos/cache/' + copy.id + '/next?offset='
      const first = await call('POST', path + '0', {})
      assert.ok(first.offset > 0 && first.offset < video.bytes)
      assert.equal(first.reusedBytes, first.offset)
      assert.equal((await call('POST', path + '0', {})).offset, first.offset)
      const reserved = await call('GET', '/library')
      assert.equal(reserved.series.length, 0)
      assert.equal(reserved.quota.reservedBytes, video.bytes)
      console.log('PASS public search, same-origin playback, seeking, verified reuse in bytes', first.reusedBytes)
      return { path, offset: first.offset, size: video.bytes, digest: sha(bytes), stale: streamUrl }
    })
    await restart()
    await withTestLibrary(address, home, async (call, write, client) => {
      assert.equal((await client.head(draft.stale)).status(), 404)
      const saved = await call('GET', '/library')
      assert.equal(saved.copies[0].offset, draft.offset)
      let row = saved.copies[0]
      while (!row.seriesId) {
        const next = await call('POST', draft.path + row.offset, {})
        assert.ok(next.offset > row.offset && next.offset <= draft.size)
        row = next
      }
      const library = await call('GET', '/library')
      assert.equal(library.quota.reservedBytes, 0)
      assert.equal(library.quota.usedBytes, draft.size)
      assert.equal(library.series.length, 1)
      const film = library.series[0]
      assert.ok(film.mine && !film.shared)
      assert.match(film.source.license, /Don Whitaker/)
      assert.equal(film.episodes[0].id, row.id)
      const response = await client.get(film.episodes[0].streamUrl)
      assert.equal(response.status(), 200)
      assert.equal(sha(await response.body()), draft.digest)
      await play(browser, address, client, false)
      console.log('PASS restart, private storage, local playback, matching bytes', draft.size, 'SHA-256', draft.digest)
    })
  } finally { await browser.close() }
}
