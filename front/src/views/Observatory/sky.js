import {
  Body, Equator, Horizon, HorizonFromVector, Illumination, MakeTime, MoonPhase, Observer,
  RotateVector, Rotation_EQJ_HOR, Rotation_GAL_EQJ, Spherical, VectorFromSphere
} from 'astronomy-engine'
import { starNames, edgesOf, patterns } from './patterns.js'

// Approximate city centres, at sea level. Never request or persist device location.
export const ports = [
  ['厦门', 24.48, 118.09], ['上海', 31.23, 121.47], ['北京', 39.90, 116.41],
  ['青岛', 36.07, 120.38], ['香港', 22.32, 114.17], ['广州', 23.13, 113.26],
  ['成都', 30.57, 104.07], ['三亚', 18.25, 109.51], ['乌鲁木齐', 43.83, 87.62],
  ['新加坡', 1.35, 103.82], ['珀斯', -31.95, 115.86]
].map(([name, lat, lon]) => ({ name, lat, lon }))

const planets = [
  [Body.Moon, '月亮'], [Body.Sun, '太阳'], [Body.Mercury, '水星'], [Body.Venus, '金星'],
  [Body.Mars, '火星'], [Body.Jupiter, '木星'], [Body.Saturn, '土星']
]
const rad = Math.PI / 180
const minute = 60_000
const offset = 480 * minute
const epoch = MakeTime(new Date('2000-01-01T12:00Z'))
const allEdges = patterns.flatMap(p => edgesOf(p))
const galactic = Rotation_GAL_EQJ()
const equator = Array.from({ length: 181 }, (_, i) =>
  RotateVector(galactic, VectorFromSphere(new Spherical(0, i * 2, 1), epoch)))

// UTC+8 throughout (also when the device is in a different time zone).
export const firstDay = '2000-01-01'
export const lastDay = '2100-12-31'
export const firstMinute = at(firstDay, 0)
export const lastMinute = at(lastDay, 1439)

export function at(day, minutes) {
  return Date.parse(day + 'T00:00:00+08:00') + minutes * minute
}

export function fields(ms) {
  const clock = new Date(ms + offset)
  const iso = clock.toISOString()
  return {
    day: iso.slice(0, 10), time: iso.slice(11, 16),
    minutes: clock.getUTCHours() * 60 + clock.getUTCMinutes()
  }
}

export function parseMoment(day, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const ms = Date.parse(day + 'T' + time + ':00+08:00')
  return ms >= firstMinute && ms <= lastMinute && fields(ms).day === day ? ms : null
}

export function clockMinute(ms) {
  return Math.max(firstMinute, Math.min(lastMinute, Math.floor(ms / minute) * minute))
}

export function direction(azimuth) {
  return ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(azimuth / 45) % 8]
}

// Zenith in the middle and east to the left, like holding a chart overhead.
// Radial distance is angular distance from the zenith, in units of 90°.
export function project(altitude, azimuth) {
  const r = (90 - altitude) / 90
  return { x: -r * Math.sin(azimuth * rad), y: -r * Math.cos(azimuth * rad) }
}

export function catalogue(rows) {
  // The HYG positions are in the J2000 mean equatorial frame. A single
  // date-dependent rotation handles precession, nutation and site orientation.
  return rows.map(([id, ra, dec, magnitude, color, parsecs]) => ({
    id, name: starNames[id] || 'HIP ' + id, named: !!starNames[id],
    kind: '恒星', magnitude, color, lightYears: parsecs ? parsecs * 3.26156 : null,
    vector: VectorFromSphere(new Spherical(dec, 15 * ra, 1), epoch)
  }))
}

function stellarPosition(star, rotation) {
  const { lat, lon } = HorizonFromVector(RotateVector(rotation, star.vector), 'normal')
  return { ...star, altitude: lat, azimuth: lon, ...project(lat, lon) }
}

