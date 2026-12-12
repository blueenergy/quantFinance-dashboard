<template>
  <div
    v-if="open"
    class="drawer-overlay"
    @click.self="$emit('close')"
  >
    <aside
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @keydown.esc.stop="$emit('close')"
    >
      <header class="drawer-head">
        <div>
          <h3>{{ title }}</h3>
          <p class="muted">{{ subtitle }}</p>
        </div>
        <button type="button" class="link-btn" @click="$emit('close')">关闭 ✕</button>
      </header>
      <div class="drawer-body">
        <div class="form-grid">
          <label>
            名称
            <input :value="form.name" @input="onNameInput" />
          </label>
          <label>
            universe
            <select :value="form.universe_index" @change="onUniverseChange">
              <option v-for="universe in universeOptions" :key="universe.value" :value="universe.value">
                {{ universe.label }}
              </option>
            </select>
          </label>
          <label>
            申万行业 L1
            <select :value="form.industry_l1 || ''" @change="onIndustryChange">
              <option value="">全市场（不过滤）</option>
              <option v-for="item in industryOptions" :key="item.code" :value="item.code">
                {{ item.name }} ({{ item.code }})
              </option>
            </select>
            <small v-if="form.industry_l1" class="field-hint">单行业研究建议 Top-N 5–10；基准默认切到行业指数</small>
          </label>
          <label>
            start_date
            <input :value="form.start_date" type="date" @input="patchForm({ start_date: $event.target.value })" />
          </label>
          <label>
            end_date
            <input :value="form.end_date" type="date" @input="patchForm({ end_date: $event.target.value })" />
          </label>
          <label>
            评估协议
            <select
              :value="form.evaluation_protocol || 'in_sample'"
              @change="patchForm({ evaluation_protocol: $event.target.value })"
            >
              <option value="in_sample">样本内（默认）</option>
              <option value="walk_forward">走查 / Walk-forward</option>
              <option value="oos_holdout">样本外持有（OOS holdout）</option>
            </select>
            <small class="field-hint">声明写入任务 params；样本外任务必须晚于选择窗口</small>
          </label>
          <label v-if="form.evaluation_protocol === 'oos_holdout'">
            选择窗口 start
            <input
              :value="form.selection_start_date || ''"
              type="date"
              @input="patchForm({ selection_start_date: $event.target.value })"
            />
          </label>
          <label v-if="form.evaluation_protocol === 'oos_holdout'">
            选择窗口 end
            <input
              :value="form.selection_end_date || ''"
              type="date"
              @input="patchForm({ selection_end_date: $event.target.value })"
            />
          </label>
          <label>
            评分模式
            <select :value="form.score_mode || 'weighted'" @change="onScoreModeChange">
              <option value="column">单维评分</option>
              <option value="preset">预定义多维组合</option>
              <option value="weighted">自定义多维加权</option>
              <option value="model">模型评分</option>
            </select>
          </label>
          <div v-if="(form.score_mode || 'weighted') === 'column'" class="score-spec-field">
            <span class="field-label">评分维度（可多选）</span>
            <div class="score-option-grid" role="group" aria-label="评分维度">
              <label
                v-for="option in ATOMIC_SCORE_OPTIONS"
                :key="option.value"
                class="score-option"
              >
                <input
                  type="checkbox"
                  :value="option.value"
                  :checked="selectedScoreColumns.includes(option.value)"
                  @change="toggleScoreColumn(option.value, $event.target.checked)"
                >
                <span>{{ option.label }}</span>
              </label>
            </div>
            <small class="field-hint">可同时选择多个原子维度；同一任务内并行扫参回测</small>
          </div>
          <div v-else-if="form.score_mode === 'preset'" class="score-spec-field">
            <span class="field-label">预定义组合（可多选）</span>
            <div class="score-option-grid" role="group" aria-label="预定义组合">
              <label
                v-for="preset in COMPOSITE_SCORE_PRESETS"
                :key="preset.column"
                class="score-option"
              >
                <input
                  type="checkbox"
                  :value="preset.column"
                  :checked="selectedScoreColumns.includes(preset.column)"
                  @change="toggleScoreColumn(preset.column, $event.target.checked)"
                >
                <span>{{ preset.label }}</span>
              </label>
            </div>
            <small class="field-hint">可同时选择多个预定义组合；同一任务内并行扫参回测</small>
            <div
              v-for="preset in selectedCompositePresets"
              :key="preset.column"
              class="weight-breakdown"
            >
              <strong>{{ preset.label }}</strong>
              <span>{{ preset.description }}</span>
              <span>{{ scoreWeightSummary(preset.weights) }}</span>
            </div>
          </div>
          <div v-else-if="form.score_mode === 'model'" class="score-spec-field">
            <label>
              模型评分
              <select :value="form.model_id || ''" @change="onModelChange">
                <option value="">请选择模型</option>
                <option v-for="model in modelOptions" :key="model.model_id" :value="model.model_id">
                  {{ modelOptionLabel(model) }}
                </option>
              </select>
            </label>
            <label v-if="selectedModel">
              预测集
              <select :value="selectedSetValue" @change="onPredictionSetChange">
                <option
                  v-for="set in predictionSetOptions"
                  :key="setOptionValue(set)"
                  :value="setOptionValue(set)"
                  :disabled="set.status === 'archived'"
                >
                  {{ set.kind }} · {{ set.first_trade_date }}→{{ set.last_trade_date }}（{{ set.date_count }} 个预测日）
                  {{ set.status === 'archived' ? ' · archived' : '' }}
                  {{ (set.segments || []).length > 1 ? ` · ${set.segments.length} 段` : '' }}
                </option>
              </select>
            </label>
            <small class="field-hint">显示 live/shadow 与「研究已验收」模型；research = PIT 回填（20d，2016–2026）；shadow = live artifact（2026-11 日频）。同一个 model_id 可能有两套，日期范围不可混用。</small>
            <small v-if="selectedPredictionSet?.kind === 'research'" class="field-hint">
              research 是 PIT 回测流，不用于实盘；实盘/paper 使用 shadow/live artifact。
            </small>
            <div v-if="selectedModel" class="weight-breakdown">
              <strong>{{ selectedModel.model_id }}</strong>
              <span v-if="selectedPredictionSet?.prediction_set_id">{{ selectedPredictionSet.prediction_set_id }}</span>
              <span>{{ selectedModel.index_code || '-' }} · {{ selectedPredictionSet ? `${selectedPredictionSet.kind} ${selectedPredictionSet.first_trade_date} → ${selectedPredictionSet.last_trade_date}` : `${selectedModel.first_trade_date} → ${selectedModel.last_trade_date}` }}</span>
              <span>{{ selectedPredictionSet?.date_count || selectedModel.date_count }} 个预测日 · {{ selectedModel.prediction_count }} 条预测</span>
              <span v-if="selectedModel.validated">
                研究已验收 · {{ selectedModel.validation?.verdict || 'weak' }}（非 live/shadow）
              </span>
              <span v-if="!modelCoversWindow" class="model-warning">该预测集覆盖区间与当前研究窗口无交集</span>
              <span v-for="warning in predictionWindowWarnings" :key="warning" class="model-note">{{ warning }}</span>
            </div>
          </div>
          <label v-else class="score-spec-field">
            多维加权配方
            <textarea
              :value="form.score_specs"
              rows="3"
              placeholder="growth:30,cycle:70&#10;fundamental:60,value:40"
              @input="patchForm({ score_specs: $event.target.value })"
            />
            <small class="field-hint">每行一组配方；维度以逗号分隔。纯 growth+cycle 自动走兼容路径。</small>
          </label>
          <label>
            选股方式
            <select
              :value="form.selection_mode || FIXED_TOP_N_SELECTION_MODE"
              @change="patchForm({ selection_mode: $event.target.value })"
            >
              <option :value="FIXED_TOP_N_SELECTION_MODE">固定 Top N</option>
              <option :value="DYNAMIC_THRESHOLD_SELECTION_MODE">动态评分阈值</option>
            </select>
          </label>
          <label>
            {{ dynamicSelection ? '阈值基准排名（Top N）' : 'Top N' }}
            <input
              :value="form.top_n_values"
              :placeholder="dynamicSelection ? '10' : '10,20,50'"
              @input="patchForm({ top_n_values: $event.target.value })"
            />
            <small v-if="dynamicSelection" class="field-hint">
              MVP 仅支持一个基准排名；动态阈值将根据历史评分确定实际持仓。
            </small>
          </label>
          <label v-if="dynamicSelection">
            threshold_lookback_days
            <input
              :value="form.threshold_lookback_days"
              type="number"
              min="1"
              step="1"
              @input="patchNumber('threshold_lookback_days', $event.target.value)"
            />
          </label>
          <label v-if="dynamicSelection">
            max_positions
            <input
              :value="form.max_positions"
              type="number"
              min="1"
              step="1"
              @input="patchNumber('max_positions', $event.target.value)"
            />
          </label>
          <label>
            rebalance_days
            <input
              :value="form.horizon"
              placeholder="10,20,30,40"
              @input="patchForm({ horizon: $event.target.value })"
            />
            <small class="field-hint">逗号分隔多档调仓间隔；每档按同长度持有期并行扫参</small>
          </label>
          <label v-if="!industryFilterActive">
            active caps
            <input
              :value="form.active_caps"
              placeholder="0.2,0.25,0.3"
              @input="patchForm({ active_caps: $event.target.value })"
            />
          </label>
          <label>
            legacy transaction_cost
            <input
              :value="form.transaction_cost"
              type="number"
              min="0"
              step="0.0001"
              @input="patchNumber('transaction_cost', $event.target.value)"
            />
          </label>
          <label>
            buy commission
            <input
              :value="form.buy_commission_rate"
              type="number"
              min="0"
              step="0.00001"
              @input="patchNumber('buy_commission_rate', $event.target.value)"
            />
          </label>
          <label>
            sell commission
            <input
              :value="form.sell_commission_rate"
              type="number"
              min="0"
              step="0.00001"
              @input="patchNumber('sell_commission_rate', $event.target.value)"
            />
          </label>
          <label>
            min commission
            <input
              :value="form.min_commission"
              type="number"
              min="0"
              step="0.1"
              @input="patchNumber('min_commission', $event.target.value)"
            />
          </label>
          <label>
            stamp tax
            <input
              :value="form.stamp_tax_rate"
              type="number"
              min="0"
              step="0.00001"
              @input="patchNumber('stamp_tax_rate', $event.target.value)"
            />
          </label>
          <label>
            initial capital
            <input
              :value="form.initial_capital"
              type="number"
              min="0"
              step="10000"
              @input="patchNumber('initial_capital', $event.target.value)"
            />
          </label>
          <label>
            浮动止盈
            <input
              :value="form.trailing_stop_pcts"
              placeholder="0,0.1,0.15,0.2"
              @input="patchForm({ trailing_stop_pcts: $event.target.value })"
            />
            <small class="field-hint">逗号分隔多档 A/B，0 表示关闭；与 CLI --trailing-stop-pcts 一致</small>
          </label>
          <label class="inline-check">
            <input
              type="checkbox"
              :checked="form.regime_always_invest !== false"
              @change="patchForm({ regime_always_invest: $event.target.checked })"
            />
            始终满仓
            <small class="field-hint">每个调仓日都按评分选股持有。可与非牛空仓同时勾选做对照，也可以只跑其中一种。</small>
          </label>
          <label class="inline-check score-spec-field">
            <input
              type="checkbox"
              :checked="Boolean(form.regime_cash)"
              @change="patchForm({ regime_cash: $event.target.checked })"
            />
            非牛空仓
            <small class="field-hint">独立仓位模式，不必和始终满仓一起跑。{{ REGIME_CASH_REMINDER }}</small>
          </label>
          <div v-if="Boolean(form.regime_cash)" class="score-spec-field regime-rule-group">
            <span class="field-label">择时规则</span>
            <label
              v-for="option in REGIME_RULE_OPTIONS"
              :key="option.value"
              class="inline-check regime-rule-check"
            >
              <input
                type="checkbox"
                :checked="selectedRegimeRules.includes(option.value)"
                @change="onRegimeRuleToggle(option.value, $event.target.checked)"
              />
              {{ option.label }}
            </label>
            <small class="field-hint">{{ REGIME_RULE_HINT }}</small>
          </div>
        </div>
      </div>
      <footer class="drawer-footer">
        <button type="button" class="secondary-btn" @click="$emit('close')">取消</button>
        <button
          type="button"
          :disabled="submitting || !canSubmit"
          @click="$emit('submit')"
        >
          {{ submitting ? '提交中...' : submitLabel }}
        </button>
      </footer>
    </aside>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import {
  ATOMIC_SCORE_OPTIONS,
  COMPOSITE_SCORE_PRESETS,
  compositeScorePreset,
  scoreWeightSummary,
} from '../../utils/scoreUtils'
import {
  DYNAMIC_THRESHOLD_SELECTION_MODE,
  FIXED_TOP_N_SELECTION_MODE,
  resolveScoreColumns,
} from '../../utils/portfolioResearchPayload'
import {
  REGIME_CASH_REMINDER,
  REGIME_RULE_HINT,
  REGIME_RULE_OPTIONS,
  regimeRulesFromParams,
  toggleRegimeRuleSelection,
} from '../../utils/regimeCash'

