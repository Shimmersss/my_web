import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Refraction } from 'astronomy-engine'
import {
  at, catalogue, clockMinute, dailyPath, direction, fields, firstMinute, lastMinute,
  makeTour, observe, parseMoment, phaseName, ports, project
} from '../src/views/Observatory/sky.js'
import { edgesOf, patterns, starNames } from '../src/views/Observatory/patterns.js'

const data = JSON.parse(readFileSync(new URL('../src/views/Observatory/hyg.json', import.meta.url)))
const stars = catalogue(data.stars)
const xiamen = ports.find(p => p.name === '厦门')
const winter = '2026-12-27'
const close = (actual, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' differs from ' + expected)

test('the bundled HYG data preserves credits, HIP identities, order, units and unknown distances', () => {
  assert.equal(data.license, 'CC BY-SA 4.0')
  assert.match(data.source, /hygdata_v41.csv$/)
  assert.match(data.author, /David Nash/)
  assert.equal(stars.length, 2848)
  const ids = new Set()
  for (const [index, [id, ra, dec, mag, bv, pc]] of data.stars.entries()) {
    assert.ok(Number.isInteger(id) && !ids.has(id))
    ids.add(id)
    assert.ok(ra >= 0 && ra < 24 && Math.abs(dec) <= 90)
    assert.ok(mag <= 5.5 && (!index || mag >= stars[index - 1].magnitude))
    assert.ok(bv == null || Number.isFinite(bv))
    assert.ok(pc == null ? stars[index].lightYears == null : pc > 0 && pc < 100000)
  }
  assert.equal(stars.filter(star => star.named).length, Object.keys(starNames).length)
  assert.equal(stars[0].name, '天狼星')
  close(stars[0].lightYears, 8.6, .02)
})

test('calendar uses UTC+8 independently of host timezone, with leap days and guarded limits', () => {
  assert.equal(at(winter, 1260), Date.parse('2026-12-27T13:00Z'))
  assert.equal(parseMoment('2000-01-01', '00:00'), firstMinute)
  assert.equal(parseMoment('2100-12-31', '23:59'), lastMinute)
  for (const day of ['1999-12-31', '2101-01-01', '2100-02-29', '2026-04-31', '2026-13-01', '']) {
    assert.equal(parseMoment(day, '12:00'), null)
  }
  for (const time of ['00:60', '24:00', '5:00', '', '15:15:59']) assert.equal(parseMoment(winter, time), null)
  const leap = parseMoment('2028-02-29', '23:45')
  assert.deepEqual(fields(leap + 3600000), { day: '2028-03-01', time: '00:45', minutes: 45 })
  assert.equal(clockMinute(leap + 59999), leap)
  assert.equal(clockMinute(firstMinute - 1), firstMinute)
  assert.equal(clockMinute(lastMinute + 1e8), lastMinute)
})

test('the overhead map places north above and east left, with altitude as radial distance', () => {
  for (const [az, label, x, y] of [[0, '北', 0, -1], [90, '东', -1, 0], [180, '南', 0, 1], [270, '西', 1, 0]]) {
    assert.equal(direction(az), label)
    close(project(0, az).x, x)
    close(project(0, az).y, y)
    close(project(45, az).x, x / 2)
    close(project(45, az).y, y / 2)
    close(project(90, az).x, 0)
    close(project(90, az).y, 0)
  }
  assert.equal(direction(359.9), '北')
})

test('solar system coordinates agree with JPL Horizons observations at Xiamen', () => {
  // https://ssd.jpl.nasa.gov/api/horizons.api  OBSERVER, coord@399, GEODETIC,
  // SITE_COORD=118.09,24.48,0  2026-12-27 UT hourly, QUANTITIES=4 (airless).
  // The table does not include the standard refraction used in the visual chart.
  for (const [id, utcHour, az, altitude] of [
    ['Moon', 13, 74.957813, -2.310442], ['Moon', 14, 80.970511, 10.486387],
    ['Moon', 15, 86.787118, 23.556194], ['Sun', 4, 177.365266, 42.146073],
    ['Mercury', 4, 181.577777, 40.726369], ['Venus', 1, 182.345641, 51.314745],
    ['Mars', 21, 208.673541, 74.796349], ['Jupiter', 20, 204.965167, 77.959860],
    ['Saturn', 10, 168.864707, 66.090043]
  ]) {
    const object = observe([], xiamen, Date.UTC(2026, 11, 27, utcHour)).byId.get(id)
    close(object.azimuth, az, .01)
    close(object.altitude, altitude + Refraction('normal', altitude), .01)
  }
})

