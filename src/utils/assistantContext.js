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
})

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

export function resolveAssistantContext(state = assistantContextState) {
  const tab = state.activeTab || ''
  return {
    tab,
    symbol: state.symbols[tab] || '',
    name: state.names[tab] || '',
  }
}

export function assistantContextKey(context) {
  const ctx = context || {}
  return [ctx.tab || '', ctx.symbol || '', ctx.name || ''].join('|')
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
  return symbolLabel ? `${tabLabel} · ${symbolLabel}` : tabLabel
}

export function resetAssistantContext() {
  assistantContextState.activeTab = ''
  assistantContextState.symbols = {}
  assistantContextState.names = {}
}
