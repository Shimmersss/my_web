import test from 'node:test'
import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import { createHash } from 'node:crypto'
import {
  cleanTitle, elapsed, externalLink, fileProblem, filterEpisodes, localResource, matches,
  parseTags, percent, position, reel, resumeFor, size, sortFiles, watched
} from '../src/views/Media/catalogue.js'
import { catalogueSource, directories, destinationLinks, resultBookmark, sameTitle, selectResults, trimInput } from '../src/views/Media/discovery.js'
import { transferPlan } from '../src/views/Media/transferPlan.js'
import { episodeWindow } from '../src/views/Media/episodeWindow.js'
import { episodeNumber, seasonEpisodes, seasonIndex, sortSeasonFiles } from '../src/views/Media/seasons.js'
import { compareGuide, guidePage, guideSource } from '../src/views/Media/episodeGuide.js'
import { proofBlockBytes, verifyResumeFile } from '../src/views/Media/mediaFile.js'
import { chapterAt, chapterSheet, validLoop } from '../src/views/Media/chapters.js'
import { composeVtt, decodeSubtitles, MAX_SUBTITLE_BYTES, parseSubtitles } from '../src/views/Media/subtitles.js'

test('本地短片使用站内相对地址且不会自动产生续播条目', () => {
  assert.equal(reel.sample, true)
  assert.equal(resumeFor(reel), null)
  assert.equal(reel.episodes.length, 2)
  for (const ep of reel.episodes) {
    assert.equal(ep.streamUrl, '/cinema/' + ep.id + '.mp4')
    assert.equal(ep.poster, '/cinema/' + ep.id + '.webp')
    assert.ok(ep.duration > 0)
  }
})

test('按明确中英季集标记识别，全角与中文数字均适用', () => {
  const samples = [
    ['海岸 S02E03.1080p.mkv', 2, 3], ['[镜头] 海面.Ｓ０２.ｅ０３.2160p_WEB-DL.mp4', 2, 3],
    ['剧名第2季第3集', 2, 3], ['第二季第十话', 2, 10], ['第十二季 第三十一話', 12, 31],
    ['[s4_ep103] 日出', 4, 103], ['第一季第一百零一话', 1, 101],
    ['EP01', 1, 1, true], ['星光_ｅｐ.０９_花絮', 1, 9, true], ['第两百二十三集', 1, 223, true],
    ['第十二集', 1, 12, true], ['[标题] EP1128', 1, 1128, true]
  ]
  for (const [title, season, number, implicit = false] of samples) {
    assert.deepEqual(episodeNumber(title), { season, number, implicit }, title)
  }
})

test('日期、分辨率、文件序号、特别篇、合并与含糊集号不参与核对', () => {
  for (const title of [
    '', '第一季', '季 02', '2026.12.27 2160p 10bit', '01 一次旅行', '第 2 季 720p',
    '分辨率 1920x1080', 'DISC 2', 'EP2025', 'EP720p', 'STEP01', 'S00E01', 'S2E00', 'S2024E03',
    'S02E03E04', 'S02E03-04', 'S02E03.5', 'EP03 + EP04', 'S02E03 S01E02', '第五集和第六集',
    '第零季 第一话', '第二季EP11', 'S02 · EP04', 'S02 第4集', '第十十集', '第一百二集',
    '预告 S01E02 E03', 'EP00000', 'SP01'
  ]) assert.equal(episodeNumber(title), null, title)
})

test('按季排序仅作用于本批，重号稳定按文件名，未识别在后，重名不同文件仍保留', () => {
  const names = ['A.S02E03.mp4', 'Z.EP02.m4v', 'A.1080p.mp4', 'Y.第1季第1集.mp4', 'B.S01E02.mp4', 'B.S01E02.mp4']
  const files = Object.freeze(names.map((name, i) => new File([String(i)], name)))
  const sorted = sortSeasonFiles(files)
  assert.deepEqual(sorted.map(file => files.indexOf(file)), [3, 4, 5, 1, 0, 2])
  assert.deepEqual(files.map(file => file.name), names)
  const existing = { title: '第二季第三集', order: 7 }
  const index = seasonIndex([existing, ...sorted])
  assert.equal(index.marks.get(existing).duplicate, true)
  assert.equal(index.marks.get(files[0]).duplicate, true)
  assert.equal(index.matches.get('S01E02').length, 3)
  assert.equal(index.implicit, 1)
  assert.equal(index.repeated, 2)
  assert.equal(index.missing, 2)
  assert.deepEqual(index.groups[1].gaps, ['1–2'])
  assert.equal(seasonIndex([{ title: 'EP99999' }]).groups[0].gaps[0], '1–99998')
})

