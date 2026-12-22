<template>
  <section class="portfolio-research">
    <header class="page-header">
      <div>
        <p class="eyebrow">Portfolio Research</p>
        <h2>🧩 组合研究</h2>
        <p class="subtitle">用生产数据复跑组合策略研究，筛选可行参数并保存为组合交易计划可消费的参数预设。</p>
      </div>
      <div class="header-actions">
        <button
          type="button"
          :disabled="compareJobIds.length < 2"
          :title="compareJobIds.length < 2 ? '至少勾选 2 个任务' : '打开横向对比'"
          @click="toggleCompareView"
        >
          {{ compareOpen ? '关闭对比' : `对比 (${compareJobIds.length})` }}
        </button>
        <button ref="newJobBtnRef" type="button" @click="openCreateDrawer">新建研究</button>
        <button type="button" :disabled="loading" @click="refreshAll">刷新</button>
      </div>
    </header>

    <p v-if="message" class="message">{{ message }}</p>
    <p v-if="errorMessage" class="error">{{ errorMessage }}</p>

    <section class="workspace">
      <ResearchJobList
        :jobs="jobs"
        :loading="loading"
        :selected-job-id="selectedJobId"
        :universe-options="universeOptions"
        :compare-job-ids="compareJobIds"
        :now-ms="nowMs"
        :mobile-hidden="isNarrow && mobileShowDetail"
        v-model:status-filter="statusFilter"
        v-model:universe-filter="universeFilter"
        v-model:growth-cycle-weight-filter="growthCycleWeightFilter"
        @load="loadJobs"
        @toggle-compare="toggleCompareJob"
        @select-job="onSelectJob"
      />

      <main
        v-if="compareOpen"
        class="card detail-card compare-card"
        :class="{ 'mobile-hidden': isNarrow && !mobileShowDetail }"
      >
        <ResearchComparePanel
          :jobs="compareJobs"
          :scorecards="compareScorecards"
          :scorecards-loading="compareScorecardsLoading"
          :scorecards-error="compareScorecardsError"
          @close="closeCompare"
          @select-recommendation="useCompareRecommendation"
          @create-oos="openOosValidationFromCompare"
        />
      </main>
      <main v-else-if="!selectedJob" class="card detail-card" :class="{ 'mobile-hidden': isNarrow && !mobileShowDetail }">
        <p class="muted detail-empty">请选择一个研究任务。</p>
      </main>
      <Teleport v-else to="body" :disabled="!detailMaximized">
        <div :class="detailMaximized ? 'detail-fullscreen-shell' : 'detail-inline-shell'">
          <div
            v-if="detailMaximized"
            class="detail-fullscreen-backdrop"
            aria-hidden="true"
            @click="exitDetailFullscreen"
          />
          <main
            class="card detail-card"
            :class="{
              'detail-card--maximized': detailMaximized,
              'mobile-hidden': isNarrow && !mobileShowDetail,
            }"
            :role="detailMaximized ? 'dialog' : undefined"
            :aria-modal="detailMaximized ? 'true' : undefined"
            aria-label="研究任务详情"
            @click.stop
          >
          <div class="detail-toolbar">
            <button v-if="isNarrow" type="button" class="back-btn" @click="backToList">← 任务列表</button>
            <div class="detail-title">
              <h3>{{ selectedJob.name || selectedJob.job_id }}</h3>
              <p class="muted">
                {{ selectedJob.status }} · {{ selectedJob.job_id }}
                <span v-if="selectedJob.prediction_kind"> · {{ selectedJob.prediction_kind }}</span>
                <span v-if="selectedJob.prediction_set_id"> · {{ selectedJob.prediction_set_id }}</span>
                <span v-if="selectedJob.rerun_of_job_id"> · rerun of {{ selectedJob.rerun_of_job_id }}</span>
                <span v-if="jobElapsedLabel(selectedJob)"> · {{ jobElapsedLabel(selectedJob) }}</span>
                <span v-if="jobProgressStageLabel(selectedJob)"> · {{ jobProgressStageLabel(selectedJob) }}</span>
                <span v-if="selectedJob.error_message"> · {{ selectedJob.error_message }}</span>
              </p>
            </div>
            <div class="actions">
              <button
                type="button"
                @click="toggleDetailFullscreen"
              >
                {{ detailMaximized ? '退出全屏' : '全屏' }}
              </button>
              <button
                ref="loadParamsBtnRef"
                type="button"
                :title="loadParamsHint"
                @click="loadParamsFromSelectedJob"
              >
                加载原参数
              </button>
              <button
                v-if="selectedJob.result_id"
                type="button"
                :disabled="artifactLoading"
                @click="openArtifact(selectedJob.job_id)"
              >
                {{ artifactLoading ? '打开中...' : '打开 HTML 报告' }}
              </button>
              <button
                type="button"
                class="danger"
                :disabled="deleteLoading || selectedJob.status === 'pending' || selectedJob.status === 'running'"
                :title="deleteDisabledReason"
                @click="deleteJob"
              >
                {{ deleteLoading ? '删除中...' : '删除报告' }}
              </button>
            </div>
          </div>

          <div ref="detailBodyRef" class="detail-body">
            <p v-if="inceptionWarning" class="research-inception-warning">
              ⚠️ 该 universe（{{ inceptionWarning.universeIndex }}）指数发布日为
              {{ inceptionWarning.inceptionDate }}，而研究起始日
              {{ inceptionWarning.startDate }} 早于发布日。发布日之前无真实成分，
              数据为按当前成分回贴的代理值，仅供参考。
            </p>
            <p v-if="dataStartNotice" class="research-data-start-notice">
              ℹ️ 请求起始日为 {{ dataStartNotice.requestedStart }}，但实际评分数据从
              {{ dataStartNotice.actualStart }} 开始，此前区间无数据、不参与回测。
            </p>
            <div class="info-grid">
              <div>
                <span>任务开始时间</span>
                <strong>{{ formatJobDateTime(selectedJob.started_at) }}</strong>
              </div>
              <div>
                <span>任务结束时间</span>
                <strong>{{ formatJobDateTime(selectedJob.completed_at) }}</strong>
              </div>
              <div>
                <span>任务耗时</span>
                <strong>{{ jobElapsedLabel(selectedJob) || '-' }}</strong>
              </div>
              <div v-if="selectedJob.status === 'running'">
                <span>当前阶段</span>
                <strong>{{ jobProgressStageLabel(selectedJob) || '-' }}</strong>
              </div>
              <div>
                <span>评分数据水位</span>
                <strong>{{ selectedJob.data_watermark?.stock_scores_max_date || '-' }}</strong>
              </div>
              <div>
                <span>可回测收益水位</span>
                <strong>{{ selectedJob.data_watermark?.backtest_score_max_date || selectedJob.data_watermark?.stock_scores_max_date || '-' }}</strong>
              </div>
              <div>
                <span>dataset rows</span>
                <strong>{{ selectedJob.data_watermark?.dataset_rows ?? '-' }}</strong>
              </div>
              <div>
                <span>成分口径</span>
                <strong>{{ universePitQualityLabel }}</strong>
              </div>
              <div>
                <span>已保存预设</span>
                <strong>{{ publishedPresetLabel }}</strong>
              </div>
              <div>
                <span>发布动作</span>
                <strong>{{ publishActionLabel }}</strong>
              </div>
            </div>

            <section class="research-params">
              <div class="section-header">
                <div>
                  <h4>研究参数</h4>
                  <p class="muted">创建研究任务时使用的参数。</p>
                </div>
              </div>
              <div class="config-grid">
                <span v-for="row in researchParamRows" :key="row.key">
                  <strong>{{ row.label }}</strong>{{ row.value }}
                </span>
              </div>
            </section>

            <section v-if="candidateConfig" class="candidate">
              <div class="section-header">
                <div>
                  <h4>候选策略配置</h4>
                  <p class="muted">{{ candidateConfig.name || candidateConfig.preset_id }}</p>
                </div>
                <div class="actions">
                  <button type="button" :disabled="publishLoading || hasPublishedPreset || !publishSupported" @click="publish('draft')">
                    保存为 draft 预设
                  </button>
                  <button type="button" :disabled="publishLoading || hasPublishedPreset || !publishSupported" @click="publish('enabled')">
                    保存并启用预设
                  </button>
                </div>
              </div>
              <p v-if="hasPublishedPreset" class="muted">
                该研究结果已经保存为参数预设，不能重复启用。
              </p>
              <p v-else-if="!publishSupported" class="muted">
                {{ publishDisabledReason }}
              </p>
              <div class="config-grid">
                <span>
                  <strong>selection mode</strong>
                  {{ candidateConfig.selection_mode === 'dynamic_score_threshold' ? '动态评分阈值' : '固定 Top N' }}
                </span>
                <span><strong>top_n</strong>{{ candidateConfig.top_n ?? '-' }}</span>
                <span><strong>threshold lookback</strong>{{ candidateConfig.threshold_lookback_days ? `${candidateConfig.threshold_lookback_days}d` : '-' }}</span>
                <span><strong>max positions</strong>{{ candidateConfig.max_positions ?? '-' }}</span>
                <span><strong>rebalance</strong>{{ candidateConfig.rebalance_days ? `${candidateConfig.rebalance_days}d` : '-' }}</span>
                <span><strong>mode</strong>{{ candidateConfig.construction_mode || '-' }}</span>
                <span><strong>industry cap</strong>{{ formatAxisValue('max_industry_weight', candidateConfig.max_industry_weight, candidateConfig) }}</span>
                <template v-if="candidateConfig.score_weights">
                  <span v-for="(weight, dimension) in candidateConfig.score_weights" :key="dimension">
                    <strong>{{ SCORE_DIMENSION_LABELS[dimension] || dimension }}</strong>{{ pct(weight) }}
                  </span>
                </template>
                <template v-else>
                  <span><strong>growth</strong>{{ pct(candidateConfig.growth_weight) }}</span>
                  <span><strong>cycle</strong>{{ pct(candidateConfig.cycle_weight) }}</span>
                </template>
                <span><strong>benchmark</strong>{{ candidateConfig.index_benchmark_symbol || '-' }}</span>
                <span><strong>initial capital</strong>{{ money(candidateConfig.initial_capital) }}</span>
                <span><strong>cash buffer</strong>{{ pct(candidateConfig.cash_buffer) }}</span>
                <span><strong>trailing stop</strong>{{ pctTrailingStop(candidateConfig.trailing_stop_pct) }}</span>
                <span><strong>execution price</strong>{{ candidateConfig.execution_price || '-' }}</span>
              </div>
            </section>

            <ResearchRecommendationCard
              v-if="selectedJob?.job_kind !== 'oos_validation'"
              :recommendation="selectedJobScorecard?.recommendation"
              :loading="selectedJobScorecardLoading"
              :error="selectedJobScorecardError"
              :job="selectedJob"
              @select="onUseRecommendation"
              @create-oos="openOosValidation"
            />
            <ResearchOosComparisonCard
              v-if="selectedJob?.job_kind === 'oos_validation'"
              :comparison="selectedJobScorecard?.oos_comparison"
              :loading="selectedJobScorecardLoading"
              :error="selectedJobScorecardError"
            />
            <SweepResultPanel
              v-if="resultRows.length"
              :result-detail="resultDetail"
              :job="selectedJob"
              :selected-row="selectedResultRow"
              :focus-selected-token="focusSelectedToken"
              :pct="pct"
              :num="num"
              @select-row="onSelectResultRow"
              @open-combo="openComboDetail"
              @live-preview="openLivePreview"
            />

            <p v-else class="muted">暂无结果。任务完成后会显示。</p>
          </div>
          </main>
        </div>
      </Teleport>
    </section>

    <ResearchCreateDrawer
      v-if="drawerOpen"
      :open="drawerOpen"
      :form="form"
      :universe-options="universeOptions"
      :industry-options="industryOptions"
      :model-options="modelOptions"
      :submitting="submitting"
      :title="drawerTitle"
      :subtitle="drawerSubtitle"
      :submit-label="submitButtonLabel"
      @close="closeDrawer"
      @submit="submitJobForm"
      @update:form="onDrawerFormUpdate"
      @name-touched="nameTouched = true"
      @universe-change="syncDefaultName"
    />

    <ResearchComboModal
      v-if="comboModalOpen"
      :open="comboModalOpen"
      :loading="comboLoading"
      :error="comboError"
      :detail="comboDetail"
      :context-row="comboContextRow"
      :identity="comboExportIdentity"
      @close="closeComboDetail"
    />

    <ResearchLivePreviewDrawer
      v-if="livePreviewOpen"
      :open="livePreviewOpen"
      :result-id="resultDetail?.result_id || ''"
      :row="livePreviewRow"
      :num="num"
      @close="livePreviewOpen = false"
    />

    <ResearchOosValidationModal
      :open="oosModalOpen"
      :job="oosSourceJob"
      :row="oosRow"
      :submitting="oosSubmitting"
      :error="oosError"
      @close="oosModalOpen = false"
      @submit="submitOosValidation"
    />
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import '../assets/styles/portfolio-research.css'
import { listPredictionModels } from '../api/modelTraining'
import { createPortfolioResearchOosValidation, getPortfolioResearchComboDetail, getPortfolioResearchScorecard, listSwL1Catalog } from '../api/portfolioResearch'
import { usePortfolioResearchDetail } from '../composables/usePortfolioResearchDetail'
import { usePortfolioResearchForm } from '../composables/usePortfolioResearchForm'
import { usePortfolioResearchJobs } from '../composables/usePortfolioResearchJobs'
import { useResearchScorecards } from '../composables/useResearchScorecards'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'
import { setAssistantTabDetails } from '../utils/assistantContext.js'
import { SCORE_DIMENSION_LABELS } from '../utils/scoreUtils'
import { formatAxisValue } from '../utils/sweepResultView'
import {
  UNIVERSE_OPTIONS,
  actualDataStartNotice,
  formatJobDateTime,
  jobElapsedLabel as formatJobElapsedLabel,
  jobProgressStageLabel,
  money,
  num,
  pct,
  pctTrailingStop,
  researchStartBeforeInception,
} from '../utils/portfolioResearchView'
import ResearchJobList from '../components/portfolio/ResearchJobList.vue'
import ResearchComparePanel from '../components/portfolio/ResearchComparePanel.vue'
import ResearchRecommendationCard from '../components/portfolio/ResearchRecommendationCard.vue'
import ResearchOosValidationModal from '../components/portfolio/ResearchOosValidationModal.vue'
import ResearchOosComparisonCard from '../components/portfolio/ResearchOosComparisonCard.vue'
import SweepResultPanel from '../components/portfolio/SweepResultPanel.vue'

