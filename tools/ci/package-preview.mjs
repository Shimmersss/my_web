// Assemble a new directory from the tested build. Never copy a workspace, user profile or .env.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, copyFile, cp, lstat, mkdir, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../',import.meta.url))
const json = async file => JSON.parse(await readFile(file,'utf8'))
const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex')
const output = resolve(process.argv[2])
const verify = process.argv[3] === '--verify'
const manifest = 'SHA256SUMS.txt'
assert.ok(['win32','linux'].includes(process.platform) && process.arch === 'x64', 'Use a native Windows or Ubuntu x64 runner')
const windows = process.platform === 'win32'
const label = windows ? 'Shimmer-Windows-x64' : 'Shimmer-Ubuntu-x64'
const executable = name => name + (windows ? '.exe' : '')
const bindings = windows
  ? ['@esbuild/win32-x64', '@rollup/rollup-win32-x64-msvc']
  : ['@esbuild/linux-x64', '@rollup/rollup-linux-x64-gnu']
const launchers = windows ? ['cinema.cmd','preview.cmd'] : ['cinema.sh','preview.sh']

function inside(parent, file) {
  const path = relative(parent,file)
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)
}

async function inventory(directory) {
  const lines = []
  for (const file of (await readdir(directory, { recursive:true })).sort()) {
    const full = join(directory,file)
    const info = await lstat(full)
    const name = file.replaceAll('\\','/')
    assert.ok(info.isFile() || info.isDirectory(), 'Unexpected link or special file in package: ' + name)
    assert.ok(!/[\r\n]/.test(name), 'Invalid path in checksum inventory')
    assert.ok(!/(^|\/)(\.git|\.run|\.env[^/]*|\.deploy[^/]*|\.codex|\.npmrc|\.ssh|\.DS_Store)(\/|$)|\.(?:local|log|jks|db|pem|pid|key|p12|keystore|bak|tmp|partial)$/i.test(name),
      'Unexpected private file: ' + name)
    if (info.isFile() && name !== manifest) lines.push(await digest(full) + '  ' + name + '\n')
  }
  return lines.join('')
}

async function copy(from, to = from) {
  const dest = join(output,to)
  await mkdir(dirname(dest),{ recursive:true })
  await cp(join(root,from),dest,{ recursive:true, force:false, errorOnExist:true, filter:async src => {
    assert.ok(!(await lstat(src)).isSymbolicLink(), 'Unexpected link in package input')
    return basename(src) !== 'node_modules'
  } })
}

async function addNode() {
  const target = join(output,'runtime/node')
  await mkdir(target,{ recursive:true })
  await cp(process.execPath,join(target,executable('node')))
  const license = join(dirname(process.execPath),windows ? '.' : '..','LICENSE')
  await cp(license,join(target,'LICENSE'))
  const packages = (await json(join(root,'front/package-lock.json'))).packages
  const versions = {}
  const collect = async name => {
    if (Object.hasOwn(versions,name)) return
    assert.match(name,/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/)
    const location = 'node_modules/' + name
    const item = packages[location]
    assert.ok(item?.integrity, 'Missing locked dependency ' + name)
    assert.equal((await json(join(root,'front',location,'package.json'))).version,item.version)
    assert.ok(!Object.keys(packages).some(path => path.startsWith(location + '/node_modules/')),
      'Review nested dependencies for ' + name)
    versions[name] = item.version
    await copy('front/' + location)
    for (const next of Object.keys(item.dependencies || {})) await collect(next)
    for (const next of Object.keys(item.optionalDependencies || {})) {
      if (bindings.includes(next)) await collect(next)
    }
  }
  await collect('vite')
  assert.ok(bindings.every(name => versions[name]), 'Missing native Vite dependencies')
  const notices = []
  for (const [location,item] of Object.entries(packages)) {
    if (!location || item.dev || item.optional) continue
    const folder = join(root,'front',location)
    const pkg = await json(join(folder,'package.json'))
    assert.equal(pkg.version,item.version)
    const details = [
      pkg.name + ' ' + pkg.version + ' · ' + item.license,
      'https://www.npmjs.com/package/' + pkg.name + '/v/' + pkg.version
    ]
    for (const name of (await readdir(folder)).sort()) {
      if (!/^(?:license|licence|notice|copying)(?:[.-].+)?$/i.test(name)) continue
      const file = join(folder,name)
      if ((await lstat(file)).isFile()) details.push(await readFile(file,'utf8'))
    }
    notices.push(details.join('\n'))
  }
  await writeFile(join(output,'frontend-notices.txt'),notices.join('\n\n---\n\n'))
  return versions
}

