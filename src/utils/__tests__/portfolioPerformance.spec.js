import { describe, expect, it } from 'vitest'
import {
  computeEquityPerformance,
  parseEquityDate,
} from '../portfolioPerformance'

describe('parseEquityDate', () => {
  it('parses YYYYMMDD and ISO dates, rejects non-dates', () => {
    expect(parseEquityDate('20260102')).toBe(Date.UTC(2026, 0, 2))
    expect(parseEquityDate('2026-01-02')).toBe(Date.UTC(2026, 0, 2))
    expect(parseEquityDate('当前估算')).toBeNull()
    expect(parseEquityDate('')).toBeNull()
  })
})

describe('computeEquityPerformance', () => {
  it('returns empty metrics when there is no valid equity point', () => {
    const metrics = computeEquityPerformance([])
    expect(metrics.observations).toBe(0)
    expect(metrics.cumulativeReturn).toBeNull()
    expect(metrics.annualizedReturn).toBeNull()
    expect(metrics.maxDrawdown).toBeNull()
    expect(metrics.sharpe).toBeNull()
  })

  it('measures cumulative return and drawdown from initial capital', () => {
    const metrics = computeEquityPerformance(
      [
        { date: '20260101', equity: 1000000 },
        { date: '20260102', equity: 1100000 },
        { date: '20260103', equity: 990000 },
      ],
      { initialCapital: 1000000 },
    )
    expect(metrics.cumulativeReturn).toBeCloseTo(-0.01, 10)
    expect(metrics.maxDrawdown).toBeCloseTo(-0.1, 10)
    // Two daily returns: +10% then -10%, zero mean.
    expect(metrics.sharpe).toBeCloseTo(0, 10)
    expect(metrics.annualizedVolatility).toBeCloseTo(
      0.1 * Math.SQRT2 * Math.sqrt(252),
      8,
    )
    // 2 calendar days is too short to annualize.
    expect(metrics.annualizedReturn).toBeNull()
    expect(metrics.calmar).toBeNull()
  })

  it('annualizes returns over natural days', () => {
    const metrics = computeEquityPerformance(
      [
        { date: '20250101', equity: 1000000 },
        { date: '20260101', equity: 1100000 },
      ],
      { initialCapital: 1000000 },
    )
    expect(metrics.periodDays).toBe(365)
    expect(metrics.annualizedReturn).toBeCloseTo(0.1, 10)
    // A single return observation cannot produce volatility or Sharpe.
    expect(metrics.annualizedVolatility).toBeNull()
    expect(metrics.sharpe).toBeNull()
    expect(metrics.calmar).toBeNull()
  })

  it('computes Calmar when annualized return and drawdown are both available', () => {
    const rows = []
    for (let day = 0; day <= 30; day += 1) {
      const equity = day === 15 ? 900000 : 1000000 + day * 1000
      rows.push({ date: `202601${String(day + 1).padStart(2, '0')}`, equity })
    }
    const metrics = computeEquityPerformance(rows, { initialCapital: 1000000 })
    expect(metrics.periodDays).toBe(30)
    expect(metrics.annualizedReturn).not.toBeNull()
    expect(metrics.maxDrawdown).toBeLessThan(0)
    expect(metrics.calmar).toBeCloseTo(
      metrics.annualizedReturn / Math.abs(metrics.maxDrawdown),
      10,
    )
  })

  it('falls back to the first equity point when initial capital is missing', () => {
    const metrics = computeEquityPerformance([
      { date: '20260101', equity: 1000000 },
      { date: '20260102', equity: 1200000 },
    ])
    expect(metrics.cumulativeReturn).toBeCloseTo(0.2, 10)
    expect(metrics.maxDrawdown).toBeCloseTo(0, 10)
  })

  it('drops invalid equity points', () => {
    const metrics = computeEquityPerformance(
      [
        { date: '20260101', equity: 1000000 },
        { date: '20260102', equity: 'oops' },
        { date: '20260103', equity: 0 },
        { date: '20260104', equity: 1050000 },
      ],
      { initialCapital: 1000000 },
    )
    expect(metrics.observations).toBe(2)
    expect(metrics.cumulativeReturn).toBeCloseTo(0.05, 10)
    expect(metrics.periodDays).toBe(3)
  })

  it('handles the estimated single point without annualizing it', () => {
    const metrics = computeEquityPerformance(
      [{ date: '当前估算', equity: 1060000, estimated: true }],
      { initialCapital: 1000000 },
    )
    expect(metrics.observations).toBe(1)
    expect(metrics.cumulativeReturn).toBeCloseTo(0.06, 10)
    expect(metrics.periodDays).toBeNull()
    expect(metrics.annualizedReturn).toBeNull()
    expect(metrics.maxDrawdown).toBeCloseTo(-0, 10)
  })
})