test('按季筛选尊重手动顺序，按本季集数查找时不混入片库序号', () => {
  const episodes = ['第二季第十话', '海上漫游', 'S2E01', 'EP01', '第2季第3集', 'S02E03 花絮']
    .map((title, i) => Object.freeze({ id: String(i), order: i + 1, title }))
  const index = seasonIndex(episodes)
  assert.deepEqual(index.groups.map(group => group.value), ['1', '2'])
  assert.deepEqual(index.groups[1].gaps, ['2', '4–9'])
  assert.deepEqual(index.groups[1].duplicates, ['3（2 份）'])
  const orders = (scope, term) => seasonEpisodes(index, scope, term).map(ep => ep.order)
  assert.deepEqual(orders('2'), [1, 3, 5, 6])
  assert.deepEqual(orders('2', '第３集'), [5, 6])
  assert.deepEqual(orders('2', '第三话'), [5, 6])
  assert.deepEqual(orders('2', 'EP03'), [5, 6])
  assert.deepEqual(orders('2', 'S02E03 花絮'), [6])
  assert.deepEqual(orders('2', 'S01E01'), [])
  assert.deepEqual(orders('', 'S02E10'), [1])
  assert.deepEqual(orders('unknown'), [2])
  assert.deepEqual(orders('1'), [4])
  assert.deepEqual(orders('', '第 3 集'), [3])
  assert.equal(seasonEpisodes(index, ''), episodes)
  assert.equal(seasonIndex([]).choices.length, 0)
})

test('核对入口只接受两家标准公开条目网址，忽略无来源、手填参数、跨站和私人链接', () => {
  assert.deepEqual(guideSource('https://bgm.tv/subject/975'), { source: 'bangumi', id: '975' })
  for (const suffix of ['', '/the-office']) {
    assert.deepEqual(guideSource('https://www.tvmaze.com/shows/526' + suffix), { source: 'tvmaze', id: '526' })
  }
  for (const url of [
    '', null, undefined, 'https://bgm.tv/subject/0', 'https://bgm.tv/subject/010', 'https://bgm.tv/subject/2147483648',
    'https://bgm.tv/subject/1#secret', 'https://bgm.tv/subject/1?ref=personal', 'https://bgm.tv@host.test/subject/2',
    'https://bgm.tv.evil.test/subject/1', 'https://www.tvmaze.com/shows/526/%2e', 'http://www.tvmaze.com/shows/526',
    'https://www.tvmaze.com:9443/shows/1', 'https://www.tvmaze.com/shows/1 name', 'https://www.tvmaze.com/episodes/1',
    'https://www.tvmaze.com/shows/1/a/notes', 'https://archive.org/details/526'
  ]) assert.equal(guideSource(url), null, String(url))
})

test('核对表只使用季集号，区分唯一、重号、未匹配，空标题和无效日期均可回退', () => {
  const source = guideSource('https://www.tvmaze.com/shows/526')
  const url = 'https://www.tvmaze.com/episodes/100/the-pilot'
  const page = guidePage({ ...source, page: 2, hasMore: true, items: [
    { season: 1, number: 1, title: '首集', url, airdate: '2024-02-29' },
    { season: 2, number: 3, title: '', airdate: '2023-02-29', url: 'https://bgm.tv/ep/100' },
    { season: 2025, number: 1, title: '首集', url: 'https://www.tvmaze.com/episodes/100?private=a' }
  ] }, source, 2)
  assert.ok(page.hasMore)
  assert.equal(page.items[0].link, url)
  assert.equal(page.items[0].airdate, '2024-02-29')
  assert.equal(page.items[1].airdate, '')
  assert.equal(page.items[1].link, '')
  assert.equal(page.items[2].link, '')
  const files = ['第二季第三集', 'EP01', 'S02E03 重制版', '首集'].map(title => ({ title }))
  const result = compareGuide(page.items, seasonIndex(files))
  assert.deepEqual(result.counts, { single: 1, duplicate: 1, unmatched: 1 })
  assert.deepEqual(result.rows[0].local, [files[1]])
  assert.deepEqual(result.rows[1].local, [files[0], files[2]])
  assert.deepEqual(result.rows[2].local, [])
  assert.deepEqual(compareGuide(page.items, seasonIndex([])).counts, { single: 0, duplicate: 0, unmatched: 3 })
})