const props = defineProps({
  open: { type: Boolean, default: false },
  form: { type: Object, required: true },
  universeOptions: { type: Array, default: () => [] },
  industryOptions: { type: Array, default: () => [] },
  modelOptions: { type: Array, default: () => [] },
  submitting: { type: Boolean, default: false },
  title: { type: String, default: '新建研究任务' },
  subtitle: { type: String, default: '' },
  submitLabel: { type: String, default: '提交研究任务' },
})

const emit = defineEmits(['close', 'submit', 'update:form', 'name-touched', 'universe-change'])

const selectedScoreColumns = computed(() => resolveScoreColumns(props.form))
const dynamicSelection = computed(() => (
  props.form.selection_mode === DYNAMIC_THRESHOLD_SELECTION_MODE
))
const industryFilterActive = computed(() => Boolean(String(props.form.industry_l1 || '').trim()))
const selectedRegimeRules = computed(() => regimeRulesFromParams({
  regime_rules: props.form.regime_rules,
  regime_rule: props.form.regime_rule,
}))
const selectedCompositePresets = computed(() => (
  selectedScoreColumns.value
    .map((column) => compositeScorePreset(column))
    .filter(Boolean)
))
const selectedModel = computed(() => (
  props.modelOptions.find((item) => item.model_id === props.form.model_id) || null
))

