<template>
  <aside class="card jobs-card" :class="{ 'mobile-hidden': mobileHidden }">
    <div class="jobs-toolbar">
      <div class="jobs-heading">
        <h3>研究任务 <span class="job-total">{{ jobs.length }}</span></h3>
        <span class="jobs-summary">
          {{ groups.length }} 族 · 已选对比 {{ compareJobIds.length }}/4
        </span>
      </div>
      <input
        v-model="search"
        class="search-input"
        type="search"
        placeholder="搜索名称 / job_id / model / combo"
      >
      <div class="job-filters">
        <select :value="statusFilter" title="状态" @change="onStatusChange">
          <option value="">全部状态</option>
          <option value="pending">pending</option>
          <option value="running">running</option>
          <option value="completed">completed</option>
          <option value="failed">failed</option>
        </select>
        <select :value="universeFilter" title="universe" @change="onUniverseChange">
          <option value="">全部 universe</option>
          <option v-for="universe in universeOptions" :key="universe.value" :value="universe.value">
            {{ universe.value }}
          </option>
        </select>
        <input
          :value="growthCycleWeightFilter"
          class="weight-filter"
          placeholder="growth:cycle 如 30:70"
          @change="onWeightChange"
          @keyup.enter="onWeightEnter"
        >
      </div>
      <div v-if="groups.length" class="group-actions">
        <label class="show-invalid">
          <input v-model="showInvalid" type="checkbox">
          显示无效任务
        </label>
        <button type="button" class="link-btn" @click="expandAll">全部展开</button>
        <button type="button" class="link-btn" @click="collapseAll">全部收起</button>
      </div>
    </div>

    <div class="jobs-list">
      <p v-if="loading" class="muted">加载中...</p>
      <p v-else-if="!jobs.length" class="muted">暂无研究任务。</p>
      <p v-else-if="!groups.length" class="muted">没有匹配的任务。</p>
      <template v-else>
        <section v-for="group in groups" :key="group.key" class="job-group">
          <button
            type="button"
            class="group-head"
            :aria-expanded="isGroupExpanded(group)"
            @click="toggleGroup(group)"
          >
            <span class="group-caret">{{ isGroupExpanded(group) ? '▾' : '▸' }}</span>
            <span class="group-main">
              <strong>{{ group.label }}</strong>
              <small>
                {{ group.count }} 个任务
                <span v-if="group.startDate"> · {{ compactDate(group.startDate) }} → {{ compactDate(group.endDate) }}</span>
              </small>
            </span>
            <span class="group-metrics">
              <span v-if="group.bestAnnualizedExcess != null" class="group-metric">
                最佳年化超
                <em :class="signClass(group.bestAnnualizedExcess)">{{ signedPct(group.bestAnnualizedExcess) }}</em>
              </span>
              <span v-if="group.bestDrawdown != null" class="group-metric">
                回撤 <em>{{ pct(group.worstDrawdown) }} ~ {{ pct(group.bestDrawdown) }}</em>
              </span>
              <span v-if="group.publishedCount" class="badge published">{{ group.publishedCount }} 预设</span>
              <span v-if="group.runningCount" class="badge running">{{ group.runningCount }} 运行中</span>
              <span v-if="group.invalidCount" class="badge invalid">{{ group.invalidCount }} 无效</span>
            </span>
          </button>

          <div v-if="isGroupExpanded(group)" class="group-jobs">
            <div
              v-for="job in group.jobs"
              :key="job.job_id"
              class="job-item"
              :class="{ active: selectedJobId === job.job_id }"
            >
              <label
                class="compare-check"
                :class="{ disabled: isCompareDisabled(job) }"
                :title="compareTitle(job)"
                @click.stop
              >
                <input
                  type="checkbox"
                  :checked="compareJobIds.includes(job.job_id)"
                  :disabled="isCompareDisabled(job)"
                  @change="$emit('toggle-compare', job.job_id)"
                >
              </label>
              <button type="button" class="job-row" @click="$emit('select-job', job.job_id)">
                <span class="job-title-line">
                  <strong>{{ job.name || job.job_id }}</strong>
                  <span class="badges">
                    <span v-if="job.rerun_of_job_id" class="badge rerun">重跑</span>
                    <span v-if="job.job_kind === 'oos_validation'" class="badge oos">OOS 验证</span>
                    <span
                      v-if="jobDataQuality(job).status === 'invalid'"
                      class="badge invalid"
                    >{{ jobDataQuality(job).label || '数据无效' }}</span>
                    <span v-if="job.deployment?.preset_count" class="badge published">
                      预设 {{ job.deployment.preset_count }}
                    </span>
                    <span v-if="job.deployment?.has_live" class="badge live">live</span>
                    <span v-else-if="job.deployment?.has_paper" class="badge paper">paper</span>
                    <span
                      class="badge evidence"
                      :class="evidenceTone(job)"
                      :title="evidenceTitle"
                    >{{ evidenceFor(job).label }}</span>
                    <span v-if="job.status === 'running'" class="badge running">
                      {{ jobProgressStageLabel(job) || 'running' }}
                    </span>
                    <span v-else-if="job.status !== 'completed'" class="badge status">{{ job.status }}</span>
                  </span>
                </span>
                <span class="job-metrics-line">
                  <span>
                    年化超额
                    <em :class="signClass(metricsFor(job).annualizedExcess)">{{ signedPct(metricsFor(job).annualizedExcess) }}</em>
                  </span>
                  <span>回撤 <em>{{ pct(metricsFor(job).maxDrawdown) }}</em></span>
                  <span v-if="metricsFor(job).indexInformationRatio != null">
                    IR <em>{{ num(metricsFor(job).indexInformationRatio) }}</em>
                  </span>
                  <span v-if="metricsFor(job).riskAdjustedScore != null">
                    任务内分 <em>{{ num(metricsFor(job).riskAdjustedScore, 3) }}</em>
                  </span>
                  <span v-if="metricsFor(job).rowCountTotal != null">
                    搜索 <em>{{ metricsFor(job).rowCountTotal }}</em> 组
                  </span>
                </span>
                <small class="job-subline">
                  {{ compactDate(job.end_date || job.params?.end_date) }} 截止
                  <span v-if="metricsFor(job).periods != null"> · {{ metricsFor(job).periods }} 期</span>
                  <span v-if="metricsFor(job).positiveYearRatio != null">
                    · 正收益年 {{ positiveYearLabel(metricsFor(job)) }}
                  </span>
                  <span v-if="formatJobElapsedLabel(job)"> · {{ formatJobElapsedLabel(job) }}</span>
                  <span v-if="job.deployment?.plan_count"> · {{ job.deployment.plan_count }} plan</span>
                </small>
              </button>
            </div>
          </div>
        </section>
      </template>
    </div>
  </aside>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import {
  compactDate,
  jobElapsedLabel,
  jobProgressStageLabel,
  num,
  pct,
  signClass,
} from '../../utils/portfolioResearchView'
import {
  groupResearchJobs,
  isInvalidResearchJob,
  jobDataQuality,
  jobEvidence,
  jobMetrics,
} from '../../utils/researchJobView'

