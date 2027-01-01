// Exercise a real local launcher, never an existing port, account, or deployment.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { lstat, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { previewRunRoot } from '../../front/scripts/preview-profile.mjs'
import { checkStorage } from './preview-storage.mjs'
import { checkForms } from './preview-forms.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const windows = process.platform === 'win32'
const portable = process.argv.indexOf('--portable')
const ubuntu = portable > 0 && process.platform === 'linux'
const distribution = portable > 0 ? resolve(process.argv[portable + 1]) : repo
const temporary = process.argv.includes('--temporary')
const profile = 'cinema-test-' + randomBytes(9).toString('hex')
const local = windows || ubuntu ? await mkdtemp(join(tmpdir(), '小站 测试 ')) : null
const run = local ? join(local, 'ShimmerWeb') : previewRunRoot()
const profileHome = join(run, profile)
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = probe.address().port
await new Promise(resolve => probe.close(resolve))
assert.ok(port >= 1024 && ![4173,4175].includes(port))
const address = 'http://127.0.0.1:' + port + '/'
const env = {
  ...process.env, CI:'true', SHIMMER_PREVIEW_PORT:String(port), SHIMMER_MEDIA_PORT:String(port),
  SHIMMER_MEDIA_ACCOUNTS:profileHome, SHIMMER_LIBRARY_PROFILE:profile, SHIMMER_MEDIA_ROOT:'1',
  SHIMMER_MEDIA_PUBLIC:'', SHIMMER_MOON_EVIDENCE:'', SHIMMER_MEDIA_EVIDENCE:'', SHIMMER_PASSPORT_EVIDENCE:''
}
if (windows) env.LOCALAPPDATA = local
if (ubuntu) env.XDG_DATA_HOME = local
const serverEnv = { ...env }
if (portable > 0) {
  assert.ok(windows || ubuntu)
  // Only test clients get this hint. The actual .sh launcher must choose the correct data root.
  if (ubuntu) {
    env.SHIMMER_XDG_PREVIEW = '1'
    delete serverEnv.SHIMMER_XDG_PREVIEW
    serverEnv.HOME = local
  }
  // Hide build tools and global dependencies. The extracted archive must be sufficient.
  for (const key in serverEnv) {
    if (/^(?:path|java_home|jdk_home|node_path|node_options|java_tool_options)$/i.test(key)) delete serverEnv[key]
  }
  if (windows) serverEnv.Path = join(process.env.SystemRoot, 'System32') + ';' + process.env.SystemRoot
  else serverEnv.PATH = join(local,'no-system-tools')
}
let home
let owned
let stopped = true
let previous = new Set()

function launch(otherProfile) {
  const cmd = temporary ? 'preview.cmd' : 'cinema.cmd'
  const program = windows ? process.env.ComSpec : ubuntu ? join(distribution,temporary ? 'preview.sh' : 'cinema.sh') : process.execPath
  const flags = ['--no-open','--control-stdin']
  const child = spawn(program, windows
    ? ['/d', '/c', cmd, ...flags]
    : ubuntu ? flags : ['front/scripts/preview-local.mjs','--reuse', ...temporary ? [] : ['--library','--with-admin'], ...flags], {
    cwd:distribution, env:otherProfile ? { ...serverEnv, SHIMMER_LIBRARY_PROFILE:otherProfile } : serverEnv,
    stdio:['pipe','pipe','pipe'], windowsHide:true
  })
  child.stdin.on('error', error => { if (error.code !== 'EPIPE') throw error })
  const exit = once(child, 'close').then(([code]) => code)
  const lines = createInterface({ input:child.stdout })
  const ready = new Promise(resolve => lines.on('line', line => {
    if (line.startsWith('正在准备本地测试服务，日志位于 ')) {
      const dir = dirname(line.slice(line.indexOf('日志位于 ') + 5))
      if (dirname(dir) === run && !previous.has(basename(dir)) && /^workbench-[a-zA-Z0-9]{6}$/.test(basename(dir))) home = dir
    }
    if (line === '[shimmer-ready] ' + address) resolve('ready')
    if (line === '[shimmer-reused] ' + address) resolve('reused')
    if (line.startsWith('正在准备') || line.startsWith('[shimmer-')) console.log(line)
  }))
  child.stderr.on('data', data => process.stderr.write(data))
  return { child, exit, ready:Promise.race([ready, exit]) }
}

