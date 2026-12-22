import { reactive } from 'vue'
import { NAV_TABS } from './navCatalog.js'

/**
 * Page context shared between dashboard views and the floating assistant.
 * Symbols are stored per tab so switching tabs never loses the stock the user
 * was last looking at on that tab.
 */
export const assistantContextState = reactive({
  activeTab: '',
  symbols: {},
  names: {},
  details: {},
})

const MAX_DETAIL_FIELDS = 12
const MAX_DETAIL_VALUE_CHARS = 160

export function normalizeAssistantDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {}
  const out = {}
  for (const rawKey of Object.keys(details).sort()) {
    const key = String(rawKey || '').trim()
    if (!key || key.length > 40) continue
    const value = details[rawKey]
    let text = ''
    if (typeof value === 'boolean') text = value ? 'true' : 'false'
    else if (typeof value === 'number' && Number.isFinite(value)) text = String(value)
    else if (typeof value === 'string') text = value
    else continue
    text = text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (text.length > MAX_DETAIL_VALUE_CHARS) {
      text = `${text.slice(0, MAX_DETAIL_VALUE_CHARS - 1)}…`
    }
    out[key] = text
    if (Object.keys(out).length >= MAX_DETAIL_FIELDS) break
  }
  return out
}

export function setAssistantActiveTab(tab) {
  assistantContextState.activeTab = String(tab || '')
}

export function setAssistantTabSymbol(tab, symbol, name = '') {
  const key = String(tab || '')
  if (!key) return
  const normalizedSymbol = String(symbol || '').trim()
  const normalizedName = String(name || '').trim()
  if (normalizedSymbol) assistantContextState.symbols[key] = normalizedSymbol
  else delete assistantContextState.symbols[key]
  if (normalizedName) assistantContextState.names[key] = normalizedName
  else delete assistantContextState.names[key]
}

/**
 * Register optional per-page scalar details (selected entity ids, filters...).
 * They are stored per tab like symbols, and cleared by passing an empty object.
 */
export function setAssistantTabDetails(tab, details) {
  const key = String(tab || '')
  if (!key) return
  const normalized = normalizeAssistantDetails(details)
  if (Object.keys(normalized).length) assistantContextState.details[key] = normalized
  else delete assistantContextState.details[key]
}

export function resolveAssistantContext(state = assistantContextState) {
  const tab = state.activeTab || ''
  const context = {
    tab,
    symbol: state.symbols?.[tab] || '',
    name: state.names?.[tab] || '',
  }
  const details = normalizeAssistantDetails(state.details?.[tab])
  if (Object.keys(details).length) context.details = details
  return context
}

export function assistantContextKey(context) {
  const ctx = context || {}
  const base = [ctx.tab || '', ctx.symbol || '', ctx.name || '']
  const details = normalizeAssistantDetails(ctx.details)
  const detailsKey = Object.keys(details).length ? JSON.stringify(details) : ''
  return detailsKey ? `${base.join('|')}|${detailsKey}` : base.join('|')
}

const DETAIL_LABEL_KEYS = [
  ['job_name', 'job_id'],
  ['batch_name', 'batch_id'],
  ['loop_id'],
  ['plan_id'],
  ['model_id'],
  ['generation_task_id'],
  ['entry_title', 'entry_key'],
  ['strategy_name', 'strategy_key'],
  ['task_id'],
  ['preset'],
]

function describeAssistantDetail(details) {
  const normalized = normalizeAssistantDetails(details)
  for (const keys of DETAIL_LABEL_KEYS) {
    for (const key of keys) {
      const value = normalized[key]
      if (!value) continue
      return value.length > 32 ? `${value.slice(0, 31)}…` : value
    }
  }
  return ''
}

export function describeAssistantContext(context) {
  const ctx = context || {}
  const tab = ctx.tab || ''
  const nav = NAV_TABS.find((item) => item.id === tab)
  const tabLabel = nav
    ? nav.name.replace(/^[^一-龥A-Za-z0-9]+/, '').trim()
    : (tab || '首页')
  const symbolLabel = ctx.symbol
    ? `${ctx.symbol}${ctx.name ? `（${ctx.name}）` : ''}`
    : ''
  const entityLabel = symbolLabel || describeAssistantDetail(ctx.details)
  return entityLabel ? `${tabLabel} · ${entityLabel}` : tabLabel
}

export function resetAssistantContext() {
  assistantContextState.activeTab = ''
  assistantContextState.symbols = {}
  assistantContextState.names = {}
  assistantContextState.details = {}
}