function solarPosition(id, time, site) {
  const { ra, dec } = Equator(id, time, site, true, true)
  return Horizon(time, site, ra, dec, 'normal')
}

function solarBody([id, name], time, site) {
  const { altitude, azimuth } = solarPosition(id, time, site)
  const { mag, phase_fraction } = Illumination(id, time)
  return {
    id, name, kind: id === Body.Moon ? '卫星' : id === Body.Sun ? '恒星' : '行星',
    magnitude: mag, altitude, azimuth, ...project(altitude, azimuth),
    fraction: phase_fraction, phase: id === Body.Moon ? MoonPhase(time) : undefined
  }
}

export function observe(stars, port, ms) {
  const site = new Observer(port.lat, port.lon, 0)
  const time = MakeTime(new Date(ms))
  const rotate = Rotation_EQJ_HOR(time, site)
  const bodies = planets.map(body => solarBody(body, time, site))
  const byId = new Map(bodies.map(body => [body.id, body]))
  const points = []
  for (const star of stars) {
    const point = stellarPosition(star, rotate)
    byId.set(star.id, point)
    if (point.altitude >= 0) points.push(point)
  }
  const sun = byId.get('Sun')
  const status = sun.altitude >= 0 ? '白昼' : sun.altitude >= -18 ? '晨昏' : '星夜'
  const lines = allEdges
    .map(([a, b]) => [byId.get(a), byId.get(b)])
    .filter(([a, b]) => a?.altitude >= 0 && b?.altitude >= 0)
  const galaxy = equator.map(vector => {
    const { lat, lon } = HorizonFromVector(RotateVector(rotate, vector), 'normal')
    return lat > -15 ? project(lat, lon) : null
  })
  return { points, bodies, byId, lines, galaxy, status, sun, moon: byId.get('Moon') }
}

export function dailyPath(target, port, day) {
  const site = new Observer(port.lat, port.lon, 0)
  const start = at(day, 0)
  return Array.from({ length: 97 }, (_, i) => {
    const time = MakeTime(new Date(start + i * 15 * minute))
    return target.vector
      ? stellarPosition(target, Rotation_EQJ_HOR(time, site)).altitude
      : solarPosition(target.id, time, site).altitude
  })
}

export function phaseName(angle) {
  // Only label the short intervals immediately around a quarter as such.
  if (angle < 6 || angle >= 354) return '新月前后'
  if (angle < 84) return '娥眉月'
  if (angle < 96) return '上弦前后'
  if (angle < 174) return '盈凸月'
  if (angle < 186) return '满月前后'
  if (angle < 264) return '亏凸月'
  return angle < 276 ? '下弦前后' : '残月'
}

// Crop a real chart around one figure, preserving all relative positions and
// including its surrounding sky. No invented stars are added for the game.
export function makeTour(stars, pattern, year) {
  const port = ports.find(city => city.name === pattern.city)
  const ms = at(year + '-' + pattern.night, 21 * 60)
  const sky = observe(stars, port, ms)
  const members = pattern.members.map(id => sky.byId.get(id))
  const xs = members.map(s => s.x)
  const ys = members.map(s => s.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const zoom = .70 / Math.max(...members.map(s => Math.hypot(s.x - cx, s.y - cy)))
  const crop = s => ({ ...s, x: (s.x - cx) * zoom, y: (s.y - cy) * zoom })
  const points = sky.points.map(crop).filter(s => Math.hypot(s.x, s.y) < 1)
  const targets = members.map(crop)
  // Mix in nearby bright stars with enough physical separation for touch.
  const choices = targets.slice()
  for (const point of points) {
    if (choices.length >= targets.length + 3) break
    if (Math.hypot(point.x, point.y) <= .8 &&
        choices.every(s => Math.hypot(point.x - s.x, point.y - s.y) >= .32)) {
      choices.push(point)
    }
  }
  choices.sort((a, b) => a.y - b.y)
  return { ...pattern, year, port, ms, zoom, points, targets, choices, sunAltitude: sky.sun.altitude }
}
