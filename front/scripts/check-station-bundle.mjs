// Vite checks the actual Rollup graph in memory. After output is written,
// node scripts/check-station-bundle.mjs dist checks the distributed notices.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const tools = {
  MindMap: 'mind-elixir', Recall: 'ts-fsrs', Rehearsal: 'wavesurfer.js', PostGame: 'matter-js',
  Puzzle: 'headbreaker', Observatory: 'astronomy-engine', Chess: 'chess.js', Island: 'simplex-noise'
}
const engines = Object.values(tools)
const views = new Set([...Object.keys(tools), 'Passport'])

// Rollup knows which modules produced bytes, even when a shared chunk mixes
// libraries and application code. Vite also records assets referenced by CSS.
function sources(chunk, bundle) {
  const ids = Object.keys(chunk.modules).filter(id => chunk.modules[id].renderedLength > 0)
  if (chunk.facadeModuleId) ids.push(chunk.facadeModuleId)
  for (const file of chunk.viteMetadata?.importedAssets ?? []) {
    ids.push(...(bundle[file]?.originalFileNames ?? []))
  }
  return new Set(ids.map(id => '/' + id.replaceAll('\\', '/').split('?')[0]))
}

function reachable(bundle, roots) {
  const paths = new Map(roots.map(chunk => [chunk, chunk.fileName]))
  for (const [chunk, path] of paths) {
    for (const ref of chunk.imports) {
      const next = bundle[ref]
      if (next?.type === 'chunk' && !paths.has(next)) paths.set(next, path + ' -> ' + ref)
    }
  }
  return paths
}

export function checkStationGraph(bundle) {
  const chunks = Object.values(bundle).filter(item => item.type === 'chunk')
  const files = new Map(chunks.map(chunk => [chunk, sources(chunk, bundle)]))
  const home = chunks.find(chunk => [...files.get(chunk)].some(id => id.endsWith('/src/views/Home/index.vue')))
  const roots = chunks.filter(chunk => chunk.isEntry)
  assert.ok(home && roots.length, 'Cannot audit initial load without the Vite entry and Home view')

  // Home is itself lazy. Follow its static dependencies and those of the
  // app shell, never the preload table for subsequent dynamic imports.
  const paths = reachable(bundle, [...roots, home])
  const passport = chunks.filter(chunk => [...files.get(chunk)].some(id => id.endsWith('/src/views/Passport/index.vue')))
  const book = reachable(bundle, passport)

  const missing = new Set([...views, ...engines])
  for (const [chunk, ids] of files) {
    for (const id of ids) {
      const pkg = id.split('/node_modules/').at(-1).split('/')[0]
      const view = id.match(/\/src\/views\/([^/]+)\/index\.vue$/)?.[1]
      const asset = id.match(/src\/(?:assets\/images\/(?:study|mind-map|recall|rehearsal|post-game|puzzle|observatory|chess|island|passport)\/.*|views\/Observatory\/hyg\.json)$/)?.[0]
      const tag = engines.includes(pkg) ? pkg : views.has(view) ? view : asset
      if (!tag) continue
      assert.ok(!paths.has(chunk), 'Initial page loads ' + tag + ' through ' + paths.get(chunk))
      if (engines.includes(pkg) || id.endsWith('/Observatory/hyg.json')) {
        assert.ok(!book.has(chunk), 'Passport loads ' + tag + ' through ' + book.get(chunk))
      }
      missing.delete(tag)
    }
  }
  assert.equal(missing.size, 0, 'Missing tool views or engines in the Rollup output: ' + [...missing].join(', '))
}

export function stationBundleAudit() {
  return {
    name: 'station-bundle-audit',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) { checkStationGraph(bundle) }
  }
}

export function checkStationNotices(text, hyg) {
  for (const name of engines) {
    const dir = new URL('../node_modules/' + name + '/', import.meta.url)
    let original
    if (name === 'astronomy-engine') {
      const source = readFileSync(new URL('esm/astronomy.js', dir), 'utf8')
      original = source.split('*/', 1)[0].match(/MIT License[\s\S]+THE\s+SOFTWARE\./)?.[0]
    } else {
      original = readFileSync(new URL('LICENSE', dir), 'utf8')
    }
    assert.ok(original, 'Cannot locate original notice for ' + name)
    assert.ok(('\n' + text).includes('\n' + name + '\n' + original),
      'licenses/station-tools.txt is missing or changed the original notice for ' + name)
  }
  assert.ok(readFileSync(new URL('../src/views/Observatory/hyg.json', import.meta.url)).equals(hyg),
    'licenses/hyg.json differs from the attributed star catalogue')
}

// This module is also imported by the Vite config. Only the CLI reads dist.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dist = process.argv[2] || fileURLToPath(new URL('../dist', import.meta.url))
  const dir = join(dist, 'licenses')
  checkStationNotices(readFileSync(join(dir, 'station-tools.txt'), 'utf8'), readFileSync(join(dir, 'hyg.json')))
  console.log('[station-bundle] All eight engine notices and the HYG data copy match their sources')
}