test('核对分页可越过过滤后的空页，拒绝错源错页、非正整数和不完整的单页合同', () => {
  const source = guideSource('https://bgm.tv/subject/975')
  const entry = { season: 1, number: 2, url: 'https://bgm.tv/ep/155' }
  const page = { ...source, page: 1, hasMore: true, items: [entry] }
  assert.equal(guidePage(page, source, 1).items[0].link, entry.url)
  assert.equal(guidePage({ ...page, items: [] }, source, 1).hasMore, true)
  assert.equal(guidePage({ ...page, page: 100 }, source, 100).hasMore, false)
  for (const invalid of [
    { id: '1' }, { source: 'tvmaze' }, { page: 2 }, { hasMore: 'true' }, { items: Array(101).fill(entry) },
    { items: [entry, entry] }, { items: [{ ...entry, number: 1.5 }] }, { items: [{ number: 0, season: 0 }] }
  ]) assert.throws(() => guidePage({ ...page, ...invalid }, source, 1))
})

test('观看位置、进度条和剩余配额在临界值处有效', () => {
  const ep = { duration: 60, progress: { duration: 59, position: 200 } }
  assert.equal(position(ep), 59)
  assert.equal(watched(ep), 100)
  ep.progress.finished = true
  assert.equal(position(ep), 0)
  assert.equal(watched(ep), 100)
  assert.equal(position({}), 0)
  assert.equal(percent(-5, 10), 0)
  assert.equal(percent(25, 0), 0)
  assert.equal(percent(40, 160), 25)
  assert.equal(elapsed(3601.7), '1:00:01')
  assert.equal(elapsed(Infinity), '00:00')
  assert.equal(size(0), '0 B')
  assert.equal(size(1024 ** 3 * 1.5), '1.5 GB')
})

test('续播遵循最近进度，跳过已看完的分集，保留较早的在看记录', () => {
  const episodes = [{}, {}, {}, {}]
  const series = { episodes }
  episodes[0].progress = { position: 7, updatedAt: 5 }
  assert.equal(resumeFor(series).ep, episodes[0])
  episodes[1].progress = { finished: true, updatedAt: 10 }
  episodes[2].progress = { finished: true, updatedAt: 9 }
  assert.deepEqual(resumeFor(series), { series, ep: episodes[3], updated: 10 })
  episodes[3].progress = { finished: true, updatedAt: 12 }
  assert.equal(resumeFor(series).ep, episodes[0])
  episodes[0].progress.finished = true
  assert.equal(resumeFor(series), null)
})

test('自然文件顺序和剧集搜索支持中文、大小写与全角数字', () => {
  const files = ['剧集10.webm', '剧集2.webm', '剧集1.webm'].map(name => ({ name }))
  assert.deepEqual(sortFiles(files).map(item => item.name), ['剧集1.webm', '剧集2.webm', '剧集10.webm'])
  assert.equal(files[0].name, '剧集10.webm')
  const series = { title: '海上日出', description: '简介', episodes: [{ title: '第３集' }], tags: ['SUNSET'] }
  for (const query of ['海上', '简介', '第3', 'sunset', '  ']) assert.equal(matches(series, query), true)
  assert.equal(matches(series, '星环'), false)
  assert.deepEqual(parseTags(' 银河，海洋,银河、太空\n 光影  '), ['银河','海洋','太空','光影'])
})

