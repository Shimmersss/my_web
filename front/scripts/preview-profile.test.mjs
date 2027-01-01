import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { link, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { desktopCatalogue, password, prepareProfile, previewInstance, xdgRunRoot } from './preview-profile.mjs'

test('Ubuntu packages keep data outside the installation across versions', () => {
  const home = join(tmpdir(),'本机 资料')
  const data = join(home,'library')
  assert.equal(xdgRunRoot({ HOME:home }), join(home,'.local','share','ShimmerWeb'))
  assert.equal(xdgRunRoot({ HOME:home, XDG_DATA_HOME:data }), join(data,'ShimmerWeb'))
  assert.throws(() => xdgRunRoot({}), /绝对路径/)
  assert.throws(() => xdgRunRoot({ HOME:home, XDG_DATA_HOME:'relative' }), /绝对路径/)
})

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'shimmer-profile-'))
  t.after(() => rm(root, { recursive:true, force:true }))
  return root
}

test('interrupted first run keeps the same private setup record through a partial export', async t => {
  const root = await workspace(t)
  const prepare = () => prepareProfile(root, true, 'cinema-test-a', true)
  const first = await prepare()
  assert.ok(first.pending)
  assert.equal(first.database, false)
  assert.ok(first.pending.root.password !== first.pending.member.password)
  const record = join(first.home,'initializing.local')
  if (process.platform !== 'win32') assert.equal((await stat(record)).mode & 0o777,0o600)
  await writeFile(join(first.cwd,'cinema.mv.db'), 'database sentinel')
  const interrupted = await prepare()
  assert.equal(interrupted.database,true)
  assert.equal(interrupted.instance,first.instance)
  assert.deepEqual(interrupted.pending,first.pending)
  await writeFile(join(first.home,'preview.local'), JSON.stringify(first.pending.member), { mode:0o600 })
  const partial = await prepare()
  const paths = await partial.finish()
  const read = async file => JSON.parse(await readFile(file,'utf8'))
  assert.deepEqual(await read(paths.account),first.pending.member)
  assert.deepEqual(await read(paths.admin),first.pending.root)
  await assert.rejects(stat(record),{code:'ENOENT'})
  const running = await prepare()
  assert.equal(running.pending,null)
  assert.equal(running.instance,first.instance)
  assert.deepEqual(await running.finish(),paths)
  assert.equal(await readFile(join(first.cwd,'cinema.mv.db'),'utf8'),'database sentinel')
  assert.notEqual((await prepareProfile(root,true,'cinema-test-b',true)).instance,first.instance)
})

test('member-only profile cannot later mint root credentials, or reset a mismatched database', async t => {
  const root = await workspace(t)
  const profile = await prepareProfile(root,true,'cinema-test-c',false)
  const { admin } = await profile.finish()
  assert.equal(admin,null)
  await assert.rejects(prepareProfile(root,true,'cinema-test-c',true),/不匹配/)
  await writeFile(join(profile.cwd,'cinema.mv.db'), 'database sentinel')
  const reopened = await prepareProfile(root,true,'cinema-test-c',true)
  assert.equal((await reopened.finish()).admin,null)
  await assert.rejects(prepareProfile(root,true,'../unknown',true),/名称/)
})

test('power loss after atomic publication recovers only the exact second link in the private directory', async t => {
  const root = await workspace(t)
  const setup = () => prepareProfile(root,true,'cinema-test-linked',true)
  const profile = await setup()
  const pending = join(profile.home,'initializing.local')
  const duplicate = pending + '.' + password() + '.tmp'
  const unrelated = pending + '.' + password() + '.tmp'
  await writeFile(unrelated,'other data',{mode:0o600})
  await link(pending, duplicate)
  const after = await setup()
  assert.deepEqual(after.pending,profile.pending)
  assert.equal((await stat(pending)).nlink,1)
  assert.equal(await readFile(unrelated,'utf8'),'other data')
  await assert.rejects(stat(duplicate),{code:'ENOENT'})
  await link(pending,join(root,'outside.local'))
  await assert.rejects(setup(),/独立/)
  assert.equal((await stat(pending)).nlink,2)
})

