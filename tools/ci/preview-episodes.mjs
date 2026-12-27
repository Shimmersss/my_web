// Real posts and playback, only inside preview-check's disposable library.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { pcm } from '../../front/scripts/media-silence.mjs'
import { withTestLibrary } from './preview-storage.mjs'

const { chromium } = createRequire(new URL('../../backen/package.json',import.meta.url))('playwright-core')
const title = '海岸手记 · 长篇'
const pad = n => String(n).padStart(2,'0')
const button = (page,name) => page.getByRole('button',{ name,exact:true })

async function prepare(address,home,count) {
  const perSeason = count === 49 ? 25 : 50
  return withTestLibrary(address,home,async (call,write,client) => {
    const item = await call('POST','/series',{ title, kind:'series', description:'分季与调序', tags:['本机'] })
    const route = '/series/' + item.id
    let complete
    for (let i = 1; i <= count; i++) {
      const name = '海风 S' + pad(Math.ceil(i / perSeason)) + 'E' + pad((i-1) % perSeason + 1)
      const draft = await call('POST',route + '/uploads',{
        title:name, filename:name + '.wav', duration:8, bytes:pcm.length,
        description:'海边的第 ' + i + ' 天。', requestId:randomUUID()
      })
      complete = await write(draft,pcm)
    }
    assert.equal(complete.episodes.length,count)
    const last = complete.episodes.at(-1)
    await call('PUT',route + '/episodes/' + last.id + '/progress',{position:3.25,duration:8,finished:false})
    return { storageState:await client.storageState(), last }
  })
}

async function checkGroup(page,start,end) {
  await page.waitForFunction(([start,end]) => {
    const rows = document.querySelectorAll('.episodes .order')
    return rows.length === end - start + 1 && Number(rows[0].textContent) === start &&
      Number(rows[rows.length - 1].textContent) === end
  },[start,end])
  const overflow = await page.locator('dialog[open]').evaluate(el => el.scrollWidth - el.clientWidth)
  assert.equal(overflow,0)
  assert.ok(await page.locator('.episodes .order').evaluateAll(items => items.every(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getClientRects().length === 1
  })), 'Episode numbers should fit on one line')
}

export async function checkEpisodes(baseURL,home,count) {
  assert.ok(count === 49 || count === 500)
  const { storageState,last } = await prepare(baseURL,home,count)
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' })
  try {
    const page = await browser.newPage({
      baseURL, storageState, locale:'zh-CN', serviceWorkers:'block', viewport:{ width:320,height:667 }
    })
    const errors = []
    page.on('pageerror', err => errors.push(err.name))
    page.on('request', req => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(baseURL)) errors.push('unexpected origin')
    })
    page.setDefaultTimeout(15000)
    const click = name => button(page,name).click()
    const group = page.getByLabel('分集范围',{ exact:true })
    const open = async () => {
      await click('管理剧集' + title)
      await checkGroup(page,1,24)
    }
    const lastPage = Math.ceil(count/24)
    await page.goto('/media')
    await open()
    await click('查看下一组')
    await checkGroup(page,25,48)
    assert.equal(await page.locator('.episodes .ep:focus .order').textContent(),'25')
    await click('下一组')
    await checkGroup(page,49,Math.min(count,72))
    const query = page.getByRole('searchbox',{ name:'筛选分集', exact:true })
    await query.fill('S01E24')
    await checkGroup(page,24,24)
    await query.fill('')
    await checkGroup(page,1,24)
    const season = page.getByLabel('按季筛选分集')
    await season.selectOption('2')
    const second = count === 49 ? 26 : 51
    await checkGroup(page,second,second+23)
    await season.selectOption('')
    await checkGroup(page,1,24)
    await click('调整顺序')
    const firstMoved = await page.locator('.episodes li').last().getAttribute('data-ep')
    await button(page,'下移第 24 集').press('Enter')
    await checkGroup(page,25,48)
    await page.waitForFunction(id => document.activeElement?.closest('[data-ep]')?.dataset.ep === id,firstMoved)
    assert.equal(await page.locator('.episodes li').first().getAttribute('data-ep'),firstMoved)
    await click('上移第 25 集')
    await checkGroup(page,1,24)
    assert.equal(await page.locator('.episodes li').last().getAttribute('data-ep'),firstMoved)
    await page.getByLabel('原集数').fill('1')
    await page.getByLabel('目标集数').fill(String(count))
    await click('移动')
    await checkGroup(page,(lastPage-1)*24+1,count)
    await page.waitForFunction(() => document.activeElement?.closest('[data-ep]')?.querySelector('strong').textContent.endsWith('S01E01'))
    await click('完成调序')
    await page.reload()
    await open()
    await group.selectOption(String(lastPage))
    assert.match(await page.locator('.episodes li strong').last().textContent(),/S01E01$/)
    await click('编辑第 ' + count + ' 集')
    await click('删除本集')
    await click('确认删除')
    const after = Math.ceil((count-1)/24)
    await checkGroup(page,(after-1)*24+1,count-1)
    assert.equal(await group.inputValue(),String(after))
    assert.equal(await page.locator('.episodes li').last().getAttribute('data-ep'),last.id)
    await page.locator('.episodes .ep').last().click()
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video && !video.paused && video.currentTime >= 3 && video.currentTime < 6
    })
    await click('暂停')
    assert.equal(await group.inputValue(),String(after))
    assert.match(await page.locator('.playlist [aria-current=true]').innerText(),new RegExp(last.title))
    for (const [width,height] of [[320,667],[390,844],[1440,900]]) {
      await page.setViewportSize({width,height})
      await group.selectOption('1')
      assert.equal(await page.locator('.playlist li').count(),24)
      assert.ok(await page.locator('.playlist').evaluate(el => el.scrollWidth <= el.clientWidth))
      await group.selectOption(String(after))
      await page.locator('.playlist [aria-current=true]').waitFor()
    }
    await click('关闭播放器')
    assert.deepEqual(errors,[])
    console.log('PASS',count,'real episodes, season search, cross-page order, focus, persisted move, deletion and playback')
  } finally { await browser.close() }
}