const props = defineProps({
  jobs: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  selectedJobId: { type: String, default: '' },
  universeOptions: { type: Array, default: () => [] },
  statusFilter: { type: String, default: '' },
  universeFilter: { type: String, default: '' },
  growthCycleWeightFilter: { type: String, default: '' },
  compareJobIds: { type: Array, default: () => [] },
  nowMs: { type: Number, default: () => Date.now() },
  mobileHidden: { type: Boolean, default: false },
})

const emit = defineEmits([
  'update:statusFilter',
  'update:universeFilter',
  'update:growthCycleWeightFilter',
  'load',
  'select-job',
  'toggle-compare',
])

const search = ref('')
const showInvalid = ref(false)
const expandedGroups = ref(new Set())
let groupsInitialized = false

const filteredJobs = computed(() => {
  let rows = props.jobs
  if (!showInvalid.value) {
    rows = rows.filter((job) => !isInvalidResearchJob(job))
  }
  const query = search.value.trim().toLowerCase()
  if (!query) return rows
  return rows.filter((job) => {
    const params = job.params || {}
    const haystack = [
      job.name,
      job.job_id,
      params.model_id,
      params.score_column,
      params.prediction_set_id,
      job.best_row?.combo_key,
      job.best_row?.variant,
    ]
      .map((value) => String(value || '').toLowerCase())
      .join(' ')
    return haystack.includes(query)
  })
})