test('文件名、长度、容器及配额独立检查，保留 Unicode 字符边界', () => {
  const check = (name, size = 12) => fileProblem({ name, size }, { maxFileBytes: 20 })
  for (const ext of ['mp4','webm','M4V','m4a','MP3','ogg','wav']) assert.equal(check('1.' + ext), '')
  for (const name of ['a/b.mp4','a\\b.mp4','a\r.mp4','a.mov','a.mp4.js','x'.repeat(252)+'.mp4']) assert.ok(check(name))
  assert.ok(check('a.mp4', 0))
  assert.ok(check('a.mp4', 21))
  assert.equal(cleanTitle(' 第1集.上.m4v'), '第1集.上')
  assert.equal(cleanTitle('影'.repeat(99)+'🎬.mp4'), '影'.repeat(99))
  assert.equal(trimInput('星🌊',2), '星')
})

test('长剧集支持精确集数、片名和简介查找，保持原播放顺序', () => {
  const list = Array.from({ length: 24 }, (_, n) => ({ order: n + 1, title: n === 2 ? 'Moon' : '星光', description: n === 8 ? '海浪' : '' }))
  assert.equal(filterEpisodes(list, ''), list)
  assert.deepEqual(filterEpisodes(list, '第 ００３ 集'), [list[2]])
  assert.deepEqual(filterEpisodes(list, 'MOON'), [list[2]])
  assert.deepEqual(filterEpisodes(list, '海浪'), [list[8]])
  assert.equal(filterEpisodes(list, '星光').length, 23)
})

test('流、封面和搜索缩略图只能使用指定站内目录', () => {
  const cover = '/api/media/series/id/cover?v=123'
  assert.equal(localResource(cover), cover)
  for (const value of ['data:text/plain,', 'https://example.com/', '//example.com', '/api/other',
    '/api/media/../admin','/api/media/%2e%2e/admin','/api/media/x%2fy','/api/media/a#b',
    '/api/media/\\example.com','/api/media/a\t','/api/media/a\u0000']) assert.equal(localResource(value), '')
  const prefix = '/api/media/discover/thumbnail/'
  assert.equal(localResource(cover, prefix), '')
  assert.equal(localResource(prefix + 'opaque', prefix), prefix + 'opaque')
})

test('站外地址须为没有内嵌凭据的公开 HTTPS 网页', () => {
  const valid = 'https://www.nasa.gov/tools?q=sky#details'
  assert.equal(externalLink(valid), valid)
  for (const value of [null, 'http://www.nasa.gov/', 'https:example.org', 'https:///example.org',
    'javascript:alert(1)', 'https://reader:a@example.org/', 'https://reader@example.org/',
    'https://127.0.0.1/', 'https://[::1]', 'https://localhost', 'https://host.local/',
    'https://test.internal/', 'https://example.org:0/', 'https://ex..org/', 'https://\\example.org',
    'https://example.org/\r', 'https://example.org/' + 'x'.repeat(2048)]) assert.equal(externalLink(value), '')
})

test('公开搜索与本机目录分开，外部跳转参数仅编码一次', () => {
  assert.equal(directories.length, 5)
  assert.equal(directories.some(item => item.id === 'desktop'), false)
  const q = '星河 & ocean?#= 1'
  assert.equal(new Set(destinationLinks(q).map(link => link.name)).size, 6)
  assert.equal(new URL(destinationLinks('海🌠')[0].url).searchParams.get('q'), '海🌠')
  assert.deepEqual(destinationLinks('\ud800'), [])
  for (const { url } of destinationLinks(q)) {
    const parsed = new URL(url)
    assert.deepEqual([...parsed.searchParams.values()], [q])
    assert.equal(parsed.hash, '')
    assert.equal(parsed.protocol, 'https:')
  }
  assert.deepEqual(destinationLinks('  '), [])
})

test('页内筛选保留同名不同来源，年份缺失置后，未收藏按完整来源页判定', () => {
  const records = [
    {title:'蓝色海洋', year:'2025', sourceName:'TVmaze', url:'https://example.org/a'},
    {title:'海', sourceName:'NASA', url:'https://example.org/b'},
    {title:'海', sourceName:'TVmaze', year:'2020', url:'https://example.org/c'},
    {title:'海星', year:'2021', sourceName:'NASA', url:'https://example.org/d'}
  ]
  const saved = new Set(['https://example.org/c'])
  const select = (order, within='') => selectResults(records, {query:'海', within, order, saved}).map(r => records.indexOf(r))
  assert.deepEqual(select('title'),[1,2,3,0])
  assert.deepEqual(select('newest'),[0,3,2,1])
  assert.deepEqual(select('oldest'),[2,3,0,1])
  assert.deepEqual(select('unsaved'),[0,1,3])
  assert.deepEqual(select('source','ＴＶｍａｚｅ 2020'),[2])
  assert.deepEqual(select('source'),[0,1,2,3])
  assert.equal(records[0].title,'蓝色海洋')
})

