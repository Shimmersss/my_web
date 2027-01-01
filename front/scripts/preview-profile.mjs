// Local-only state. Never derive keys from or read a user's development/production environment.
import { createHash, randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { constants, lstatSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

export const password = () => randomBytes(16).toString('hex')
const unix = process.platform !== 'win32'
const noFollow = constants.O_NOFOLLOW || 0
const privateJson = 'initializing.local'

export function xdgRunRoot({ XDG_DATA_HOME, HOME }) {
  const base = XDG_DATA_HOME || (HOME && path.join(HOME,'.local','share'))
  if (!base || !path.isAbsolute(base)) throw new Error('请为本机用户指定绝对路径的资料目录')
  return path.join(base,'ShimmerWeb')
}

export function previewRunRoot() {
  if (process.platform === 'linux' && process.env.SHIMMER_XDG_PREVIEW === '1') return xdgRunRoot(process.env)
  if (unix) return path.resolve(fileURLToPath(new URL('../../.run/', import.meta.url)))
  const local = process.env.LOCALAPPDATA
  if (!local || !/^[A-Za-z]:[\\/]/.test(local)) throw new Error('请使用当前 Windows 用户的本机应用数据目录')
  return path.join(local, 'ShimmerWeb')
}

// chmod(0600) cannot protect Windows credentials. Set an inheritable ACL on
// newly created profiles only. Never rewrite access rules on an existing tree.
async function windowsPrivacy(home, fresh) {
  const command = String.raw`
    $ErrorActionPreference = "Stop"
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $path = $env:SHIMMER_CHECK_HOME
    if ($env:SHIMMER_NEW_HOME -eq "1") {
      $rules = New-Object Security.AccessControl.DirectorySecurity
      $rules.SetAccessRuleProtection($true, $false)
      $rules.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        $user, "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow"))
      [IO.Directory]::SetAccessControl($path, $rules)
    }
    $acl = [IO.Directory]::GetAccessControl($path)
    $trusted = @($user.Value, "S-1-5-18", "S-1-5-32-544")
    foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
      if ($rule.AccessControlType -eq "Allow" -and $trusted -notcontains $rule.IdentityReference.Value) { exit 2 }
    }
  `
  try {
    const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
    await promisify(execFile)(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], {
      env:{ ...process.env, SHIMMER_CHECK_HOME:home, SHIMMER_NEW_HOME:fresh ? '1' : '0' },
      windowsHide:true, timeout:15000
    })
  } catch {
    throw new Error('无法确认资料目录的私有权限。请使用当前用户的本地 NTFS 目录，已保留文件 ' + home)
  }
}

// The JDK 17 native Windows launcher looks up java.dll via the system ANSI
// code page, before -Dfile.encoding takes effect. Keep all vendor binaries
// unmodified. Only the short path used to start the runtime is temporary.
export async function windowsJava(runtime, profileTmp) {
  const usable = dir => /^[A-Za-z]:\\[\x20-\x7e]+$/.test(dir) && dir.length < 165
  const executable = dir => path.join(dir,'bin/java.exe')
  if (usable(runtime)) return executable(runtime)
  const temp = [profileTmp, tmpdir()].find(usable)
  if (!temp) {
    // A Windows profile name can itself require Unicode. Try its NTFS alias.
    const shell = path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
    const short = await promisify(execFile)(shell, [
      '-NoProfile','-NonInteractive','-Command',
      '$p=(New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:SHIMMER_JAVA_HOME).ShortPath; if ($p -notmatch "[^ -~]") { $p }'
    ],{ windowsHide:true, timeout:12000, env:{...process.env,SHIMMER_JAVA_HOME:runtime} }).catch(() => null)
    const alias = short?.stdout.trim()
    if (alias && usable(alias) && await fs.realpath(alias) === await fs.realpath(runtime)) return executable(alias)
    return executable(runtime)
  }
  const box = await fs.mkdtemp(path.join(temp,'shimmer-jre-'))
  const link = path.join(box,'jre')
  try {
    if (temp !== profileTmp) await windowsPrivacy(box,true)
    await fs.symlink(runtime,link,'junction')
  } catch (error) {
    await fs.rmdir(box).catch(() => {})
    throw error
  }
  process.once('exit', () => {
    // Never recurse into a junction, even after a failed startup.
    try {
      if (lstatSync(link).isSymbolicLink()) unlinkSync(link)
      rmdirSync(box)
    } catch { console.warn('临时 Java 目录未能移除 ' + box) }
  })
  return executable(link)
}

async function check(file, { directory = false, privateMode = false } = {}) {
  let stat
  try { stat = await fs.lstat(file) }
  catch (e) {
    if (e.code === 'ENOENT') return false
    throw e
  }
  if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) ||
      (unix && (stat.uid !== process.getuid() || (privateMode && (stat.mode & 0o077))))) {
    throw new Error('请使用独立的本机预览文件和私有目录。已保留原文件 ' + file)
  }
  return true
}

