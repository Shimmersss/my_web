/**
 * HTTP 请求工具
 */

export const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'
const previewInstance = globalThis.document?.documentElement?.dataset?.shimmerInstance

export function apiUrl(path = '') {
  const suffix = String(path || '')
  return `${BASE_URL}${suffix.startsWith('/') ? suffix : `/${suffix}`}`
}

// The embedded PPTD editor reads the same CSRF value. With storage blocked,
// keep a fallback in this tab while the HttpOnly cookie remains server-managed.
let tabCsrf = ''
let storageFailed = false
export function setCsrfToken(value) {
  tabCsrf = value || ''
  try {
    // Writing an identical value does not dispatch a storage event in peer tabs.
    const previous = localStorage.getItem('csrfToken')
    if (tabCsrf) localStorage.setItem('csrfToken', tabCsrf)
    else localStorage.removeItem('csrfToken')
    storageFailed = false
    return previous !== (tabCsrf || null)
  } catch {
    storageFailed = true
    return false
  }
}

export function getCsrfToken() {
  if (storageFailed) return tabCsrf
  try { return localStorage.getItem('csrfToken') || '' } catch { return tabCsrf }
}

/**
 * 通用请求方法
 * @param {string} url - 请求地址
 * @param {object} options - 请求配置
 * @returns {Promise}
 */
async function request(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(previewInstance ? { 'X-Shimmer-Instance': previewInstance } : {}),
    ...options.headers
  }
  const method = (options.method || 'GET').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = getCsrfToken()
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken
  }
  const controller = new AbortController()
  const abort = () => controller.abort()
  options.signal?.addEventListener('abort', abort, { once: true })
  if (options.signal?.aborted) abort()
  const timer = options.timeoutMs > 0 ? setTimeout(abort, options.timeoutMs) : null
  const config = {
    ...options,
    signal: controller.signal,
    credentials: /^https?:\/\//i.test(BASE_URL) ? 'include' : 'same-origin',
    headers
  }

  try {
    const response = await fetch(apiUrl(url), config)

    if (!response.ok) {
      let message = `HTTP error! status: ${response.status}`
      try {
        const data = await response.json()
        message = data.message || message
      } catch {}
      const error = new Error(message)
      error.status = response.status
      throw error
    }

    const data = await response.json()
    return data
  } catch (error) {
    if (error.name !== 'AbortError') console.error('Request failed:', error)
    throw error
  } finally {
    if (timer) clearTimeout(timer)
    options.signal?.removeEventListener('abort', abort)
  }
}

/**
 * GET 请求
 */
export function get(url, params = {}) {
  const query = new URLSearchParams(params).toString()
  const queryString = query ? `?${query}` : ''
  return request(url + queryString, { method: 'GET' })
}

/**
 * POST 请求
 */
export function post(url, data = {}) {
  return request(url, {
    method: 'POST',
    body: JSON.stringify(data)
  })
}

/**
 * PUT 请求
 */
export function put(url, data = {}) {
  return request(url, {
    method: 'PUT',
    body: JSON.stringify(data)
  })
}

/**
 * DELETE 请求
 */
export function del(url) {
  return request(url, { method: 'DELETE' })
}

/**
 * 带自定义配置的原始请求
 */
export function requestWithOptions(url, options = {}) {
  return request(url, options)
}

export default request
