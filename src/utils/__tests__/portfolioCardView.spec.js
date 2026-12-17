import { describe, expect, it } from 'vitest'
import {
  buildEquitySparkline,
  cardDurationDays,
  formatCardDate,
  rebalanceHint,
} from '../portfolioCardView'

describe('portfolio card view helpers', () => {
  it('formats card dates and lineage duration', () => {
    expect(formatCardDate('20250102')).toBe('01-02')
    expect(formatCardDate('2025-01-02')).toBe('01-02')
    expect(formatCardDate('')).toBe('-')
    expect(cardDurationDays('20250101', new Date(2025, 0, 11))).toBe(10)
    expect(cardDurationDays('20250101', new Date(2025, 0, 1))).toBe(0)
    expect(cardDurationDays('20250102', new Date(2025, 0, 1))).toBeNull()
    expect(cardDurationDays('bad')).toBeNull()
  })

  it('builds sparkline geometry from equity rows', () => {
    const spark = buildEquitySparkline(
      [
        { date: '20250101', equity: 100 },
        { date: '20250102', equity: 120 },
        { date: '20250103', equity: 110 },
      ],
      { width: 100, height: 20, padding: 2 },
    )
    expect(spark.coords).toHaveLength(3)
    expect(spark.up).toBe(true)
    expect(spark.flat).toBe(false)
    expect(spark.areaPath.startsWith('M')).toBe(true)
    expect(spark.points.split(' ')).toHaveLength(3)
  })

  it('handles flat, single and empty series', () => {
    const flat = buildEquitySparkline([{ equity: 100 }, { equity: 100 }])
    expect(flat.flat).toBe(true)
    expect(new Set(flat.coords.map((point) => point.y)).size).toBe(1)

    const single = buildEquitySparkline([{ equity: 100 }])
    expect(single.coords).toHaveLength(1)
    expect(single.points).toContain(',')

    const empty = buildEquitySparkline([])
    expect(empty.coords).toEqual([])
    expect(empty.up).toBe(false)
  })
})

describe('rebalanceHint', () => {
  it('formats remaining trading days and the next date', () => {
    expect(rebalanceHint({
      remaining_trading_days: 12,
      next_rebalance_date: '20270105',
      rebalance_days: 20,
      elapsed_trading_days: 8,
    })).toEqual({
      value: '还剩 12 个交易日 · 01-05',
      title: '下次调仓日 20270105 · 周期 20 交易日 · 已过 8 交易日',
    })
  })

  it('marks a due cycle and hides countdown for paused lineages', () => {
    expect(rebalanceHint({
      remaining_trading_days: 0,
      next_rebalance_date: '20261221',
    })?.value).toBe('已到调仓日 · 12-21')
    expect(rebalanceHint({
      paused: true,
      remaining_trading_days: 2,
      next_rebalance_date: '20261221',
    })).toEqual({ value: '已暂停', title: '' })
    expect(rebalanceHint({})).toBeNull()
  })
})