test('收藏与剧集都保留题名、来源页和许可，省略外站图片、摘要和媒体', () => {
  const item = { source: 'tvmaze', title: '海'.repeat(201), url: 'https://www.tvmaze.com/shows/1',
    license: 'CC BY-SA', kind: '剧集', year: '2020', description: '星'.repeat(2000),
    thumbnail: '/api/media/discover/thumbnail/example', streamUrl: 'https://example.org/clip.mp4' }
  const value = resultBookmark(item)
  assert.equal(value.source, 'TVmaze')
  assert.equal(value.license, 'CC BY-SA')
  assert.equal(value.title.length, 200)
  assert.equal(value.description, '2020 · 剧集')
  const expected = { name: 'TVmaze', title: value.title, url: item.url, license: 'CC BY-SA' }
  assert.deepEqual(catalogueSource(item), expected)
  assert.deepEqual(catalogueSource(value), expected)
  assert.equal(matches({ title: '我的资料', tags: [], episodes: [], source: expected }, 'TVMAZE'), true)
})

test('本机目录不提供书签或来源导入，普通书签不会复制备注', () => {
  const fields = { title: '私人链接', url: 'https://example.org/', description: '仅书签可见' }
  const local = { ...fields, source: 'desktop' }
  assert.equal(catalogueSource(local), null)
  assert.equal(resultBookmark(local), null)
  assert.equal(catalogueSource({ ...fields, source: '本机片单' }), null)
  assert.equal(catalogueSource({ ...fields, url: 'http://localhost/' }), null)
  assert.deepEqual(catalogueSource(fields), { name: '手动添加', title: fields.title, url: fields.url, license: '' })
})

test('同名提醒忽略大小写、全角字符与多余空格，编辑时排除本条', () => {
  const works = [{ id: 'a', title: '海上 Moon 03' }]
  assert.equal(sameTitle(works, '  海上  moon ０３ '), works[0])
  assert.equal(sameTitle(works, '海上 Moon 03', 'a'), undefined)
  assert.equal(sameTitle(works, '星环'), undefined)
})

test('安卓原生选择器上限独立于普通浏览器的账号配额', () => {
  const file = { name: 'clip.mp4', size: 256 * 1024 ** 2 }
  const quota = { maxFileBytes: 1024 ** 3 }
  assert.equal(fileProblem(file, quota, true), '')
  file.size++
  assert.match(fileProblem(file, quota, true), /256 MiB/)
  assert.equal(fileProblem(file, quota), '')
})

test('500 集选集器最多挂载一组，末页和空列表边界稳定', () => {
  const episodes = Array.from({ length: 500 }, (_, i) => i + 1)
  const first = episodeWindow(episodes, 1)
  assert.equal(first.items.length, 24)
  assert.equal(first.pages, 21)
  assert.equal(episodeWindow(episodes, 2).items[0], 25)
  assert.deepEqual(episodeWindow(episodes, 999).items, episodes.slice(480))
  assert.deepEqual(episodeWindow([], 2), { current: 1, pages: 1, start: 0, items: [] })
})

test('上传按剧集进行排队，暂停、失败与移除中的前集拦住同剧后续', () => {
  const rows = [
    { seriesId: 'a', key: 1, status: 'paused' }, { seriesId: 'a', key: 2, status: 'queued' },
    { seriesId: 'b', key: 3, status: 'queued' }, { seriesId: 'a', key: 4, status: 'queued' }
  ]
  for (const status of ['paused', 'failed', 'cancelling']) {
    rows[0].status = status
    const { next, blocked } = transferPlan(rows)
    assert.equal(next.key, 3)
    assert.deepEqual([...blocked], [2,4])
  }
  rows[0].status = 'queued'
  assert.equal(transferPlan(rows).next.key, 1)
  assert.equal(transferPlan(rows.slice(1)).next.key, 2)
  rows[0].status = rows[2].status = 'paused'
  assert.equal(transferPlan(rows).next, null)
})

