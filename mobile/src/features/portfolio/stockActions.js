/** Stock-first mobile interactions: action choice and trade history helpers. */

import { normalizeSymbol } from '../stock/symbols.js'

export const STOCK_SIDE_OPTIONS = [
  { value: 'buy', label: '买入', hint: '生成买入交易信号', buttonClass: 'btn-primary' },
  { value: 'sell', label: '卖出', hint: '生成卖出交易信号', buttonClass: 'btn-danger' },
]

export function stockTradeActionTitle(symbol, action) {
  const label = action === 'sell' ? '卖出' : '买入'
  return `${label} ${normalizeSymbol(symbol) || symbol || ''}`.trim()
}

export function normalizeTradeHistoryRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const side = String(row.side || row.action || row.direction || '').toUpperCase()
      const status = String(row.status || '').toLowerCase()
      return {
        ...row,
        side: side === 'BUY' || side === 'SELL' ? side : side || '',
        sideLabel: side === 'BUY' ? '买入' : side === 'SELL' ? '卖出' : side || '-',
        sideClass: side === 'BUY' ? 'up' : side === 'SELL' ? 'down' : 'flat',
        filledSize: Number(
          row.filled_size ?? row.filled_qty ?? row.quantity ?? row.size ?? 0,
        ),
        filledPrice: Number(
          row.filled_price ?? row.avg_price ?? row.price ?? row.target_price ?? 0,
        ),
        timeLabel: String(
          row.execution_time || row.display_time || row.datetime || row.timestamp || '',
        ),
        statusLabel: formatStatus(status),
      }
    })
}

function formatStatus(status) {
  const map = {
    filled: '已成交',
    partial_filled: '部分成交',
    cancelled: '已撤单',
    canceled: '已撤单',
    failed: '失败',
    rejected: '拒绝',
    submitted: '已报',
  }
  return map[status] || status || '-'
}

export function historySideChipClass(row) {
  const side = String(row?.side || '').toUpperCase()
  if (side === 'BUY') return 'chip-up'
  if (side === 'SELL') return 'chip-down'
  return ''
}
