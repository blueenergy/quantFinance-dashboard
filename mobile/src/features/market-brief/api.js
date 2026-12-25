/** Mobile market briefing APIs (all read-only). */
import { ApiError, apiRequest } from '../../api.js'

function ensureSuccess(body, fallback) {
  if (!body || typeof body !== 'object') throw new ApiError(fallback, 0)
  if (body.success === false) {
    throw new ApiError(body.message || body.error || fallback, 0)
  }
  return body
}

export async function fetchMarketBrief({ signal } = {}) {
  const body = await apiRequest('/mobile/market-brief', { signal })
  return ensureSuccess(body, '加载今日速览失败')
}
