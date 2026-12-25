/**
 * Mobile tab visibility follows the desktop module entitlements.
 *
 * Tabs declare the module keys from `/api/user/navigation-tabs` they depend
 * on (any one of them is enough). Tabs without `modules` are always shown
 * (assistant is gated by DSH status; "me" holds logout/install actions).
 *
 * `visibleIds` === null means the policy has not loaded or failed — fail open
 * so a transient network error never hides the whole app; the backend module
 * guard still protects the data.
 */
export function filterVisibleTabs(tabs, visibleIds) {
  if (!Array.isArray(visibleIds)) return tabs
  const allowed = new Set(visibleIds)
  return tabs.filter(
    (tab) => !Array.isArray(tab.modules) || !tab.modules.length || tab.modules.some((key) => allowed.has(key)),
  )
}

/** Pick the active tab, falling back to the first visible one. */
export function resolveActiveTabId(visibleTabs, preferredId) {
  const list = Array.isArray(visibleTabs) ? visibleTabs : []
  if (list.some((tab) => tab.id === preferredId)) return preferredId
  return list[0]?.id || 'market'
}