async function directory(dir, privateMode) {
  if (await check(dir, { directory:true, privateMode })) return false
  await fs.mkdir(dir, { mode:0o700 })
  return true
}

export async function readPrivate(file) {
  if (!await check(file, { privateMode:true })) return null
  const input = await fs.open(file, constants.O_RDONLY | noFollow)
  try {
    return JSON.parse(await input.readFile('utf8'))
  } catch {
    throw new Error('本地预览账号文件不完整。已保留原文件 ' + file)
  } finally { await input.close() }
}

// A power loss between link() and unlink() leaves two names for the same
// fully written inode. Finish only that publication, inside this private
// profile. A link elsewhere, a symlink or any other file still fails check().
async function readPublished(file) {
  const info = await fs.lstat(file, { bigint:true }).catch(error => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (info?.isFile() && info.nlink === 2n && info.ino !== 0n &&
      (!unix || (info.uid === BigInt(process.getuid()) && !(info.mode & 0o077n)))) {
    const dir = path.dirname(file)
    const prefix = path.basename(file) + '.'
    for (const name of await fs.readdir(dir)) {
      if (!name.startsWith(prefix) || !/^[a-f0-9]{32}\.tmp$/.test(name.slice(prefix.length))) continue
      const candidate = path.join(dir,name)
      const other = await fs.lstat(candidate, { bigint:true })
      if (other.isFile() && other.dev === info.dev && other.ino === info.ino && other.nlink === 2n) {
        await fs.unlink(candidate)
        break
      }
    }
  }
  return readPrivate(file)
}

// Publish only complete records. An interrupted first launch can resume after any of
// the Java startup, account creation, or per-account file publication steps.
async function publish(file, record) {
  const temp = file + '.' + password() + '.tmp'
  const out = await fs.open(temp, 'wx', 0o600)
  try {
    await out.writeFile(JSON.stringify(record, null, 2) + '\n')
    await out.sync()
  } finally { await out.close() }
  try { await fs.link(temp, file) }
  finally { await fs.unlink(temp) }
}

export async function prepareProfile(run, library, profile, withAdmin) {
  if (library && !/^cinema-[a-z0-9-]{1,32}$/.test(profile)) throw new Error('本地资料库名称不符合要求')
  await directory(run, false)
  const home = library ? path.join(run, profile) : await fs.mkdtemp(path.join(run, 'workbench-'))
  const cwd = path.join(home, 'server')
  const tmp = path.join(home, 'tmp')
  const fresh = await directory(home, true)
  if (!unix) await windowsPrivacy(home, fresh || !library)
  await directory(cwd, true)
  await directory(tmp, true)
  for (const dir of ['library', '.run', '.codex']) await check(path.join(home, dir), { directory:true })
  const logPath = path.join(home, 'server.log')
  const runtime = path.join(home, 'runtime.jar')
  await check(runtime)
  await check(logPath, { privateMode:true })
  const database = await check(path.join(cwd, 'cinema.mv.db'))
  for (const name of ['cinema.trace.db', 'cinema.lock.db', 'cinema.tempFile', 'cinema.newFile']) {
    await check(path.join(cwd, name))
  }
  // A different profile may reuse this port and the same numeric account IDs.
  const stat = await fs.stat(home, { bigint:true })
  const instance = createHash('sha256').update([home, stat.dev, stat.ino, stat.birthtimeNs].join('/')).digest('hex').slice(0, 24)
  const memberPath = path.join(home, 'preview.local')
  const adminPath = path.join(home, 'preview-admin.local')
  const pendingPath = path.join(home, privateJson)
  const member = await readPublished(memberPath)
  const admin = await readPublished(adminPath)
  let pending = await readPublished(pendingPath)
  const problem = () => new Error('本地账号记录与资料库不匹配。已保留所有文件，请检查目录 ' + home)
  const valid = (user, name) => user?.username === name && /^[a-f0-9]{32}$/.test(user?.password)
  if ((member && !valid(member, 'station')) || (admin && !valid(admin, 'root'))) throw problem()
  if (pending) {
    if (!valid(pending.member, 'station') || !valid(pending.root, 'root') || typeof pending.withAdmin !== 'boolean' ||
        (member && member.password !== pending.member.password) || (admin && admin.password !== pending.root.password)) {
      throw problem()
    }
  } else if (database || member || admin) {
    if (!database || !member) throw problem()
  } else {
    pending = {
      root: { username:'root', password:password() },
      member: { username:'station', password:password() },
      withAdmin
    }
    await publish(pendingPath, pending)
  }
  return {
    home, cwd, tmp, runtime, logPath, instance, pending, database,
    async logStream() {
      const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | noFollow
      return (await fs.open(logPath, flags, 0o600)).createWriteStream()
    },
    async finish() {
      if (pending) {
        if (!member) await publish(memberPath, pending.member)
        if (!admin && pending.withAdmin) await publish(adminPath, pending.root)
        await fs.unlink(pendingPath)
      }
      return { account:memberPath, admin:withAdmin && (admin || pending?.withAdmin) ? adminPath : null }
    }
  }
}

// Only an explicit launch flag can enable the loopback catalogue. Do not inherit
// any user's desktop token, external URLs or credentials from shell variables.
export async function desktopCatalogue(home) {
  const filename = path.join(home, 'desktop.local')
  const source = await readPrivate(filename)
  if (!Number.isInteger(source?.port) || source.port < 1024 || source.port > 65535 ||
      typeof source.token !== 'string' || !/^[!-~]{8,512}$/.test(source.token)) {
    throw new Error('请在私有文件 ' + filename + ' 中配置本机片单的 port 和 token')
  }
  return { MEDIA_DESKTOP_PORT:String(source.port), MEDIA_DESKTOP_TOKEN:source.token }
}

// Only this loopback preview injects the instance ID. It is a namespace, never an access credential.
export function previewInstance(front, instance, headers) {
  // Only grant long-lived caching to actual Vite fingerprints in this build.
  // Keep Vite's static file checks, MIME types, etags and streaming intact.
  let assets
  try { assets = new Set(readdirSync(path.join(front,'dist/assets'))) }
  catch (error) {
    if (error.code !== 'ENOENT') throw error
    assets = new Set()
  }
  return {
    name: 'shimmer-preview-instance',
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '/').split('?')[0]
        if (pathname.startsWith('/api/')) {
          const expected = req.headers['x-shimmer-instance']
          if (expected && expected !== instance) {
            res.writeHead(409, { 'Content-Type':'application/json', 'Cache-Control':'no-store' })
            res.end(JSON.stringify({ code:409, message:'当前端口已切换资料库，请刷新页面。' }))
            return
          }
        } else if (['GET','HEAD'].includes(req.method) && pathname.startsWith('/assets/')) {
          const file = pathname.slice('/assets/'.length)
          if (/^[\w.-]+-[\w-]{8}\.(?:css|js|webp|woff2|png|svg|jpg)$/.test(file) && assets.has(file)) {
            res.setHeader('Cache-Control','public, max-age=31536000, immutable')
            if (/\.(?:css|js)$/.test(file)) {
              res.setHeader('Vary','Accept-Encoding')
              const encodings = req.headers['accept-encoding'] || ''
              if (!req.headers.range && assets.has(file + '.br') &&
                  encodings.split(',').some(value => /^\s*br\s*(?:;\s*q=1(?:\.0{0,3})?\s*)?$/i.test(value))) {
                req.url = pathname + '.br' + req.url.slice(pathname.length)
              }
            }
          }
        } else if (['GET', 'HEAD'].includes(req.method) && (pathname === '/index.html' || !pathname.includes('.'))) {
          try {
            const html = await fs.readFile(path.join(front, 'dist/index.html'), 'utf8')
            res.writeHead(200, { ...headers, 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' })
            res.end(html.replace('<html ', '<html data-shimmer-instance="' + instance + '" '))
          } catch (error) { next(error) }
          return
        }
        next()
      })
    }
  }
}
