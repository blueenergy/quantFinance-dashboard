function dateKey(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 8)
}

/**
 * Order FIFO trade-history rows for display.
 *
 * The API builders group rows by symbol and emit FIFO matches in fill order,
 * which leaves the table looking unsorted once dates are shown. Keep the
 * closed history newest-first by sell date, then buy date. Open lots follow
 * (when "show all" is enabled) newest buy first.
 */
export function sortTradeHistoryRows(rows) {
  return [...(rows || [])].sort((a, b) => {
    const aOpen = a?.status === 'open' ? 1 : 0
    const bOpen = b?.status === 'open' ? 1 : 0
    if (aOpen !== bOpen) return aOpen - bOpen

    const sell = dateKey(b?.sell_date).localeCompare(dateKey(a?.sell_date))
    if (sell) return sell
    const buy = dateKey(b?.buy_date).localeCompare(dateKey(a?.buy_date))
    if (buy) return buy

    const rebalance = dateKey(b?.rebalance_date).localeCompare(dateKey(a?.rebalance_date))
    if (rebalance) return rebalance
    const symbol = String(a?.symbol || '').localeCompare(String(b?.symbol || ''))
    if (symbol) return symbol
    return String(a?.trade_id || '').localeCompare(String(b?.trade_id || ''))
  })
}
