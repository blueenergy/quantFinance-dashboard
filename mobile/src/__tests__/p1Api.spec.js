import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addToWatchlist,
  fetchStockDailyKline,
  fetchStockInfo,
  fetchStockIntradayLine,
  fetchWatchlistSymbols,
  removeFromWatchlist,
  searchStocks,
} from '../features/stock/api.js'
import {
  deleteAssistantConversation,
  fetchAssistantActiveConversation,
  fetchAssistantConversation,
  fetchAssistantConversations,
  setAssistantActiveConversation,
} from '../features/assistant/api.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

function stubFetch(handler) {
  const calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, options = {}) => {
      calls.push({
        url: String(url),
        method: options.method || 'GET',
        body: options.body ? JSON.parse(options.body) : null,
        auth: options.headers?.Authorization,
      })
      return handler(String(url), options)
    }),
  )
  return calls
}

describe('P1 mobile API wrappers', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('access_token', 'token-1')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('loads stock info/search/intraday/daily K with expected URLs', async () => {
    const calls = stubFetch((url) => {
      if (url.includes('/api/stock/info/')) {
        return jsonResponse({ success: true, data: { symbol: '600114.SH', name: '上海机电' } })
      }
      if (url.includes('/api/stock/search')) {
        return jsonResponse({ success: true, data: [{ symbol: '600114.SH', name: '上海机电' }] })
      }
      if (url.includes('/api/intraday-line/')) {
        return jsonResponse({ success: true, bars: [], summary: {}, pre_close: 10 })
      }
      if (url.includes('/api/kline-series')) {
        return jsonResponse({ success: true, data: [{ trade_date: '20261225', close: 10 }] })
      }
      return jsonResponse({}, 404)
    })

    await expect(fetchStockInfo('600114.SH')).resolves.toMatchObject({ name: '上海机电' })
    await expect(searchStocks('上海')).resolves.toHaveLength(1)
    await expect(fetchStockIntradayLine('600114.SH')).resolves.toMatchObject({ pre_close: 10 })
    await expect(fetchStockDailyKline('600114.SH', { limit: 60 })).resolves.toHaveLength(1)

    expect(calls.map((c) => c.url)).toEqual([
      '/api/stock/info/600114.SH',
      '/api/stock/search?q=%E4%B8%8A%E6%B5%B7',
      '/api/intraday-line/?symbol=600114.SH',
      '/api/kline-series?symbol=600114.SH&limit=60&adjust=qfq',
    ])
    expect(calls.every((c) => c.auth === 'Bearer token-1')).toBe(true)
  })

  it('returns null for missing stock info and throws on success=false', async () => {
    stubFetch((url) => {
      if (url.includes('/api/stock/info/')) return jsonResponse({ success: false, message: '未找到' })
      return jsonResponse({ success: false, message: '搜索失败' })
    })
    await expect(fetchStockInfo('999999.SH')).resolves.toBeNull()
    await expect(searchStocks('x')).rejects.toMatchObject({ message: '搜索失败' })
  })

  it('reads/adds/removes watchlist symbols', async () => {
    const calls = stubFetch((url) => {
      if (url.endsWith('/api/user/watchlist')) {
        return jsonResponse({ success: true, data: { symbols: ['600114', '000725.SZ'] } })
      }
      if (url.endsWith('/api/user/watchlist/add')) return jsonResponse({ success: true })
      if (url.includes('/api/user/watchlist/remove/')) return jsonResponse({ success: true })
      return jsonResponse({}, 404)
    })

    await expect(fetchWatchlistSymbols()).resolves.toEqual(['600114', '000725.SZ'])
    await addToWatchlist('600114.SH')
    await removeFromWatchlist('600114.SH')

    expect(calls).toHaveLength(3)
    expect(calls[1]).toMatchObject({
      url: '/api/user/watchlist/add',
      method: 'POST',
      body: { symbol: '600114.SH' },
    })
    expect(calls[2].url).toBe('/api/user/watchlist/remove/600114.SH')
    expect(calls[2].method).toBe('DELETE')
  })

  it('lists/loads/restores/deletes assistant conversations', async () => {
    const calls = stubFetch((url) => {
      if (url.startsWith('/api/assistant/conversations?')) {
        return jsonResponse({ conversations: [{ id: 'c1', title: '复盘' }] })
      }
      if (url.includes('/api/assistant/conversations/')) return jsonResponse({ id: 'dsh:abc', messages: [] })
      if (url.endsWith('/api/assistant/active-conversation')) {
        return jsonResponse({ conversation_id: 'c1', stale: false })
      }
      return jsonResponse({}, 404)
    })

    await expect(fetchAssistantConversations({ limit: 30 })).resolves.toEqual([
      { id: 'c1', title: '复盘' },
    ])
    await expect(fetchAssistantConversation('dsh:abc')).resolves.toMatchObject({ id: 'dsh:abc' })
    await expect(fetchAssistantActiveConversation()).resolves.toMatchObject({
      conversation_id: 'c1',
    })
    await setAssistantActiveConversation(null)
    await deleteAssistantConversation('dsh:abc')

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /api/assistant/conversations?limit=30',
      'GET /api/assistant/conversations/dsh%3Aabc',
      'GET /api/assistant/active-conversation',
      'PUT /api/assistant/active-conversation',
      'DELETE /api/assistant/conversations/dsh%3Aabc',
    ])
    expect(calls[3].body).toEqual({ conversation_id: null })
  })
})