function proofFor(bytes, offset) {
  const hashes = []
  for (let i = 0; i < offset; i += proofBlockBytes) {
    hashes.push(createHash('sha256').update(bytes.subarray(i, Math.min(i + proofBlockBytes, offset))).digest('hex'))
  }
  return { offset, blockBytes: proofBlockBytes, hashes }
}

test('按 4 MiB 依次核对所有已传字节，识别头、中、尾改动和截断的末块', async () => {
  const content = Buffer.alloc(proofBlockBytes * 2 + 129, 42)
  const file = new File([content], '影像.mp4')
  const offset = content.length - 17
  const state = { bytes: file.size, filename: file.name, offset, proof: proofFor(content, offset) }
  const progress = []
  await verifyResumeFile(file, state, { onProgress: (n,total) => { assert.equal(total,offset); progress.push(n) } })
  assert.deepEqual(progress, [0, proofBlockBytes, 2 * proofBlockBytes, offset])
  await verifyResumeFile(file, { ...state, offset: 0, proof: undefined })
  await verifyResumeFile(file, { ...state, offset: 2048, proof: proofFor(content, 2048) })
  for (const index of [0, proofBlockBytes + 11000, offset - 1]) {
    content[index]++
    await assert.rejects(verifyResumeFile(new File([content], file.name), state), /同名文件/)
    content[index]--
  }
  for (const proof of [null, { ...state.proof, offset: 3 }, { ...state.proof, hashes: [] }, { ...state.proof, blockBytes: 1 }]) {
    await assert.rejects(verifyResumeFile(file, { ...state, proof }), /核对/)
  }
  await assert.rejects(verifyResumeFile(new File([content], '另一个.mp4'), state), /文件名/)
})

test('大文件核对可以暂停，不继续读取后续分块', async () => {
  const bytes = Buffer.alloc(proofBlockBytes + 1024)
  const file = new File([bytes], '续传.mp4')
  const state = { bytes: file.size, filename: file.name, offset: file.size, proof: proofFor(bytes, file.size) }
  const controller = new AbortController()
  const calls = []
  await assert.rejects(verifyResumeFile(file, state, {
    signal: controller.signal,
    onProgress(n) { calls.push(n); if (n > 0) controller.abort() }
  }), { name: 'AbortError' })
  assert.deepEqual(calls, [0, proofBlockBytes])
})

test('自动处理 UTF-8、UTF-16 BOM、GB18030 和手选 Big5', () => {
  for (const bytes of [Buffer.from('字幕'), Buffer.from('\uFEFF字幕','utf16le'), Buffer.from('\uFEFF字幕','utf16le').swap16()]) {
    assert.equal(decodeSubtitles(bytes).text, '字幕')
  }
  assert.deepEqual(decodeSubtitles(Uint8Array.of(0xd6,0xd0,0xce,0xc4)), { text: '中文', encoding: 'gb18030' })
  assert.equal(decodeSubtitles(Uint8Array.of(0xa4,0xa4,0xa4,0xe5), 'big5').text, '中文')
  assert.throws(() => decodeSubtitles(Uint8Array.of(65,0,66)), /二进制/)
  assert.throws(() => decodeSubtitles(new ArrayBuffer(MAX_SUBTITLE_BYTES + 1)), /2 MB/)
  assert.throws(() => decodeSubtitles(new ArrayBuffer(0)), /非空/)
})

test('SRT 毫秒、无序与重叠时间轴、无效区间、双语行', () => {
  const text = ['1','00:01:02,345 --> 00:01:06,700','<i>海浪</i>','Ocean','',
    '2','00:01:00,2 --> 00:01:04,3','较早的一句','',
    '3','00:01:10,000 --> 00:01:03,000','无效'].join('\r\n')
  const result = parseSubtitles(text, 'test.SRT')
  assert.equal(result.skipped, 1)
  assert.deepEqual(result.cues, [
    { start: 60200, end: 64300, text: '较早的一句' },
    { start: 62345, end: 66700, text: '海浪\nOcean' }
  ])
})

