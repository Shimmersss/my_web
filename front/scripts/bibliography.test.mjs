import test from 'node:test'
import assert from 'node:assert/strict'
import { readReferences, writeReferences } from '../src/views/Publications/citationCodec.js'
import { batchLimit, describe, mergeRecords, filterRecords, referenceLine, recordLimit } from '../src/views/Publications/bibliography.js'

const handbook = '@book{coast-26, title={从车窗看海}, author={{闪闪小站}},year={2026},publisher={闪闪小站}}'
const sample = '@article{paper, title={Tidal Records}, author={Lee, A.},year={2025},journal={Test},doi={10.0000/SAMPLE}}'
const same = 'TY  - JOUR\r\nAU  - Lee, A.\r\nTI  - Records\r\nPY  - 2025\r\nDO  - https://doi.org/10.0000/sample\r\nER  - \r\n'
const merge = (...sources) => mergeRecords([], sources.flatMap(readReferences))

test('中文标题、作者、年份和原键名在两种题录格式中往返', () => {
  const { records } = merge(handbook, sample)
  for (const format of ['bibtex', 'ris']) {
    const text = writeReferences(records, format)
    const [book, paper] = readReferences(text).map(describe)
    assert.equal(book.label, 'coast-26')
    assert.equal(book.title, '从车窗看海')
    assert.equal(book.byline, '闪闪小站')
    assert.equal(book.year, '2026')
    assert.equal(paper.doi.toLowerCase(), '10.0000/sample')
    assert.match(referenceLine(paper), /https:\/\/doi.org\/10.0000\//i)
  }
})

test('跨格式按 DOI 去重，缺少 DOI 时使用完整标题、作者和年份', () => {
  const { records, duplicates } = merge(sample, same, handbook, handbook.replace('26,', '17,'))
  assert.equal(duplicates, 2)
  assert.equal(records.length, 2)
  assert.equal(filterRecords(records.map(describe), 'ＬＥＥ  2025').length, 1)
  assert.equal(filterRecords(records.map(describe), '车窗 闪闪')[0].label, 'coast-26')
  assert.equal(merge(handbook, handbook.replace('2026', '2024')).records.length, 2)
  assert.equal(merge(sample, sample.replace('/SAMPLE', '/Other')).records.length, 2)
  assert.equal(merge('@book{x,title={笔记}}', '@book{y,title={笔记}}').records.length, 2)
})

test('重复引用键得到唯一后缀，超长或带特殊符号的键不会直接用于导出', () => {
  const { records, renamed } = mergeRecords([], [
    { title: 'a', id: 'abc' }, { title: 'b', id: 'abc' }, { title: 'c', id: 'abc' },
    { title: 'd', id: 'bad},"\n' }
  ])
  assert.deepEqual(records.map(x => x.id), ['abc', 'abc-2', 'abc-3', 'ref4'])
  assert.equal(renamed, 3)
})

test('拒绝网址、HTML、残缺题录和超限输入', () => {
  for (const raw of ['', 'https://example.invalid/', '<html>data</html>', 'TY  - BOOK\nTI  - 未结束', '@book{k,title={未结束}']) {
    assert.throws(() => readReferences(raw))
  }
  assert.throws(() => readReferences(handbook + 'a'.repeat(batchLimit)), /limit/)
  assert.throws(() => readReferences(sample.repeat(recordLimit + 1)), /limit/)
  assert.throws(() => writeReferences([], 'ris'))
  assert.throws(() => writeReferences([{ title: 'text' }], 'html'))
})
