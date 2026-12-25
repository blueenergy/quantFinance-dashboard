/**
 * Minimal mobile route helpers for secondary views.
 *
 * The app has no vue-router; tabs live in App.vue and secondary pages are
 * addressed with a single query schema:
 *   ?tab=<tab>&view=<view>&symbol=<symbol>&id=<id>
 *
 * Opening a secondary page pushes a history entry so the browser / iOS back
 * gesture closes it; popstate handlers in the owning view restore the page.
 * Initial deep links are consumed once through pendingSecondary and the URL is
 * cleaned by App.vue after the route has been captured.
 */
import { ref } from 'vue'

/** Secondary view -> the tab that owns it. */
export const SECONDARY_VIEW_TABS = {
  notifications: 'me',
  stock: 'watchlist',
  history: 'assistant',
  briefing: 'market',
}

const SECONDARY_VIEWS = Object.keys(SECONDARY_VIEW_TABS)

function clean(value, maxLength) {
  const text = String(value ?? '').trim()
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

export function parseRouteQuery(search) {
  let params
  try {
    params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  } catch {
    params = new URLSearchParams()
  }
  const rawView = clean(params.get('view'), 32)
  return {
    tab: clean(params.get('tab'), 32),
    view: SECONDARY_VIEWS.includes(rawView) ? rawView : '',
    symbol: clean(params.get('symbol'), 40),
    id: clean(params.get('id'), 200),
  }
}

export function buildRouteQuery({ tab = '', view = '', symbol = '', id = '' } = {}) {
  const qs = new URLSearchParams()
  if (tab) qs.set('tab', tab)
  if (view) qs.set('view', view)
  if (symbol) qs.set('symbol', symbol)
  if (id) qs.set('id', id)
  const text = qs.toString()
  return text ? `?${text}` : ''
}

export function buildRouteUrl(route) {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/m/'
  const hash = typeof window !== 'undefined' ? window.location.hash : ''
  return `${path}${buildRouteQuery(route)}${hash}`
}

export function pushSecondaryHistory(route) {
  if (typeof window === 'undefined' || !window.history) return false
  try {
    window.history.pushState({ mobileSecondary: true }, '', buildRouteUrl(route))
    return true
  } catch {
    return false
  }
}

/**
 * Close a pushed secondary entry. Returns true when history.back() was called
 * (the owning view's popstate handler will finish closing the view); false
 * when this was an initial deep link with no pushed entry to pop.
 */
export function dismissSecondaryHistory() {
  if (typeof window === 'undefined' || !window.history) return false
  try {
    if (window.history.state?.mobileSecondary) {
      window.history.back()
      return true
    }
  } catch {
    // ignore
  }
  return false
}

export const pendingSecondary = ref(null)

export function setPendingSecondary(route) {
  if (!route || !route.view) {
    pendingSecondary.value = null
    return
  }
  pendingSecondary.value = {
    tab: clean(route.tab, 32),
    view: route.view,
    symbol: clean(route.symbol, 40),
    id: clean(route.id, 200),
  }
}

export function takePendingSecondary(view) {
  const pending = pendingSecondary.value
  if (!pending || pending.view !== view) return null
  pendingSecondary.value = null
  return pending
}
