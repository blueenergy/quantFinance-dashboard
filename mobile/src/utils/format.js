/** Pure formatting helpers for the mobile app (unit-tested). */

export function isFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return false
  return Number.isFinite(Number(value))
}

export function fmtNumber(value, digits = 2) {
  if (!isFiniteNumber(value)) return '-'
  return Number(value).toFixed(digits)
}

/** Compact CNY amount: 12345.6 → "1.23 万", 1.2e8 → "1.20 亿". */
export function fmtMoney(value) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const abs = Math.abs(n)
  if (abs >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`
  if (abs >= 1e4) return `${(n / 1e4).toFixed(2)} 万`
  return n.toFixed(2)
}

export function fmtSignedMoney(value) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const sign = n > 0 ? '+' : ''
  return `${sign}${fmtMoney(n)}`
}

/** value is already in percent units (1.23 → "+1.23%"). */
export function fmtPct(value, digits = 2) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(digits)}%`
}

/** Unsigned percent for levels already expressed in percent (18.3 → "18.3%"). */
export function fmtPercent(value, digits = 1) {
  if (!isFiniteNumber(value)) return '-'
  return `${Number(value).toFixed(digits)}%`
}

export function fmtSignedNumber(value, digits = 2) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(digits)}`
}

/** Volume with 万 / 亿 shorthand. */
export function fmtVolume(value) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const abs = Math.abs(n)
  if (abs >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`
  if (abs >= 1e4) return `${(n / 1e4).toFixed(2)} 万`
  return String(Math.round(n))
}

/** A-share convention: red up, green down. */
export function pnlClass(value) {
  if (!isFiniteNumber(value)) return 'flat'
  const n = Number(value)
  if (n > 0) return 'up'
  if (n < 0) return 'down'
  return 'flat'
}

/** YYYYMMDD or YYYY-MM-DD → "YYYY-MM-DD"; anything else passes through. */
export function fmtDateLabel(value) {
  const text = String(value ?? '').trim()
  if (!text) return '-'
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  return text
}

/** unix seconds/ms or ISO string → "MM-DD HH:mm" (local); fallback to text. */
export function fmtTimeLabel(value) {
  if (value === null || value === undefined || value === '') return '-'
  let date = null
  if (typeof value === 'number' || /^\d{10,13}$/.test(String(value))) {
    const n = Number(value)
    date = new Date(n > 1e12 ? n : n * 1000)
  } else if (typeof value === 'string') {
    // Bare server timestamps are already local (Asia/Shanghai) — keep them as-is;
    // only strings carrying an explicit zone get real timezone conversion.
    const normalized = value.includes(' ') && !value.includes('T') ? value.replace(' ', 'T') : value
    const parsed = new Date(normalized)
    date = Number.isNaN(parsed.getTime()) ? null : parsed
  }
  if (!date || Number.isNaN(date.getTime())) return String(value)
  const pad = (x) => String(x).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Signal chips from /market/market-analysis/summary (strings or objects). */
export function summarizeSignal(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'object') {
    const label = value.label || value.name || value.title || value.sector || ''
    const detail = value.value ?? value.text ?? value.summary ?? ''
    return [label, detail].filter((part) => String(part).trim()).join('：')
  }
  return String(value)
}

/**
 * Build a normalized equity series for the SVG sparkline.
 * Drops stale / non-numeric rows, sorts by date, keeps the last `limit` rows.
 */
export function buildEquitySeries(rows, limit = 60) {
  const cleaned = (Array.isArray(rows) ? rows : [])
    .filter((row) => row && !row.is_stale)
    .map((row) => ({
      date: String(row.date || ''),
      value: Number(row.total_asset ?? row.equity),
      is_intraday: Boolean(row.is_intraday),
    }))
    .filter((row) => Number.isFinite(row.value))
    .sort((a, b) => a.date.localeCompare(b.date))
  const trimmed = cleaned.slice(-limit)
  if (!trimmed.length) {
    return { points: [], values: [], min: null, max: null, first: null, last: null, changePct: null }
  }
  const values = trimmed.map((row) => row.value)
  const first = values[0]
  const last = values[values.length - 1]
  return {
    points: trimmed,
    values,
    min: Math.min(...values),
    max: Math.max(...values),
    first,
    last,
    changePct: first ? ((last - first) / first) * 100 : null,
  }
}

/**
 * Project a series into SVG coordinates inside a width×height box.
 * Pure function so the chart logic is unit-tested without a DOM.
 */
export function projectEquityPoints(values, { width = 320, height = 96, pad = 6 } = {}) {
  if (!Array.isArray(values) || !values.length) return []
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  if (values.length === 1) return [{ x: width / 2, y: height / 2 }]
  return values.map((value, index) => ({
    x: Number((pad + (index * innerW) / (values.length - 1)).toFixed(1)),
    y: Number((height - pad - ((value - min) * innerH) / span).toFixed(1)),
  }))
}

/** Multiple: 2.34 → "2.34x". */
export function fmtRatio(value) {
  if (!isFiniteNumber(value)) return '-'
  return `${Number(value).toFixed(2)}x`
}

/**
 * Project a series (possibly with nulls) into SVG coordinates using an
 * explicit or inferred y-range. Null entries are dropped; x keeps the index
 * position so two series with different gaps stay aligned.
 */
export function projectSeriesPoints(
  values,
  { width = 320, height = 96, pad = 6, min = null, max = null } = {},
) {
  if (!Array.isArray(values) || !values.length) return []
  const numeric = values.filter((v) => isFiniteNumber(v)).map(Number)
  if (!numeric.length) return []
  const lo = isFiniteNumber(min) ? Number(min) : Math.min(...numeric)
  const hi = isFiniteNumber(max) ? Number(max) : Math.max(...numeric)
  const span = hi - lo || 1
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const denom = values.length > 1 ? values.length - 1 : 1
  const points = []
  values.forEach((value, index) => {
    if (!isFiniteNumber(value)) return
    points.push({
      x: Number((pad + (index * innerW) / denom).toFixed(1)),
      y: Number((height - pad - ((Number(value) - lo) * innerH) / span).toFixed(1)),
    })
  })
  return points
}

/** Account label: "华鑫 - 8885156549". */
export function formatAccountLabel(account) {
  if (!account) return ''
  return [account.broker, account.account_id].filter(Boolean).join(' - ') || String(account.id || '')
}

/** Positions carry either stock_name or a bare symbol. */
export function positionTitle(position) {
  const name = String(position?.stock_name || position?.name || '').trim()
  const symbol = String(position?.symbol || '').trim()
  return name || symbol || '-'
}
