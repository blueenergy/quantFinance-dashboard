/** Helpers for grouping account positions by strategy lineage (mobile holdings). */

export function accountLineageKey(row) {
  const strategyTemplateId = String(row?.strategy_template_id || '').trim()
  const paramsHash = String(row?.params_hash || '').trim()
  if (!strategyTemplateId || !paramsHash) return ''
  return `${strategyTemplateId}:${paramsHash}`
}

export function groupLineageHoldings(rows) {
  if (!Array.isArray(rows)) return []
  const groups = new Map()
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    const key = accountLineageKey(raw)
    if (!key) continue
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        strategy_template_id: String(raw.strategy_template_id || ''),
        params_hash: String(raw.params_hash || ''),
        params_hash_short: String(
          raw.params_hash_short || String(raw.params_hash || '').slice(0, 8),
        ),
        strategy_name: String(raw.strategy_name || ''),
        paused: Boolean(raw.paused),
        holdings: [],
        totalShares: 0,
      }
      groups.set(key, group)
    }
    const shares = Number(raw.shares || 0)
    const safeShares = Number.isFinite(shares) ? Math.max(0, shares) : 0
    group.holdings.push({
      ...raw,
      symbol: String(raw.symbol || ''),
      stock_name: String(raw.stock_name || raw.name || ''),
      shares: safeShares,
    })
    group.totalShares += safeShares
    if (!group.strategy_name && raw.strategy_name) {
      group.strategy_name = String(raw.strategy_name)
    }
    group.paused = group.paused || Boolean(raw.paused)
  }
  return Array.from(groups.values()).map((group) => ({
    ...group,
    holdings: [...group.holdings].sort(
      (a, b) => b.shares - a.shares || a.symbol.localeCompare(b.symbol),
    ),
  })).sort(
    (a, b) =>
      b.totalShares - a.totalShares
      || a.strategy_template_id.localeCompare(b.strategy_template_id)
      || a.params_hash.localeCompare(b.params_hash),
  )
}

export function lineageDisplayName(group) {
  const name = String(group?.strategy_name || '').trim()
  const hash = String(group?.params_hash_short || String(group?.params_hash || '').slice(0, 8))
  if (name && hash) return `${name} · ${hash}`
  if (name) return name
  if (group?.strategy_template_id) return `${group.strategy_template_id} · ${hash || '-'}`
  return '策略组合'
}
