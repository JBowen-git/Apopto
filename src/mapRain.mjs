export const mapHeight = 520
export const fallDuration = 3500
export const buildDuration = 26000
export const settleDuration = 900
const ridgePadding = 65

// Stagger the streams so the falling letters do not move as a single sheet.
export function rainStart(column) {
  const mixed = Math.imul(column + 1, 0x45d9f3b) >>> 0
  return ((mixed ^ (mixed >>> 16)) >>> 0) % fallDuration
}

// The surface rises overall while neighboring columns form broad mounds and ridges.
export function getSandSurface(column, progress) {
  const t = Math.max(0, Math.min(1, progress))
  const ridge = 33 * Math.sin(column * 0.11) + 19 * Math.sin(column * 0.23 + 1) + 12 * Math.sin(column * 0.055 + 2)
  return (mapHeight + ridgePadding * 2) * (1 - t) - ridgePadding + ridge
}

export function getFallingLetterY(elapsed, column, stream = 0) {
  const sinceStart = elapsed - rainStart(column) - stream * fallDuration / 2
  if (sinceStart < 0 || elapsed >= fallDuration + buildDuration) return null
  const buildProgress = Math.max(0, Math.min(1, (elapsed - fallDuration) / buildDuration))
  const surface = getSandSurface(column, buildProgress)
  const y = (sinceStart % fallDuration) / fallDuration * mapHeight
  return y < surface ? y : null
}

// Light only existing map characters as a stream passes, or as they settle.
export function getCellRainStrength(row, elapsed, startsAt, fallingY) {
  const phase = elapsed - startsAt
  if (phase >= 0) return Math.min(1, phase / settleDuration)
  if (fallingY === null) return 0
  return Math.max(0, 1 - Math.abs(row * 10 + 9 - fallingY) / 12)
}

export function createMapRain(cells) {
  const arrivals = cells.map((cell) => ({
    cell,
    startsAt: fallDuration + getArrivalProgress(cell.x, cell.y * 10 + 9) * buildDuration,
  }))
  const fullTime = Math.max(fallDuration + buildDuration, ...arrivals.map(({ startsAt }) => startsAt + settleDuration))
  return { arrivals, fullTime }
}

function getArrivalProgress(column, y) {
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    if (getSandSurface(column, mid) > y) low = mid
    else high = mid
  }
  return high
}
