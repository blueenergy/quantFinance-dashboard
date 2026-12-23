import { describe, expect, it } from 'vitest'
import {
  barRects,
  formatClock,
  formatTradeDate,
  isWeakSample,
  renameLeaderFacts,
  seriesBands,
  seriesGeometry,
  shortTradeDate,
  stageSequence,
  stageStyle,
} from './themeTimeline'

describe('themeTimeline helpers', () => {
  it('formats YYYYMMDD dates', () => {
    expect(formatTradeDate('20261223')).toBe('2026-12-23')
    expect(formatTradeDate('')).toBe('')
    expect(formatTradeDate('2026-12-23')).toBe('2026-12-23')
  })

  it('formats clock labels from ISO timestamps and HHMM snapshots', () => {
    expect(formatClock('2026-12-23T14:35:12.123456')).toBe('14:35')
    expect(formatClock('2026-12-23 09:31:00')).toBe('09:31')
    expect(formatClock('1435')).toBe('14:35')
    expect(formatClock('')).toBe('')
    expect(formatClock(null)).toBe('')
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

  it('formats short dates for stage chips', () => {
    expect(shortTradeDate('20261127')).toBe('11-27')
    expect(shortTradeDate('')).toBe('')
  })

  it('builds hover bands for every series point and marks absent days', () => {
    const series = [
      { trade_date: '20261201', in_tree: true, heat: 10 },
      { trade_date: '20261202', in_tree: false },
      { trade_date: '20261203', in_tree: true, heat: 12 },
    ]
    const bands = seriesBands(series, 100, 10)
    expect(bands).toHaveLength(3)
    expect(bands.map((b) => b.in_tree)).toEqual([true, false, true])
    expect(bands[0].center).toBeCloseTo(10)
    expect(bands[2].center).toBeCloseTo(90)
    expect(bands[0].x).toBeGreaterThanOrEqual(0)
    expect(bands[2].x + bands[2].w).toBeLessThanOrEqual(100)
    expect(seriesBands([], 100)).toEqual([])
  })

  it('builds stage sequence from in-tree stage labels, keeping repeated labels', () => {
    const series = [
      { trade_date: '20261127', in_tree: true, stage_label: '新上榜', stage_reason: '首次' },
      { trade_date: '20261130', in_tree: true, stage_label: '升温', stage_reason: '连续' },
      { trade_date: '20261201', in_tree: false },
      { trade_date: '20261202', in_tree: true, stage_label: '退潮', stage_reason: '腰斩' },
      { trade_date: '20261208', in_tree: true, stage_label: '退潮', stage_reason: '腰斩' },
      { trade_date: '20261221', in_tree: true, stage_label: '主线', stage_reason: '前列' },
    ]
    const seq = stageSequence(series)
    expect(seq.map((s) => `${s.label}(${shortTradeDate(s.trade_date)})`)).toEqual([
      '新上榜(11-27)',
      '升温(11-30)',
      '退潮(12-02)',
      '退潮(12-08)',
      '主线(12-21)',
    ])
    expect(seq[0].reason).toBe('首次')
  })

  it('flags weak samples with 1-2 limit-up stocks', () => {
    expect(isWeakSample(0)).toBe(false)
    expect(isWeakSample(1)).toBe(true)
    expect(isWeakSample(2)).toBe(true)
    expect(isWeakSample(3)).toBe(false)
    expect(isWeakSample(null)).toBe(false)
    expect(isWeakSample(undefined)).toBe(false)
  })

  it('rewrites leader wording in leaf facts', () => {
    expect(
      renameLeaderFacts(['1家涨停·最高1板', '领涨 证通电子（1板 封单0.17亿）', '', '板块-1.0%·净流入+6亿']),
    ).toEqual([
      '1家涨停·最高1板',
      '概念内涨停领涨 证通电子（1板 封单0.17亿）',
      '板块-1.0%·净流入+6亿',
    ])
  })
})