const props = defineProps({
  pendingNavigation: { type: Object, default: null },
})

const ResearchComboModal = defineAsyncComponent(
  () => import('../components/portfolio/ResearchComboModal.vue'),
)
const ResearchCreateDrawer = defineAsyncComponent(
  () => import('../components/portfolio/ResearchCreateDrawer.vue'),
)
const ResearchLivePreviewDrawer = defineAsyncComponent(
  () => import('../components/portfolio/ResearchLivePreviewDrawer.vue'),
)

const NARROW_MQ = '(max-width: 800px)'

const industryOptions = ref([])
const l1NameMap = computed(() => (
  Object.fromEntries(
    industryOptions.value
      .map((item) => [String(item.code || '').trim(), String(item.name || '').trim()])
      .filter(([code]) => Boolean(code)),
  )
))

let jobsApi
const {
  selectedJobId,
  selectedJob,
  resultDetail,
  selectedResultRow,
  deleteLoading,
  publishLoading,
  artifactLoading,
  detailMaximized,
  detailBodyRef,
  mobileShowDetail,
  resultRows,
  candidateConfig,
  researchParamRows,
  hasPublishedPreset,
  publishSupported,
  publishDisabledReason,
  publishedPresetLabel,
  publishActionLabel,
  deleteDisabledReason,
  universePitQualityLabel,
  loadParamsHint,
  onSelectResultRow,
  toggleDetailFullscreen,
  exitDetailFullscreen,
  backToList,
  selectJob,
  deleteJob,
  publish,
  openArtifact,
} = usePortfolioResearchDetail({
  loadJobs: (...args) => jobsApi.loadJobs(...args),
  setMessage: (value) => {
    jobsApi.message.value = value
  },
  setErrorMessage: (value) => {
    jobsApi.errorMessage.value = value
  },
  l1Names: l1NameMap,
})
const {
  jobs,
  statusFilter,
  universeFilter,
  growthCycleWeightFilter,
  loading,
  message,
  errorMessage,
  nowMs,
  loadJobs,
  refreshAll,
} = (jobsApi = usePortfolioResearchJobs({
  selectedJobId,
  selectedJob,
  resultDetail,
  selectedResultRow,
  refreshSelected: (jobId) => selectJob(jobId, { scrollDetail: false }),
}))
const {
  form,
  nameTouched,
  drawerOpen,
  submitting,
  drawerTitle,
  drawerSubtitle,
  submitButtonLabel,
  openCreateDrawer,
  closeDrawer,
  onDrawerEscape,
  loadParamsFromSelectedJob,
  submitJobForm,
  syncDefaultName,
  onDrawerFormUpdate,
} = usePortfolioResearchForm({
  selectedJob,
  selectedJobId,
  message,
  errorMessage,
  loadJobs,
  selectJob,
})

