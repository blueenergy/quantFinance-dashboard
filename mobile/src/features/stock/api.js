/** Stock detail + watchlist write APIs (mobile). */
import { ApiError, apiRequest } from '../../api.js'

export async function fetchStockInfo(symbol) {
  const body = await apiRequest(`/stock/info/${encodeURIComponent(symbol)}`)
  if (body?.success === false) return null
  return body?.data || null
}

export async function searchStocks(query) {
  const body = await apiRequest('/stock/search', { params: { q: query } })
  if (body?.success === false) {
    throw new ApiError(body.message || '搜索股票失败', 0)
  }
  return Array.isArray(body?.data) ? body.data : []
}

export async function fetchStockIntradayLine(symbol, date = null) {
  const body = await apiRequest('/intraday-line/', {
    params: { symbol, date: date || undefined },
  })
  if (body?.success === false) {
    throw new ApiError(body.message || '获取分时线失败', 0)
  }
  return body || null
}

export async function fetchStockDailyKline(symbol, { limit = 60 } = {}) {
  const body = await apiRequest('/kline-series', {
    params: { symbol, limit, adjust: 'qfq' },
  })
  if (body?.success === false) {
    throw new ApiError(body.message || '获取日K失败', 0)
  }
  return Array.isArray(body?.data) ? body.data : []
}

export async function fetchWatchlistSymbols() {
  const body = await apiRequest('/user/watchlist')
  if (body?.success === false) {
    throw new ApiError(body.message || '获取自选列表失败', 0)
  }
  const symbols = body?.data?.symbols
  return Array.isArray(symbols) ? symbols.map(String) : []
}

export async function addToWatchlist(symbol) {
  const body = await apiRequest('/user/watchlist/add', {
    method: 'POST',
    body: { symbol },
  })
  if (body?.success === false) {
    throw new ApiError(body.message || '添加自选失败', 0)
  }
}

export async function removeFromWatchlist(symbol) {
  const body = await apiRequest(`/user/watchlist/remove/${encodeURIComponent(symbol)}`, {
    method: 'DELETE',
  })
  if (body?.success === false) {
    throw new ApiError(body.message || '移除自选失败', 0)
  }
}
