import { describe, expect, it } from 'vitest'
import { createManualSignal, fetchAccountLineageHoldings, fetchTradeHistoryBySymbol } from '../api.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

describe('createManualSignal', () => {
  it('posts the explicit account and symbol payload', async () => {
    localStorage.setItem('access_token', 'token-1')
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
        return jsonResponse({ success: true, order_id: 'manual_1' })
      }),
    )

    const result = await createManualSignal({
      securities_account_id: 'acc-1',
      symbol: '600114.SH',
      action: 'buy',
      size: 200,
      price: 12.34,
    })

    expect(result).toEqual({ success: true, order_id: 'manual_1' })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      url: '/api/trade-signals/manual-create',
      method: 'POST',
      auth: 'Bearer token-1',
      body: {
        securities_account_id: 'acc-1',
        symbol: '600114.SH',
        action: 'buy',
        size: 200,
        price: 12.34,
        strategy: 'manual',
      },
    })
  })

  it('omits price for a market order', async () => {
    localStorage.setItem('access_token', 'token-1')
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        calls.push({ body: options.body ? JSON.parse(options.body) : null })
        return jsonResponse({ success: true })
      }),
    )

    await createManualSignal({
      securities_account_id: 'acc-1',
      symbol: '000001.SZ',
      action: 'sell',
      size: 100,
    })

    expect(calls[0].body).toEqual({
      securities_account_id: 'acc-1',
      symbol: '000001.SZ',
      action: 'sell',
      size: 100,
      strategy: 'manual',
    })
  })

  it('surfaces backend detail and success=false errors', async () => {
    localStorage.setItem('access_token', 'token-1')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ detail: '账户未就绪：心跳过期' }, 400)),
    )

    await expect(
      createManualSignal({
        securities_account_id: 'acc-1',
        symbol: '600114.SH',
        action: 'buy',
        size: 100,
      }),
    ).rejects.toMatchObject({ message: '账户未就绪：心跳过期' })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ success: false, message: '下单被拒绝' })),
    )

    await expect(
      createManualSignal({
        securities_account_id: 'acc-1',
        symbol: '600114.SH',
        action: 'buy',
        size: 100,
      }),
    ).rejects.toMatchObject({ message: '下单被拒绝' })
  })
})


describe('fetchTradeHistoryBySymbol', () => {
  it('requests symbol history with the encoded symbol and limit', async () => {
    localStorage.setItem('access_token', 'token-1')
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        calls.push({ url: String(url), auth: options.headers?.Authorization })
        return jsonResponse({ success: true, data: [{ order_id: 'o1' }] })
      }),
    )

    const rows = await fetchTradeHistoryBySymbol('600114.SH', { limit: 50 })

    expect(rows).toEqual([{ order_id: 'o1' }])
    expect(calls).toEqual([
      {
        url: '/api/trade-executions/symbol/600114.SH?limit=50',
        auth: 'Bearer token-1',
      },
    ])
  })
})


describe('fetchAccountLineageHoldings', () => {
  it('requests lineage holdings for the selected securities account', async () => {
    localStorage.setItem('access_token', 'token-1')
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        calls.push({ url: String(url), auth: options.headers?.Authorization })
        return jsonResponse({ success: true, data: { holdings: [{ symbol: '600114.SH' }] } })
      }),
    )

    const rows = await fetchAccountLineageHoldings('acc-1')

    expect(rows).toEqual([{ symbol: '600114.SH' }])
    expect(calls).toEqual([
      {
        url: '/api/portfolio-plans/account-lineage-holdings?securities_account_id=acc-1',
        auth: 'Bearer token-1',
      },
    ])
  })
})
