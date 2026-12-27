import test from 'node:test'
import assert from 'node:assert/strict'
import { localSelection } from '../src/views/MoonlitCollection/selection.js'
import { moonlitCards } from '../src/data/moonlitDeck.js'

const [first, second, third] = moonlitCards.map(card => card.id)

test('本机选集去重、过滤无效条目，正常写入前读取其他标签页的改动', () => {
  const data = new Map([['viewer', JSON.stringify([first, null, 'unknown', first])]])
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const a = localSelection('viewer', () => storage)
  const b = localSelection('viewer', () => storage)
  assert.deepEqual(a.read(), [first])
  b.toggle(second)
  assert.deepEqual(a.toggle(third), [first, second, third])
  assert.equal(a.temporary, false)
  assert.deepEqual(b.toggle(first), [second, third])
  assert.deepEqual(a.read(), [second, third])
  assert.deepEqual(localSelection('other', () => storage).read(), [])
})

test('存储可读但写满后，继续增删不从旧快照回滚，不覆盖其他页保存的数据', () => {
  let disk = [first]
  let attempts = 0
  const selection = localSelection('viewer', () => ({
    getItem: () => JSON.stringify(disk),
    setItem: () => { attempts++; throw new DOMException('Full', 'QuotaExceededError') }
  }))
  assert.deepEqual(selection.read(), [first])
  assert.deepEqual(selection.toggle(second), [first, second])
  assert.equal(selection.temporary, true)
  assert.deepEqual(selection.toggle(third), [first, second, third])
  disk = [third]
  assert.deepEqual(selection.read(), [first, second, third])
  assert.deepEqual(selection.toggle(third), [first, second])
  assert.deepEqual(selection.toggle(first), [second])
  assert.equal(attempts, 1)
  assert.deepEqual(disk, [third])
})

test('禁用存储也可以在当前页面挑选主题，选集不会带到其他账号', () => {
  function unavailable() { throw new DOMException('Blocked', 'SecurityError') }
  const selection = localSelection('guest', unavailable)
  assert.deepEqual(selection.read(), [])
  assert.deepEqual(selection.toggle(first), [first])
  assert.deepEqual(selection.toggle('unknown'), [first])
  assert.deepEqual(selection.toggle(second), [first, second])
  assert.equal(selection.temporary, true)
  assert.deepEqual(localSelection('other', unavailable).read(), [])
})