function modelHasKind(model, kind) {
  const sets = Array.isArray(model?.prediction_sets) ? model.prediction_sets : []
  if (sets.length) return sets.some((set) => set.kind === kind && set.status !== 'archived')
  return kind === 'research' ? Boolean(model?.research) : Boolean(model?.shadow)
}

function modelPredictionSets(model) {
  const sets = Array.isArray(model?.prediction_sets) ? model.prediction_sets : []
  if (sets.length) return sets
  if (!model) return []
  // A model response without per-kind sets cannot be split; show one legacy
  // row instead of fabricating research+shadow rows with the model's union.
  const kind = model.research && !model.shadow
    ? 'research'
    : model.shadow && !model.research
      ? 'shadow'
      : 'legacy'
  return [{
    kind,
    first_trade_date: model.first_trade_date,
    last_trade_date: model.last_trade_date,
    date_count: model.date_count,
    source: model.source,
  }]
}

const predictionSetOptions = computed(() => modelPredictionSets(selectedModel.value))
const selectedPredictionSet = computed(() => {
  const byId = props.form.prediction_set_id
    ? predictionSetOptions.value.find((set) => set.prediction_set_id === props.form.prediction_set_id)
    : null
  if (byId) return byId
  return predictionSetOptions.value.find((set) => set.kind === (props.form.prediction_kind || 'research')) || null
})