const groups = computed(() => groupResearchJobs(filteredJobs.value))
const metricsById = computed(() => new Map(
  props.jobs.map((job) => [job.job_id, jobMetrics(job)]),
))
const evidenceById = computed(() => new Map(
  props.jobs.map((job) => [job.job_id, jobEvidence(job)]),
))

const evidenceTitle = '证据等级优先使用任务声明的 evaluation_protocol；旧任务按 model_id / 任务名推断'

watch(groups, (list) => {
  const next = new Set(expandedGroups.value)
  if (!groupsInitialized && list.length) {
    groupsInitialized = true
    next.add(list[0].key)
  }
  if (search.value.trim()) {
    list.forEach((group) => next.add(group.key))
  }
  if (props.selectedJobId) {
    const selectedGroup = list.find((group) => (
      group.jobs.some((job) => job.job_id === props.selectedJobId)
    ))
    if (selectedGroup) next.add(selectedGroup.key)
  }
  expandedGroups.value = next
}, { immediate: true })

watch(() => props.selectedJobId, (jobId) => {
  if (!jobId) return
  const group = groups.value.find((item) => (
    item.jobs.some((job) => job.job_id === jobId)
  ))
  if (!group || expandedGroups.value.has(group.key)) return
  const next = new Set(expandedGroups.value)
  next.add(group.key)
  expandedGroups.value = next
})

function metricsFor(job) {
  return metricsById.value.get(job.job_id) || jobMetrics(job)
}

function evidenceFor(job) {
  return evidenceById.value.get(job.job_id) || jobEvidence(job)
}

function evidenceTone(job) {
  return evidenceFor(job).tier >= 2 ? 'oos' : 'insample'
}

function formatJobElapsedLabel(job) {
  return jobElapsedLabel(job, props.nowMs)
}

function positiveYearLabel(metrics) {
  if (metrics.positiveYearRatio == null) return '-'
  const total = Object.keys(metrics.yearlyExcess).length
  const positive = Math.round(metrics.positiveYearRatio * total)
  return `${positive}/${total}`
}

