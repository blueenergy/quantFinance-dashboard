import { describe, expect, it } from 'vitest'
import {
  barRects,
  formatTradeDate,
  seriesGeometry,
  stageStyle,
} from './themeTimeline'

describe('themeTimeline helpers', () => {
  it('formats YYYYMMDD dates', () => {
    expect(formatTradeDate('20261223')).toBe('2026-12-23')
    expect(formatTradeDate('')).toBe('')
    expect(formatTradeDate('2026-12-23')).toBe('2026-12-23')
  })

  it('falls back to a neutral stage style for unknown labels', () => {
    expect(stageStyle('主线').color).toBe('#e53935')
    expect(stageStyle('不存在').color).toBe('#607d8b')
  })

  it('breaks the heat polyline on missing (not-in-tree) days', () => {
    const series = [
      { trade_date: '20261201', in_tree: true, heat: 10, limit_up_count: 4 },
      { trade_date: '20261202', in_tree: false },
      { trade_date: '20261203', in_tree: true, heat: 12, limit_up_count: 6 },
      { trade_date: '20261204', in_tree: true, heat: 11, limit_up_count: 5 },
    ]
    const geo = seriesGeometry(series, 'heat', 100, 50, 5)
    expect(geo.segments).toHaveLength(2)
    expect(geo.segments[0].split(' ')).toHaveLength(1)
    expect(geo.segments[1].split(' ')).toHaveLength(2)
    expect(geo.dots).toHaveLength(3)
    expect(geo.dots[0].x).toBeCloseTo(5)
    expect(geo.dots[2].x).toBeCloseTo(95)
  })

  it('returns empty geometry for an empty series', () => {
    const geo = seriesGeometry([], 'heat', 100, 50)
    expect(geo.segments).toEqual([])
    expect(geo.dots).toEqual([])
    expect(barRects([], 'limit_up_count', 100, 50)).toEqual([])
  })

  it('builds bars only for non-zero limit-up days', () => {
    const series = [
      { trade_date: '20261201', limit_up_count: 0 },
      { trade_date: '20261202', limit_up_count: 2 },
      { trade_date: '20261203', limit_up_count: 4 },
    ]
    const bars = barRects(series, 'limit_up_count', 100, 50, 10)
    expect(bars).toHaveLength(2)
    expect(bars[0].h).toBeLessThan(bars[1].h)
    expect(bars[1].y + bars[1].h).toBeCloseTo(40)
  })
})