let mountedResolve = null
const mountedPromise = new Promise((resolve) => {
  mountedResolve = resolve
})
let appliedNavigationRequestId = null
const focusSelectedToken = ref(0)

async function applyPendingNavigation(nav) {
  if (!nav?.job_id) return
  if (nav.requestId && nav.requestId === appliedNavigationRequestId) return
  appliedNavigationRequestId = nav.requestId
  await mountedPromise
  statusFilter.value = ''
  universeFilter.value = ''
  growthCycleWeightFilter.value = ''
  await loadJobs()
  const selectedRow = await selectJob(nav.job_id, {
    scrollDetail: true,
    comboKey: nav.combo_key || '',
    rowMetric: nav.row_metric ?? null,
  })
  if (selectedRow && (nav.combo_key || nav.row_metric != null)) {
    focusSelectedToken.value += 1
  }
}

watch(
  () => props.pendingNavigation,
  (nav) => { void applyPendingNavigation(nav) },
  { immediate: true },
)

const isNarrow = ref(typeof window !== 'undefined' ? window.matchMedia(NARROW_MQ).matches : false)
const newJobBtnRef = ref(null)
const loadParamsBtnRef = ref(null)
let comboSeq = 0
let narrowMql = null

const comboModalOpen = ref(false)
const comboLoading = ref(false)
const comboError = ref('')
const comboDetail = ref(null)
const comboContextRow = ref(null)
const livePreviewOpen = ref(false)
const livePreviewRow = ref(null)

