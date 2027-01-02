import { beforeEach, describe, expect, it } from 'vitest'
import {
  assistantContextKey,
  assistantContextState,
  describeAssistantContext,
  fallbackSuggestions,
  normalizeAssistantContext,
  normalizeAssistantDetails,
  resolveMobileContext,
  setAssistantPage,
  setAssistantStockName,
  toAssistantRequestContext,
} from '../utils/assistantContext.js'

describe('mobile assistant page context', () => {
  beforeEach(() => {
    setAssistantPage('market')
  })

  it('maps mobile pages to backend assistant profiles', () => {
    expect(resolveMobileContext('market')).toMatchObject({
      page: 'market',
      tab: 'market-analysis',
    })
    expect(resolveMobileContext('market-briefing').tab).toBe('market-analysis')
    expect(resolveMobileContext('national-team').tab).toBe('national-team')
    expect(resolveMobileContext('watchlist').tab).toBe('watchlist')
    expect(resolveMobileContext('portfolio').tab).toBe('securities')
    expect(resolveMobileContext('me').tab).toBe('')
  })

  it('keeps the symbol only for stock detail pages', () => {
    const stock = resolveMobileContext('stock', {
      symbol: ' 600114.sh ',
      name: ' 东睦股份 ',
    })
    expect(stock).toEqual({
      page: 'stock',
      tab: 'stock-workbench',
      symbol: '600114.SH',
      name: '东睦股份',
      details: {},
    })
    expect(resolveMobileContext('watchlist', { symbol: '600114.SH' }).symbol).toBe('')
  })

  it('normalizes and caps untrusted detail values', () => {
    const details = normalizeAssistantDetails({
      b: 2,
      a: true,
      c: '  x  ',
      d: { nested: 1 },
      e: 'y'.repeat(300),
    })
    expect(Object.keys(details)).toEqual(['a', 'b', 'c', 'e'])
    expect(details.a).toBe('true')
    expect(details.b).toBe('2')
    expect(details.e.length).toBe(160)
    expect(normalizeAssistantDetails(['x'])).toEqual({})
  })

  it('builds a stable cache key independent of detail insertion order', () => {
    const a = normalizeAssistantContext({
      tab: 'stock-workbench',
      symbol: '600114',
      details: { b: '2', a: '1' },
    })
    const b = normalizeAssistantContext({
      tab: 'stock-workbench',
      symbol: '600114',
      details: { a: '1', b: '2' },
    })
    expect(assistantContextKey(a)).toBe(assistantContextKey(b))
    expect(assistantContextKey(a)).not.toBe(
      assistantContextKey({ ...a, symbol: '000001' }),
    )
  })

  it('drops empty request context and keeps allow-listed values', () => {
    expect(toAssistantRequestContext({})).toBeNull()
    expect(toAssistantRequestContext({ name: '东睦股份' })).toBeNull()
    expect(
      toAssistantRequestContext({
        tab: 'stock-workbench',
        symbol: '600114.SH',
        name: '东睦股份',
        details: { foo: 'bar' },
      }),
    ).toEqual({
      tab: 'stock-workbench',
      symbol: '600114.SH',
      name: '东睦股份',
      details: { foo: 'bar' },
    })
  })

  it('keeps the selected securities account in the portfolio context', () => {
    const first = resolveMobileContext('portfolio', {
      details: { securities_account_id: 'acc1' },
    })
    const second = resolveMobileContext('portfolio', {
      details: { securities_account_id: 'acc2' },
    })
    expect(toAssistantRequestContext(first)).toEqual({
      tab: 'securities',
      symbol: '',
      name: '',
      details: { securities_account_id: 'acc1' },
    })
    expect(assistantContextKey(first)).not.toBe(assistantContextKey(second))
  })

  it('describes the current page with the stock name when available', () => {
    expect(describeAssistantContext(resolveMobileContext('portfolio'))).toBe('持仓')
    expect(
      describeAssistantContext(
        resolveMobileContext('stock', { symbol: '600114', name: '东睦股份' }),
      ),
    ).toBe('个股 · 东睦股份')
    expect(describeAssistantContext(resolveMobileContext('stock', { symbol: '600114' }))).toBe(
      '个股 · 600114',
    )
  })

  it('only enriches the active stock context with its name', () => {
    setAssistantPage('stock', { symbol: '600114' })
    setAssistantStockName('000001', '平安银行')
    expect(assistantContextState.name).toBe('')
    setAssistantStockName('600114', '东睦股份')
    expect(assistantContextState.name).toBe('东睦股份')
    setAssistantPage('watchlist')
    setAssistantStockName('600114', '东睦股份')
    expect(assistantContextState.page).toBe('watchlist')
    expect(assistantContextState.name).toBe('')
  })

  it('provides stock-aware fallback questions', () => {
    const items = fallbackSuggestions({
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
    })
    expect(items).toHaveLength(3)
    expect(items[0].text).toContain('东睦股份（600114）')
    expect(fallbackSuggestions({ tab: 'watchlist' })[0].text).toContain('大盘')
  })
})
