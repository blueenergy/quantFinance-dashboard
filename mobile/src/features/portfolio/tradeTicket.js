/** Pure validation and payload helpers for the mobile trade ticket. */

import { normalizeSymbol } from '../stock/symbols.js'

export const TRADE_SYMBOL_PATTERN = /^\d{6}\.(SZ|SH|BJ)$/i

export function validateTradeForm(form, { canTrade = true, availableQty = null } = {}) {
  const symbol = normalizeSymbol(form?.symbol || '')
  const action = form?.action === 'sell' ? 'sell' : 'buy'
  const size = Number(form?.size)
  const priceType = form?.priceType === 'limit' ? 'limit' : 'market'
  const price = priceType === 'limit' ? Number(form?.price) : null

  if (!form?.securities_account_id) return { ok: false, message: '请选择证券账户' }
  if (!canTrade) return { ok: false, message: '账户未就绪，暂时不能下单' }
  if (!symbol || !TRADE_SYMBOL_PATTERN.test(symbol)) {
    return { ok: false, message: '请输入有效的股票代码，如 600114.SH' }
  }
  if (!Number.isFinite(size) || size <= 0) return { ok: false, message: '请输入交易数量' }
  if (size % 100 !== 0) return { ok: false, message: '数量必须为 100 的整数倍' }
  if (action === 'sell' && availableQty !== null && availableQty !== undefined) {
    const limit = Number(availableQty)
    if (Number.isFinite(limit) && size > limit) {
      return { ok: false, message: `可卖数量不足，最多 ${limit} 股` }
    }
  }
  if (priceType === 'limit' && (!Number.isFinite(price) || price <= 0)) {
    return { ok: false, message: '请输入有效的限价' }
  }
  return { ok: true, message: '' }
}

export function buildTradePayload(form) {
  const action = form?.action === 'sell' ? 'sell' : 'buy'
  const priceType = form?.priceType === 'limit' ? 'limit' : 'market'
  return {
    securities_account_id: String(form?.securities_account_id || ''),
    symbol: normalizeSymbol(form?.symbol || ''),
    action,
    size: Number(form?.size),
    price: priceType === 'limit' ? Number(form?.price) : null,
  }
}

export function estimateTradeAmount(form) {
  const size = Number(form?.size)
  const priceType = form?.priceType === 'limit' ? 'limit' : 'market'
  const price = priceType === 'limit' ? Number(form?.price) : Number(form?.referencePrice)
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(price) || price <= 0) return null
  return size * price
}
