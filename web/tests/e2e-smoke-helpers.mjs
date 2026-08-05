export function buildScrollPositions(scrollHeight, viewportHeight) {
  const pageHeight = Math.max(0, Math.floor(Number(scrollHeight) || 0))
  const viewport = Math.max(1, Math.floor(Number(viewportHeight) || 0))
  const maxScroll = Math.max(0, pageHeight - viewport)
  if (maxScroll === 0) return [0]

  const step = Math.max(1, Math.floor(viewport * 0.75))
  const positions = []
  for (let position = 0; position < maxScroll; position += step) positions.push(position)
  if (positions.at(-1) !== maxScroll) positions.push(maxScroll)
  return positions
}

export function createSilentWav({ sampleRate = 8000, seconds = 30 } = {}) {
  const sampleCount = Math.max(1, Math.floor(sampleRate * seconds))
  const dataSize = sampleCount * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataSize, 40)
  return buffer
}
