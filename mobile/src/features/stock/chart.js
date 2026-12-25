/** Pure SVG chart projections for the stock detail page (unit-tested). */
import { isFiniteNumber, projectSeriesPoints } from '../../utils/format.js'

export const INTRADAY_CHART_W = 320
export const INTRADAY_CHART_H = 120
export const DAILY_CHART_W = 320
export const DAILY_CHART_H = 150

/**
 * Project intraday price + average lines against a shared y-range that always
 * includes pre_close (so the previous close reference line is visible).
 */
export function buildIntradayChart(
  bars,
  preClose,
  { width = INTRADAY_CHART_W, height = INTRADAY_CHART_H, pad = 8 } = {},
) {
  const list = Array.isArray(bars) ? bars : []
  const prices = list.map((bar) => (isFiniteNumber(bar?.price) ? Number(bar.price) : null))
  const avgs = list.map((bar) => (isFiniteNumber(bar?.avg) ? Number(bar.avg) : null))
  const all = [...prices, ...avgs].filter((value) => value !== null)
  if (!all.length) return null

  const pre = isFiniteNumber(preClose) ? Number(preClose) : null
  let min = Math.min(...all)
  let max = Math.max(...all)
  if (pre !== null) {
    min = Math.min(min, pre)
    max = Math.max(max, pre)
  }
  if (max === min) {
    const delta = Math.abs(max) * 0.01 || 0.01
    max += delta
    min -= delta
  }

  const span = max - min
  const opts = { width, height, pad, min, max }
  const pricePoints = projectSeriesPoints(prices, opts)
  const avgPoints = projectSeriesPoints(avgs, opts)
  const yFor = (value) =>
    Number((height - pad - ((value - min) * (height - pad * 2)) / span).toFixed(1))
  const last = [...prices].reverse().find((value) => value !== null) ?? null

  return {
    price: pricePoints.map((point) => `${point.x},${point.y}`).join(' '),
    avg: avgPoints.map((point) => `${point.x},${point.y}`).join(' '),
    preY: pre !== null ? yFor(pre) : null,
    min,
    max,
    last,
    preClose: pre,
    pricePoints,
    avgPoints,
  }
}

/**
 * Build candlesticks from /api/kline-series rows (oldest -> newest expected,
 * but rows are sorted defensively). Keeps the latest `limit` bars.
 */
export function buildDailyCandles(
  rows,
  { width = DAILY_CHART_W, height = DAILY_CHART_H, pad = 10, limit = 60 } = {},
) {
  const cleaned = (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      trade_date: String(row?.trade_date ?? ''),
      open: Number(row?.open),
      high: Number(row?.high),
      low: Number(row?.low),
      close: Number(row?.close),
    }))
    .filter(
      (row) =>
        Number.isFinite(row.open) &&
        Number.isFinite(row.high) &&
        Number.isFinite(row.low) &&
        Number.isFinite(row.close),
    )
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date))
    .slice(-limit)
  if (!cleaned.length) return null

  let min = Math.min(...cleaned.map((row) => row.low))
  let max = Math.max(...cleaned.map((row) => row.high))
  if (max === min) {
    const delta = Math.abs(max) * 0.01 || 0.01
    max += delta
    min -= delta
  }

  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const span = max - min
  const step = innerW / cleaned.length
  const bodyW = Math.max(1.5, Math.min(8, step * 0.62))
  const yFor = (value) =>
    Number((height - pad - ((value - min) * innerH) / span).toFixed(1))

  const candles = cleaned.map((row, index) => {
    const x = Number((pad + step * (index + 0.5)).toFixed(1))
    const openY = yFor(row.open)
    const closeY = yFor(row.close)
    return {
      ...row,
      x,
      openY,
      closeY,
      highY: yFor(row.high),
      lowY: yFor(row.low),
      top: Math.min(openY, closeY),
      bottom: Math.max(openY, closeY),
      up: row.close >= row.open,
    }
  })

  return {
    candles,
    min,
    max,
    bodyW,
    width,
    height,
    startDate: cleaned[0].trade_date,
    endDate: cleaned[cleaned.length - 1].trade_date,
  }
}
