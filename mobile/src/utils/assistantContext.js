import { reactive } from 'vue'

/**
 * Page context shared between mobile views and 「问小悟」.
 *
 * The backend assistant speaks desktop tab ids (`market-analysis`,
 * `stock-workbench`, `securities`, ...). Mobile tabs are different, so this
 * module is the single mapping from a mobile page to the backend profile used
 * by `GET /api/assistant/suggestions` and `POST /api/assistant/chat/stream`.
 *
 * Keep this file dependency-free (Vue only): the API client imports it to
 * normalize outgoing `context` payloads, so it must not import the API client.
 */

export const MOBILE_PAGE_CONTEXTS = {
  market: { tab: 'market-analysis', label: '市场' },
  'market-briefing': { tab: 'market-analysis', label: '今日速览' },
  'national-team': { tab: 'national-team', label: '国家队' },
  watchlist: { tab: 'watchlist', label: '自选' },
  portfolio: { tab: 'securities', label: '持仓' },
  stock: { tab: 'stock-workbench', label: '个股' },
  me: { tab: '', label: '我的' },
}

const MAX_DETAIL_FIELDS = 12
const MAX_DETAIL_VALUE_CHARS = 160
const MAX_SYMBOL_CHARS = 32
const MAX_NAME_CHARS = 64

function cleanText(value, maxLength) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

export function normalizeAssistantDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {}
  const out = {}
  for (const rawKey of Object.keys(details).sort()) {
    const key = cleanText(rawKey, 40)
    if (!key) continue
    const value = details[rawKey]
    let text = ''
    if (typeof value === 'boolean') text = value ? 'true' : 'false'
    else if (typeof value === 'number' && Number.isFinite(value)) text = String(value)
    else if (typeof value === 'string') text = value
    else continue
    text = cleanText(text, MAX_DETAIL_VALUE_CHARS)
    if (!text) continue
    out[key] = text
    if (Object.keys(out).length >= MAX_DETAIL_FIELDS) break
  }
  return out
}

export function normalizeAssistantSymbol(symbol) {
  const text = cleanText(symbol, MAX_SYMBOL_CHARS).toUpperCase()
  return text === '-' ? '' : text
}

export function normalizeAssistantContext(context) {
  const ctx = context && typeof context === 'object' ? context : {}
  return {
    page: cleanText(ctx.page, 32),
    tab: cleanText(ctx.tab, 64),
    symbol: normalizeAssistantSymbol(ctx.symbol),
    name: cleanText(ctx.name, MAX_NAME_CHARS),
    details: normalizeAssistantDetails(ctx.details),
  }
}

/** Resolve a mobile page (market / watchlist / stock ...) into a backend profile. */
export function resolveMobileContext(page, { symbol = '', name = '', details = {} } = {}) {
  const key = cleanText(page, 32)
  const base = MOBILE_PAGE_CONTEXTS[key] || { tab: '', label: '' }
  const isStock = key === 'stock'
  return normalizeAssistantContext({
    page: key,
    tab: base.tab,
    symbol: isStock ? symbol : '',
    name: isStock ? name : '',
    details,
  })
}

/**
 * Reactive current page context. Views call `setAssistantPage` on activation
 * (and when a stock detail page opens/closes); the assistant reads it live.
 */
export const assistantContextState = reactive({
  page: '',
  tab: '',
  symbol: '',
  name: '',
  details: {},
})

export function setAssistantPage(page, options = {}) {
  const resolved = resolveMobileContext(page, options)
  assistantContextState.page = resolved.page
  assistantContextState.tab = resolved.tab
  assistantContextState.symbol = resolved.symbol
  assistantContextState.name = resolved.name
  assistantContextState.details = resolved.details
}

/** Enrich the active stock context with the name once the detail API returns it. */
export function setAssistantStockName(symbol, name) {
  const sym = normalizeAssistantSymbol(symbol)
  const cleaned = cleanText(name, MAX_NAME_CHARS)
  if (!sym || !cleaned) return
  if (assistantContextState.page !== 'stock') return
  if (assistantContextState.symbol !== sym) return
  if (assistantContextState.name === cleaned) return
  assistantContextState.name = cleaned
}

/** Stable cache key; detail order never changes the key. */
export function assistantContextKey(context) {
  const ctx = normalizeAssistantContext(context)
  const details = ctx.details
  const detailKey = Object.keys(details).length ? JSON.stringify(details) : ''
  return [ctx.tab, ctx.symbol, ctx.name, detailKey].join('|')
}

/** Compact payload for `/assistant/suggestions` and the chat stream. */
export function toAssistantRequestContext(context) {
  const ctx = normalizeAssistantContext(context)
  const hasDetails = Object.keys(ctx.details).length > 0
  if (!ctx.tab && !ctx.symbol && !hasDetails) return null
  const out = { tab: ctx.tab, symbol: ctx.symbol, name: ctx.name }
  if (hasDetails) out.details = ctx.details
  return out
}

/** Human label for the assistant header ("持仓", "个股 · 东睦股份"). */
export function describeAssistantContext(context) {
  const ctx = normalizeAssistantContext(context)
  if (ctx.page === 'stock' || ctx.tab === 'stock-workbench') {
    const target = ctx.name || ctx.symbol
    return target ? `个股 · ${target}` : '个股'
  }
  const base = MOBILE_PAGE_CONTEXTS[ctx.page]
  if (base?.label) return base.label
  return ctx.tab || '首页'
}

/** Last-resort questions when the suggestions API is unreachable. */
export function fallbackSuggestions(context) {
  const ctx = normalizeAssistantContext(context)
  if (ctx.tab === 'stock-workbench' && ctx.symbol) {
    const label = ctx.name ? `${ctx.name}（${ctx.symbol}）` : ctx.symbol
    return [
      { id: 'fallback-stock-summary', text: `用 3 句话总结 ${label} 最近的变化` },
      { id: 'fallback-stock-sides', text: `${label} 当前技术面、资金面和基本面各怎么看？` },
      { id: 'fallback-stock-risk', text: `给出 ${label} 的持有/加减仓判断，并说明主要风险和失效条件` },
    ]
  }
  return [
    { id: 'fallback-market', text: '今天大盘怎么看？' },
    { id: 'fallback-risk', text: '我持仓的主要风险点是什么？' },
    { id: 'fallback-flow', text: '最近哪些板块有资金流入？' },
  ]
}
