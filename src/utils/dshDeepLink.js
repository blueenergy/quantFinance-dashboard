/** DSH deep-link helpers for the stock workbench. */

export const DEFAULT_DSH_URL = 'http://127.0.0.1:3090/'

/**
 * Normalize a configured DSH base URL to end with a slash.
 * @param {string} [envUrl]
 * @returns {string}
 */
export function resolveDshUrl(envUrl) {
  const raw = String(envUrl || DEFAULT_DSH_URL).trim()
  return raw.endsWith('/') ? raw : `${raw}/`
}

/**
 * Prompt copied to the clipboard before opening DSH. The skill name is
 * explicit so the agent loads the read-tool workflow, not the old fixed
 * deep_analysis action.
 * @param {string} [symbol]
 * @returns {string}
 */
function stockLabel(symbol, name) {
  const value = String(symbol || '').trim()
  const label = String(name || '').trim()
  return label ? `[${value} ${label}]` : `[${value}]`
}

/**
 * @param {string} [symbol]
 * @param {string} [name]
 * @returns {string}
 */
export function buildDshDeepAnalysisPrompt(symbol, name = '') {
  const value = String(symbol || '').trim()
  if (!value || value === '-') return ''
  const display = String(name || '').trim() ? `${String(name).trim()}（${value}）` : value
  return `${stockLabel(value, name)} 加载 stock-deep-analysis skill，分析 ${display}；先给一句话结论，再按 rubric 展开。`
}

/**
 * Lightweight daily check-in for an existing stock session: read the latest
 * memo, refresh current data, and report only what changed.
 * @param {string} [symbol]
 * @param {string} [name]
 * @returns {string}
 */
/**
 * Prompt for diagnosing a model-factory training job in DSH (read-only).
 * @param {string} [jobId]
 * @param {string} [jobName]
 * @returns {string}
 */
export function buildDshModelTrainingPrompt(jobId, jobName = '') {
  const value = String(jobId || '').trim()
  if (!value || value === '-') return ''
  const label = String(jobName || '').trim()
  const display = label ? `${label}（job_id: ${value}）` : `job_id: ${value}`
  return `加载 model-training-diagnosis skill，诊断模型工厂训练任务 ${display}：先读 model_training_options 与 model_training_result，给出一句话结论、关键证据、归因假设和按优先级排序的下一步实验参数 diff。先只读诊断，不要自动创建或重训任务；如果我确认要执行建议，再走 prepare_model_training_job → 我显式确认 → submit_model_training_job 流程。`
}

export function buildDshDailyBriefPrompt(symbol, name = '') {
  const value = String(symbol || '').trim()
  if (!value || value === '-') return ''
  const display = String(name || '').trim() ? `${String(name).trim()}（${value}）` : value
  return `${stockLabel(value, name)} 加载 stock-deep-analysis skill。读取 /workspace/analysis-memos 里 ${display} 最新的 memo，刷新 stock_kline / corporate_events / earnings_signals / market_spectrum；按「每日 brief」输出：较上次 memo 的价格/均线/量能变化、事件变化、是否触发 invalidation、valid_until / next_check 状态。不要写新 memo，除非出现实质变化。`
}

/**
 * Prompt for continuing a limit-up ladder stock analysis in DSH, reusing the
 * prior ladder/reasoning context via the read MCP tools.
 * @param {object} [context]
 * @returns {string}
 */
export function buildDshLimitUpPrompt(context = {}) {
  const symbol = String(context.symbol || '').trim()
  if (!symbol || symbol === '-') return ''
  const name = String(context.name || '').trim()
  const date = String(context.date || '').trim()
  const display = name ? `${name}（${symbol}）` : symbol
  const metaBits = []
  if (date) metaBits.push(`交易日 ${date}`)
  if (context.streak !== undefined && context.streak !== null && context.streak !== '') {
    metaBits.push(`${context.streak}板`)
  }
  if (context.sector) metaBits.push(`板块 ${context.sector}`)
  const meta = metaBits.length ? `（${metaBits.join('，')}）` : ''

  const reasoning = context.reasoning || {}
  const pick = (key) => String(reasoning[key] ?? context[key] ?? '').trim()
  const prior = []
  if (pick('tag')) prior.push(`tag=${pick('tag')}`)
  if (pick('sector_role')) prior.push(`sector_role=${pick('sector_role')}`)
  if (pick('reason')) prior.push(`reason=${pick('reason')}`)
  if (pick('leader_name') || pick('leader_basis')) {
    const target = `${pick('leader_name')}${pick('leader_symbol') ? `(${pick('leader_symbol')})` : ''}`
    prior.push(`龙头=${target}${pick('leader_basis') ? `：${pick('leader_basis')}` : ''}`)
  }
  if (pick('core_name') || pick('core_basis')) {
    const target = `${pick('core_name')}${pick('core_symbol') ? `(${pick('core_symbol')})` : ''}`
    prior.push(`中军=${target}${pick('core_basis') ? `：${pick('core_basis')}` : ''}`)
  }
  if (pick('follow_basis')) prior.push(`补涨/跟风依据=${pick('follow_basis')}`)
  const priorText = prior.length
    ? `已有连板归因：${prior.join('；')}。`
    : '该股暂无已生成连板归因，请先读取工具中的上下文。'
  const dateArg = date || '最新交易日'
  const reasonDateArg = date ? `, date="${date}"` : ''
  return `${stockLabel(symbol, name)} 加载 stock-deep-analysis skill，结合连板天梯做深入分析：${display}${meta}。先调用 limit_up_reasoning(symbol="${symbol}"${reasonDateArg}) 读取已有归因，再用 ladder_daily(date="${dateArg}") 与 ladder_narrative(date="${dateArg}") 获取当日涨停结构上下文，必要时用 stock_kline / stock_valuation_metrics / corporate_events / earnings_signals 验证。${priorText}请重点回答：1) 原有归因为何成立或不成立；2) 该股在板块梯队中的真实角色（龙头/中军/补涨/跟风/独立）及依据；3) 若为补涨/跟风，明确龙头与中军（含同行业容量票口径）并给出证据；4) 次日风险与关键价位；5) 与原有归因的分歧。先给一句话结论，再按 rubric 展开。`
}

/**
 * Prompt for a DSH deep review of the day's limit-up ladder narrative.
 * @param {string} [date]
 * @param {string} [headline]
 * @returns {string}
 */
export function buildDshLimitUpNarrativePrompt(date, headline = '') {
  const value = String(date || '').trim()
  if (!value) return ''
  const headlineText = String(headline || '').trim()
  return `[${value} 连板天梯] 加载 stock-deep-analysis skill，结合 ladder_daily(date="${value}") 与 ladder_narrative(date="${value}") 做当日涨停结构深度复盘${headlineText ? `（已有总结：${headlineText}）` : ''}。先用只读工具读取天梯、叙事与重点个股的 limit_up_reasoning，再按板块梳理：1) 今日主线与梯队健康度；2) 各主线龙头与中军（中军含同申万二级行业容量票口径），并给出依据；3) 补涨/跟风股相对龙头的位置与判断依据；4) 次日风险与观察信号。只使用工具数据，不编造。`
}
