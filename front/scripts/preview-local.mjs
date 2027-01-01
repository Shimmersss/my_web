// Serve a built Web release with a loopback-only Spring sandbox. --library is persistent.
// No production configuration, persistent database, developer login or vendor key is required.
import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { desktopCatalogue, password, prepareProfile, previewInstance, previewRunRoot, windowsJava } from './preview-profile.mjs'
import fs from 'node:fs/promises'
import { createServer } from 'node:net'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const front = fileURLToPath(new URL('../', import.meta.url))
const root = path.dirname(path.resolve(front))
const backend = path.join(root, 'backen')
const jar = path.join(backend, 'target/backen-0.0.1-SNAPSHOT.jar')
const host = '127.0.0.1'
const library = process.argv.includes('--library')
const withAdmin = process.argv.includes('--with-admin')
const desktop = library && process.argv.includes('--desktop-catalogue')
const profile = process.env.SHIMMER_LIBRARY_PROFILE || 'cinema-local'
const port = Number(process.env.SHIMMER_PREVIEW_PORT || (library ? 4175 : 4173))
const windows = process.platform === 'win32'
const controlled = process.argv.includes('--control-stdin')
const pipeShutdown = windows || controlled
const shouldOpen = process.argv.includes('--open') && !process.argv.includes('--no-open')
const address = 'http://' + host + ':' + port + '/'
const headers = {
  'X-Shimmer-Preview': 'local',
  'X-Shimmer-Library': library ? 'persistent' : 'temporary',
  'X-Shimmer-Profile': library ? profile : 'temporary',
  'X-Shimmer-Desktop': desktop ? 'enabled' : 'disabled',
  'Content-Security-Policy': "connect-src 'self' blob: data:"
}
process.umask(0o077)

let api
let web
let log
let input
let shuttingDown = false

function stop(code) {
  if (shuttingDown) return
  shuttingDown = true
  process.exitCode = code
  input?.close()
  web?.httpServer.close()
  web?.httpServer.closeAllConnections()
  if (api && api.exitCode === null && api.signalCode === null) {
    if (pipeShutdown) api.stdin.end()
    else api.kill('SIGTERM')
    const deadline = setTimeout(() => api.kill('SIGKILL'), 30000)
    deadline.unref()
    api.once('close', () => clearTimeout(deadline))
  }
}

function ready(reused) {
  console.log('闪闪小站' + (reused ? '正在本机运行  ' : '本地预览  ') + address)
  if (controlled) console.log((reused ? '[shimmer-reused] ' : '[shimmer-ready] ') + address)
  if (shouldOpen && windows) {
    const target = address + (library ? 'moonlit-collection' : '')
    const opener = spawn(path.join(process.env.SystemRoot, 'System32/rundll32.exe'),
      ['url.dll,FileProtocolHandler', target], { windowsHide:true, stdio:'ignore', detached:true })
    opener.on('error', () => console.warn('请在浏览器中打开 ' + target))
    opener.unref()
  }
}

async function samePreview() {
  try {
    const probe = await fetch(address, { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(2500) })
    return probe.ok && Object.entries(headers).every(([key,value]) =>
      !key.startsWith('X-Shimmer-') || probe.headers.get(key) === value)
  } catch { return false }
}

// Browser cookies cover every port on the same host. Keep a durable preview's
// session independent of an existing dev server or a disposable test instance.
function localProxy(origin, instance) {
  const name = 'rd_preview_' + port + '_' + instance
  return {
    target: origin, changeOrigin: true,
    configure(proxy) {
      proxy.on('proxyReq', (out, req) => {
        const entry = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(name + '='))
        if (entry) out.setHeader('cookie', 'rd_session=' + entry.slice(name.length + 1))
        else out.removeHeader('cookie')
      })
      proxy.on('proxyRes', response => {
        const list = response.headers['set-cookie']
        if (list) response.headers['set-cookie'] = list.map(item => item.replace(/^rd_session=/, name + '='))
      })
    }
  }
}

