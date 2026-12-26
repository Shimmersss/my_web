// Daily credits and cards use the Beijing calendar, even for travelling readers.
const utcOffset = 8 * 60 * 60 * 1000
const headings = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long'
})

export function stationDay(time = Date.now()) {
  return new Date(Number(time) + utcOffset).toISOString().slice(0, 10)
}

export function dayHeading(day) {
  return headings.format(new Date(day + 'T12:00:00+08:00')).replace('星期', '  星期')
}

export function nextStationDay(time = Date.now()) {
  return Date.parse(stationDay(time) + 'T00:00:00+08:00') + 86400000
}