const compareJobIds = ref([])
const compareOpen = ref(false)
const compareJobs = computed(() => {
  const byId = new Map(jobs.value.map((job) => [job.job_id, job]))
  return compareJobIds.value
    .map((jobId) => byId.get(jobId))
    .filter(Boolean)
})
const {
  scorecards: compareScorecards,
  loading: compareScorecardsLoading,
  error: compareScorecardsError,
} = useResearchScorecards(computed(() => (compareOpen.value ? compareJobs.value : [])))

const selectedJobScorecard = ref(null)
const selectedJobScorecardLoading = ref(false)
const selectedJobScorecardError = ref('')
let selectedJobScorecardEpoch = 0

async function loadSelectedJobScorecard() {
  const jobId = selectedJobId.value
  const resultId = selectedJob.value?.result_id
  const current = ++selectedJobScorecardEpoch
  selectedJobScorecard.value = null
  selectedJobScorecardError.value = ''
  if (!jobId || !resultId) {
    selectedJobScorecardLoading.value = false
    return
  }
  selectedJobScorecardLoading.value = true
  try {
    const response = await getPortfolioResearchScorecard(jobId)
    if (selectedJobScorecardEpoch !== current) return
    selectedJobScorecard.value = response.data
  } catch (failure) {
    if (selectedJobScorecardEpoch !== current) return
    selectedJobScorecardError.value = (
      failure?.response?.data?.detail
      || failure.message
      || '加载推荐组合失败'
    )
  } finally {
    if (selectedJobScorecardEpoch === current) selectedJobScorecardLoading.value = false
  }
}

