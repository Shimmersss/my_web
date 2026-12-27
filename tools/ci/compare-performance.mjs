// node tools/ci/compare-performance.mjs .run/before .run/after
// Each prefix names three independent preview-check --measure outputs, e.g. .run/before-1.json.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const prefixes = process.argv.slice(2)
assert.ok(prefixes.length === 2 && prefixes[0] !== prefixes[1], 'Supply distinct before and after file prefixes')
const readRun = async file => JSON.parse(await readFile(file,'utf8'))
const runs = await Promise.all(prefixes.flatMap(prefix => [1,2,3].map(i => readRun(prefix + '-' + i + '.json'))))
const { config, results } = runs[0]
const key = row => row.width + ' ' + row.pagePath
const keys = results.map(key)
assert.equal(new Set(keys).size,18,'Expected six routes at three viewport sizes')
for (const run of runs) {
  assert.deepEqual(run.config,config,'Browser, viewport and throttle settings must match')
  assert.deepEqual(run.results.map(key),keys,'Each run must contain the same complete set of routes')
  for (const row of run.results) {
    assert.equal(row.longEdge,0,'Horizontal overflow on ' + key(row))
    if (row.pagePath.includes('?card=')) assert.equal(row.turns.length,10)
  }
}

function compare(rows,metric) {
  const values = rows.map(row => {
    const value = metric(row)
    assert.ok(Number.isFinite(value) && value >= 0,'Missing or invalid reading on ' + key(row))
    return value
  })
  const median = sample => sample.sort((a,b) => a - b)[1]
  const show = value => String(Math.round(value * 1000) / 1000)
  return show(median(values.slice(0,3))) + ' → ' + show(median(values.slice(3)))
}

const pages = [], interactions = []
for (const [i,first] of results.entries()) {
  const rows = runs.map(run => run.results[i])
  const pair = name => compare(rows,row => row[name])
  const path = { '视口与路径':keys[i] }
  pages.push({
    ...path, '传输 KiB':pair('kib'), 'FCP ms':pair('fcp'), 'LCP ms':pair('lcp'),
    '阻塞 ms':pair('blocked'), '布局偏移':pair('layout'),
    'JS 堆 MiB':compare(rows,row => row.initial.heapMiB)
  })
  if (first.mainMsPerSecond !== undefined || first.pagePath === '/media') interactions.push({
    ...path,
    '主线程 ms/s':first.mainMsPerSecond === undefined ? '—' : pair('mainMsPerSecond'),
    '帧间隔 P95 ms':first.frameP95 === undefined ? '—' : pair('frameP95'),
    '首次翻牌 ms':first.turns ? compare(rows,row => row.turns[0]) : '—',
    '十次中位 ms':first.turns ? pair('switchMedian') : '—',
    '样片首帧 ms':first.pagePath === '/media' ? pair('videoFirstFrameMs') : '—'
  })
}
console.log('Chrome',config.chrome,'· 三轮独立测量的中位数')
console.table(pages)
console.table(interactions)
