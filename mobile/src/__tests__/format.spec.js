import { describe, expect, it } from 'vitest'
import {
  buildEquitySeries,
  fmtDateLabel,
  fmtMoney,
  fmtPct,
  fmtPercent,
  fmtRatio,
  fmtSignedMoney,
  fmtSignedNumber,
  fmtTimeLabel,
  fmtVolume,
  formatAccountLabel,
  pnlClass,
  positionTitle,
  projectEquityPoints,
  projectSeriesPoints,
  summarizeSignal,
} from '../utils/format.js'

describe('format helpers', () => {
  it('formats amounts with 万 / 亿 shorthand', () => {
    expect(fmtMoney(12345.6)).toBe('1.23 万')
    expect(fmtMoney(123456789)).toBe('1.23 亿')
    expect(fmtMoney(9999.5)).toBe('9999.50')
    expect(fmtMoney(-25000)).toBe('-2.50 万')
    expect(fmtMoney(null)).toBe('-')
    expect(fmtMoney(undefined)).toBe('-')
    expect(fmtMoney('abc')).toBe('-')
  })

  it('signs money and percentages', () => {
    expect(fmtSignedMoney(1800.5)).toBe('+1800.50')
    expect(fmtSignedMoney(-25)).toBe('-25.00')
    expect(fmtPct(1.234)).toBe('+1.23%')
    expect(fmtPct(-0.5)).toBe('-0.50%')
    expect(fmtPct(0)).toBe('0.00%')
    expect(fmtPct(null)).toBe('-')
    expect(fmtPercent(18.34)).toBe('18.3%')
    expect(fmtSignedNumber(0.35)).toBe('+0.35')
    expect(fmtSignedNumber(-1.2)).toBe('-1.20')
  })

  it('formats ratios', () => {
    expect(fmtRatio(2.345)).toBe('2.35x')
    expect(fmtRatio(0)).toBe('0.00x')
    expect(fmtRatio(null)).toBe('-')
  })

  it('maps pnl to A-share colours', () => {
    expect(pnlClass(1)).toBe('up')
    expect(pnlClass(-1)).toBe('down')
    expect(pnlClass(0)).toBe('flat')
    expect(pnlClass(null)).toBe('flat')
  })

  it('formats volume and date labels', () => {
    expect(fmtVolume(1234)).toBe('1234')
    expect(fmtVolume(123456)).toBe('12.35 万')
    expect(fmtVolume(250000000)).toBe('2.50 亿')
    expect(fmtDateLabel('20261224')).toBe('2026-12-24')
    expect(fmtDateLabel('2026-12-24')).toBe('2026-12-24')
    expect(fmtDateLabel('')).toBe('-')
  })

  it('formats timestamps tolerantly', () => {
    expect(fmtTimeLabel('')).toBe('-')
    expect(fmtTimeLabel(null)).toBe('-')
    // unix seconds in local time — just assert shape MM-DD HH:mm
    expect(fmtTimeLabel(1766500000)).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/)
    // unparseable text passes through
    expect(fmtTimeLabel('not-a-date')).toBe('not-a-date')
  })

  it('summarizes signals of different shapes', () => {
    expect(summarizeSignal('风险等级 中')).toBe('风险等级 中')
    expect(summarizeSignal({ label: '主题主线', value: '算力' })).toBe('主题主线：算力')
    expect(summarizeSignal({ name: '情绪', text: '偏暖' })).toBe('情绪：偏暖')
    expect(summarizeSignal(null)).toBe('')
  })

  it('formats account labels and position titles', () => {
    expect(formatAccountLabel({ broker: '华鑫', account_id: '8885156549', id: 'x' })).toBe('华鑫 - 8885156549')
    expect(formatAccountLabel({ id: 'abc' })).toBe('abc')
    expect(positionTitle({ stock_name: '东睦股份', symbol: '600114' })).toBe('东睦股份')
    expect(positionTitle({ symbol: '600114' })).toBe('600114')
    expect(positionTitle({})).toBe('-')
  })
})

describe('equity series', () => {
  const rows = [
    { date: '20261220', total_asset: 102000, is_stale: false },
    { date: '20261218', total_asset: 100000, is_stale: false },
    { date: '20261219', total_asset: 999999, is_stale: true },
    { date: '20261221', total_asset: 104000, is_stale: false, is_intraday: true },
    { date: '20261222', total_asset: null },
  ]

  it('drops stale / invalid rows and sorts by date', () => {
    const series = buildEquitySeries(rows)
    expect(series.points.map((p) => p.date)).toEqual(['20261218', '20261220', '20261221'])
    expect(series.min).toBe(100000)
    expect(series.max).toBe(104000)
    expect(series.first).toBe(100000)
    expect(series.last).toBe(104000)
    expect(series.changePct).toBeCloseTo(4.0, 5)
    expect(series.points[2].is_intraday).toBe(true)
  })

  it('keeps only the last N rows', () => {
    const series = buildEquitySeries(rows, 2)
    expect(series.points.map((p) => p.date)).toEqual(['20261220', '20261221'])
  })

  it('handles empty input', () => {
    const series = buildEquitySeries([])
    expect(series.points).toEqual([])
    expect(series.changePct).toBeNull()
    const series2 = buildEquitySeries(null)
    expect(series2.values).toEqual([])
  })

  it('projects raw series with shared range and null gaps', () => {
    const points = projectSeriesPoints([10, null, 20, 15], { width: 102, height: 42, pad: 0, min: 0, max: 20 })
    expect(points).toEqual([
      { x: 0, y: 21 },
      { x: 68, y: 0 },
      { x: 102, y: 10.5 },
    ])
    expect(projectSeriesPoints([1, 2], { width: 100, height: 40, pad: 0, min: 1, max: 3 })).toEqual([
      { x: 0, y: 40 },
      { x: 100, y: 20 },
    ])
    expect(projectSeriesPoints([null, null])).toEqual([])
    expect(projectSeriesPoints([])).toEqual([])
  })

  it('projects values into SVG coordinates', () => {
    const coords = projectEquityPoints([100, 110, 105], { width: 320, height: 96, pad: 6 })
    expect(coords).toHaveLength(3)
    expect(coords[0]).toEqual({ x: 6, y: 90 })
    expect(coords[1]).toEqual({ x: 160, y: 6 })
    expect(coords[2]).toEqual({ x: 314, y: 48 })
    expect(projectEquityPoints([], {})).toEqual([])
    expect(projectEquityPoints([5, 5], { width: 100, height: 40, pad: 0 })).toEqual([
      { x: 0, y: 40 },
      { x: 100, y: 40 },
    ])
    expect(projectEquityPoints([42], { width: 100, height: 40, pad: 0 })).toEqual([{ x: 50, y: 20 }])
  })
})
