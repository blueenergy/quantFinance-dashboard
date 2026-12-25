import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMarketBrief } from '../features/market-brief/api.js'
import {
  BRIEF_ENTRY_MODULE_KEYS,
  buildSparkline,
  eventBriefText,
  eventMetricRows,
  eventParts,
  fmtClock,
  fmtDeltaPp,
  fmtDisplayDate,
  fmtFractionPercent,
  fmtMoneySmart,
  fmtScore,
  fmtSignedMoneySmart,
  fmtSnapshotLabel,
  fmtYangPercent,
  groupEventsByDay,
  importanceStars,
  moduleAllows,
  toneChipClass,
} from '../features/market-brief/model.js'

describe('market brief model helpers', () => {
  it('filters the briefing entry by module entitlements (fail open before policy loads)', () => {
    expect(moduleAllows(null, BRIEF_ENTRY_MODULE_KEYS)).toBe(true)
    expect(moduleAllows(undefined, BRIEF_ENTRY_MODULE_KEYS)).toBe(true)
    expect(moduleAllows([], BRIEF_ENTRY_MODULE_KEYS)).toBe(false)
    expect(moduleAllows(['market-events'], BRIEF_ENTRY_MODULE_KEYS)).toBe(true)
    expect(moduleAllows(['watchlist'], BRIEF_ENTRY_MODULE_KEYS)).toBe(false)
  })

  it('formats spectra, promotion rates and amounts', () => {
    expect(fmtYangPercent(0.1341332378)).toBe('13.4%')
    expect(fmtYangPercent(null)).toBe('-')
    expect(fmtFractionPercent(0.0345)).toBe('3.5%')
    expect(fmtDeltaPp(-10.03)).toBe('-10.0pp')
    expect(fmtDeltaPp(2.1)).toBe('+2.1pp')
    expect(fmtScore(51.6)).toBe('51.6')
    expect(fmtMoneySmart(2213744022220)).toBe('2.21 万亿')
    expect(fmtMoneySmart(123456789)).toBe('1.23 亿')
    expect(fmtSignedMoneySmart(-89120568697)).toBe('-891.21 亿')
    expect(fmtSignedMoneySmart(1200000000000)).toBe('+1.20 万亿')
  })

  it('normalizes clocks, snapshot labels and dates', () => {
    expect(fmtClock('0925')).toBe('09:25')
    expect(fmtClock('925')).toBe('09:25')
    expect(fmtClock('202612251504')).toBe('15:04')
    expect(fmtClock('09:35:00')).toBe('09:35')
    expect(fmtClock('')).toBe('-')
    expect(fmtSnapshotLabel('202612251504')).toBe('12-25 15:04')
    expect(fmtSnapshotLabel('20261225')).toBe('2026-12-25')
    expect(fmtDisplayDate('20261225')).toBe('2026-12-25')
    expect(fmtDisplayDate('')).toBe('-')
  })

  it('maps tones and importance stars', () => {
    expect(toneChipClass('中性偏乐观')).toBe('chip-up')
    expect(toneChipClass('退潮/弱势')).toBe('chip-down')
    expect(toneChipClass('分化/震荡')).toBe('chip-warn')
    expect(toneChipClass('')).toBe('')
    expect(importanceStars(4)).toBe('★★★★')
    expect(importanceStars(9)).toBe('★★★★★')
    expect(importanceStars(null)).toBe('★★★')
  })

  it('parses event timestamps into Asia/Shanghai day groups', () => {
    const parts = eventParts('2026-12-27T01:30:00+00:00')
    expect(parts.dateKey).toBe('2026-12-27')
    expect(parts.timeLabel).toBe('09:30')
    expect(parts.dayLabel).toContain('12-27')
    expect(eventParts('').dayLabel).toBe('待定')

    const groups = groupEventsByDay([
      {
        id: 'b',
        title: 'B',
        event_time: '2026-12-28T00:00:00+00:00',
        importance: 3,
      },
      {
        id: 'a',
        title: 'A',
        event_time: '2026-12-27T01:30:00+00:00',
        importance: 4,
      },
    ])
    expect(groups.map((group) => group.dateKey)).toEqual(['2026-12-27', '2026-12-28'])
    expect(groups[0].items[0].id).toBe('a')
    expect(groups[1].items[0].timeLabel).toBe('08:00')
  })

  it('builds event metric rows and brief text', () => {
    const rows = eventMetricRows({
      forecast: '5.2%',
      previous: '4.8%',
      release_mktcap: 1210000000,
      extra: 7,
      nested: { a: 1 },
      empty: '',
    })
    expect(rows).toEqual([
      { key: 'forecast', label: '预测', value: '5.2%' },
      { key: 'previous', label: '前值', value: '4.8%' },
      { key: 'release_mktcap', label: '解禁市值', value: '12.10 亿' },
      { key: 'extra', label: 'extra', value: '7' },
    ])
    expect(eventBriefText({ brief: '  short  ' })).toBe('short')
    expect(eventBriefText({ llm_brief: { summary: 'summary text' } })).toBe('summary text')
    expect(eventBriefText({})).toBe('')
  })

  it('projects a sparkline path and handles sparse inputs', () => {
    const chart = buildSparkline([1, null, 3], { width: 100, height: 40, pad: 0 })
    expect(chart).toMatchObject({ width: 100, height: 40, min: 1, max: 3, last: 3 })
    expect(chart.points).toHaveLength(2)
    expect(chart.polyline).toBe('0,40 100,0')
    expect(buildSparkline([null, undefined])).toBeNull()
    expect(buildSparkline([])).toBeNull()
  })
})

describe('market brief API wrapper', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('access_token', 'token-1')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('requests the aggregate brief endpoint with the bearer token', async () => {
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        calls.push({ url: String(url), auth: options.headers?.Authorization })
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true, modules: ['pulse'] }),
          json: async () => ({ success: true, modules: ['pulse'] }),
        }
      }),
    )
    await expect(fetchMarketBrief()).resolves.toMatchObject({ modules: ['pulse'] })
    expect(calls).toEqual([
      { url: '/api/mobile/market-brief', auth: 'Bearer token-1' },
    ])
  })

  it('surfaces backend failure messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: false, message: '后台维护中' }),
        json: async () => ({ success: false, message: '后台维护中' }),
      })),
    )
    await expect(fetchMarketBrief()).rejects.toMatchObject({ message: '后台维护中' })
  })
})