watch(
  () => [selectedJobId.value, selectedJob.value?.result_id],
  () => { void loadSelectedJobScorecard() },
  { immediate: true },
)

function onUseRecommendation(row) {
  if (!row) return
  onSelectResultRow(row)
  message.value = '已选中推荐组合；可在「候选策略配置」里保存为预设'
}

async function useCompareRecommendation({ jobId, row }) {
  if (!jobId || !row) return
  compareOpen.value = false
  await selectJob(jobId, { scrollDetail: true })
  onSelectResultRow(row)
  message.value = '已选中推荐组合；可在「候选策略配置」里保存为预设'
}

const oosModalOpen = ref(false)
const oosSubmitting = ref(false)
const oosError = ref('')
const oosRow = ref(null)
const oosSourceJob = ref(null)

function openOosValidation(row) {
  if (!selectedJob.value?.job_id || !row) return
  oosSourceJob.value = selectedJob.value
  oosRow.value = row
  oosError.value = ''
  oosModalOpen.value = true
}

function openOosValidationFromCompare({ job, row }) {
  if (!job?.job_id || !row) return
  oosSourceJob.value = job
  oosRow.value = row
  oosError.value = ''
  oosModalOpen.value = true
}

async function submitOosValidation(payload) {
  const job = oosSourceJob.value
  const row = oosRow.value
  if (!job?.job_id || !row) return
  oosSubmitting.value = true
  oosError.value = ''
  try {
    const response = await createPortfolioResearchOosValidation(job.job_id, {
      row,
      ...payload,
    })
    const newJobId = response.data?.job_id
    compareOpen.value = false
    oosModalOpen.value = false
    oosRow.value = null
    oosSourceJob.value = null
    message.value = 'OOS 验证任务已创建；完成后可在任务详情查看 holdout 结果'
    await loadJobs()
    if (newJobId) await selectJob(newJobId, { scrollDetail: true })
  } catch (failure) {
    oosError.value = formatResearchApiError(failure, '创建 OOS 验证任务失败')
  } finally {
    oosSubmitting.value = false
  }
}


