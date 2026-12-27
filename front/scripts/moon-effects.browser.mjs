// Exercise the actual HTMLCanvasElement implementation without requiring a running application or login.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(new URL('../../backen/package.json', import.meta.url))('playwright-core')
const files = new Map()
for (const name of ['scores', 'paint', 'motifs', 'atmosphere', 'movement', 'projection']) {
  files.set('/' + name + '.js', await readFile(new URL('../src/components/moon/effects/' + name + '.js', import.meta.url)))
}
const server = createServer((req, res) => {
  if (req.method !== 'GET') return res.writeHead(405).end()
  if (req.url === '/') return res.writeHead(200, {'Content-Type':'text/html'}).end('<!doctype html><title>Canvas review</title><canvas width="220" height="330"></canvas>')
  if (!files.has(req.url)) return res.writeHead(404).end()
  res.writeHead(200, {'Content-Type':'text/javascript'}).end(files.get(req.url))
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
let browser
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel:'chrome' })
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  const report = await page.evaluate(async () => {
    const { scores } = await import('/scores.js')
    const { paint } = await import('/paint.js')
    const { project } = await import('/projection.js')
    const canvas = document.querySelector('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently:true })
    const wide = document.createElement('canvas')
    wide.width = 720
    wide.height = 380
    const hall = wide.getContext('2d',{ willReadFrequently:true })
    const onStage = (scene,t) => {
      hall.clearRect(0,0,wide.width,wide.height)
      project(hall,scene,scene.seconds*t,wide.width,wide.height)
      const frame = hall.getImageData(0,0,wide.width,wide.height).data
      let count = 0
      for (let i = 3; i < frame.length; i += 4) if (frame[i] > 9) count++
      return count
    }
    const report = []
    for (const [id, scene] of scores) {
      const pixelCounts = []
      const diffs = []
      const keys = []
      let last, first
      const frame = async (t, contact) => {
        paint(ctx, scene, t, contact)
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        let visible = 0, changed = 0
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] > 12) visible++
          if (last && Math.abs(pixels[i] - last[i]) > 7) changed++
        }
        pixelCounts.push(visible)
        if (last) diffs.push(changed)
        first ??= pixels
        last = pixels
        const signature = await crypto.subtle.digest('SHA-256', pixels)
        keys.push(Array.from(new Uint8Array(signature)).join('-'))
      }
      for (const t of [0, .17, .37, .63, .82, .945]) await frame(scene.seconds * t)
      await frame(scene.seconds * .945, { x:32, y:55, time:scene.seconds * .945 - .3 })
      // Capture just before wrap. Rendering exactly at the duration would sample frame zero twice.
      paint(ctx, scene, scene.seconds * (1 - 1e-7))
      const end = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let seam = 0
      for (let i = 3; i < end.length; i += 4) if (Math.abs(first[i] - end[i]) > 20) seam++
      const stage = Math.min(onStage(scene,.09), onStage(scene,.64))
      report.push({ id, name:scene.label, key:keys[1], frames:new Set(keys).size, seam, stage,
        maxLit:Math.max(...pixelCounts), minLit:Math.min(...pixelCounts), changed:Math.min(...diffs.slice(0,-1)), touch:diffs.at(-1) })
    }
    return report
  })
  assert.equal(report.length, 110)
  const issues = report.filter(r => r.frames !== 7 || r.maxLit < 150 || r.changed < 12 || r.touch < 400 || r.seam > 18 || r.stage < 4)
  assert.deepEqual(issues.map(({key,...info}) => info), [])
  assert.equal(new Set(report.map(r => r.key)).size,110)
  if (process.argv.includes('--details')) console.table(report.map(({key,...info}) => info))
  console.log('PASS 110 unique Canvas programs × six animation frames + touch. Minimum visibly changed pixels:',
    Math.min(...report.map(r=>r.changed)), 'touch:',Math.min(...report.map(r=>r.touch)),
    'max pixels changed across seam:', Math.max(...report.map(r=>r.seam)), 'minimum stage pixels:', Math.min(...report.map(r=>r.stage)))
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
