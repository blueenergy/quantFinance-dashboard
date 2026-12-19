const FEATURE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/

export function parseFeatureNamesText(text) {
  const raw = String(text || '').trim()
  if (!raw) return undefined
  const names = raw.split(/[\s,，]+/).filter(Boolean)
  if (!names.length) return undefined
  if (names.length > 100) throw new Error('feature_names 最多 100 个')
  const seen = new Set()
  for (const name of names) {
    if (!FEATURE_NAME_RE.test(name)) throw new Error(`feature_names 含非法名称：${name}`)
    if (seen.has(name)) throw new Error(`feature_names 有重复名称：${name}`)
    seen.add(name)
  }
  return names
}

export function parseModelParamsText(text, modelKind = 'ridge') {
  const raw = String(text || '').trim()
  if (!raw) return undefined
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('model_params 不是合法 JSON')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('model_params 必须是 JSON 对象')
  }
  if (!Object.keys(parsed).length) return undefined
  if ((modelKind || 'ridge') === 'rule_baseline') {
    throw new Error('rule_baseline 不接受 model_params')
  }
  return parsed
}

export function buildModelTrainingPayload(form) {
  const name = String(form.name || '').trim() || 'ML训练'
  const payload = {
    name,
    index_code: form.index_code || 'csi1000',
    model_kind: form.model_kind || 'ridge',
    train_days: Number(form.train_days) || 60,
    test_days: Number(form.test_days) || 20,
    purge_days: Number(form.purge_days) || 60,
  }
  const parquet = String(form.parquet_path || '').trim()
  if (parquet) payload.parquet_path = parquet
  const snapshot = String(form.snapshot_id || '').trim()
  if (snapshot) payload.snapshot_id = snapshot
  const modelId = String(form.model_id || '').trim()
  if (modelId) payload.model_id = modelId
  const featureNames = parseFeatureNamesText(form.feature_names_text)
  if (featureNames) payload.feature_names = featureNames
  const modelParams = parseModelParamsText(form.model_params_text, payload.model_kind)
  if (modelParams) payload.model_params = modelParams
  return payload
}

export function defaultModelTrainingForm() {
  return {
    name: 'ML训练',
    index_code: 'csi1000',
    model_kind: 'ridge',
    train_days: 60,
    test_days: 20,
    purge_days: 60,
    parquet_path: '',
    snapshot_id: '',
    model_id: '',
    feature_names_text: '',
    model_params_text: '',
    showAdvanced: false,
  }
}

const MODEL_KINDS = new Set(['rule_baseline', 'ridge', 'elasticnet', 'lightgbm'])
const INDEX_CODES = new Set(['hs300', 'a500', 'csi1000', 'csi2000'])

export function withModelTrainingRerunNameSuffix(baseName) {
  const name = String(baseName || '').trim() || 'ML训练'
  if (name.endsWith('(rerun)')) return name
  return `${name} (rerun)`
}

/** Map stored job.params (+ optional job name) into create-drawer form state. */
export function formFromJobParams(params = {}, jobName = '') {
  const defaults = defaultModelTrainingForm()
  const p = params && typeof params === 'object' ? params : {}
  const indexCode = INDEX_CODES.has(p.index_code) ? p.index_code : defaults.index_code
  const modelKind = MODEL_KINDS.has(p.model_kind) ? p.model_kind : defaults.model_kind
  const parquet_path = String(p.parquet_path || '').trim()
  const snapshot_id = String(p.snapshot_id || '').trim()
  const train_days = Number(p.train_days)
  const test_days = Number(p.test_days)
  const purge_days = Number(p.purge_days)
  const featureNames = Array.isArray(p.feature_names)
    ? p.feature_names.map((v) => String(v || '').trim()).filter(Boolean)
    : []
  const modelParams = p.model_params && typeof p.model_params === 'object' && !Array.isArray(p.model_params)
    ? p.model_params
    : null
  const hasModelParams = Boolean(modelParams && Object.keys(modelParams).length)
  return {
    ...defaults,
    name: String(jobName || p.name || defaults.name).trim() || defaults.name,
    index_code: indexCode,
    model_kind: modelKind,
    train_days: Number.isFinite(train_days) && train_days >= 5 ? train_days : defaults.train_days,
    test_days: Number.isFinite(test_days) && test_days >= 1 ? test_days : defaults.test_days,
    purge_days: Number.isFinite(purge_days) && purge_days >= 0 ? purge_days : defaults.purge_days,
    model_id: String(p.model_id || '').trim(),
    parquet_path,
    snapshot_id,
    feature_names_text: featureNames.join(', '),
    model_params_text: hasModelParams ? JSON.stringify(modelParams) : '',
    showAdvanced: Boolean(parquet_path || snapshot_id || featureNames.length || hasModelParams),
  }
}
