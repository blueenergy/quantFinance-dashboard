import { describe, expect, it } from 'vitest'
import {
  buildTradePayload,
  estimateTradeAmount,
  validateTradeForm,
} from '../features/portfolio/tradeTicket.js'

describe('mobile trade ticket helpers', () => {
  const base = {
    securities_account_id: 'acc-1',
    symbol: '600114',
    action: 'buy',
    size: '100',
    priceType: 'market',
    price: '',
  }

  it('normalizes symbols and builds a market payload', () => {
    expect(validateTradeForm(base)).toEqual({ ok: true, message: '' })
    expect(buildTradePayload(base)).toEqual({
      securities_account_id: 'acc-1',
      symbol: '600114.SH',
      action: 'buy',
      size: 100,
      price: null,
    })
  })

  it('rejects missing accounts, unready accounts, odd lots, and invalid limits', () => {
    expect(validateTradeForm({ ...base, securities_account_id: '' }).message).toContain('证券账户')
    expect(validateTradeForm(base, { canTrade: false }).message).toContain('未就绪')
    expect(validateTradeForm({ ...base, size: '150' }).message).toContain('100 的整数倍')
    expect(
      validateTradeForm({ ...base, priceType: 'limit', price: '' }).message,
    ).toContain('限价')
  })

  it('caps sells at available quantity and estimates amounts', () => {
    const sell = { ...base, action: 'sell', size: '500' }
    expect(validateTradeForm(sell, { availableQty: 300 }).message).toContain('可卖数量不足')
    expect(validateTradeForm({ ...sell, size: '200' }, { availableQty: 300 }).ok).toBe(true)
    expect(estimateTradeAmount({ ...base, size: 200, referencePrice: 12.34 })).toBe(2468)
    expect(
      estimateTradeAmount({ ...base, size: 200, priceType: 'limit', price: 11.8 }),
    ).toBe(2360)
  })
})
