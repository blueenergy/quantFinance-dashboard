import { describe, expect, it } from 'vitest'
import {
  buildDailyCandles,
  buildIntradayChart,
} from '../features/stock/chart.js'
import {
  findStoredSymbol,
  normalizeSymbol,
  sameSymbol,
} from '../features/stock/symbols.js'

describe('stock symbol helpers', () => {
  it('infers exchange suffixes like the backend', () => {
    expect(normalizeSymbol('600114')).toBe('600114.SH')
    expect(normalizeSymbol('510300')).toBe('510300.SH')
    expect(normalizeSymbol('000001')).toBe('000001.SZ')
    expect(normalizeSymbol('159915')).toBe('159915.SZ')
    expect(normalizeSymbol('830799')).toBe('830799.BJ')
    expect(normalizeSymbol('700')).toBe('00700.HK')
    expect(normalizeSymbol('600114.SH')).toBe('600114.SH')
    expect(normalizeSymbol('')).toBe('')
  })

  it('matches symbols with and without exchange suffixes', () => {
    expect(sameSymbol('600114', '600114.SH')).toBe(true)
    expect(sameSymbol('000001', '000001.SZ')).toBe(true)
    expect(sameSymbol('600114', '000001')).toBe(false)
    expect(sameSymbol('', '600114')).toBe(false)
  })

  it('finds the exact stored watchlist symbol for removal', () => {
    const stored = ['600114', '000725.SZ']
    expect(findStoredSymbol(stored, '600114.SH')).toBe('600114')
    expect(findStoredSymbol(stored, '000725')).toBe('000725.SZ')
    expect(findStoredSymbol(stored, '600000')).toBe('')
    expect(findStoredSymbol(null, '600114')).toBe('')
  })
})

describe('stock chart projections', () => {
  it('builds aligned intraday price and average polylines with a pre-close line', () => {
    const chart = buildIntradayChart(
      [
        { price: 10.0, avg: 10.0 },
        { price: null, avg: null },
        { price: 11.0, avg: 10.5 },
      ],
      10.0,
    )
    expect(chart).not.toBeNull()
    expect(chart.pricePoints).toHaveLength(2)
    expect(chart.avgPoints).toHaveLength(2)
    expect(chart.price.split(' ')).toHaveLength(2)
    expect(chart.preY).toBeTypeOf('number')
    expect(chart.min).toBe(10.0)
    expect(chart.max).toBe(11.0)
    expect(chart.last).toBe(11.0)
  })

  it('returns null without price data and handles a flat range', () => {
    expect(buildIntradayChart([{ price: null, avg: null }], 10)).toBeNull()
    const flat = buildIntradayChart([{ price: 10, avg: 10 }], 10)
    expect(flat).not.toBeNull()
    expect(flat.max).toBeGreaterThan(flat.min)
  })

  it('builds sorted daily candles and keeps the latest limit', () => {
    const chart = buildDailyCandles(
      [
        { trade_date: '20261222', open: 9.8, high: 10.2, low: 9.7, close: 10.0 },
        { trade_date: '20261224', open: 10.2, high: 10.5, low: 10.0, close: 10.1 },
        { trade_date: '20261223', open: 10.0, high: 10.4, low: 9.9, close: 10.3 },
      ],
      { limit: 2 },
    )
    expect(chart.candles.map((c) => c.trade_date)).toEqual(['20261223', '20261224'])
    expect(chart.startDate).toBe('20261223')
    expect(chart.endDate).toBe('20261224')
    expect(chart.candles[0].up).toBe(true)
    expect(chart.candles[1].up).toBe(false)
    expect(chart.candles[0].highY).toBeLessThanOrEqual(chart.candles[0].lowY)
    expect(chart.min).toBe(9.9)
    expect(chart.max).toBe(10.5)
  })

  it('drops invalid rows and returns null when empty', () => {
    expect(buildDailyCandles([])).toBeNull()
    expect(buildDailyCandles([{ trade_date: '20261224', close: null }])).toBeNull()
  })
})
