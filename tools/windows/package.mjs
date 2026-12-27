// Assemble a new directory from the tested build. Never copy a workspace, user profile or .env.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../',import.meta.url))
const json = async file => JSON.parse(await readFile(file,'utf8'))
const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex')
const output = resolve(process.argv[2])
const verify = process.argv[3] === '--verify'
const manifest = 'SHA256SUMS.txt'

async function inventory(directory) {
  const lines = []
  for (const file of (await readdir(directory, { recursive:true })).sort()) {
    const full = join(directory,file)
    const info = await lstat(full)
    const name = file.replaceAll('\\','/')
    assert.ok(!info.isSymbolicLink(), 'Link in package: ' + name)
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
  await cp(process.execPath,join(target,'node.exe'))
  const license = join(dirname(process.execPath),'LICENSE')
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
      if (['@esbuild/win32-x64','@rollup/rollup-win32-x64-msvc'].includes(next)) await collect(next)
    }
  }
  await collect('vite')
  assert.ok(versions['@esbuild/win32-x64'] && versions['@rollup/rollup-win32-x64-msvc'])
  return versions
}

async function addJava() {
  const jdk = process.env.JAVA_HOME
  const release = await readFile(join(jdk,'release'),'utf8')
  assert.match(release,/JAVA_VERSION="17\./)
  assert.match(release,/IMPLEMENTOR="Eclipse Adoptium"/)
  const target = join(output,'runtime/java')
  const modules = [
    'java.se','jdk.unsupported','jdk.crypto.ec','jdk.crypto.mscapi','jdk.localedata','jdk.charsets',
    'jdk.naming.dns','jdk.zipfs','jdk.management','jdk.security.auth','jdk.security.jgss'
  ]
  execFileSync(join(jdk,'bin/jlink.exe'),[
    '--add-modules',modules.join(','),'--strip-debug','--no-header-files','--no-man-pages',
    '--compress=2','--output',target
  ],{stdio:'inherit'})
  await access(join(target,'legal/java.base/LICENSE'))
  execFileSync(join(target,'bin/java.exe'),['-version'],{stdio:'inherit'})
  return release.match(/^JAVA_RUNTIME_VERSION="([^"]+)"/m)[1]
}

async function assemble() {
  assert.equal(process.platform,'win32')
  assert.equal(process.arch,'x64')
  assert.equal(basename(output),'Shimmer-Windows-x64')
  assert.ok(relative(root,output).startsWith('..') || /^[A-Z]:\\/i.test(relative(root,output)),
    'Use a fresh output directory outside the checkout')
  await mkdir(output)
  for (const item of [
    'LICENSE','LICENSE-ASSETS.md','THIRD_PARTY_NOTICES.md','cinema.cmd','preview.cmd',
    'tools/windows/launch.cmd','front/scripts/preview-local.mjs','front/scripts/preview-profile.mjs',
    'front/dist','backen/target/backen-0.0.1-SNAPSHOT.jar'
  ]) await copy(item)
  await copy('tools/windows/README.txt','使用说明.txt')
  const dependencies = await addNode()
  const java = await addJava()
  const revision = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  assert.match(revision,/^[a-f0-9]{40}$/)
  const metadata = {
    revision, platform:'win32-x64', node:process.version, java, dependencies,
    source:'https://github.com/Shimmersss/my_web/tree/' + revision,
    nodeSource:'https://nodejs.org/dist/' + process.version + '/',
    javaSource:'https://github.com/adoptium/temurin17-binaries/releases/tag/jdk-' + encodeURIComponent(java)
  }
  await writeFile(join(output,'versions.json'),JSON.stringify(metadata,null,2) + '\n')
}

if (verify) {
  const saved = await readFile(join(output,manifest),'utf8')
  assert.ok(saved === await inventory(output), 'Extracted package differs from the verified contents')
  for (const file of ['front/dist/.well-known/assetlinks.json','front/dist/cinema/tide.mp4','runtime/node/node.exe',
    'runtime/java/bin/java.exe','runtime/node/LICENSE','cinema.cmd','preview.cmd']) await access(join(output,file))
  console.log('PASS extracted package verified:',saved.trim().split('\n').length,'files')
} else {
  await assemble()
  await writeFile(join(output,manifest),await inventory(output),{ flag:'wx' })
}