async function createAccount(base, { pending, database }) {
  if (!pending) return
  let cookie
  let csrf
  async function post(route, data, allowMissing = false) {
    const response = await fetch(base + route, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        ...(csrf ? { Cookie: cookie, 'X-CSRF-Token': csrf } : {})
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(12000)
    })
    if (allowMissing && response.status === 401) { await response.body?.cancel(); return null }
    if (!response.ok) throw new Error('本地账号初始化失败 (' + response.status + ')')
    const result = await response.json()
    if (result.code !== 200) throw new Error('本地账号初始化失败')
    if (route === '/auth/login') {
      cookie = response.headers.get('set-cookie')?.split(';')[0]
      csrf = result.data.csrfToken
    }
    return result.data
  }

  if (database) {
    const prior = await post('/auth/login', pending.member, true)
    if (prior) {
      if (prior.root) throw new Error('测试账号权限异常')
      await post('/auth/logout', {})
      return
    }
  }
  await post('/auth/login', pending.root)
  const invite = await post('/admin/accounts/invites', { credits: library ? 600 : 30, maxUses: 1 })
  await post('/auth/logout', {})
  csrf = cookie = undefined
  const member = await post('/auth/register', { ...pending.member, inviteCode: invite.code })
  if (member.root) throw new Error('测试账号权限异常')
}

