import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createPinia } from 'pinia'

// Mirror Vite's environment replacement while testing the actual shared request code.
const source = (await readFile(new URL('../src/utils/request.js', import.meta.url), 'utf8')).replace('import.meta.env.VITE_API_BASE_URL', "''")
const { requestWithOptions, getCsrfToken, setCsrfToken } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

test('timeouts and caller cancellation abort fetch; HTTP status survives error normalization', async () => {
  const originalFetch = globalThis.fetch, originalStorage = globalThis.localStorage, originalError = console.error
  globalThis.localStorage = { getItem: () => 'test-csrf' }
  console.error = () => {}
  try {
    globalThis.fetch = (url, options) => new Promise((resolve, reject) => {
      const abort = () => reject(new DOMException('Aborted', 'AbortError'))
      if (options.signal.aborted) abort()
      else options.signal.addEventListener('abort', abort, { once: true })
    })
    await assert.rejects(requestWithOptions('/test', { timeoutMs: 5 }), { name: 'AbortError' })
    const controller = new AbortController()
    const pending = requestWithOptions('/test', { signal: controller.signal })
    controller.abort()
    await assert.rejects(pending, { name: 'AbortError' })
    globalThis.fetch = async (url, options) => {
      assert.equal(options.headers['X-CSRF-Token'], 'test-csrf')
      assert.equal(options.credentials, 'same-origin')
      return new Response(JSON.stringify({ message: 'Access expired' }), { status: 403 })
    }
    await assert.rejects(requestWithOptions('/test', { method: 'POST' }), { status: 403, message: 'Access expired' })
  } finally { globalThis.fetch = originalFetch; globalThis.localStorage = originalStorage; console.error = originalError }
})

test('CSRF survives blocked storage in memory and respects removal in another tab', () => {
  const previous = globalThis.localStorage
  let stored
  try {
    const blocked = () => { throw new Error('storage blocked') }
    globalThis.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked }
    assert.equal(setCsrfToken('memory'), false)
    assert.equal(getCsrfToken(), 'memory')
    setCsrfToken('')
    assert.equal(getCsrfToken(), '')
    globalThis.localStorage = {
      getItem: () => stored, setItem: (_, value) => { stored = value }, removeItem: () => { stored = null }
    }
    assert.equal(setCsrfToken('available'), true)
    assert.equal(setCsrfToken('available'), false)
    assert.equal(getCsrfToken(), 'available')
    stored = null
    assert.equal(getCsrfToken(), '')
    assert.equal(setCsrfToken(''), false)
    assert.equal(setCsrfToken('changed'), true)
    assert.equal(setCsrfToken(''), true)
  } finally {
    setCsrfToken('')
    globalThis.localStorage = previous
  }
})

async function apiModuleUrl() {
  const requestUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  const apiSource = (await readFile(new URL('../src/api/index.js', import.meta.url), 'utf8'))
    .replace('"@/utils/request"', JSON.stringify(requestUrl))
    .replace('import { requestAndroidDownload } from "@/utils/androidBridge";', 'const requestAndroidDownload = () => { throw new Error("unused in quota save") };')
  return `data:text/javascript;base64,${Buffer.from(apiSource).toString('base64')}`
}

async function loadApi() {
  return import(await apiModuleUrl())
}

async function readingModuleUrl() {
  const apiSource = (await readFile(new URL('../src/api/tarotReading.js', import.meta.url), 'utf8'))
    .replace('"@/api"', JSON.stringify(await apiModuleUrl()))
    .replaceAll('import.meta.env.DEV', 'false')
  return 'data:text/javascript;base64,' + Buffer.from(apiSource).toString('base64')
}

// Resolve the same Pinia store and request functions as the site. Controlling
// fetch completion order lets the two account races run without timing sleeps.
async function dailyStore(t, respond) {
  const requestUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  const accountSource = (await readFile(new URL('../src/stores/auth.js', import.meta.url), 'utf8'))
    .replace("'vue'", JSON.stringify(import.meta.resolve('vue')))
    .replace("'pinia'", JSON.stringify(import.meta.resolve('pinia')))
    .replace("'@/api'", JSON.stringify(await apiModuleUrl()))
    .replace("'@/utils/request'", JSON.stringify(requestUrl))
  const { useAuthStore } = await import(`data:text/javascript;base64,${Buffer.from(accountSource).toString('base64')}`)
  const auth = useAuthStore(createPinia())
  const previousFetch = globalThis.fetch
  const previousStorage = globalThis.localStorage
  const storage = new Map()
  globalThis.localStorage = {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)
  }
  setCsrfToken('test-csrf')
  t.after(() => {
    auth.$dispose()
    setCsrfToken('')
    globalThis.localStorage = previousStorage
    globalThis.fetch = previousFetch
  })
  globalThis.fetch = async (url, options) => {
    const data = ['/api/auth/site-settings', '/api/notifications/unread-count'].includes(url)
      ? {} : await respond(url, options)
    return Response.json({ code: 200, data })
  }
  auth.user = { id: 1, credits: 30, dailyCheckin: { claimed: false } }
  return auth
}

