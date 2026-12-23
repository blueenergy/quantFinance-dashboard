/**
 * 题材时间线展示辅助（纯函数，便于单测）。
 */

export const STAGE_META = {
  新上榜: { color: '#1e88e5', bg: 'rgba(30,136,229,0.14)' },
  观察: { color: '#7e57c2', bg: 'rgba(126,87,194,0.14)' },
  升温: { color: '#00897b', bg: 'rgba(0,137,123,0.14)' },
  主线: { color: '#e53935', bg: 'rgba(229,57,53,0.14)' },
  拥挤: { color: '#ef6c00', bg: 'rgba(239,108,0,0.16)' },
  退潮: { color: '#78909c', bg: 'rgba(120,144,156,0.16)' },
}

const FALLBACK_STAGE = { color: '#607d8b', bg: 'rgba(96,125,139,0.14)' }

export const WEAK_SAMPLE_MAX = 2

export function isWeakSample(limitUpCount) {
  const n = Number(limitUpCount)
  return Number.isFinite(n) && n > 0 && n <= WEAK_SAMPLE_MAX
}

export function renameLeaderFacts(facts) {
  return (facts || [])
    .filter(Boolean)
    .map((f) => String(f).replace(/^领涨 /, '概念内涨停领涨 '))
}

export function stageStyle(label) {
  return STAGE_META[label] || FALLBACK_STAGE
}

export function formatTradeDate(value) {
  const s = String(value || '')
  if (s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  return s
}

export function shortTradeDate(value) {
  const full = formatTradeDate(value)
  return full.length === 10 ? full.slice(5) : full
}

export function formatClock(value) {
  const s = String(value || '').trim()
  if (!s) return ''
  if (/^\d{4}$/.test(s)) return `${s.slice(0, 2)}:${s.slice(2)}`
  const match = s.match(/(?:^|[T ])(\d{2}):(\d{2})/)
  return match ? `${match[1]}:${match[2]}` : ''
}

/**
 * 每个交易日对应的悬停命中区，返回 { index, x, w, center, trade_date, in_tree }。
 */
export function seriesBands(series, width, pad = 14) {
  const list = series || []
  const n = list.length
  if (!n) return []
  const span = width - pad * 2
  const step = n > 1 ? span / (n - 1) : span
  const bandW = n > 1 ? Math.max(12, step) : span
  return list.map((point, index) => {
    const center = pointX(index, n, width, pad)
    const x = Math.max(0, center - bandW / 2)
    const w = Math.min(width - x, bandW)
    return {
      index,
      x,
      w,
      center,
      trade_date: point?.trade_date || '',
      in_tree: point?.in_tree !== false,
    }
  })
}

/**
 * 时间线里的阶段轨迹：每个进入题材树且有阶段标签的交易日一项。
 */
export function stageSequence(series) {
  const out = []
  ;(series || []).forEach((point, index) => {
    if (!point || point.in_tree === false || !point.stage_label) return
    out.push({
      index,
      trade_date: point.trade_date,
      label: point.stage_label,
      reason: point.stage_reason || '',
    })
  })
  return out
}

function valueRange(series, key) {
  const values = (series || [])
    .map((p) => (p && p[key] != null ? Number(p[key]) : null))
    .filter((v) => v != null && Number.isFinite(v))
  if (!values.length) return { min: 0, max: 1 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  return min === max ? { min, max: max + 1 } : { min, max }
}

function pointX(index, count, width, pad) {
  if (count <= 1) return width / 2
  return pad + (index * (width - pad * 2)) / (count - 1)
}

function pointY(value, range, height, pad) {
  const span = range.max - range.min || 1
  const ratio = (value - range.min) / span
  return height - pad - ratio * (height - pad * 2)
}

/**
 * 折线分段（缺数据处断开）：返回 { segments: [ "x,y x,y" ], dots, range }。
 */
export function seriesGeometry(series, key, width, height, pad = 14) {
  const list = series || []
  const range = valueRange(list, key)
  const segments = []
  const dots = []
  let current = []
  list.forEach((point, index) => {
    const raw = point ? point[key] : null
    if (raw == null || !Number.isFinite(Number(raw))) {
      if (current.length) {
        segments.push(current.join(' '))
        current = []
      }
      return
    }
    const x = pointX(index, list.length, width, pad)
    const y = pointY(Number(raw), range, height, pad)
    current.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    dots.push({
      x,
      y,
      index,
      value: Number(raw),
      trade_date: point.trade_date,
      stage: point.stage_label || '',
      in_tree: point.in_tree !== false,
    })
  })
  if (current.length) segments.push(current.join(' '))
  return { segments, dots, range }
}

/**
 * 柱状图（涨停家数）：缺数据/为 0 不画。
 */
export function barRects(series, key, width, height, pad = 14) {
  const list = series || []
  const values = list.map((p) => (p && p[key] != null ? Number(p[key]) : 0))
  const max = Math.max(1, ...values.filter((v) => Number.isFinite(v)))
  const n = list.length || 1
  const slot = (width - pad * 2) / n
  const barW = Math.max(2, Math.min(10, slot * 0.55))
  const out = []
  list.forEach((point, index) => {
    const raw = point ? point[key] : null
    if (raw == null || !Number.isFinite(Number(raw)) || Number(raw) <= 0) return
    const h = (Number(raw) / max) * (height - pad * 2)
    const cx = n <= 1 ? width / 2 : pad + (index * (width - pad * 2)) / (n - 1)
    out.push({
      x: cx - barW / 2,
      y: height - pad - h,
      w: barW,
      h,
      index,
    })
  })
  return out
}
