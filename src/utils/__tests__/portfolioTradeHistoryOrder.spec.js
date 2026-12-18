import { describe, expect, it } from 'vitest'

import { sortTradeHistoryRows } from '../portfolioTradeHistoryOrder.js'

describe('sortTradeHistoryRows', () => {
  it('orders closed trades by sell date descending across symbols', () => {
    const rows = [
      { symbol: '000001.SZ', status: 'closed', sell_date: '20261120', buy_date: '20261110' },
      { symbol: '301602.SZ', status: 'closed', sell_date: '20261218', buy_date: '20261207' },
      { symbol: '600000.SH', status: 'closed', sell_date: '20261210', buy_date: '20261201' },
    ]

    expect(sortTradeHistoryRows(rows).map((row) => row.symbol)).toEqual([
      '301602.SZ',
      '600000.SH',
      '000001.SZ',
    ])
  })

  it('uses buy date, rebalance date, symbol, and trade id as tie-breakers', () => {
    const rows = [
      { trade_id: 'b', symbol: '600000.SH', status: 'closed', sell_date: '20261218', buy_date: '20261201' },
      { trade_id: 'a', symbol: '000001.SZ', status: 'closed', sell_date: '20261218', buy_date: '20261207' },
      { trade_id: 'c', symbol: '000001.SZ', status: 'closed', sell_date: '20261218', buy_date: '20261207' },
    ]

    expect(sortTradeHistoryRows(rows).map((row) => row.trade_id)).toEqual(['a', 'c', 'b'])
  })

  it('places open lots after closed trades and orders them by buy date', () => {
    const rows = [
      { symbol: '000001.SZ', status: 'open', sell_date: '', buy_date: '20261201' },
      { symbol: '600000.SH', status: 'closed', sell_date: '20261218', buy_date: '20261207' },
      { symbol: '000002.SZ', status: 'open', sell_date: '', buy_date: '20261210' },
    ]

    expect(sortTradeHistoryRows(rows).map((row) => row.symbol)).toEqual([
      '600000.SH',
      '000002.SZ',
      '000001.SZ',
    ])
  })

  it('does not mutate the rows passed in', () => {
    const rows = [
      { symbol: '000001.SZ', status: 'closed', sell_date: '20261120' },
      { symbol: '600000.SH', status: 'closed', sell_date: '20261210' },
    ]

    sortTradeHistoryRows(rows)

    expect(rows.map((row) => row.symbol)).toEqual(['000001.SZ', '600000.SH'])
  })
})
