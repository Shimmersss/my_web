import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { findTools, resolveMenuPath, tools, visibleTools } from '../src/utils/navigation.js'

const router = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')
for (const tool of tools) assert.ok(router.includes("path: '" + tool.path + "'"), tool.path)
assert.equal(new Set(tools.map(t => t.key)).size, tools.length)
for (const [key, path] of Object.entries({
  Publications: '/publications', Contact: '/contact', News: '/news',
  Matchmaking: '/tarot-reading', MoonlitDraw: '/moonlit-draw', More: ''
})) assert.equal(resolveMenuPath(key), path)

const guest = {
  isPaused: key => key === 'Contact', isLoggedIn: false, isRoot: false,
  visibility: { Translate: 'USER', ImageGenerate: 'ROOT', Matchmaking: 'USER' }
}
const rows = visibleTools(guest, true)
const lookup = (list, key) => list.find(item => item.key === key)
assert.equal(lookup(rows, 'Media').needsLogin, true)
assert.equal(findTools(rows, '资源站')[0].path, '/media')
assert.equal(lookup(rows, 'Translate').needsLogin, true)
assert.equal(lookup(rows, 'Matchmaking').needsLogin, false)
for (const key of ['Contact', 'Admin', 'DownloadApp', 'ImageGenerate']) assert.ok(!lookup(rows, key))
assert.deepEqual(findTools(rows, ' PDF 断行 ').map(t => t.key), ['Excerpt'])
assert.deepEqual(findTools(rows, 'ｚｏｔｅｒｏ').map(t => t.key), ['Publications'])
assert.equal(findTools(rows, 'star')[0].path, '/news')
assert.equal(findTools(rows, 'ppt').length, 0)
const trial = visibleTools({ ...guest, isLoggedIn: true, isMatchmakingTrial: true })
for (const [key, query] of Object.entries({
  MindMap: '脑图', Recall: 'FSRS', Rehearsal: '提词', PostGame: '邮差', Puzzle: '拼块', Observatory: '观星',
  Chess: '国际象棋', Island: '沙盘', Passport: '盖章'
})) {
  const entry = lookup(rows, key)
  assert.ok(entry.local && !entry.needsLogin)
  assert.equal(findTools(rows, query)[0]?.path, entry.path)
  assert.ok(!lookup(trial, key))
  assert.ok(!lookup(visibleTools({ ...guest, isPaused: k => k === key }), key))
  assert.match(router.split("path: '" + entry.path + "'")[1].split('},')[0], /regularOnly: true/)
}
for (const key of ['Translate', 'Tasks', 'Media', 'MoonlitDraw', 'ImageGenerate', 'Admin']) assert.ok(!lookup(trial, key))
assert.ok(lookup(trial, 'Matchmaking'))
assert.equal(findTools(trial, '极光').length, 0)
assert.equal(findTools(rows, '  ＡＵＲＯＲＡ  ')[0].path, '/focus?window=1&sky=aurora')
assert.equal(findTools(rows, '雨景')[0].path, '/focus?window=1&sky=rain')
assert.equal(findTools(rows, '车窗 黄昏')[0].path, '/focus?window=1&sky=sunset')
assert.equal(findTools(rows, '明信片')[0].path, '/focus?window=1')
assert.equal(findTools(rows, '光绘')[0].path, '/focus?window=1&sky=aurora')
assert.equal(findTools(rows, 'postcard')[0].path, '/focus?window=1')
assert.deepEqual(findTools(rows, '选段').map(item => item.key), ['Excerpt'])
assert.deepEqual(findTools(tools, 'PPT 选段').map(item => item.key), ['Contact'])
assert.equal(findTools(rows, '').length, rows.length)
assert.equal(findTools(visibleTools({ ...guest, isPaused: key => key === 'Focus' }), '极光').length, 0)
const root = visibleTools({ ...guest, isLoggedIn: true, isRoot: true }, true)
for (const key of ['Admin', 'DownloadApp', 'ImageGenerate', 'Tasks']) assert.ok(lookup(root, key))
assert.ok(!lookup(root, 'Contact'))
console.log('[navigation-check] routes, account boundaries, pauses and search verified')
