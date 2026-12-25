/** Pure helpers for the mobile market briefing pages (unit-tested). */
import {
  fmtDateLabel,
  fmtMoney,
  fmtNumber,
  fmtPercent,
  fmtSignedNumber,
  isFiniteNumber,
  projectSeriesPoints,
} from '../../utils/format.js'

export const BRIEF_ENTRY_MODULE_KEYS = [
  'spectrum',
  'realtime-spectrum',
  'limit-up-ladder',
  'market-intraday',
  'global-market-brief',
  'market-insights',
  'market-events',
  'market-stats',
]

/** null/undefined = policy not loaded yet → fail open; backend still guards. */
export function moduleAllows(visibleModuleKeys, keys) {
  if (!Array.isArray(visibleModuleKeys)) return true
  if (!Array.isArray(keys) || !keys.length) return true
  const allowed = new Set(visibleModuleKeys)
  return keys.some((key) => allowed.has(key))
}

export function toneChipClass(text) {
  const value = String(text ?? '')
  if (/乐观|偏多|贪婪|强势|修复|亢奋/.test(value)) return 'chip-up'
  if (/谨慎|悲观|恐慌|退潮|弱势|偏空/.test(value)) return 'chip-down'
  if (/中性|分化|震荡/.test(value)) return 'chip-warn'
  return ''
}

/** Yang spectrum is 0..1 from the backend; render as a percent. */
export function fmtYangPercent(value, digits = 1) {
  if (!isFiniteNumber(value)) return '-'
  return fmtPercent(Number(value) * 100, digits)
}

/** Fraction (0.0345) → "3.5%". */
export function fmtFractionPercent(value, digits = 1) {
  if (!isFiniteNumber(value)) return '-'
  return fmtPercent(Number(value) * 100, digits)
}

export function fmtDeltaPp(value, digits = 1) {
  if (!isFiniteNumber(value)) return '-'
  return `${fmtSignedNumber(value, digits)}pp`
}

export function fmtScore(value, digits = 1) {
  if (!isFiniteNumber(value)) return '-'
  return fmtNumber(value, digits)
}

/** Large CNY amount: 万亿 above 1e12, otherwise 万/亿 via fmtMoney. */
export function fmtMoneySmart(value, digits = 2) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  if (Math.abs(n) >= 1e12) return `${(n / 1e12).toFixed(digits)} 万亿`
  return fmtMoney(n)
}

export function fmtSignedMoneySmart(value, digits = 2) {
  if (!isFiniteNumber(value)) return '-'
  const n = Number(value)
  const sign = n > 0 ? '+' : ''
  return `${sign}${fmtMoneySmart(n, digits)}`
}

/** "1504" / "092500" / "202612251504" / "09:35" → "HH:MM". */
export function fmtClock(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return '-'
  if (text.includes(':')) return text.slice(0, 5)
  const digits = text.replace(/\D/g, '')
  if (!digits) return text
  if (digits.length >= 12) return `${digits.slice(8, 10)}:${digits.slice(10, 12)}`
  const six = digits.length === 5 ? digits.padStart(6, '0') : digits
  if (six.length >= 6) return `${six.slice(0, 2)}:${six.slice(2, 4)}`
  const four = digits.padStart(4, '0')
  return `${four.slice(0, 2)}:${four.slice(2, 4)}`
}

export function fmtSnapshotLabel(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return '-'
  const digits = text.replace(/\D/g, '')
  if (digits.length >= 12) {
    return `${digits.slice(4, 6)}-${digits.slice(6, 8)} ${digits.slice(8, 10)}:${digits.slice(10, 12)}`
  }
  if (digits.length === 8) return fmtDateLabel(digits)
  return fmtClock(text)
}

export function fmtDisplayDate(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return '-'
  const digits = text.replace(/\D/g, '')
  if (digits.length >= 8) return fmtDateLabel(digits.slice(0, 8))
  return fmtDateLabel(text)
}