test('sky reacts to location, local hour and polar day, including altitude curves', () => {
  const time = at(winter, 1260)
  const north = observe(stars, xiamen, time)
  const south = observe(stars, ports.find(p => p.name === '珀斯'), time)
  assert.equal(north.status, '星夜')
  assert.equal(observe(stars, xiamen, at(winter, 720)).status, '白昼')
  const polaris = north.byId.get(11767)
  close(polaris.altitude, xiamen.lat, 1)
  // The engine smoothly tapers its refraction correction below the horizon.
  close(south.byId.get(11767).altitude, -31.95 + Refraction('normal', -31.95), 1)
  assert.ok(north.points.includes(polaris))
  assert.ok(!south.points.includes(south.byId.get(11767)))
  assert.ok(north.lines.flat().every(p => p.altitude >= 0))
  assert.equal(observe(stars, { lat: -90, lon: -180 }, time).status, '白昼')
  assert.equal(observe(stars, { lat: 90, lon: 180 }, time).status, '星夜')
  for (const id of [32349, 'Sun', 'Moon', 'Mercury', 'Saturn']) {
    const target = north.byId.get(id)
    const curve = dailyPath(target, xiamen, winter)
    assert.equal(curve.length, 97)
    assert.ok(curve.every(n => Math.abs(n) <= 90))
    close(curve[84], target.altitude)
    close(curve[88], observe(stars, xiamen, time + 3600000).byId.get(id).altitude)
  }
  assert.ok(north.moon.fraction > .82 && north.moon.fraction < .84)
  assert.equal(phaseName(north.moon.phase), '亏凸月')
  assert.deepEqual([0, 90, 180, 270, 359].map(phaseName), ['新月前后', '上弦前后', '满月前后', '下弦前后', '新月前后'])
})

test('eight star figures have valid edges, including the forked and crossed figures', () => {
  assert.equal(new Set(patterns.map(p => p.key)).size, 8)
  for (const pattern of patterns) {
    const members = new Set(pattern.members)
    assert.equal(members.size, pattern.members.length)
    const edges = edgesOf(pattern)
    assert.deepEqual(new Set(edges.flat()), members)
    for (let count = 0; count < pattern.members.length; count++) {
      const seen = pattern.members.slice(0, count)
      assert.deepEqual(edgesOf(pattern, count), edges.filter(([a, b]) => seen.includes(a) && seen.includes(b)))
    }
  }
  assert.equal(edgesOf(patterns.find(p => p.key === 'cross')).length, 2)
  assert.equal(edgesOf(patterns.find(p => p.key === 'dipper')).length, 7)
})

test('all 808 supported challenge skies contain distinct, playable targets after dark', () => {
  for (let year = 2000; year <= 2100; year++) {
    for (const pattern of patterns) {
      const tour = makeTour(stars, pattern, year)
      assert.ok(tour.sunAltitude < -18)
      assert.deepEqual(tour.targets.map(p => p.id), pattern.members)
      assert.equal(tour.choices.length, tour.targets.length + 3)
      for (const p of tour.targets) {
        assert.ok(p.named && p.altitude > 30 && tour.choices.includes(p))
      }
      for (const [index, p] of tour.choices.entries()) {
        assert.ok(tour.points.some(s => s.id === p.id && s.x === p.x && s.y === p.y))
        assert.ok(Math.hypot(p.x, p.y) <= .8)
        for (const q of tour.choices.slice(0, index)) {
          // Radius at the smallest supported screen is 121px. Buttons are 26px wide.
          assert.ok(121 * Math.hypot(p.x - q.x, p.y - q.y) >= 26)
        }
      }
    }
  }
})
