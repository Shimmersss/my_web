import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'

const { chromium, request } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const hash = data => createHash('sha256').update(data).digest('hex')
const title = '潮汐与星环'

async function account(home) {
  const [member, admin] = await Promise.all(['preview.local','preview-admin.local'].map(file => readFile(join(home,file))))
  return { member:JSON.parse(member), fingerprint:hash(Buffer.concat([member,admin])) }
}

async function session(baseURL, member, visit) {
  const client = await request.newContext({ baseURL })
  try {
    const login = await client.post('/api/auth/login', { data:member, maxRedirects:0 })
    assert.equal(login.status(), 200)
    const user = (await login.json()).data
    assert.ok(!user.root && user.id && user.csrfToken)
    const call = async (method, route, data) => {
      const headers = { 'X-Media-Owner':String(user.id), 'X-CSRF-Token':user.csrfToken }
      if (Buffer.isBuffer(data)) headers['Content-Type'] = 'application/octet-stream'
      const response = await client.fetch('/api/media' + route, { method, headers, data, maxRedirects:0 })
      assert.equal(response.status(), 200, method + ' ' + route)
      try { return (await response.json()).data }
      finally { await response.dispose() }
    }
    const write = async (item, source, limit = source.length) => {
      let offset = item.offset
      while (offset < limit) {
        const end = Math.min(limit, offset + 1048576)
        const result = await call('PUT','/uploads/' + item.id + '?offset=' + offset,source.subarray(offset,end))
        assert.equal(result.offset, end)
        offset = end
      }
      if (offset === source.length) return call('POST','/uploads/' + item.id + '/complete',{})
    }
    return await visit(call, write, client)
  } finally { await client.dispose() }
}

export async function withTestLibrary(address, home, visit) {
  assert.match(address,/^http:\/\/127\.0\.0\.1:\d+\/$/)
  assert.match(basename(home),/^cinema-test-[a-f0-9]{18}$/)
  const probe = await fetch(address, { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(5000) })
  assert.equal(probe.headers.get('x-shimmer-profile'), basename(home))
  const { member } = await account(home)
  return session(address, member, visit)
}

async function playback(address, member) {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' })
  try {
    const page = await browser.newPage({ locale:'zh-CN', serviceWorkers:'block' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(address + 'media')
    const login = page.getByRole('dialog', { name:'账号登录' })
    await login.waitFor()
    try {
      await login.getByLabel('用户名',{exact:true}).fill(member.username)
      await login.getByLabel('密码',{exact:true}).fill(member.password)
    } catch { throw new Error('Could not fill local login fields') }
    await login.getByRole('button',{ name:'登录', exact:true }).click()
    await page.getByRole('button',{ name:'继续观看' + title + '第1集', exact:true }).click()
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video && !video.paused && video.currentTime > 6.5 && video.videoWidth > 0 && video.readyState >= 2
    }, null, { timeout:12000 })
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}

export async function checkStorage(address, home, restart) {
  const first = await account(home)
  const [tide, orbit] = await Promise.all(['tide','orbit'].map(name =>
    readFile(new URL('../../front/public/cinema/' + name + '.mp4', import.meta.url))))
  const offset = 2200400
  const draft = await session(address,first.member,async (call, write) => {
    assert.deepEqual(await call('GET','/discover/sources'), { desktop:false, video:true })
    assert.deepEqual((await call('GET','/library')).copies, [])
    console.log('PASS public video lookup enabled and private cache empty in the isolated library')
    const series = await call('POST','/series',{ title, description:'重启后从上一秒继续', kind:'series', tags:['海岸'] })
    const path = '/series/' + series.id
    const reserve = (title,source,duration) => call('POST',path + '/uploads',{
      filename:title + '.mp4', title, bytes:source.length, duration, requestId:randomUUID()
    })
    const complete = await write(await reserve('暮海潮汐', tide, 18), tide)
    await call('PUT',path + '/episodes/' + complete.episodes[0].id + '/progress',
      { position:6.125, duration:18, finished:false })
    const item = await reserve('星环漫游', orbit, 24)
    await write(item, orbit, offset)
    return item.id
  })
  await restart()
  const after = await account(home)
  assert.equal(first.fingerprint, after.fingerprint)
  await session(address,after.member,async (call,write,client) => {
    const saved = await call('GET','/uploads/' + draft)
    assert.equal(saved.offset,offset)
    const series = await write(saved,orbit)
    assert.equal(series.title,title)
    assert.deepEqual(series.episodes.map(ep => ep.title), ['暮海潮汐','星环漫游'])
    assert.equal(series.episodes[0].progress.position,6.125)
    for (const [i,bytes] of [tide,orbit].entries()) {
      const url = series.episodes[i].streamUrl
      assert.ok(url.startsWith('/api/media/'))
      const range = await client.get(url,{ headers:{ Range:'bytes=2133417-2500123' },maxRedirects:0 })
      assert.equal(range.status(),206)
      assert.equal(hash(await range.body()),hash(bytes.subarray(2133417,2500124)))
      const file = await client.get(url,{maxRedirects:0})
      assert.equal(file.status(),200)
      assert.equal(hash(await file.body()),hash(bytes))
    }
    const stale = await client.get('/api/media/library', { headers:{'X-Shimmer-Instance':'another-preview'} })
    assert.equal(stale.status(),409)
  })
  await playback(address,after.member)
  console.log('PASS restart, credentials, resumed upload, two original MP4 hashes, 206 ranges, stale tab refusal and real Chrome playback')
}