function setOptionValue(set) {
  return set?.prediction_set_id || set?.kind || ''
}

const selectedSetValue = computed(() => {
  const setId = props.form.prediction_set_id
  if (setId && predictionSetOptions.value.some((set) => set.prediction_set_id === setId)) {
    return setId
  }
  const set = selectedPredictionSet.value
  return set?.prediction_set_id || props.form.prediction_kind || 'research'
})

function compactDate(value) {
  return String(value || '').replace(/-/g, '').slice(0, 8)
}

function setOverlapsWindow(set) {
  const start = compactDate(props.form.start_date)
  const end = compactDate(props.form.end_date)
  const first = String(set?.first_trade_date || '')
  const last = String(set?.last_trade_date || '')
  if (!start || !end || !first || !last) return true
  return !(last < start || first > end)
}

function modelOverlapsWindow(model) {
  const start = compactDate(props.form.start_date)
  const end = compactDate(props.form.end_date)
  const first = String(model?.first_trade_date || '')
  const last = String(model?.last_trade_date || '')
  if (!start || !end || !first || !last) return true
  return !(last < start || first > end)
}

const modelCoversWindow = computed(() => {
  if (selectedPredictionSet.value) return setOverlapsWindow(selectedPredictionSet.value)
  return selectedModel.value ? modelOverlapsWindow(selectedModel.value) : true
})

