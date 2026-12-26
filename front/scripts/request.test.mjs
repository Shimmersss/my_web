import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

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
    setCsrfToken('memory')
    assert.equal(getCsrfToken(), 'memory')
    setCsrfToken('')
    assert.equal(getCsrfToken(), '')
    globalThis.localStorage = {
      getItem: () => stored, setItem: (_, value) => { stored = value }, removeItem: () => { stored = null }
    }
    setCsrfToken('available')
    assert.equal(getCsrfToken(), 'available')
    stored = null
    assert.equal(getCsrfToken(), '')
  } finally {
    setCsrfToken('')
    globalThis.localStorage = previous
  }
})

async function loadApi() {
  const requestUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  const apiSource = (await readFile(new URL('../src/api/index.js', import.meta.url), 'utf8'))
    .replace('"@/utils/request"', JSON.stringify(requestUrl))
    .replace('import { requestAndroidDownload } from "@/utils/androidBridge";', 'const requestAndroidDownload = () => { throw new Error("unused in quota save") };')
  return import(`data:text/javascript;base64,${Buffer.from(apiSource).toString('base64')}`)
}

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