function signedPct(value) {
  if (value == null) return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${(number * 100).toFixed(2)}%`
}

function isGroupExpanded(group) {
  return expandedGroups.value.has(group.key)
}

function toggleGroup(group) {
  const next = new Set(expandedGroups.value)
  if (next.has(group.key)) next.delete(group.key)
  else next.add(group.key)
  expandedGroups.value = next
}

function expandAll() {
  expandedGroups.value = new Set(groups.value.map((group) => group.key))
}

function collapseAll() {
  expandedGroups.value = new Set()
}

function isCompareDisabled(job) {
  if (isInvalidResearchJob(job)) return true
  if (job.job_kind === 'oos_validation') return true
  if (props.compareJobIds.includes(job.job_id)) return false
  return props.compareJobIds.length >= 4
}

function compareTitle(job) {
  if (isInvalidResearchJob(job)) return '数据无效，不能加入对比'
  if (job.job_kind === 'oos_validation') return 'OOS 验证任务单独查看，不参与横向对比'
  if (props.compareJobIds.includes(job.job_id)) return '移出对比'
  if (props.compareJobIds.length >= 4) return '最多同时对比 4 个任务'
  return '加入横向对比'
}

function onStatusChange(event) {
  emit('update:statusFilter', event.target.value)
  emit('load')
}

function onUniverseChange(event) {
  emit('update:universeFilter', event.target.value)
  emit('load')
}

function onWeightChange(event) {
  emit('update:growthCycleWeightFilter', event.target.value)
  emit('load')
}

function onWeightEnter(event) {
  emit('update:growthCycleWeightFilter', event.target.value)
  emit('load')
}
</script>

<style scoped>
.jobs-card {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px;
}

.jobs-toolbar {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.jobs-heading {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  justify-content: space-between;
}

.jobs-heading h3 {
  margin: 0;
}

.job-total,
.jobs-summary {
  color: #64748b;
  font-size: 12px;
}

.search-input {
  border: 1px solid #d7dde7;
  border-radius: 8px;
  color: #172033;
  font-size: 12px;
  padding: 7px 9px;
  width: 100%;
}

.job-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.job-filters select,
.job-filters .weight-filter {
  min-width: 0;
  flex: 1 1 110px;
  padding: 6px 8px;
  border: 1px solid #d7dde7;
  border-radius: 8px;
  background: #fff;
  color: #172033;
  font-size: 12px;
}

.job-filters .weight-filter {
  flex: 1 1 140px;
}

.group-actions {
  display: flex;
  gap: 12px;
}

.group-actions .link-btn {
  border: none;
  background: transparent;
  color: #0f6bdc;
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}

.jobs-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.job-group {
  margin-bottom: 10px;
}

.group-head {
  align-items: center;
  background: #f8fafc;
  border: 1px solid #e6eaf0;
  border-radius: 8px;
  color: #172033;
  cursor: pointer;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  text-align: left;
  width: 100%;
}

.group-head:hover {
  border-color: #cbd5e1;
}

.group-caret {
  color: #64748b;
  flex: none;
  font-size: 12px;
  width: 12px;
}

.group-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.group-main strong {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-main small {
  color: #64748b;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.group-metrics {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  justify-content: flex-end;
  margin-left: auto;
  min-width: 90px;
}

.group-metric {
  color: #64748b;
  font-size: 10.5px;
  white-space: nowrap;
}

.group-metric em {
  font-style: normal;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.group-jobs {
  display: grid;
  gap: 6px;
  padding: 6px 0 0 6px;
}

.job-item {
  align-items: stretch;
  display: flex;
  gap: 4px;
}

.compare-check {
  align-items: center;
  cursor: pointer;
  display: flex;
  flex: none;
  justify-content: center;
  width: 24px;
}

.compare-check input {
  cursor: pointer;
  margin: 0;
}

.compare-check.disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.job-item.active .job-row {
  border-color: #0f6bdc;
  background: #eef6ff;
}

.job-row {
  background: #fbfcfe;
  border: 1px solid #e6eaf0;
  border-radius: 8px;
  color: #172033;
  cursor: pointer;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  text-align: left;
}

.job-row:hover {
  border-color: #cbd5e1;
}

.job-title-line {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  min-width: 0;
}

.job-title-line strong {
  font-size: 12.5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.badge {
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.4;
  padding: 0 6px;
  white-space: nowrap;
}

.badge.rerun {
  background: #f1f5f9;
  color: #475569;
}

.badge.oos {
  background: #e0e7ff;
  color: #3730a3;
}

.badge.published {
  background: #dcfce7;
  color: #166534;
}

.badge.live {
  background: #dbeafe;
  color: #1d4ed8;
}

.badge.paper {
  background: #f1f5f9;
  color: #334155;
}

.badge.invalid {
  background: #fee2e2;
  color: #991b1b;
}

.show-invalid {
  align-items: center;
  color: #64748b;
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  gap: 4px;
}

.badge.evidence.insample {
  background: #fef3c7;
  color: #92400e;
}

.badge.evidence.oos {
  background: #dbeafe;
  color: #1d4ed8;
}

.badge.running {
  background: #e0e7ff;
  color: #3730a3;
}

.badge.status {
  background: #f1f5f9;
  color: #64748b;
}

.job-metrics-line {
  color: #64748b;
  display: flex;
  flex-wrap: wrap;
  font-size: 11px;
  gap: 2px 10px;
}

.job-metrics-line em {
  color: #334155;
  font-style: normal;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.job-subline {
  color: #94a3b8;
  font-size: 10.5px;
  overflow-wrap: anywhere;
}

.muted {
  color: #64748b;
}

.card {
  background: #fff;
  border: 1px solid #e6eaf0;
  border-radius: 14px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, .04);
}

@media (max-width: 800px) {
  .mobile-hidden {
    display: none !important;
  }
}
</style>