const predictionWindowWarnings = computed(() => {
  const set = selectedPredictionSet.value
  if (!set?.first_trade_date || !set?.last_trade_date) return []
  if (set.status === 'archived') return ['该预测集已归档，不能用于新研究。']
  const start = compactDate(props.form.start_date)
  const end = compactDate(props.form.end_date)
  const warnings = []
  if (start && start < String(set.first_trade_date)) {
    warnings.push(
      `第一个 ${set.kind} 分数是 ${set.first_trade_date}；start 早出的部分没有模型分数，组合会空仓。`,
    )
  }
  if (end && end > String(set.last_trade_date)) {
    warnings.push(
      `最后一个 ${set.kind} 分数是 ${set.last_trade_date}；之后没有新分数，end 晚出的部分不会产生新的选股，只会是空仓/现金。`,
    )
  }
  return warnings
})

const canSubmit = computed(() => {
  if (!props.form.start_date || !props.form.end_date) return false
  const scoreMode = props.form.score_mode || 'weighted'
  if (scoreMode === 'column' || scoreMode === 'preset') {
    if (!selectedScoreColumns.value.length) return false
  }
  if (scoreMode === 'model') {
    if (!String(props.form.model_id || '').trim()) return false
    if (!selectedPredictionSet.value) return false
    if (selectedPredictionSet.value.kind === 'legacy') return false
    if (selectedPredictionSet.value.status === 'archived') return false
    if (!modelCoversWindow.value) return false
  }
  const rebalanceDays = String(props.form.horizon ?? '')
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 1)
  if (!rebalanceDays.length) return false
  if (!(props.form.regime_always_invest !== false || props.form.regime_cash)) return false
  if (!dynamicSelection.value) return true
  const topNValues = String(props.form.top_n_values ?? '')
    .split(/[,，]/)
    .map((item) => Number(item.trim()))
    .filter(Number.isFinite)
  const lookbackDays = Number(props.form.threshold_lookback_days)
  const maxPositions = Number(props.form.max_positions)
  return topNValues.length === 1
    && topNValues[0] >= 1
    && Number.isInteger(lookbackDays)
    && lookbackDays >= 1
    && Number.isInteger(maxPositions)
    && maxPositions >= topNValues[0]
})

