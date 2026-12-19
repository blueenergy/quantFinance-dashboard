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