async function start() {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('无效的本地预览端口')
  if (library && !/^cinema-[a-z0-9-]{1,32}$/.test(profile)) throw new Error('本地资料库名称不符合要求')
  // Reject an occupied port before creating a new state directory.
  try {
    await new Promise((resolve, reject) => {
      const probe = createServer()
      probe.once('error', reject)
      probe.listen(port, host, () => probe.close(resolve))
    })
  } catch (error) {
    if (error.code !== 'EADDRINUSE' || !process.argv.includes('--reuse') || !await samePreview()) throw error
    ready(true)
    stop(0)
    return
  }
  await fs.access(jar)
  await fs.access(path.join(front, 'dist/index.html'))
  const run = previewRunRoot()
  if (process.platform === 'linux' && process.env.SHIMMER_XDG_PREVIEW === '1') {
    await fs.mkdir(path.dirname(run), { recursive:true, mode:0o700 })
  }
  const state = await prepareProfile(run, library, profile, withAdmin)
  const { home, cwd, runtime, logPath, instance } = state
  const desktopEnv = desktop ? await desktopCatalogue(home) : {}
  if (Number(desktopEnv.MEDIA_DESKTOP_PORT) === port) throw new Error('本机片单和站点不能共用同一端口')
  // Do not run Java from a JAR that the next Maven package may replace. An
  // atomic replacement lets already-open Unix file descriptors finish safely.
  const candidate = path.join(home, 'runtime-' + password() + '.tmp')
  await fs.copyFile(jar, candidate, constants.COPYFILE_EXCL)
  try { await fs.rename(candidate, runtime) }
  catch (error) {
    await fs.unlink(candidate)
    if (windows && ['EPERM','EBUSY','EACCES'].includes(error.code)) throw new Error('资料库正在使用中，请先退出上一个预览。')
    throw error
  }
  let java = 'java'
  if (windows && process.execPath.toLowerCase() === path.join(root,'runtime/node/node.exe').toLowerCase()) {
    java = await windowsJava(path.join(root,'runtime/java'),state.tmp)
  } else if (windows && process.env.JAVA_HOME) {
    java = await windowsJava(process.env.JAVA_HOME,state.tmp)
  } else if (process.platform === 'linux' && process.execPath === path.join(root,'runtime/node/node')) {
    java = path.join(root,'runtime/java/bin/java')
  }
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    TMPDIR: state.tmp,
    ...(windows ? {
      SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, SystemDrive: process.env.SystemDrive,
      USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, TEMP: state.tmp, TMP: state.tmp
    } : {}),
    CODEX_HOME: path.join(home, '.codex'),
    LANG: process.platform === 'linux' ? 'C.UTF-8' : 'en_US.UTF-8',
    SERVER_ADDRESS: host,
    MEDIA_STORAGE_DIR: path.join(home, 'library'),
    MEDIA_DISCOVERY_VIDEO: library ? 'true' : 'false',
    ...desktopEnv,
    ROOT_PASSWORD: state.pending?.root.password || '',
    ADMIN_KEY: password(),
    PPT_GENERATION_CODEX_COMMAND: path.join(backend, 'node_modules/.bin/codex'),
    PPT_GENERATION_CODEX_VENDOR_ROOT: path.join(root, 'vendor/open-kimi-ppt-skill'),
    PPT_GENERATION_CODEX_FINALIZE_SCRIPT: path.join(backend, 'scripts/ppt-codex/finalize.mjs'),
    PPT_GENERATION_CODEX_HTML_SKILL_ROOT: path.join(root, '.agents/skills/create-html-presentation'),
    PPT_GENERATION_CODEX_HTML_FINALIZE_SCRIPT: path.join(backend, 'scripts/ppt-agent/finalize-html-plan.mjs'),
    PPT_GENERATION_PAPER_PARSER_SCRIPT: path.join(backend, 'scripts/ppt_document_parser.py'),
    PPT_GENERATION_VISUAL_PREFETCH_SCRIPT: path.join(backend, 'scripts/ppt-agent/prefetch-visual-assets.mjs')
  }
  // JDK 17's Windows command line may use a legacy code page. Pass only
  // ASCII arguments there. The Unicode working directory is set by Node.
  const localPath = file => windows ? path.relative(cwd,file) : file
  const args = [
    '-Xms96m', '-Xmx512m', '-Duser.timezone=Asia/Shanghai', '-Duser.home=' + localPath(home),
    '-Dfile.encoding=UTF-8', '-Dsun.stdout.encoding=UTF-8', '-Dsun.stderr.encoding=UTF-8',
    ...(pipeShutdown ? ['-Dshimmer.preview.parentPipe=true'] : []),
    '-Djava.io.tmpdir=' + localPath(state.tmp), '-jar', localPath(runtime),
    '--server.port=0', '--spring.h2.console.enabled=false',
    '--spring.datasource.url=jdbc:h2:' + (library
      ? 'file:./cinema;DB_CLOSE_ON_EXIT=FALSE' : 'mem:workbench;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE'),
    '--mybatis-plus.configuration.log-impl=org.apache.ibatis.logging.nologging.NoLoggingImpl'
  ]

  if (shuttingDown) return
  log = await state.logStream()
  if (shuttingDown) { log.end(); return }
  console.log('正在准备本地测试服务，日志位于 ' + logPath)
  api = spawn(java, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide:true })
  api.stdin.on('error', error => { if (!shuttingDown && error.code !== 'EPIPE') stop(1) })
  api.stdout.pipe(log, { end: false })
  api.stderr.pipe(log, { end: false })
  api.once('close', () => { log.end(); if (!shuttingDown) stop(1) })
  const origin = await new Promise((resolve, reject) => {
    const reader = createInterface({ input: api.stdout })
    let assigned
    const timeout = setTimeout(() => reject(new Error('本地后端启动超时')), 120000)
    api.once('error', reject)
    reader.once('close', () => {
      clearTimeout(timeout)
      reject(new Error('本地后端启动失败'))
    })
    // Closing readline here would also pause stdout, blocking the server once its pipe fills.
    reader.on('line', function onStartupLine(line) {
      const match = line.match(/Tomcat started on port (\d+) \(http\)/)
      if (match) assigned = Number(match[1])
      if (assigned && line.includes('Started BackenApplication in')) {
        clearTimeout(timeout)
        reader.off('line', onStartupLine)
        resolve('http://' + host + ':' + assigned)
      }
    })
  })
  if (shuttingDown) return
  await createAccount(origin + '/api', state)
  const { account, admin } = await state.finish()
  if (shuttingDown) return
  web = await preview({
    configFile: false, envFile: false, root: front,
    plugins: [previewInstance(front, instance, headers)],
    preview: {
      host, port, strictPort:true, open: !windows && shouldOpen && (library ? '/moonlit-collection' : true),
      headers, proxy: { '/api': localProxy(origin, instance) }
    }
  })
  if (shuttingDown) { web.httpServer.close(); return }
  ready(false)
  console.log('普通测试账号保存在 ' + account)
  if (admin) console.log('本地预览的管理员账号保存在 ' + admin)
  console.log(library
    ? '重启后保留本地账号、收藏、片库及观看进度。未接入付费模型或私人文献库。' +
      (desktop ? '已为管理员配置本机片单只读入口。' : '本机片单默认关闭。')
    : '未接入付费模型和私人文献库。每次启动使用新数据库，任务文件留在专用目录。')
  console.log(windows ? '输入 q 并回车结束预览。' : '按 Ctrl+C 结束预览。')
}

if (controlled || (windows && process.stdin.isTTY)) {
  input = createInterface({ input:process.stdin })
  input.on('line', line => { if (/^(?:q|stop)$/i.test(line.trim())) stop(0) })
  input.on('SIGINT', () => stop(0))
  input.on('close', () => stop(0))
}
process.once('SIGINT', () => stop(0))
process.once('SIGTERM', () => stop(0))
process.on('exit', () => { if (!pipeShutdown && api && api.exitCode === null) api.kill('SIGTERM') })
start().catch(error => {
  if (shuttingDown) return
  console.error(error.code === 'EADDRINUSE' ? '预览端口已占用，可设置 SHIMMER_PREVIEW_PORT 选择其他端口。' : error.message)
  stop(1)
})