function withScoreColumns(columns) {
  const unique = [...new Set(columns.map((item) => String(item || '').trim()).filter(Boolean))]
  return {
    score_columns: unique,
    score_column: unique[0] || props.form.score_column || '',
  }
}

function onRegimeRuleToggle(ruleId, checked) {
  const nextRules = toggleRegimeRuleSelection(
    props.form.regime_rules || selectedRegimeRules.value,
    ruleId,
    checked,
  )
  patchForm({ regime_rules: nextRules })
}

function patchForm(patch) {
  const next = { ...props.form, ...patch }
  emit('update:form', next)
  return next
}

function patchNumber(key, raw) {
  const number = Number.parseFloat(raw)
  patchForm({ [key]: Number.isNaN(number) ? raw : number })
}

function toggleScoreColumn(column, checked) {
  const current = selectedScoreColumns.value
  const next = checked
    ? [...current, column]
    : current.filter((item) => item !== column)
  patchForm(withScoreColumns(next))
}

function onScoreModeChange(event) {
  const scoreMode = event.target.value
  const patch = { score_mode: scoreMode }
  const current = selectedScoreColumns.value
  if (scoreMode === 'column') {
    const atomic = current.filter((column) => (
      ATOMIC_SCORE_OPTIONS.some((option) => option.value === column)
    ))
    Object.assign(patch, withScoreColumns(atomic.length ? atomic : ['fundamental_score']))
  }
  if (scoreMode === 'preset') {
    const presets = current.filter((column) => compositeScorePreset(column))
    Object.assign(patch, withScoreColumns(presets.length ? presets : ['composite_balanced_score']))
  }
  if (scoreMode === 'model') {
    const currentModel = String(props.form.model_id || '').trim()
    const covering = props.modelOptions.find((model) => (
      modelHasKind(model, 'research')
      && modelPredictionSets(model).some((set) => set.kind === 'research' && set.status !== 'archived' && setOverlapsWindow(set))
    )) || props.modelOptions.find((model) => (
      modelPredictionSets(model).some((set) => set.status !== 'archived' && setOverlapsWindow(set))
    )) || props.modelOptions.find((model) => modelHasKind(model, 'research'))
      || props.modelOptions[0]
    const modelId = currentModel || covering?.model_id || ''
    const model = props.modelOptions.find((item) => item.model_id === modelId)
    const set = preferredPredictionSet(model)
    patchForm({
      model_id: modelId,
      prediction_kind: set?.kind || 'research',
      prediction_set_id: set?.prediction_set_id || '',
      score_column: 'model_score',
      score_columns: ['model_score'],
    })
  }
  patchForm(patch)
}

function preferredPredictionSet(model) {
  const sets = modelPredictionSets(model)
  return sets.find((set) => set.kind === 'research' && set.status !== 'archived')
    || sets.find((set) => set.status !== 'archived')
    || sets[0]
    || null
}

function onModelChange(event) {
  const modelId = event.target.value
  const model = props.modelOptions.find((item) => item.model_id === modelId)
  const set = preferredPredictionSet(model)
  patchForm({
    model_id: modelId,
    prediction_kind: set?.kind || 'research',
    prediction_set_id: set?.prediction_set_id || '',
    score_column: 'model_score',
    score_columns: ['model_score'],
  })
}

function onPredictionSetChange(event) {
  const value = event.target.value
  const set = predictionSetOptions.value.find((item) => setOptionValue(item) === value) || null
  patchForm({
    prediction_set_id: set?.prediction_set_id || '',
    prediction_kind: set?.kind || 'research',
  })
}

