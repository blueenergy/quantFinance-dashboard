import { describe, expect, it } from 'vitest'
import {
  historySideChipClass,
  normalizeTradeHistoryRows,
  stockTradeActionTitle,
} from '../features/portfolio/stockActions.js'

describe('stock action helpers', () => {
  it('formats stock action titles', () => {
    expect(stockTradeActionTitle('600114.SH', 'buy')).toBe('买入 600114.SH')
    expect(stockTradeActionTitle('000001', 'sell')).toBe('卖出 000001.SZ')
  })

  it('normalizes history rows into display fields', () => {
    const rows = normalizeTradeHistoryRows([
      {
        order_id: 'o1',
        side: 'buy',
        status: 'filled',
        filled_size: 200,
        filled_price: 12.5,
        execution_time: '2026-12-25 10:30:00',
        strategy: 'manual',
      },
      {
        order_id: 'o2',
        action: 'SELL',
        status: 'cancelled',
        quantity: 100,
        avg_price: 11.8,
        timestamp: 1766500000,
      },
    ])

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      side: 'BUY',
      sideLabel: '买入',
      statusLabel: '已成交',
      filledSize: 200,
      filledPrice: 12.5,
      timeLabel: '2026-12-25 10:30:00',
    })
    expect(rows[1]).toMatchObject({ side: 'SELL', sideLabel: '卖出', statusLabel: '已撤单' })
    expect(historySideChipClass(rows[0])).toBe('chip-up')
    expect(historySideChipClass(rows[1])).toBe('chip-down')
    expect(normalizeTradeHistoryRows(null)).toEqual([])
  })
})
