/**
 * Mobile API client — talks to the same /api gateway as the desktop dashboard.
 * Auth uses the same localStorage keys ('access_token' / 'user_info') so the
 * session is shared on the same device+origin.
 */
import { parseSseLine, splitSseBuffer } from '../../src/utils/assistantSse.js'

const API_BASE = String(import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function readStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // storage full / private mode — ignore
  }
}

export function removeStorage(key) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

export function getToken() {
  return readStorage('access_token')
}

export function getStoredUser() {
  try {
    return JSON.parse(readStorage('user_info') || 'null')
  } catch {
    return null
  }
}

export function setSession(authData) {
  if (!authData?.access_token) return
  writeStorage('access_token', authData.access_token)
  writeStorage('user_info', JSON.stringify(authData.user || null))
}

export function clearSession() {
  removeStorage('access_token')
  removeStorage('user_info')
}

function notifyUnauthorized() {
  try {
    window.dispatchEvent(new Event('mobile:unauthorized'))
  } catch {
    // ignore
  }
}

export function buildUrl(path, params) {
  let url = `${API_BASE}${path}`
  if (params && typeof params === 'object') {
    const qs = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue
      qs.append(key, String(value))
    }
    const query = qs.toString()
    if (query) url += `?${query}`
  }
  return url
}

export async function apiRequest(path, { method = 'GET', params = null, body = undefined, signal } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError('网络请求失败，请检查网络连接', 0)
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const detail = payload?.detail ?? payload?.message ?? payload?.error
    const message = typeof detail === 'string' && detail.trim() ? detail : `请求失败 (${response.status})`
    if (response.status === 401) {
      clearSession()
      notifyUnauthorized()
    }
    throw new ApiError(message, response.status)
  }
  return payload
}

async function requestOrNull(path, options) {
  try {
    return await apiRequest(path, options)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

// ── Auth ────────────────────────────────────────────────────────────────
export function fetchCaptcha() {
  return apiRequest('/auth/captcha')
}

export function loginWithPassword({ username, password, captchaId, captchaCode }) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: {
      username,
      password,
      captcha_id: captchaId || null,
      captcha_code: captchaCode || null,
    },
  })
}

// ── Notifications ───────────────────────────────────────────────────────
export async function fetchNotifications({ unreadOnly = false, limit = 50 } = {}) {
  const body = await apiRequest('/notifications', {
    params: {
      unread_only: unreadOnly ? 'true' : undefined,
      limit,
    },
  })
  const data = body?.data || {}
  return {
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
    unreadCount: Number(data.unread_count || 0),
  }
}

export function markNotificationRead(notificationId) {
  return apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
  })
}

export function markAllNotificationsRead() {
  return apiRequest('/notifications/read-all', { method: 'POST' })
}

export function deleteNotification(notificationId) {
  return apiRequest(`/notifications/${encodeURIComponent(notificationId)}`, {
    method: 'DELETE',
  })
}

// ── Notification settings & Web Push ────────────────────────────────────
export async function fetchNotificationSettings() {
  const body = await apiRequest('/notifications/settings')
  return body?.data || {}
}

export async function updateNotificationSettings(patch) {
  const body = await apiRequest('/notifications/settings', { method: 'PUT', body: patch })
  return body?.data || {}
}

export async function fetchPushConfig() {
  const body = await apiRequest('/push/config')
  return body?.data || { available: false, public_key: null, subscription_count: 0 }
}

export function registerPushSubscription(subscription) {
  return apiRequest('/push/subscriptions', { method: 'POST', body: subscription })
}

export function unregisterPushSubscription(endpoint) {
  return apiRequest('/push/unsubscribe', { method: 'POST', body: { endpoint } })
}

export function sendTestPush() {
  return apiRequest('/push/test', { method: 'POST' })
}

// ── Navigation / module entitlements ────────────────────────────────────
export async function fetchNavigationTabs() {
  const body = await apiRequest('/user/navigation-tabs')
  const ids = body?.data?.visible_tab_ids
  return Array.isArray(ids) ? ids : null
}

// ── Market ──────────────────────────────────────────────────────────────
export function fetchMarketRegimeLatest() {
  return requestOrNull('/market-regime/latest')
}

