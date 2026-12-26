// Serve a built Web release with a fresh, loopback-only Spring sandbox.
// No production configuration, persistent database, developer login or vendor key is required.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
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
const port = Number(process.env.SHIMMER_PREVIEW_PORT || 4173)
const password = () => randomBytes(16).toString('hex')

let api
let web
let log
let shuttingDown = false

function stop(code) {
  if (shuttingDown) return
  shuttingDown = true
  process.exitCode = code
  web?.httpServer.close()
  if (api && api.exitCode === null) api.kill('SIGTERM')
}

async function saveAccount(home, filename, credentials) {
  const file = path.join(home, filename)
  await fs.writeFile(file, JSON.stringify(credentials, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  return file
}

async function createAccount(base, home, rootPassword) {
  let cookie
  let csrf
  async function post(route, data) {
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
    if (!response.ok) throw new Error('本地账号初始化失败 (' + response.status + ')')
    const result = await response.json()
    if (result.code !== 200) throw new Error('本地账号初始化失败')
    if (route === '/auth/login') {
      cookie = response.headers.get('set-cookie')?.split(';')[0]
      csrf = result.data.csrfToken
    }
    return result.data
  }

  await post('/auth/login', { username: 'root', password: rootPassword })
  const invite = await post('/admin/accounts/invites', { credits: 30, maxUses: 1 })
  await post('/auth/logout', {})
  csrf = cookie = undefined
  const credentials = { username: 'station', password: password() }
  const member = await post('/auth/register', { ...credentials, inviteCode: invite.code })
  if (member.root) throw new Error('测试账号权限异常')
  return saveAccount(home, 'preview.local', credentials)
}

async function start() {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('无效的本地预览端口')
  // Reject an occupied port before creating a new state directory.
  await new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(port, host, () => probe.close(resolve))
  })
  await fs.access(jar)
  await fs.access(path.join(front, 'dist/index.html'))
  const run = path.join(root, '.run')
  await fs.mkdir(run, { recursive: true, mode: 0o700 })
  const home = await fs.mkdtemp(path.join(run, 'workbench-'))
  const cwd = path.join(home, 'server')
  await fs.mkdir(cwd, { mode: 0o700 })
  const rootPassword = password()
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    CODEX_HOME: path.join(home, '.codex'),
    LANG: 'en_US.UTF-8',
    SERVER_ADDRESS: host,
    ROOT_PASSWORD: rootPassword,
    ADMIN_KEY: password(),
    PPT_GENERATION_CODEX_COMMAND: path.join(backend, 'node_modules/.bin/codex'),
    PPT_GENERATION_CODEX_VENDOR_ROOT: path.join(root, 'vendor/open-kimi-ppt-skill'),
    PPT_GENERATION_CODEX_FINALIZE_SCRIPT: path.join(backend, 'scripts/ppt-codex/finalize.mjs'),
    PPT_GENERATION_CODEX_HTML_SKILL_ROOT: path.join(root, '.agents/skills/create-html-presentation'),
    PPT_GENERATION_CODEX_HTML_FINALIZE_SCRIPT: path.join(backend, 'scripts/ppt-agent/finalize-html-plan.mjs'),
    PPT_GENERATION_PAPER_PARSER_SCRIPT: path.join(backend, 'scripts/ppt_document_parser.py'),
    PPT_GENERATION_VISUAL_PREFETCH_SCRIPT: path.join(backend, 'scripts/ppt-agent/prefetch-visual-assets.mjs')
  }
  const args = [
    '-Xms96m', '-Xmx512m', '-Duser.timezone=Asia/Shanghai', '-Duser.home=' + home, '-jar', jar,
    '--server.port=0', '--spring.h2.console.enabled=false',
    '--spring.datasource.url=jdbc:h2:mem:workbench;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE',
    '--mybatis-plus.configuration.log-impl=org.apache.ibatis.logging.nologging.NoLoggingImpl'
  ]

  const logPath = path.join(home, 'server.log')
  log = (await fs.open(logPath, 'wx', 0o600)).createWriteStream()
  console.log('正在准备本地测试服务，日志位于 ' + logPath)
  api = spawn('java', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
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
  const account = await createAccount(origin + '/api', home, rootPassword)
  // The extra file is strictly opt-in and confined to this one ephemeral instance.
  const admin = process.argv.includes('--with-admin')
    ? await saveAccount(home, 'preview-admin.local', { username: 'root', password: rootPassword })
    : null
  if (shuttingDown) return
  web = await preview({
    configFile: false, envFile: false, root: front,
    preview: {
      host, port, strictPort: true, open: process.argv.includes('--open'),
      headers: {
        'X-Shimmer-Preview': 'local',
        'Content-Security-Policy': "connect-src 'self' blob: data:"
      },
      proxy: { '/api': { target: origin, changeOrigin: true } }
    }
  })
  if (shuttingDown) { web.httpServer.close(); return }
  console.log('闪闪小站本地预览  http://' + host + ':' + port + '/')
  console.log('普通测试账号保存在 ' + account)
  if (admin) console.log('仅本次预览可用的管理员账号保存在 ' + admin)
  console.log('未接入付费模型和私人文献库。每次启动使用新数据库，任务文件留在专用目录。按 Ctrl+C 结束预览。')
}

process.once('SIGINT', () => stop(0))
process.once('SIGTERM', () => stop(0))
process.on('exit', () => { if (api && api.exitCode === null) api.kill('SIGTERM') })
start().catch(error => {
  if (shuttingDown) return
  console.error(error.code === 'EADDRINUSE' ? '预览端口已占用，可设置 SHIMMER_PREVIEW_PORT 选择其他端口。' : error.message)
  stop(1)
})