const claimed = { claimed: true, balance: 32, granted: 2, tarotCard: { name: '星星' } }

test('a wake-up read started before a claim cannot roll the badge and balance back', async t => {
  let finish, reads = 0
  const auth = await dailyStore(t, url => {
    if (url === '/api/auth/daily-checkin') return claimed
    assert.equal(url, '/api/auth/me')
    if (++reads === 1) return new Promise(resolve => { finish = resolve })
    return { id: 1, credits: 32, dailyCheckin: claimed }
  })
  const waking = auth.refresh()
  await auth.checkIn()
  finish({ id: 1, credits: 30, dailyCheckin: { claimed: false } })
  await waking
  assert.equal(reads, 2)
  assert.equal(auth.credits, 32)
  assert.equal(auth.dailyCheckin.claimed, true)
  assert.equal(auth.loading, false)
})

test('a late daily result is discarded even if a new owner is already checking in', async t => {
  const requests = []
  const auth = await dailyStore(t, (url, options) => {
    if (url === '/api/auth/logout') return {}
    assert.equal(url, '/api/auth/daily-checkin')
    return new Promise(resolve => requests.push({ resolve, signal: options.signal }))
  })
  const first = auth.checkIn()
  await auth.checkIn()
  assert.equal(requests.length, 1)
  await auth.logout()
  assert.equal(requests[0].signal.aborted, true)
  assert.equal(auth.checkingIn, false)
  auth.user = { id: 2, credits: 5, dailyCheckin: { claimed: false } }
  const second = auth.checkIn()
  requests[0].resolve(claimed)
  assert.equal(await first, undefined)
  assert.equal(auth.credits, 5)
  assert.equal(auth.checkingIn, true)
  requests[1].resolve({ ...claimed, balance: 7 })
  await second
  assert.equal(auth.credits, 7)
  assert.equal(auth.checkingIn, false)
})

test('an uncertain daily write is reconciled by one read, never another POST', async t => {
  const calls = []
  const auth = await dailyStore(t, (url, options) => {
    calls.push([url, options.method || 'GET'])
    if (url === '/api/auth/daily-checkin') throw new DOMException('Timeout', 'AbortError')
    return { id: 1, credits: 32, dailyCheckin: { claimed: true, tarotCard: claimed.tarotCard } }
  })
  const result = await auth.checkIn()
  assert.deepEqual(calls, [['/api/auth/daily-checkin', 'POST'], ['/api/auth/me', 'GET']])
  assert.equal(result.tarotCard.name, '星星')
  assert.equal(result.granted, undefined)
  assert.equal(auth.credits, 32)
})

test('a stale check-in is pinned to the original account and never credited to the replacement', async t => {
  const calls = []
  const prior = console.error
  console.error = () => {}
  t.after(() => { console.error = prior })
  const auth = await dailyStore(t, (url, options) => {
    calls.push(url)
    if (url === '/api/auth/daily-checkin') {
      assert.equal(options.headers['X-Moonlit-Owner'], '1')
      assert.equal(options.headers['X-CSRF-Token'], 'second-tab')
      throw Object.assign(new Error('账号已切换'), { status: 403 })
    }
    return { id: 2, credits: 14, dailyCheckin: { claimed: false } }
  })
  setCsrfToken('second-tab')
  assert.equal(await auth.checkIn(), undefined)
  assert.deepEqual(calls, ['/api/auth/daily-checkin', '/api/auth/me'])
  assert.equal(auth.user.id, 2)
  assert.equal(auth.credits, 14)
  assert.equal(auth.dailyCheckin.claimed, false)
  assert.equal(auth.checkingIn, false)
})

