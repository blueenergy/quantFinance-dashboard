import { parseEquityDate } from './portfolioPerformance'

const DAY_MS = 86400000
const MAX_SPARKLINE_POINTS = 60

/**
 * Calendar days since the lineage's first base date, using the viewer's local
 * calendar day. Returns null when the date is missing or in the future.
 *
 * @param {unknown} firstBaseDate YYYYMMDD (or YYYY-MM-DD)
 * @param {Date} [today]
 */
export function cardDurationDays(firstBaseDate, today = new Date()) {
  const start = parseEquityDate(firstBaseDate)
  if (start == null) return null
  const end = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((end - start) / DAY_MS)
  return days >= 0 ? days : null
}

/** @param {unknown} value */
export function formatCardDate(value) {
  const text = String(value || '').trim()
  if (/^\d{8}$/.test(text)) return `${text.slice(4, 6)}-${text.slice(6, 8)}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text.slice(5, 10)
  return text || '-'
}

function downsample(values, maxPoints) {
  const out = []
  for (let index = 0; index < maxPoints; index += 1) {
    const sourceIndex = Math.round((index * (values.length - 1)) / (maxPoints - 1))
    out.push(values[sourceIndex])
  }
  return out
}

/**
 * Compact SVG geometry for the card sparkline. Equity points are sampled evenly
 * (the shape only needs to be glanceable, not a full chart).
 *
 * @param {Array<{ date?: unknown, equity?: unknown }>} rows
 * @param {{ width?: number, height?: number, padding?: number }} [options]
 */
export function buildEquitySparkline(rows, {
  width = 260,
  height = 44,
  padding = 2,
} = {}) {
  const values = (rows || [])
    .map((row) => Number(row?.equity))
    .filter((value) => Number.isFinite(value) && value > 0)

  if (!values.length) {
    return {
      width,
      height,
      coords: [],
      points: '',
      areaPath: '',
      up: false,
      flat: true,
      first: null,
      last: null,
    }
  }

  const sample = values.length > MAX_SPARKLINE_POINTS
    ? downsample(values, MAX_SPARKLINE_POINTS)
    : values
  const min = Math.min(...sample)
  const max = Math.max(...sample)
  const flat = min === max
  const top = padding
  const bottom = height - padding
  const left = padding
  const right = width - padding
  const yAt = (value) => (flat
    ? (top + bottom) / 2
    : top + ((max - value) / (max - min)) * (bottom - top))

  const coords = sample.map((value, index) => ({
    x: sample.length === 1
      ? (left + right) / 2
      : left + (index * (right - left)) / (sample.length - 1),
    y: yAt(value),
  }))
  const points = coords.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const areaPath = coords.length > 1
    ? `M ${coords[0].x.toFixed(1)},${bottom} `
      + coords.map((point) => `L ${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
      + ` L ${coords[coords.length - 1].x.toFixed(1)},${bottom} Z`
    : ''

  return {
    width,
    height,
    coords,
    points,
    areaPath,
    up: sample[sample.length - 1] >= sample[0],
    flat,
    first: sample[0],
    last: sample[sample.length - 1],
  }
}
