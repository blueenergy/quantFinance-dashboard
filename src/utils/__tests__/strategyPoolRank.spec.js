import { describe, expect, it } from 'vitest'
import {
  comparePoolStocks,
  poolTableRange,
  rankPoolStocks,
  rankingCaption,
  shiftYyyymmdd,
  toYyyymmdd,
} from '../strategyPoolRank'

describe('strategyPoolRank', () => {
  it('ranks by signal date descending regardless of strategy returns or sharpe', () => {
    const ranked = rankPoolStocks(
      [
        { symbol: 'A', date: '20260820', prior_return: 2, prior_sharpe_ratio: 9 },
        { symbol: 'B', date: '20260822', prior_return: -0.1, prior_sharpe_ratio: -1 },
        { symbol: 'C', date: '20260822', prior_return: 0.5, prior_sharpe_ratio: 0.8 },
        { symbol: 'D', date: '20260810', prior_return: 0.5, prior_sharpe_ratio: 0.8 },
      ],
    )
    expect(ranked.map((row) => row.symbol)).toEqual(['B', 'C', 'A', 'D'])
    expect(ranked.map((row) => row.rank)).toEqual([1, 2, 3, 4])
  })

  it('breaks same-day ties by symbol ascending', () => {
    const rows = [
      { symbol: '600000.SH', date: '20260822' },
      { symbol: '000001.SZ', date: '20260822' },
    ]
    expect(comparePoolStocks(rows[0], rows[1])).toBeGreaterThan(0)
    expect(rankPoolStocks(rows).map((row) => row.symbol)).toEqual(['000001.SZ', '600000.SH'])
  })

  it('explains T+1 entry semantics and frozen prior metrics in captions', () => {
    const caption = rankingCaption('k_regime')
    expect(caption).toContain('T+1 开盘')
    expect(caption).toContain('不是预测')
    expect(caption).toContain('信号日倒序')
  })

  it('builds a 30-day table window from a fixed today', () => {
    expect(shiftYyyymmdd('20260825', -30)).toBe('20260726')
    expect(poolTableRange(30, '20260825')).toEqual({
      startDate: '20260726',
      endDate: '20260825',
    })
    expect(toYyyymmdd('2026-08-25')).toBe('20260825')
  })
})