function modelOptionLabel(model) {
  const sets = modelPredictionSets(model)
  const kind = sets.length ? sets.map((set) => set.kind).join('+') : 'model'
  const stateLabel = model.validated
    ? ` · 研究已验收(${model.validation?.verdict || 'weak'})`
    : (model.state && model.state !== kind ? ` · ${model.state}` : '')
  const index = model.index_code ? ` · ${model.index_code}` : ''
  const coverage = sets.length
    ? ' · ' + sets.map((set) => `${set.kind}:${set.first_trade_date}→${set.last_trade_date}`).join(' / ')
    : (model.first_trade_date && model.last_trade_date
        ? ` · ${model.first_trade_date}→${model.last_trade_date}`
        : '')
  return `${model.model_id} · ${kind}${stateLabel}${index}${coverage}`
}

function onNameInput(event) {
  emit('name-touched')
  patchForm({ name: event.target.value })
}

function onUniverseChange(event) {
  const next = patchForm({ universe_index: event.target.value })
  emit('universe-change', next.universe_index)
}

function onIndustryChange(event) {
  const industryL1 = String(event.target.value || '').trim()
  const patch = { industry_l1: industryL1 }
  if (industryL1) {
    patch.index_benchmark_symbol = industryL1
    if (!String(props.form.top_n_values || '').trim()) {
      patch.top_n_values = '5,8,10'
    }
  } else {
    patch.index_benchmark_symbol = ''
  }
  patchForm(patch)
}
</script>

<style scoped>
.drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  background: rgba(15, 23, 42, .4);
  display: flex;
  justify-content: flex-end;
}

.drawer-panel {
  width: min(640px, 100%);
  height: 100%;
  background: #fff;
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 24px rgba(15, 23, 42, .12);
}

.drawer-head,
.drawer-footer {
  flex: none;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
  border-bottom: 1px solid #eef2f7;
}

.drawer-footer {
  border-bottom: 0;
  border-top: 1px solid #eef2f7;
  justify-content: flex-end;
}

.drawer-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 20px 20px;
}

.drawer-head h3 {
  margin: 0 0 4px;
}

.muted {
  color: #64748b;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin: 14px 0;
}

label,
.field-label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: #475569;
  font-size: 13px;
  font-weight: 700;
}

input,
select,
textarea {
  border: 1px solid #d9e1ec;
  border-radius: 8px;
  padding: 8px 10px;
  font: inherit;
}

.score-spec-field {
  grid-column: 1 / -1;
}

textarea {
  resize: vertical;
}

.field-hint {
  font-weight: 400;
  color: #94a3b8;
  font-size: 12px;
}

.score-option-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 8px;
}

.score-option {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid #d9e1ec;
  border-radius: 8px;
  background: #f8fafc;
  font-weight: 600;
  color: #334155;
  cursor: pointer;
}

.score-option input {
  width: auto;
  margin: 0;
}

.inline-check {
  grid-column: 1 / -1;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.inline-check input {
  width: auto;
  margin: 0;
}

.inline-check .field-hint {
  flex: 1 1 100%;
}

.weight-breakdown {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid #dbeafe;
  border-radius: 8px;
  background: #eff6ff;
  color: #334155;
  font-weight: 400;
}

.model-warning {
  color: #b91c1c;
  font-weight: 600;
}

.model-note {
  color: #b45309;
  font-weight: 500;
}

button {
  border: 1px solid #0f6bdc;
  background: #0f6bdc;
  color: #fff;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  font: inherit;
}

button:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.secondary-btn {
  border-color: #d9e1ec;
  background: #fff;
  color: #334155;
}

.link-btn {
  border: none;
  background: transparent;
  color: #0f6bdc;
  padding: 2px 4px;
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
}

@media (max-width: 900px) {
  .drawer-panel {
    width: 100%;
  }
}
</style>
