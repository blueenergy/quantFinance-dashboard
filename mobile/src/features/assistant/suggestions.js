import { fetchAssistantSuggestions } from '../../api.js'
import {
  assistantContextKey,
  fallbackSuggestions,
  normalizeAssistantContext,
} from '../../utils/assistantContext.js'

/**
 * Context-aware suggested questions for 「问小悟」.
 *
 * The backend (`GET /api/assistant/suggestions`) is the source of truth for
 * page-specific questions. This module only adds a short-lived memory cache so
 * tab switches do not refetch, plus a local fallback so the assistant still
 * opens when the network or the endpoint fails.
 *
 * Cache is intentionally per app session: watchlist counts and page entities
 * change more often than the TTL, and stale storage across logins would leak
 * one user's question text to another.
 */

export const SUGGESTIONS_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 40

const cache = new Map()
const inflight = new Map()

export function toSuggestionItems(payload) {
  const rows = Array.isArray(payload?.suggestions) ? payload.suggestions : []
  return rows
    .map((item, index) => {
      const text = String(item?.text ?? '').trim()
      const id = String(item?.id || `suggestion-${index}`)
      return { id, text }
    })
    .filter((item) => item.text)
    .slice(0, 4)
}

export function clearAssistantSuggestionCache() {
  cache.clear()
  inflight.clear()
}

function requestParams(context) {
  const params = {}
  if (context.tab) params.tab = context.tab
  if (context.symbol) params.symbol = context.symbol
  if (context.name) params.name = context.name
  if (Object.keys(context.details).length) params.details = JSON.stringify(context.details)
  return params
}

function pruneCache() {
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) return
    cache.delete(oldest)
  }
}

/**
 * Fetch suggestions for the current page context.
 * Throws on network / HTTP / empty-payload failures; callers decide on fallback.
 */
export async function loadAssistantSuggestions(context, { force = false } = {}) {
  const ctx = normalizeAssistantContext(context)
  const key = assistantContextKey(ctx)
  const now = Date.now()

  if (!force) {
    const cached = cache.get(key)
    if (cached && now - cached.at < SUGGESTIONS_TTL_MS) return cached.items
    const pending = inflight.get(key)
    if (pending) return pending
  }

  const pending = fetchAssistantSuggestions(requestParams(ctx))
    .then((payload) => {
      const items = toSuggestionItems(payload)
      if (!items.length) throw new Error('assistant suggestions empty')
      cache.set(key, { at: Date.now(), items })
      pruneCache()
      return items
    })
    .finally(() => {
      if (inflight.get(key) === pending) inflight.delete(key)
    })

  inflight.set(key, pending)
  return pending
}

/** Always resolves: falls back to local questions if the endpoint fails. */
export async function loadAssistantSuggestionsWithFallback(context) {
  try {
    return { items: await loadAssistantSuggestions(context), fallback: false }
  } catch {
    return { items: fallbackSuggestions(context), fallback: true }
  }
}