test('a link in a private profile may not redirect logs or media', async t => {
  const root = await workspace(t)
  const instance = await prepareProfile(root,true,'cinema-test-d',false)
  const external = join(root,'external')
  await mkdir(external)
  const target = join(external, 'sentinel')
  await writeFile(target,'leave unchanged',{mode:0o600})
  if (process.platform === 'win32') await symlink(external,join(instance.home,'library'),'junction')
  else await symlink(target,join(instance.home,'server.log'))
  await assert.rejects(prepareProfile(root,true,'cinema-test-d',false),/独立/)
  assert.equal(await readFile(target,'utf8'),'leave unchanged')
})

test('temporary profiles get independent credentials and never initialize the persistent library', async t => {
  const root = await workspace(t)
  const first = await prepareProfile(root,false,'cinema-local',false)
  const next = await prepareProfile(root,false,'cinema-local',false)
  assert.notEqual(first.home, next.home)
  assert.notEqual(first.instance, next.instance)
  assert.ok(first.pending.member.password !== next.pending.member.password)
  await assert.rejects(stat(join(root,'cinema-local')),{code:'ENOENT'})
})

test('requests from a tab bound to another library must not reach a new account on the same port', async () => {
  let route
  previewInstance('','instance-a',{}).configurePreviewServer({ middlewares:{ use:fn => {route = fn} } })
  let allowed = 0, status = 0
  const response = { writeHead:s => {status = s}, end:()=>{} }
  const post = id => route({ method:'POST', url:'/api/moonlit/draw', headers:{'x-shimmer-instance':id} },response,()=>allowed++)
  await post('instance-b')
  assert.equal(status,409)
  assert.equal(allowed,0)
  await post('instance-a')
  assert.equal(allowed,1)
})

test('only built fingerprints can be immutable and negotiate a compressed representation', async t => {
  const root = await workspace(t)
  const assets = join(root,'dist/assets')
  await mkdir(assets,{ recursive:true })
  const file = 'site-abcdefgh.js'
  for (const name of [file,file + '.br','paper-1q2w3e4r.webp','plain.js']) await writeFile(join(assets,name),'')
  let route
  previewInstance(root,'test',{}).configurePreviewServer({ middlewares:{ use:fn => { route = fn } } })
  async function serve(url, encoding, range) {
    const req = { url, method:'GET', headers:{'accept-encoding':encoding,range} }
    const result = {}
    let accepted = 0
    await route(req,{ setHeader:(key,value) => { result[key] = value } },() => accepted++)
    assert.equal(accepted,1)
    return { url:req.url, headers:result }
  }
  const original = '/assets/' + file
  const packed = await serve(original + '?v=2','gzip, deflate, br, zstd')
  assert.equal(packed.url,original + '.br?v=2')
  assert.match(packed.headers['Cache-Control'],/immutable/)
  assert.equal(packed.headers.Vary,'Accept-Encoding')
  for (const value of ['gzip','br;q=0','br;q=0.0, gzip','identity',undefined]) {
    assert.equal((await serve(original,value)).url,original)
  }
  assert.equal((await serve(original,'br','bytes=0-3')).url,original)
  assert.match((await serve('/assets/paper-1q2w3e4r.webp','br')).headers['Cache-Control'],/immutable/)
  for (const url of ['/api/media/library','/api/assets/' + file,'/assets/unknown-abcdefgh.css',
    '/assets/../' + file,'/assets/plain.js','/assets/' + file + '.br','/cinema/tide.mp4','/tarot/cinema/shore.webp']) {
    assert.deepEqual(await serve(url,'br'),{url,headers:{}})
  }
})

test('desktop lookup only accepts a private port and token for the fixed loopback adapter', async t => {
  const root = await workspace(t)
  const file = join(root,'desktop.local')
  await assert.rejects(desktopCatalogue(root),/本机片单/)
  const token = password()
  const write = record => writeFile(file,JSON.stringify(record),{mode:0o600})
  for (const config of [{ port:80, token }, { port:12001, token:token + '\n' }, { port:'https://invalid.example', token }]) {
    await write(config)
    await assert.rejects(desktopCatalogue(root),/本机片单/)
  }
  await write({port:12001,token,url:'https://invalid.example'})
  assert.deepEqual(await desktopCatalogue(root), { MEDIA_DESKTOP_PORT:'12001', MEDIA_DESKTOP_TOKEN:token })
})
