import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultLayout, height, ids, position, toCard, width } from '../src/views/Passport/card.js'
import { stampSvg } from '../src/views/Passport/stamps.js'

test('Six distinct, movable stamps initially fit the illustration without obscuring the caption', () => {
  const layout = defaultLayout()
  assert.deepEqual(layout.map(stamp => stamp.id), ids)
  for (const stamp of layout) {
    assert.deepEqual(position(stamp, {}), stamp)
    assert.ok(stamp.y + stamp.size / 2 <= 811)
    for (const other of layout.filter(item => item !== stamp)) {
      assert.ok(Math.hypot(stamp.x - other.x, stamp.y - other.y) > stamp.size)
    }
  }
  const placed = position(layout[0], { x: 230.8, y: 258.1, visible: false })
  assert.deepEqual([placed.x, placed.y, placed.visible], [231, 258, false])
  assert.deepEqual(layout, defaultLayout(), 'undo must keep a pristine snapshot')
})

test('All rotated corners stay at least 16 print pixels from a cut edge even after resizing', () => {
  const piece = defaultLayout()[0]
  for (const size of [-20, 184, 224, 264, 304, 344, 940]) {
    for (let angle = -745; angle < 745; angle += 5) {
      for (const x of [-10, width + 42]) for (const y of [-400, height + 10]) {
        const next = position(piece, { x, y, size, angle })
        assert.ok(next.angle >= -180 && next.angle < 180)
        assert.equal((next.angle - angle) / 360 % 1 === 0, true)
        assert.equal(next.size, Math.min(344, Math.max(184, size)))
        const a = next.angle * Math.PI / 180
        for (const dx of [-.5, .5]) for (const dy of [-.5, .5]) {
          const px = next.x + next.size * (dx * Math.cos(a) - dy * Math.sin(a))
          const py = next.y + next.size * (dy * Math.cos(a) + dx * Math.sin(a))
          assert.ok(px >= 16 - 1e-8 && px <= width - 16 + 1e-8 && py >= 16 - 1e-8 && py <= height - 16 + 1e-8)
        }
      }
    }
  }
})

test('Phone, desktop and scrolled stage map the same gesture to the same PNG position', () => {
  for (const w of [296, 320, 390, 745.5, 1440]) {
    const box = { left: 12.5, top: -81.5, width: w, height: w * 2 / 3 }
    const point = toCard({ clientX: box.left + w * .75, clientY: box.top + box.height * .5 }, box)
    assert.ok(Math.abs(point.x - 1215) < 1e-8)
    assert.ok(Math.abs(point.y - 540) < 1e-8)
  }
})

test('Only fixed, self-contained SVG stamps can be printed. The departure stamp is always colored', () => {
  for (const id of ['__proto__', 'constructor', 'arrival" onload="alert(1)', '']) {
    assert.throws(() => stampSvg(id), RangeError)
  }
  for (const id of ids) {
    assert.equal(stampSvg(id, false) === stampSvg(id), id === 'arrival')
    for (const svg of [stampSvg(id), stampSvg(id, false)]) {
      assert.match(svg, /^<svg .*<\/svg>$/)
      assert.doesNotMatch(svg, /href|url\(|on\w+\s*=|<!/i)
      const elements = [...svg.matchAll(/<([\w-]+)/g)]
      assert.ok(elements.every(([, name]) => ['svg', 'path', 'circle', 'g'].includes(name)))
    }
  }
  assert.equal(new Set(ids.map(id => stampSvg(id))).size, 6)
})
