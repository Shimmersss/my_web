// Persist the deadline, never the ticking seconds. Background tabs may miss every tick.
export function dayKey(time) {
  return new Date(time).toLocaleDateString('sv-SE')
}

export function createClock(minutes = 25, mode = 'focus', tally = null) {
  return {
    mode, duration: minutes * 60000, phase: 'idle', remaining: minutes * 60000,
    deadline: 0, tally: tally || { day: '', count: 0, minutes: 0 }
  }
}

export function readClock(data) {
  if (!data || !['focus', 'break'].includes(data.mode) ||
      !['idle', 'running', 'paused', 'arrived'].includes(data.phase) ||
      !Number.isInteger(data.duration) || data.duration % 60000 !== 0 || data.duration < 60000 || data.duration > 7200000 ||
      !Number.isInteger(data.remaining) || data.remaining < 0 || data.remaining > data.duration ||
      !Number.isSafeInteger(data.deadline) || (data.phase === 'running' && (data.deadline <= 0 || data.deadline > 8640000000000000)) ||
      (data.phase === 'arrived') !== (data.remaining === 0) ||
      typeof data.tally?.day !== 'string' || !Number.isSafeInteger(data.tally?.count) || data.tally.count < 0 ||
      !Number.isSafeInteger(data.tally?.minutes) || data.tally.minutes < 0) return createClock()
  return data
}

export function remainingMs(clock, now) {
  if (clock.phase !== 'running') return clock.remaining
  return Math.max(0, Math.min(clock.duration, clock.deadline - now))
}

export function settle(clock, now) {
  if (clock.phase !== 'running' || now < clock.deadline) return clock
  const day = dayKey(clock.deadline)
  const tally = { ...clock.tally }
  if (clock.mode === 'focus') {
    tally.count = (tally.day === day ? tally.count : 0) + 1
    tally.minutes = (tally.day === day ? tally.minutes : 0) + clock.duration / 60000
    tally.day = day
  }
  return { ...clock, phase: 'arrived', remaining: 0, tally }
}

export function toggleClock(clock, now) {
  const current = settle(clock, now)
  if (current !== clock) return current
  if (clock.phase === 'running') {
    return { ...clock, phase: 'paused', remaining: remainingMs(clock, now), deadline: 0 }
  }
  const remaining = clock.phase === 'arrived' ? clock.duration : clock.remaining
  return { ...clock, phase: 'running', remaining, deadline: now + remaining }
}

export function clockLabel(ms) {
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