test('WebVTT 只保留有效时间与纯文本，输入标记和样式不执行', () => {
  const text = ['WEBVTT - 本机字幕','','STYLE','::cue { color: red; }','','NOTE 跳过','说明','',
    'one','00:00.200 --> 00:06.000 align:end','<v 旁白><b>潮汐</b></v> &amp; &lt;script&gt;<img src=x>'].join('\n')
  const { cues } = parseSubtitles(text, 'test.vtt')
  assert.deepEqual(cues, [{ start: 200, end: 6000, text: '潮汐 & <script><img src=x>' }])
  const vtt = composeVtt(cues, 1000)
  assert.match(vtt, /00:00:01\.200 --> 00:00:07\.000/)
  assert.ok(vtt.includes('潮汐 &amp; &lt;script&gt;&lt;img src=x&gt;'))
  assert.doesNotMatch(vtt, /STYLE|<img|<script|align:end/)
})

test('负偏移裁掉过期字幕并截断跨零区间', () => {
  const cues = [{ start: 100, end: 200, text: '过期' }, { start: 400, end: 5050, text: '有效' }]
  const output = composeVtt(cues, -500)
  assert.doesNotMatch(output, /过期/)
  assert.match(output, /00:00:00\.000 --> 00:00:04\.550\n有效/)
  assert.throws(() => composeVtt(cues, 600001), /600/)
  assert.throws(() => composeVtt(cues, -4.5), /600/)
})

test('字幕类型、时钟范围、文件结构和最大条数校验', () => {
  assert.throws(() => parseSubtitles('00:00.000 --> 00:02.000\nhello', 'a.vtt'), /标头/)
  assert.throws(() => parseSubtitles('字幕', 'a.txt'), /支持/)
  assert.throws(() => parseSubtitles('00:70:00,000 --> 00:70:01,000\n无效', 'a.srt'), /没有可用/)
  assert.throws(() => parseSubtitles('00:00:00,000 --> 00:00:01,000\n一\n\n'.repeat(20001), 'a.srt'), /20,000/)
})

test('每行时间码可乱序、跨小时或用全角数字，不能跳到片尾外', () => {
  const original = '简介。\r\n1:02:03 第三段\r\n00:00 第一段\r\n０１：０３ 第二段 Ａ\r\n01:03 重复时间\r\n62:04 片尾外\r\n1984 年的夏天'
  const { chapters, text, excluded } = chapterSheet(original, 3724)
  assert.deepEqual(chapters, [
    { start:0, title:'第一段', end:63 },
    { start:63, title:'第二段 Ａ', end:3723 },
    { start:3723, title:'第三段', end:3724 }
  ])
  assert.equal(excluded, 2)
  assert.equal(text, '简介。\n01:03 重复时间\n62:04 片尾外\n1984 年的夏天')
  assert.equal(chapterAt(chapters, 62.99), chapters[0])
  assert.equal(chapterAt(chapters, 63), chapters[1])
  assert.equal(chapterAt(chapters, -1), null)
  assert.equal(chapterAt(chapters, NaN), null)
})

test('普通描述保留，章名是纯文本，有效时长来自当前播放媒体', () => {
  const notes = '8:99 时间错误\n00:03\n9:02:73 时间错误\n01:60:03 无效分钟\n片名 1:05 预告\n1:05紧连'
  const raw = notes+'\n0:01 <b>开场</b>'
  assert.deepEqual(chapterSheet(raw, 0), {text:notes, chapters:[{start:1, title:'<b>开场</b>', end:null}], excluded:0})
  assert.deepEqual(chapterSheet(raw, .9), {text:raw, chapters:[], excluded:1})
  assert.deepEqual(chapterSheet(null, 12), {text:'', chapters:[], excluded:0})
  for (const ep of reel.episodes) {
    const { chapters } = chapterSheet(ep.description, ep.duration)
    assert.equal(chapters.length,3)
    assert.equal(chapters.at(-1).end, ep.duration)
    assert.equal(chapters.every(c => validLoop(c.start,c.end,ep.duration)),true)
  }
})

test('区间复读拒绝反向区间、过短的区间和未知时长', () => {
  assert.equal(validLoop(4,5,5), true)
  assert.equal(validLoop(3.2,5.5,18), true)
  for (const args of [[1,0,5],[0,.99,4],[0,1,0],[0,6,5],[-1,3,5],[0,null,3],[1,3,Infinity],[0,'2',5],[NaN,3,6]]) {
    assert.equal(validLoop(...args), false)
  }
})
