// Only invoked on preview-check's fresh database. Never rotate an existing preview password.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'
import { password, readPrivate } from '../../front/scripts/preview-profile.mjs'

const { chromium, request } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const button = (parent, name) => parent.getByRole('button', { name, exact:true })
const input = (parent, name) => parent.getByLabel(name, { exact:true })

async function post(api, route, data, user) {
  const response = await api.post('/api/' + route, {
    maxRedirects:0, data, headers:user ? { 'X-CSRF-Token':user.csrfToken } : {}
  })
  assert.equal(response.status(), 200, route)
  return (await response.json()).data
}

async function invite(baseURL, home) {
  const admin = await request.newContext({ baseURL })
  try {
    const manager = await post(admin,'auth/login',await readPrivate(join(home,'preview-admin.local')))
    assert.equal(manager.root,true)
    const entry = await post(admin,'admin/accounts/invites',{ credits:1, maxUses:1 },manager)
    await post(admin,'auth/logout',{},manager)
    return entry.code
  } finally { await admin.dispose() }
}

async function privateField(parent,label,value) {
  // Playwright diagnostics for failed fills can include the value.
  try { await input(parent,label).fill(value) }
  catch { throw new Error('Could not enter the ' + label + ' field') }
}

export async function checkForms(baseURL, home) {
  assert.match(baseURL,/^http:\/\/127\.0\.0\.1:\d+\/$/)
  assert.match(basename(home),/^cinema-test-[a-f0-9]{18}$/)
  const probe = await fetch(baseURL,{ method:'HEAD',redirect:'error' })
  assert.equal(probe.headers.get('x-shimmer-preview'),'local')
  assert.equal(probe.headers.get('x-shimmer-profile'),basename(home))
  const code = await invite(baseURL,home)
  const member = { username:'forms-' + password().slice(0,8), password:password() }
  const replacement = password()
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' })
  try {
    const context = await browser.newContext({ baseURL, locale:'zh-CN', viewport:{width:320,height:640}, serviceWorkers:'block' })
    const peer = await browser.newContext({ baseURL })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.name))
    await page.goto('/media')
    const login = page.getByRole('dialog',{ name:'账号登录' })
    await login.waitFor()
    assert.equal(await input(login,'密码').getAttribute('autocomplete'),'current-password')
    await button(login,'使用邀请码注册').click()
    const form = page.getByRole('dialog',{ name:'邀请码注册' })
    assert.equal(await input(form,'密码').getAttribute('autocomplete'),'new-password')
    assert.equal(await input(form,'密码').getAttribute('type'),'password')
    assert.ok(await form.evaluate(node => node.scrollWidth <= node.clientWidth && document.documentElement.scrollWidth <= innerWidth))
    await input(form,'用户名').fill(member.username)
    await privateField(form,'密码',member.password)
    await privateField(form,'邀请码',code)
    await button(form,'注册').click()
    await login.waitFor()
    assert.ok(await input(login,'密码').inputValue() === '')
    await privateField(login,'密码',member.password)
    await input(login,'密码').press('Enter')
    await page.waitForURL('**/media')
    await page.locator('.premiere').waitFor()
    const session = await post(peer.request,'auth/login',member)
    assert.ok(!session.root && session.id)
    await page.setViewportSize({width:1440,height:900})
    await page.getByRole('button',{name:/^账号菜单/}).click()
    await button(page,'修改密码').click()
    const change = page.getByRole('dialog',{ name:'修改密码' })
    await privateField(change,'当前密码',member.password)
    await privateField(change,'新密码',replacement)
    await privateField(change,'确认新密码',member.password)
    await button(change,'保存新密码').click()
    await change.getByRole('alert').filter({hasText:'两次输入的新密码不一致'}).waitFor()
    await privateField(change,'确认新密码',replacement)
    await button(change,'保存新密码').click()
    await change.waitFor({ state:'hidden' })
    const userId = async api => (await (await api.get('/api/auth/me',{ maxRedirects:0 })).json()).data?.id
    assert.equal(await userId(context.request),session.id)
    assert.equal(await userId(peer.request),undefined)
    const refreshed = await post(peer.request,'auth/login',{ ...member, password:replacement })
    assert.equal(refreshed.id, session.id)
    await button(page,'邮件联系').click()
    await input(page,'留言内容').fill('本机验证\n'.repeat(9))
    assert.equal(await input(page,'留言内容').evaluate(node => node.tagName),'TEXTAREA')
    await button(page,'取消').click()
    await input(page,'留言内容').waitFor({ state:'hidden' })
    assert.deepEqual(errors,[])
    console.log('PASS narrow registration, keyboard login, protected redirect, password update, peer revocation and feedback form')
  } finally { await browser.close() }
}
