import request from '../utils/request'
import { parseSseLine, splitSseBuffer } from '../utils/assistantSse.js'

export function getAssistantStatus() {
  return request({ url: '/assistant/status', method: 'get' })
}

export function provisionAssistant() {
  return request({ url: '/assistant/provision', method: 'post', timeout: 180000 })
}

// 「问小悟」作为一个普通模块，申请走统一的模块授权链路。
export function requestAssistantModule() {
  return request({
    url: '/entitlements/request',
    method: 'post',
    data: { module_key: 'assistant' },
  })
}

export function getAssistantSuggestions(params = {}) {
  const query = {}
  for (const key of ['tab', 'symbol', 'name']) {
    if (params[key]) query[key] = params[key]
  }
  const details = params.details
  if (details && typeof details === 'object' && Object.keys(details).length) {
    query.details = JSON.stringify(details)
  }
  return request({ url: '/assistant/suggestions', method: 'get', params: query })
}

export function listAssistantConversations(params = {}) {
  return request({ url: '/assistant/conversations', method: 'get', params })
}

export function createAssistantConversation(title) {
  return request({
    url: '/assistant/conversations',
    method: 'post',
    data: title ? { title } : {},
  })
}

export function getAssistantActiveConversation() {
  return request({ url: '/assistant/active-conversation', method: 'get' })
}

export function setAssistantActiveConversation(conversationId) {
  return request({
    url: '/assistant/active-conversation',
    method: 'put',
    data: { conversation_id: conversationId || null },
  })
}

export function getAssistantConversation(conversationId) {
  return request({
    url: `/assistant/conversations/${encodeURIComponent(conversationId)}`,
    method: 'get',
  })
}

export function renameAssistantConversation(conversationId, title) {
  return request({
    url: `/assistant/conversations/${encodeURIComponent(conversationId)}`,
    method: 'patch',
    data: { title },
  })
}

export function deleteAssistantConversation(conversationId) {
  return request({
    url: `/assistant/conversations/${encodeURIComponent(conversationId)}`,
    method: 'delete',
  })
}

function assistantApiBase() {
  return String(import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '')
}

/**
 * Stream an assistant reply from `/assistant/chat/stream`.
 * Uses raw fetch so the Authorization header and AbortSignal can be attached.
 */
export async function streamAssistantChat({
  message,
  conversationId = null,
  context = null,
  signal,
  onEvent,
} = {}) {
  const token = localStorage.getItem('access_token')
  const base = assistantApiBase()
  const clientTimeZone =
    typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : ''
  const response = await fetch(`${base}/assistant/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message,
      conversation_id: conversationId || null,
      client_time_zone: clientTimeZone || null,
      context: context
        ? {
            tab: context.tab || '',
            symbol: context.symbol || '',
            name: context.name || '',
            ...(context.details &&
            typeof context.details === 'object' &&
            Object.keys(context.details).length
              ? { details: context.details }
              : {}),
          }
        : null,
    }),
    signal,
  })

  if (!response.ok) {
    let detail = ''
    try {
      detail = await response.text()
    } catch {
      // ignore body read failure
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
    const error = new Error(
      `HTTP ${response.status}${detailMessage ? `: ${detailMessage.slice(0, 200)}` : ''}`,
    )
    error.status = response.status
    throw error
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
        // ignore cancel failure
      }
    } else {
      try {
        reader.releaseLock()
      } catch {
        // ignore lock failure
      }
    }
  }
}