async function within(operation, seconds, label) {
  let timer
  try {
    return await Promise.race([operation, new Promise((_,reject) => {
      timer = setTimeout(() => reject(new Error('Timed out: ' + label)), seconds * 1000)
    })])
  } finally { clearTimeout(timer) }
}

async function start() {
  owned = launch()
  stopped = false
  const result = await within(owned.ready, 160, 'startup')
  if (typeof result === 'number') {
    owned = null
    stopped = true
    const file = join(home || profileHome, 'server.log')
    const log = await readFile(file,'utf8').catch(() => '')
    // Never print a stack trace or user configuration to an Actions log.
    const errors = [...new Set(log.match(/\b[a-zA-Z.$]+(?:Exception|Error)\b/g) || [])]
    if (/could not find java.dll|Could not find Java SE Runtime Environment/i.test(log)) errors.push('JRE native libraries could not be found')
    if (log.includes('Unable to access jarfile')) errors.push('Jar path could not be resolved')
    if (log.includes('Could not create the Java Virtual Machine')) errors.push('JVM launch failed')
    throw new Error('Preview exited before startup (' + result + '). JVM log bytes: ' + log.length + '. ' + errors.join(', '))
  }
  assert.equal(result,'ready')
  const response = await fetch(address, { redirect:'error', signal:AbortSignal.timeout(8000) })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-shimmer-preview'), 'local')
  assert.equal(response.headers.get('x-shimmer-profile'), temporary ? 'temporary' : profile)
  assert.equal(response.headers.get('x-shimmer-desktop'), 'disabled')
  assert.equal(response.headers.get('x-shimmer-library'), temporary ? 'temporary' : 'persistent')
  assert.match(await response.text(), /data-shimmer-instance="[a-f0-9]{24}"/)
  if (temporary) assert.ok(home, 'Missing temporary profile path')
  else home = profileHome
  const info = await lstat(home)
  assert.ok(info.isDirectory() && !info.isSymbolicLink())
  assert.ok((await readFile(join(home,'preview.local'))).length > 0)
}

async function stop() {
  if (!owned) return
  const current = owned
  owned = null
  current.child.stdin.end('stop\n')
  assert.equal(await within(current.exit, 45, 'clean shutdown'), 0)
  await assert.rejects(fetch(address, { method:'HEAD', signal:AbortSignal.timeout(3000) }))
  stopped = true
}

async function relaunch(different) {
  const duplicate = launch(different ? profile + '-b' : null)
  try {
    assert.equal(await within(duplicate.ready, 15, 'second launch'), different ? 1 : 'reused')
    assert.equal(await within(duplicate.exit, 10, 'second launcher exit'), different ? 1 : 0)
  } finally { duplicate.child.stdin.end() }
  if (different) await assert.rejects(lstat(profileHome + '-b'), { code:'ENOENT' })
}

async function check(script, ...args) {
  const child = spawn(process.execPath, ['front/scripts/' + script + '.mjs', ...args],
    { cwd:repo, env, stdio:'inherit' })
  const [code] = await once(child, 'exit')
  assert.equal(code, 0, script)
}

