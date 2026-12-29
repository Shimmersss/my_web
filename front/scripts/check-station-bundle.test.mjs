import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkStationGraph, checkStationNotices, stationBundleAudit } from './check-station-bundle.mjs'

const pairs = [
  ['MindMap', 'mind-elixir'], ['Recall', 'ts-fsrs'], ['Rehearsal', 'wavesurfer.js'],
  ['PostGame', 'matter-js'], ['Puzzle', 'headbreaker'], ['Observatory', 'astronomy-engine'],
  ['Chess', 'chess.js'], ['Island', 'simplex-noise']
]
const rendered = { renderedLength: 40 }
function graph() {
  const chunk = (fileName, imports = []) => ({ type: 'chunk', fileName, imports, modules: {} })
  const bundle = {
    start: { ...chunk('start', ['framework']), isEntry: true, dynamicImports: ['landing', 'lazy'] },
    landing: { ...chunk('landing', ['shared']), facadeModuleId: '/site/src/views/Home/index.vue' },
    shared: chunk('shared', ['framework']),
    framework: chunk('framework', ['shared']),
    lazy: chunk('lazy', ['shared']),
    book: chunk('book', ['shared'])
  }
  for (const [view, engine] of pairs) {
    bundle.lazy.modules['/site/src/views/' + view + '/index.vue'] = rendered
    bundle.lazy.modules['/site/node_modules/' + engine + '/src/lib.js'] = rendered
  }
  bundle.book.modules['/site/src/views/Passport/index.vue'] = rendered
  return bundle
}

test('a lazy Home, static cycles, tree-shaken imports and original station artwork are valid', () => {
  const bundle = graph()
  bundle.shared.modules['/site/node_modules/chess.js/test.js'] = { renderedLength: 0 }
  bundle.start.modules['/site/src/assets/images/station/day.webp'] = rendered
  stationBundleAudit().generateBundle({}, bundle)
})

test('entry and Home reject indirect static engine imports, merged views and star data', () => {
  for (const [, engine] of pairs) {
    const bundle = graph()
    bundle.framework.modules['C:\\site\\node_modules\\' + engine + '\\core.js?compiled'] = rendered
    assert.throws(() => checkStationGraph(bundle), err =>
      err.message.includes(engine) && err.message.includes('start -> framework'))
  }
  const bundle = graph()
  bundle.shared.modules['/site/src/views/Observatory/hyg.json'] = rendered
  assert.throws(() => checkStationGraph(bundle), /hyg.json through landing -> shared/)
  const merged = graph()
  merged.landing.imports.push('lazy')
  assert.throws(() => checkStationGraph(merged), /Initial page loads MindMap/)
})

test('Vite asset metadata catches a scene from CSS even when the emitted name is unrelated', () => {
  const bundle = graph()
  bundle.picture = { type: 'asset', originalFileNames: ['src/assets/images/post-game/day.webp'] }
  bundle.shared.viteMetadata = { importedAssets: new Set(['picture']) }
  assert.throws(() => checkStationGraph(bundle), /post-game\/day.webp/)
})

test('the passport can read saves without loading the eight engines or the star catalogue', () => {
  const bundle = graph()
  bundle.book.imports.push('lazy')
  assert.throws(() => checkStationGraph(bundle), /Passport loads mind-elixir through book -> lazy/)
  const merged = graph()
  merged.book.modules['/site/node_modules/simplex-noise/dist/esm/simplex-noise.js'] = rendered
  assert.throws(() => checkStationGraph(merged), /Passport loads simplex-noise through book/)
})

test('missing graph coverage is an error', () => {
  const bundle = graph()
  delete bundle.book.modules['/site/src/views/Passport/index.vue']
  assert.throws(() => checkStationGraph(bundle), /Passport/)
  delete bundle.lazy
  assert.throws(() => checkStationGraph(bundle), /Missing tool views or engines/)
  delete bundle.landing
  assert.throws(() => checkStationGraph(bundle), /Home view/)
})

test('the CLI comparison checks all eight original texts and every byte of the HYG copy', () => {
  const notices = pairs.map(([, name]) => {
    const dir = new URL('../node_modules/' + name + '/', import.meta.url)
    if (name !== 'astronomy-engine') return name + '\n' + readFileSync(new URL('LICENSE', dir), 'utf8')
    const file = readFileSync(new URL('esm/astronomy.js', dir), 'utf8')
    return name + '\n' + file.slice(file.indexOf('MIT License'), file.indexOf('*/')).trim()
  })
  const text = notices.join('\n\n')
  const hyg = readFileSync(new URL('../src/views/Observatory/hyg.json', import.meta.url))
  checkStationNotices(text, hyg)
  for (const [i, [, name]] of pairs.entries()) {
    const shortened = text.replace(notices[i], notices[i].slice(0, -12))
    assert.throws(() => checkStationNotices(shortened, hyg), err => err.message.includes(name))
  }
  assert.throws(() => checkStationNotices(text, hyg.subarray(1)), /hyg.json/)
})