async function addJava() {
  const jdk = process.env.JAVA_HOME
  const release = await readFile(join(jdk,'release'),'utf8')
  assert.match(release,/JAVA_VERSION="17\./)
  assert.match(release,/IMPLEMENTOR="Eclipse Adoptium"/)
  const target = join(output,'runtime/java')
  const modules = [
    'java.se','jdk.unsupported','jdk.crypto.ec','jdk.localedata','jdk.charsets',
    'jdk.naming.dns','jdk.zipfs','jdk.management','jdk.security.auth','jdk.security.jgss'
  ]
  if (windows) modules.push('jdk.crypto.mscapi')
  execFileSync(join(jdk,'bin',executable('jlink')),[
    '--add-modules',modules.join(','),'--strip-debug','--no-header-files','--no-man-pages',
    '--compress=2','--output',target
  ],{stdio:'inherit'})
  if (!windows) {
    // The Linux linker shares license text across modules via relative links.
    // Only materialize regular files from the generated runtime's own legal tree.
    const legal = join(target,'legal')
    for (const name of await readdir(legal,{ recursive:true })) {
      const file = join(legal,name)
      if (!(await lstat(file)).isSymbolicLink()) continue
      const source = await realpath(file)
      assert.ok(inside(legal,source) && (await lstat(source)).isFile(), 'Unexpected Java license target')
      await copyFile(source,file + '.copy',constants.COPYFILE_EXCL)
      await rename(file + '.copy',file)
    }
  }
  await access(join(target,'legal/java.base/LICENSE'))
  execFileSync(join(target,'bin',executable('java')),['-version'],{stdio:'inherit'})
  return release.match(/^JAVA_RUNTIME_VERSION="([^"]+)"/m)[1]
}

async function addLauncher() {
  // ICO supports embedded PNG data. Preserve the project's original pixels.
  const icons = await Promise.all(['favicon-32','icon-192'].map(name =>
    readFile(join(root,'front/public/icons/' + name + '.png'))))
  const header = Buffer.alloc(6 + icons.length * 16)
  header.writeUInt16LE(1,2)
  header.writeUInt16LE(icons.length,4)
  let offset = header.length
  for (const [i,icon] of icons.entries()) {
    const pos = 6 + i * 16
    header[pos] = icon.readUInt32BE(16)
    header[pos+1] = icon.readUInt32BE(20)
    header.writeUInt16LE(1,pos+4)
    header.writeUInt16LE(32,pos+6)
    header.writeUInt32LE(icon.length,pos+8)
    header.writeUInt32LE(offset,pos+12)
    offset += icon.length
  }
  const icon = join(output,'runtime/Shimmer.ico')
  await writeFile(icon,Buffer.concat([header,...icons]))
  execFileSync(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),[
    '/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+','/warnaserror+',
    '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll',
    '/win32icon:' + icon, '/win32manifest:' + join(root,'tools/windows/Launcher.manifest'),
    '/out:' + join(output,'Shimmer.exe'), join(root,'tools/windows/Launcher.cs')
  ], { stdio:'inherit' })
}

async function assemble() {
  assert.equal(basename(output),label)
  assert.ok(!inside(await realpath(root),await realpath(dirname(output))), 'Use a fresh output directory outside the checkout')
  await mkdir(output)
  for (const item of [
    'LICENSE','LICENSE-ASSETS.md','THIRD_PARTY_NOTICES.md',
    'front/scripts/preview-local.mjs','front/scripts/preview-profile.mjs',
    'front/dist','backen/target/backen-0.0.1-SNAPSHOT.jar'
  ]) await copy(item)
  if (windows) await copy('tools/windows/launch.cmd')
  for (const name of launchers) await copy(windows ? name : 'tools/ubuntu/' + name, name)
  await copy(windows ? 'tools/windows/README.txt' : 'tools/ubuntu/README.txt','使用说明.txt')
  const dependencies = await addNode()
  const java = await addJava()
  if (windows) await addLauncher()
  const revision = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  assert.match(revision,/^[a-f0-9]{40}$/)
  const metadata = {
    revision, platform:windows ? 'win32-x64' : 'linux-x64', node:process.version, java, dependencies,
    source:'https://github.com/Shimmersss/my_web/tree/' + revision,
    nodeSource:'https://nodejs.org/dist/' + process.version + '/',
    javaSource:'https://github.com/adoptium/temurin17-binaries/releases/tag/jdk-' + encodeURIComponent(java)
  }
  await writeFile(join(output,'versions.json'),JSON.stringify(metadata,null,2) + '\n')
}

if (verify) {
  const saved = await readFile(join(output,manifest),'utf8')
  assert.ok(saved === await inventory(output), 'Extracted package differs from the verified contents')
  const metadata = await json(join(output,'versions.json'))
  assert.equal(metadata.revision,execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim())
  assert.equal(metadata.platform,windows ? 'win32-x64' : 'linux-x64')
  assert.ok(bindings.every(name => metadata.dependencies[name]))
  for (const file of ['front/dist/.well-known/assetlinks.json','front/dist/cinema/tide.mp4',
    'front/dist/cinema/orbit.mp4','runtime/node/LICENSE','runtime/java/legal/java.base/LICENSE',
    '使用说明.txt','backen/target/backen-0.0.1-SNAPSHOT.jar']) await access(join(output,file))
  const node = join(output,'runtime/node',executable('node'))
  for (const file of [node,join(output,'runtime/java/bin',executable('java')),...launchers.map(name => join(output,name))]) {
    await access(file,windows ? constants.F_OK : constants.X_OK)
  }
  assert.equal(execFileSync(node,['--version'],{ encoding:'utf8' }).trim(),metadata.node)
  console.log('PASS extracted package verified:',saved.trim().split('\n').length,'files')
  let java = join(output,'runtime/java/bin/java')
  if (windows) {
    await access(join(output,'Shimmer.exe'))
    const { windowsJava } = await import('../../front/scripts/preview-profile.mjs')
    java = await windowsJava(join(output,'runtime/java'),output)
  }
  execFileSync(java,['-version'],{stdio:'inherit'})
} else {
  await assemble()
  await writeFile(join(output,manifest),await inventory(output),{ flag:'wx' })
}
