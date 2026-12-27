// Create only two private fixtures on a named disposable loopback preview.
// The delivery profile is ineligible, even when served from a custom port.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lstat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { password, readPrivate } from './preview-profile.mjs'

const { request } = createRequire(new URL('../../backen/package.json',import.meta.url))('playwright-core')
const profile = process.env.SHIMMER_LIBRARY_PROFILE
const port = Number(process.env.SHIMMER_MEDIA_PORT)
assert.match(profile || '', /^cinema-(?:check|test-[a-z0-9-]{1,27})$/)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535 && port !== 4175)
const baseURL = 'http://127.0.0.1:' + port
const probe = await fetch(baseURL + '/', { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(5000) })
assert.equal(probe.headers.get('x-shimmer-preview'), 'local')
assert.equal(probe.headers.get('x-shimmer-library'), 'persistent')
assert.equal(probe.headers.get('x-shimmer-profile'), profile)

const run = fileURLToPath(new URL('../../.run/',import.meta.url))
const home = join(run, profile)
const dir = await lstat(home)
assert.ok(dir.isDirectory() && !dir.isSymbolicLink())
if (process.platform !== 'win32') assert.ok(dir.uid === process.getuid() && !(dir.mode & 0o077))
const credentials = await readPrivate(join(home,'preview-admin.local'))
assert.ok(credentials?.username === 'root' && credentials.password, 'Start with cinema.command first')

async function post(context, route, data, user, optional = false) {
  const result = await context.post('/api/' + route, {
    maxRedirects:0, data, timeout:12000, headers:user ? { 'X-CSRF-Token':user.csrfToken } : {}
  })
  if (optional && result.status() === 401) return null
  assert.equal(result.status(),200,'Test account setup failed at ' + route)
  return (await result.json()).data
}

const admin = await request.newContext({ baseURL })
try {
  const manager = await post(admin,'auth/login',credentials)
  assert.equal(manager.root,true)
  for (const role of ['screen','reel']) {
    const member = await request.newContext({ baseURL })
    try {
      const filename = join(home, role + '.local')
      let login = await readPrivate(filename)
      const fresh = !login
      if (!login) {
        login = { username:'test-' + role + '-' + password().slice(0,8), password:password() }
        await writeFile(filename, JSON.stringify(login, null, 2) + '\n', { flag:'wx', mode:0o600 })
      }
      assert.ok(login.username.startsWith('test-' + role + '-') && /^[a-f0-9]{32}$/.test(login.password))
      let viewer = fresh ? null : await post(member, 'auth/login', login, null, true)
      if (!viewer) {
        const invite = await post(admin, 'admin/accounts/invites', { credits:30, maxUses:1 }, manager)
        await post(member, 'auth/register', { ...login, inviteCode:invite.code })
        viewer = await post(member, 'auth/login', login)
      }
      assert.equal(viewer.root, false)
      await post(member,'auth/logout',{},viewer)
    } finally { await member.dispose() }
  }
  await post(admin,'auth/logout',{},manager)
} finally { await admin.dispose() }
console.log('Two isolated test accounts ready under .run/' + profile)