async function checkAssetDelivery() {
  const index = await fetch(address,{ redirect:'error' })
  assert.match(index.headers.get('cache-control') || '',/no-store/)
  const entry = (await index.text()).match(/<script[^>]+src="\/(assets\/index-[\w-]+\.js)"/)?.[1]
  assert.ok(entry)
  const get = (encoding, extra = {}) => fetch(address + entry, {
    redirect:'error', headers:{ 'Accept-Encoding':encoding, ...extra }, signal:AbortSignal.timeout(8000)
  })
  const plain = await get('identity')
  assert.equal(plain.status,200)
  assert.equal(plain.headers.get('content-encoding'),null)
  const bytes = Buffer.from(await plain.arrayBuffer())
  const compressed = await get('br, gzip')
  assert.equal(compressed.headers.get('content-encoding'),'br')
  assert.match(compressed.headers.get('content-type') || '',/javascript/)
  assert.match(compressed.headers.get('vary') || '',/Accept-Encoding/i)
  assert.match(compressed.headers.get('cache-control') || '',/immutable/)
  assert.ok(bytes.equals(Buffer.from(await compressed.arrayBuffer())))
  const fallback = await get('gzip, br;q=0')
  assert.notEqual(fallback.headers.get('content-encoding'),'br')
  assert.ok(bytes.equals(Buffer.from(await fallback.arrayBuffer())))
  const slice = await get('identity',{Range:'bytes=3-42'})
  assert.equal(slice.status,206)
  assert.ok(bytes.subarray(3,43).equals(Buffer.from(await slice.arrayBuffer())))
  console.log('PASS uncached shell, negotiated Brotli, plain, fallback and exact byte range')
}

try {
  await assert.rejects(lstat(profileHome), { code:'ENOENT' })
  if (windows) await mkdir(run)
  previous = new Set(await readdir(run).catch(e => {
    if (e.code === 'ENOENT') return []
    throw e
  }))
  await start()
  if (!process.argv.includes('--measure')) await checkAssetDelivery()
  await relaunch(false)
  if (temporary) {
    await assert.rejects(lstat(join(home,'server','cinema.mv.db')), { code:'ENOENT' })
    await assert.rejects(lstat(join(home,'preview-admin.local')), { code:'ENOENT' })
    await check('verify-preview')
    await check('session-workspace.browser', basename(home))
    await check('session-workspace.browser', basename(home), '--without-storage')
  } else if (process.argv.includes('--discovery-video')) {
    const { checkDiscovery } = await import('./preview-discovery.mjs')
    await checkDiscovery(address, profileHome, async () => { await stop(); await start() })
  } else if (process.argv.includes('--measure')) {
    const { measurePreview } = await import('./preview-performance.mjs')
    await measurePreview(address,profileHome,process.argv[process.argv.indexOf('--measure') + 1])
  } else if (process.argv.includes('--playback')) {
    const { measurePlayback } = await import('./preview-playback.mjs')
    const output = process.argv[process.argv.indexOf('--playback') + 1]
    const { runs } = await measurePlayback(address, profileHome, output)
    assert.equal(runs.find(r => r.name === 'scrub').seeks, 1, 'One drag should seek once')
    assert.ok(runs.find(r => r.name === 'recovery').frameAtMs >= 36000)
  } else if (process.argv.includes('--long-series')) {
    const { checkEpisodes } = await import('./preview-episodes.mjs')
    await checkEpisodes(address, profileHome, 500)
  } else {
    await relaunch(true)
    await checkStorage(address, profileHome, async () => { await stop(); await start() })
    if (process.argv.includes('--suite')) {
      await checkForms(address, profileHome)
      await check('verify-preview')
      await check('passport.browser')
      await check('moon-gallery.browser','--depth')
      await check('moon-draw.browser')
      await check('media-accounts')
      await check('media-browser')
      const { checkEpisodes } = await import('./preview-episodes.mjs')
      await checkEpisodes(address, profileHome, 49)
    }
  }
  await stop()
  console.log('PASS launcher, reuse, account isolation and shutdown:', temporary ? 'temporary' : 'persistent')
} finally {
  if (owned) await stop()
  // Only remove test directories we created, never caller-supplied folders.
  if (stopped && local) await rm(local, { recursive:true, force:true, maxRetries:5 })
  else if (stopped && home) await rm(home, { recursive:true, force:true, maxRetries:5 })
}
