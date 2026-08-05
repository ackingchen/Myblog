const timestampPattern = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g

function lyricTime(minutes, seconds, fraction) {
  const minuteValue = Number(minutes)
  const secondValue = Number(seconds)
  if (!Number.isFinite(minuteValue) || !Number.isFinite(secondValue) || secondValue >= 60) return null

  const milliseconds = fraction ? Number(String(fraction).padEnd(3, '0').slice(0, 3)) : 0
  return minuteValue * 60 + secondValue + milliseconds / 1000
}

export function parseTimedLyrics(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return []

  const lines = []
  for (const sourceLine of raw.split(/\r?\n/)) {
    const timestamps = [...sourceLine.matchAll(timestampPattern)]
    const text = sourceLine.replace(timestampPattern, '').trim()
    if (!timestamps.length || !text) continue

    for (const [, minutes, seconds, fraction] of timestamps) {
      const time = lyricTime(minutes, seconds, fraction)
      if (time === null) continue
      lines.push({ time, text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}