export function importanceStars(value) {
  const count = isFiniteNumber(value)
    ? Math.max(1, Math.min(5, Math.round(Number(value))))
    : 3
  return '★'.repeat(count)
}

/** Event ISO timestamp → Asia/Shanghai display parts. */
export function eventParts(eventTime) {
  const raw = String(eventTime ?? '').trim()
  if (!raw) return { dateKey: '', dayLabel: '待定', timeLabel: '', weekday: '' }
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return { dateKey: '', dayLabel: '待定', timeLabel: raw, weekday: '' }
  }
  try {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const map = {}
    for (const part of parts) map[part.type] = part.value
    const dateKey = `${map.year}-${map.month}-${map.day}`
    return {
      dateKey,
      dayLabel: `${map.month}-${map.day}${map.weekday ? ` ${map.weekday}` : ''}`,
      timeLabel: `${map.hour}:${map.minute}`,
      weekday: map.weekday || '',
    }
  } catch {
    return { dateKey: raw.slice(0, 10), dayLabel: raw.slice(5, 10), timeLabel: raw.slice(11, 16), weekday: '' }
  }
}

export function groupEventsByDay(events) {
  const groups = new Map()
  for (const event of Array.isArray(events) ? events : []) {
    if (!event) continue
    const parts = eventParts(event.event_time)
    const key = parts.dateKey || 'unknown'
    if (!groups.has(key)) {
      groups.set(key, {
        dateKey: key,
        dayLabel: parts.dateKey ? parts.dayLabel : '待定',
        items: [],
      })
    }
    groups.get(key).items.push({ ...event, timeLabel: parts.timeLabel })
  }
  return Array.from(groups.values())
    .sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)))
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) =>
        String(a.event_time || '').localeCompare(String(b.event_time || '')),
      ),
    }))
}

const KNOWN_METRIC_LABELS = [
  ['forecast', '预测'],
  ['previous', '前值'],
  ['actual', '实际'],
  ['revised', '修正'],
  ['release_mktcap', '解禁市值'],
]

export function eventMetricRows(metrics) {
  if (!metrics || typeof metrics !== 'object') return []
  const rows = []
  const used = new Set()
  for (const [key, label] of KNOWN_METRIC_LABELS) {
    const value = metrics[key]
    if (value === null || value === undefined || value === '') continue
    used.add(key)
    rows.push({
      key,
      label,
      value: key === 'release_mktcap' ? fmtMoneySmart(value) : String(value),
    })
  }
  for (const [key, value] of Object.entries(metrics)) {
    if (used.has(key) || value === null || value === undefined || value === '') continue
    if (typeof value === 'object') continue
    rows.push({ key, label: key, value: String(value) })
  }
  return rows
}

export function eventBriefText(event) {
  if (!event) return ''
  if (typeof event.brief === 'string' && event.brief.trim()) return event.brief.trim()
  for (const key of ['llm_brief', 'llm_brief_post']) {
    const raw = event[key]
    if (typeof raw === 'string' && raw.trim()) return raw.trim()
    if (raw && typeof raw === 'object') {
      const text = raw.summary || raw.text || raw.brief || raw.content || ''
      if (String(text).trim()) return String(text).trim()
    }
  }
  return ''
}

export function buildSparkline(values, { width = 320, height = 56, pad = 4, min = null, max = null } = {}) {
  if (!Array.isArray(values) || !values.length) return null
  const mapped = values.map((value) => (isFiniteNumber(value) ? Number(value) : null))
  const numeric = mapped.filter((value) => value !== null)
  if (!numeric.length) return null
  const lo = isFiniteNumber(min) ? Number(min) : Math.min(...numeric)
  const hi = isFiniteNumber(max) ? Number(max) : Math.max(...numeric)
  const points = projectSeriesPoints(mapped, { width, height, pad, min: lo, max: hi })
  if (!points.length) return null
  return {
    width,
    height,
    min: lo,
    max: hi,
    last: numeric[numeric.length - 1],
    points,
    polyline: points.map((point) => `${point.x},${point.y}`).join(' '),
  }
}
