import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildRouteQuery,
  parseRouteQuery,
  pendingSecondary,
  pushSecondaryHistory,
  setPendingSecondary,
  takePendingSecondary,
} from '../utils/route.js'

describe('mobile route query helpers', () => {
  beforeEach(() => {
    pendingSecondary.value = null
    window.history.replaceState(null, '', '/m/')
  })

  it('parses the canonical tab/view/symbol/id schema', () => {
    expect(
      parseRouteQuery('?tab=watchlist&view=stock&symbol=600114.SH&id=abc'),
    ).toEqual({
      tab: 'watchlist',
      view: 'stock',
      symbol: '600114.SH',
      id: 'abc',
    })
  })

  it('drops unknown views and trims overlong values', () => {
    expect(parseRouteQuery('?view=evil&symbol=' + 'x'.repeat(60))).toEqual({
      tab: '',
      view: '',
      symbol: 'x'.repeat(40),
      id: '',
    })
    expect(parseRouteQuery('')).toEqual({ tab: '', view: '', symbol: '', id: '' })
  })

  it('builds encoded query strings for push urls', () => {
    expect(buildRouteQuery({ tab: 'assistant', view: 'history', id: 'dsh:abc' })).toBe(
      '?tab=assistant&view=history&id=dsh%3Aabc',
    )
    expect(buildRouteQuery({})).toBe('')
  })

  it('pushes a history entry with the secondary marker', () => {
    expect(pushSecondaryHistory({ tab: 'watchlist', view: 'stock', symbol: '600114.SH' })).toBe(
      true,
    )
    expect(window.location.search).toBe('?tab=watchlist&view=stock&symbol=600114.SH')
    expect(window.history.state).toEqual({ mobileSecondary: true })
  })

  it('recognises the briefing secondary view and rejects retired placeholders', () => {
    expect(parseRouteQuery('?tab=market&view=briefing')).toEqual({
      tab: 'market',
      view: 'briefing',
      symbol: '',
      id: '',
    })
    expect(parseRouteQuery('?tab=market&view=emotion').view).toBe('')
    expect(parseRouteQuery('?tab=market&view=macro').view).toBe('')
  })

  it('keeps initial deep links pending until the owning view consumes them', () => {
    setPendingSecondary({ tab: 'watchlist', view: 'stock', symbol: '600114.SH', id: '' })
    expect(takePendingSecondary('history')).toBeNull()
    expect(takePendingSecondary('stock')).toEqual({
      tab: 'watchlist',
      view: 'stock',
      symbol: '600114.SH',
      id: '',
    })
    expect(pendingSecondary.value).toBeNull()
  })
})