test('reading sessions bind reads, polling, retries and deletes to the viewer independently of archive filters', async t => {
  const original = { fetch, storage: globalThis.localStorage }
  t.after(() => { globalThis.fetch = original.fetch; globalThis.localStorage = original.storage })
  const api = await import(await readingModuleUrl())
  const session = api.readingSession(17)
  const requests = []
  globalThis.localStorage = { getItem: () => 'second-tab' }
  globalThis.fetch = async (url, { headers, method }) => {
    requests.push({ url, method, headers })
    return Response.json({ code: 200, data: {} })
  }
  const options = session.options()
  await api.getMatchmakingStatus(options)
  await api.getMatchmakingTasks(options)
  await api.getMatchmakingTask('job', session.options(new AbortController().signal))
  await api.createTarotDraw({ question: '今天应先处理什么？' }, options)
  await api.pickTarotCards('deck', [1], options)
  await api.getCurrentMatchmakingTarot(options)
  await api.pickTarotCards('deck', [1], session.options())
  await api.createTarotReadingReport('deck', options)
  await api.getMatchmakingReportArchive(1, 10, 'viewer-b', options)
  await api.getMatchmakingReport('report', options)
  await api.deleteMatchmakingReport('report', options)
  await api.deleteMatchmakingData(options)
  assert.equal(requests.length, 12)
  assert.match(requests[8].url, /owner=viewer-b/)
  assert.equal(requests.at(-1).method, 'DELETE')
  for (const { headers, method } of requests) {
    assert.equal(headers['X-Moonlit-Owner'], '17')
    if (method !== 'GET') assert.equal(headers['X-CSRF-Token'], 'second-tab')
  }
  session.abort()
  assert.equal(options.signal.aborted, true)
  assert.equal(api.readingSession().options().owner, 0)
  await (await loadApi()).redeemMatchmakingTrial('example')
  assert.equal(requests.at(-1).headers['X-Moonlit-Owner'], undefined)
})

test('admin quota save transmits moonlit draw price with the existing billing fields', async () => {
  const { updateQuotaSettings } = await loadApi()
  const originalFetch = globalThis.fetch, originalStorage = globalThis.localStorage
  const settings = { moonlitCreditPerDraw: 7, translationCreditPerPage: 2, pptCreditPerTask: 12,
    matchmakingCreditPerReport: 10, imageLowCredits: 2, imageMediumCredits: 4, imageHighCredits: 8,
    dailyCheckinEnabled: true, dailyCheckinMinCredits: 2, dailyCheckinMaxCredits: 5 }
  try {
    globalThis.localStorage = { getItem: () => 'test-csrf' }
    globalThis.fetch = async (url, options) => {
      assert.equal(url, '/api/admin/accounts/settings')
      assert.equal(options.method, 'PUT')
      assert.equal(options.headers['X-CSRF-Token'], 'test-csrf')
      assert.deepEqual(JSON.parse(options.body), settings)
      return new Response(JSON.stringify({ code: 200, data: settings }), { status: 200 })
    }
    assert.deepEqual((await updateQuotaSettings(settings)).data, settings)
  } finally { globalThis.fetch = originalFetch; globalThis.localStorage = originalStorage }
})

test('guestbook, notifications and owner actions retain CSRF and abort on exit', async () => {
  const api = await loadApi()
  const previous = { fetch, storage: globalThis.localStorage }
  const controller = new AbortController()
  const calls = []
  globalThis.localStorage = { getItem: () => 'test-csrf' }
  globalThis.fetch = (url, options) => new Promise((resolve, reject) => {
    const { method, signal, headers, credentials, body } = options
    assert.equal(credentials, 'same-origin')
    if (method !== 'GET') assert.equal(headers['X-CSRF-Token'], 'test-csrf')
    calls.push([url, method, body && JSON.parse(body)])
    signal.addEventListener('abort', () => reject(new DOMException('Left route', 'AbortError')), { once: true })
  })
  try {
    const { signal } = controller
    const results = Promise.allSettled([
      api.getGuestbookReplies(23, 2, signal),
      api.createGuestbookReply(23, '海风', signal),
      api.likeGuestbookEntry(25, signal),
      api.unlikeGuestbookEntry(25, signal),
      api.markNotificationRead(12, signal),
      api.deleteGuestbookEntry(25, signal),
      api.cancelTranslation('a/b', signal),
      api.deleteImageGenerationTask('c/d', signal),
      api.deletePresentationImageAsset('e/f', signal)
    ])
    controller.abort()
    for (const result of await results) assert.equal(result.reason?.name, 'AbortError')
    assert.deepEqual(calls, [
      ['/api/guestbook/messages/23/replies?page=2', 'GET', undefined],
      ['/api/guestbook/messages/23/replies', 'POST', { content: '海风' }],
      ['/api/guestbook/entries/25/like', 'PUT', {}],
      ['/api/guestbook/entries/25/like', 'DELETE', undefined],
      ['/api/notifications/12/read', 'PATCH', undefined],
      ['/api/guestbook/entries/25', 'DELETE', undefined],
      ['/api/translate/cancel/a%2Fb', 'POST', {}],
      ['/api/image-generate/tasks/c%2Fd', 'DELETE', undefined],
      ['/api/image-generate/presentation-assets/e%2Ff', 'DELETE', undefined]
    ])
  } finally {
    globalThis.fetch = previous.fetch
    globalThis.localStorage = previous.storage
  }
})