watch(jobs, () => {
  const visibleIds = new Set(jobs.value.map((job) => job.job_id))
  const next = compareJobIds.value.filter((jobId) => visibleIds.has(jobId))
  if (next.length !== compareJobIds.value.length) compareJobIds.value = next
  if (compareJobIds.value.length < 2) compareOpen.value = false
})

function toggleCompareJob(jobId) {
  const current = compareJobIds.value
  if (current.includes(jobId)) {
    compareJobIds.value = current.filter((id) => id !== jobId)
  } else if (current.length < 4) {
    compareJobIds.value = [...current, jobId]
  }
  if (compareJobIds.value.length < 2) compareOpen.value = false
}

function toggleCompareView() {
  if (compareOpen.value) {
    closeCompare()
    return
  }
  if (compareJobIds.value.length < 2) return
  compareOpen.value = true
  if (isNarrow.value) mobileShowDetail.value = true
}

function closeCompare() {
  compareOpen.value = false
  if (isNarrow.value) mobileShowDetail.value = false
}

function onSelectJob(jobId) {
  compareOpen.value = false
  selectJob(jobId, { scrollDetail: true })
}

const universeOptions = UNIVERSE_OPTIONS
const modelOptions = ref([])

async function loadIndustryOptions() {
  try {
    const response = await listSwL1Catalog()
    industryOptions.value = response?.data || []
  } catch (error) {
    console.warn('load sw l1 catalog failed', error)
    industryOptions.value = []
  }
}

async function loadModelOptions() {
  try {
    const response = await listPredictionModels({
      limit: 500,
      accepted_only: true,
      include_validated: true,
    })
    // Research models first so the default pick has a backtestable history;
    // shadow profiles are useful for live observation but often cover 1-2 days.
    const hasResearch = (model) => (
      (model.prediction_sets || []).some((set) => set.kind === 'research' && set.status !== 'archived')
      || Boolean(model.research)
    )
    modelOptions.value = [...(response?.data || [])].sort((a, b) => {
      const aResearch = hasResearch(a)
      const bResearch = hasResearch(b)
      if (aResearch !== bResearch) return aResearch ? -1 : 1
      return String(b.last_trade_date || '').localeCompare(String(a.last_trade_date || ''))
    })
    // Portfolio research only accepts platform-promoted models. A rerun form
    // that still carries a research-only model must not silently submit it.
    const current = String(form.value.model_id || '').trim()
    if (form.value.score_mode === 'model' && current
      && !modelOptions.value.some((model) => model.model_id === current)) {
      form.value = { ...form.value, model_id: '' }
    }
  } catch (error) {
    console.warn('load prediction models failed', error)
    modelOptions.value = []
  }
}