export function fetchMarketRegimeAnalysisLatest() {
  return requestOrNull('/market-regime/analysis/latest')
}

export function fetchMarketAnalysisSummary() {
  return apiRequest('/market-analysis/summary')
}

// ── Watchlist ───────────────────────────────────────────────────────────
export async function fetchWatchlistRealtime() {
  const body = await apiRequest('/user/watchlist-stocks/realtime')
  if (body && body.success === false) {
    throw new ApiError(body.message || '获取自选股失败', 0)
  }
  return Array.isArray(body?.data) ? body.data : []
}

// ── Portfolio / trader ──────────────────────────────────────────────────
export async function fetchSecuritiesAccounts() {
  const rows = await apiRequest('/user/securities_accounts')
  return Array.isArray(rows) ? rows : []
}

export function fetchTraderAccount(accountId) {
  return apiRequest('/trader/account', {
    params: accountId ? { securities_account_id: accountId } : null,
  })
}

export async function fetchTraderPositions(accountId) {
  const body = await apiRequest('/trader/positions', {
    params: accountId ? { securities_account_id: accountId } : null,
  })
  return Array.isArray(body?.data) ? body.data : []
}

export async function fetchTraderEquity(accountId) {
  const body = await apiRequest('/trader/account/equity', {
    params: accountId
      ? { securities_account_id: accountId, include_live: 'true' }
      : { include_live: 'true' },
  })
  return Array.isArray(body?.data) ? body.data : []
}

// ── National team ───────────────────────────────────────────────────────
export function fetchNationalTeamSnapshot(params = {}) {
  return apiRequest('/etf/national-team/snapshot', { params })
}

export function fetchNationalTeamEntryLadder(params = {}) {
  return apiRequest('/etf/national-team/entry-ladder', { params })
}

export function fetchNationalTeamCurve(params = {}) {
  return apiRequest('/etf/national-team/curve', { params })
}

// ── Assistant SSE ───────────────────────────────────────────────────────
export function fetchAssistantStatus() {
  return apiRequest('/assistant/status')
}

/**
 * Stream an assistant reply from POST /api/assistant/chat/stream.
 * Events: conv_id, msg_id, conv_title, token (content), error, done, [DONE].
 */
export async function streamAssistantChat({ message, conversationId = null, signal, onEvent } = {}) {
  const token = getToken()
  const clientTimeZone =
    typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : ''

  let response
  try {
    response = await fetch(`${API_BASE}/assistant/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId || null,
        client_time_zone: clientTimeZone || null,
        context: null,
      }),
      signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError('网络请求失败，请检查网络连接', 0)
  }

  if (!response.ok) {
    let detail = ''
    try {
      detail = await response.text()
    } catch {
      // ignore
    }
    let detailMessage = ''
    if (detail) {
      try {
        const parsed = JSON.parse(detail)
        detailMessage = typeof parsed?.detail === 'string' ? parsed.detail : detail
      } catch {
        detailMessage = detail
      }
    }
    if (response.status === 401) {
      clearSession()
      notifyUnauthorized()
    }
    throw new ApiError(
      `请求失败 (${response.status})${detailMessage ? `: ${detailMessage.slice(0, 120)}` : ''}`,
      response.status,
    )
  }

  let finished = false
  const dispatch = (lines) => {
    for (const line of lines) {
      if (finished) return
      const event = parseSseLine(line)
      if (!event) continue
      if (event.type === '_done') {
        finished = true
        return
      }
      if (typeof onEvent === 'function') onEvent(event)
    }
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const raw = await response.text()
    const { lines, rest } = splitSseBuffer(raw)
    dispatch(rest ? lines.concat([rest]) : lines)
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (!finished) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const { lines, rest } = splitSseBuffer(buffer)
      buffer = rest
      dispatch(lines)
    }
    if (!finished) {
      buffer += decoder.decode()
      const { lines, rest } = splitSseBuffer(buffer)
      dispatch(rest ? lines.concat([rest]) : lines)
    }
  } finally {
    if (finished) {
      try {
        await reader.cancel()
      } catch {
        // ignore
      }
    } else {
      try {
        reader.releaseLock()
      } catch {
        // ignore
      }
    }
  }
}
