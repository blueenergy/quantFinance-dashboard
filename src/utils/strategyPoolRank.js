export const STRATEGY_POOL_TABLE_LOOKBACK_DAYS = 30

export function toYyyymmdd(value = new Date()) {
  const dt = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(dt.getTime())) return ''
  const year = dt.getFullYear()
  const month = String(dt.getMonth() + 1).padStart(2, '0')
  const day = String(dt.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

export function shiftYyyymmdd(dateStr, days) {
  const stamp = String(dateStr || '').replace(/-/g, '').slice(0, 8)
  if (!/^\d{8}$/.test(stamp)) return ''
  const dt = new Date(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
  )
  dt.setDate(dt.getDate() + Number(days || 0))
  return toYyyymmdd(dt)
}

export function poolTableRange(
  lookbackDays = STRATEGY_POOL_TABLE_LOOKBACK_DAYS,
  today = toYyyymmdd(),
) {
  return {
    startDate: shiftYyyymmdd(today, -Math.abs(Number(lookbackDays) || 0)),
    endDate: today,
  }
}

export function comparePoolStocks(a, b) {
  const dateCmp = String(b?.date || '').localeCompare(String(a?.date || ''))
  if (dateCmp) return dateCmp
  const symbolCmp = String(a?.symbol || '').localeCompare(String(b?.symbol || ''))
  if (symbolCmp) return symbolCmp
  return String(a?.name || '').localeCompare(String(b?.name || ''))
}

export function rankPoolStocks(stocks) {
  return [...(stocks || [])]
    .sort(comparePoolStocks)
    .map((row, index) => ({ ...row, rank: index + 1 }))
}

export function rankingCaption() {
  return '近 30 日信号 · 默认按信号日倒序（同日按代码）。信号在信号日收盘后产生，最早 T+1 开盘入场；历史窗口收益是信号日前冻结的回测指标，仅供复盘参考，不是预测。'
}