watch(drawerOpen, (open) => {
  if (open) loadModelOptions()
})

const inceptionWarning = computed(() => {
  const job = selectedJob.value
  if (!job) return null
  const params = job.params || {}
  return researchStartBeforeInception(
    params.universe_index || job.universe_index,
    params.start_date || job.start_date,
  )
})

const dataStartNotice = computed(() => {
  const job = selectedJob.value
  if (!job) return null
  const params = job.params || {}
  return actualDataStartNotice(
    params.start_date || job.start_date,
    job.data_watermark?.backtest_score_min_date,
  )
})

const comboExportIdentity = computed(() => {
  const job = selectedJob.value || {}
  const result = resultDetail.value || {}
  return {
    job_id: job.job_id || selectedJobId.value || '',
    result_id: job.result_id || result.result_id || '',
    params: job.params || result.params || {},
    data_watermark: job.data_watermark || result.data_watermark || {},
    combo_key: comboContextRow.value?.combo_key || comboDetail.value?.meta?.combo_key || '',
  }
})

function jobElapsedLabel(job) {
  return formatJobElapsedLabel(job, nowMs.value)
}

function onNarrowChange(event) {
  isNarrow.value = event.matches
}

async function openComboDetail(row) {
  if (!selectedJobId.value || !row?.combo_key) return
  detailMaximized.value = false
  comboModalOpen.value = true
  comboLoading.value = true
  comboError.value = ''
  comboDetail.value = null
  comboContextRow.value = row
  const seq = ++comboSeq
  try {
    const detail = await getPortfolioResearchComboDetail(selectedJobId.value, row.combo_key)
    if (seq !== comboSeq) return
    comboDetail.value = detail
  } catch (err) {
    if (seq !== comboSeq) return
    comboError.value = formatResearchApiError(err, '加载成交明细失败')
  } finally {
    if (seq === comboSeq) comboLoading.value = false
  }
}

function closeComboDetail() {
  comboSeq += 1
  comboModalOpen.value = false
  comboLoading.value = false
  comboError.value = ''
  comboDetail.value = null
  comboContextRow.value = null
}

function openLivePreview(row) {
  if (!row) return
  livePreviewRow.value = row
  livePreviewOpen.value = true
}

watch(
  () => [
    selectedJobId.value,
    selectedJob.value?.name || '',
    selectedJob.value?.status || '',
    selectedJob.value?.result_id || '',
    selectedJob.value?.prediction_kind || '',
    selectedJob.value?.prediction_set_id || '',
    compareJobIds.value.join(','),
    compareOpen.value,
    statusFilter.value,
    universeFilter.value,
    growthCycleWeightFilter.value,
  ],
  () => {
    const filterText = (value) => String(value ?? '').trim()
    setAssistantTabDetails('portfolio-research', {
      view: compareOpen.value ? 'compare' : selectedJobId.value ? 'detail' : 'list',
      job_id: selectedJobId.value,
      job_name: selectedJob.value?.name || '',
      job_status: selectedJob.value?.status || '',
      result_id: selectedJob.value?.result_id || '',
      prediction_kind: selectedJob.value?.prediction_kind || '',
      prediction_set_id: selectedJob.value?.prediction_set_id || '',
      compare_count: compareJobIds.value.length,
      status_filter: filterText(statusFilter.value),
      universe_filter: filterText(universeFilter.value),
      growth_cycle_weight_filter: filterText(growthCycleWeightFilter.value),
    })
  },
  { immediate: true },
)

onMounted(async () => {
  narrowMql = window.matchMedia(NARROW_MQ)
  isNarrow.value = narrowMql.matches
  narrowMql.addEventListener('change', onNarrowChange)
  window.addEventListener('keydown', onDrawerEscape, true)
  try {
    await Promise.all([loadIndustryOptions(), loadModelOptions()])
    await refreshAll()
  } finally {
    mountedResolve?.()
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', onDrawerEscape, true)
  narrowMql?.removeEventListener('change', onNarrowChange)
})
</script>
