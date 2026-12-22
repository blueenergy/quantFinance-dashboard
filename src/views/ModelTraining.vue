<template>
  <section class="portfolio-research model-training">
    <header class="page-header">
      <div>
        <p class="eyebrow">Model Factory</p>
        <h2>🧠 模型工厂</h2>
        <p class="subtitle">
          模型目录、生命周期状态与验证证据；训练任务仍是底层生产环节。
        </p>
      </div>
      <div class="header-actions">
        <button type="button" @click="openCreateDrawer">新建训练</button>
        <button type="button" :disabled="loading || catalogLoading || shadowRunsLoading || periodicLoading" @click="refreshCurrentView">刷新</button>
      </div>
    </header>

    <div class="factory-tabs">
      <button
        type="button"
        :class="{ active: activeView === 'catalog' }"
        @click="activeView = 'catalog'"
      >
        模型目录
      </button>
      <button
        type="button"
        :class="{ active: activeView === 'jobs' }"
        @click="activeView = 'jobs'"
      >
        训练任务
      </button>
      <button
        type="button"
        :class="{ active: activeView === 'periodic' }"
        @click="activeView = 'periodic'"
      >
        周期训练
      </button>
      <button
        type="button"
        :class="{ active: activeView === 'shadow-runs' }"
        @click="activeView = 'shadow-runs'"
      >
        运行记录
      </button>
    </div>

    <p v-if="activeView === 'jobs' && message" class="message">{{ message }}</p>
    <p v-if="activeView === 'jobs' && errorMessage" class="error">{{ errorMessage }}</p>
    <p v-if="activeView === 'catalog' && catalogError" class="error">{{ catalogError }}</p>

    <ModelPeriodicTasksPanel
      v-if="activeView === 'periodic'"
      :profiles="periodicProfiles"
      :schedules="periodicSchedules"
      :loading="periodicLoading"
      :error-message="periodicError"
      @refresh="() => loadPeriodicTasks()"
    />

    <ModelShadowRunsPanel
      v-else-if="activeView === 'shadow-runs'"
      :runs="filteredShadowRuns"
      :model-options="shadowRunModelOptions"
      :loading="shadowRunsLoading"
      :error-message="shadowRunsError"
      :model-filter="shadowRunModelFilter"
      :status-filter="shadowRunStatusFilter"
      :execution-filter="shadowRunExecutionFilter"
      :now-ms="nowMs"
      @update:model-filter="shadowRunModelFilter = $event"
      @update:status-filter="shadowRunStatusFilter = $event"
      @update:execution-filter="shadowRunExecutionFilter = $event"
      @refresh="() => loadShadowRuns()"
    />

    <section v-else-if="activeView === 'catalog'" class="catalog-workspace">
      <ModelCatalogPanel
        :summary="registrySummary"
        :models="registryModels"
        :loading="catalogLoading"
        :filters="registryFilters"
        :selected-model-id="selectedModelId"
        @update:filters="onRegistryFiltersUpdate"
        @select-model="selectRegistryModel"
        @refresh="refreshCatalog"
      />
      <ModelCatalogDetail
        :model="selectedRegistryModel"
        :loading="registryDetailLoading"
        :error="registryDetailError"
        :transitioning="registryTransitioning"
        :transition-error="registryTransitionError"
        @transition="onRegistryTransition"
      />
    </section>

    <section v-else class="workspace">
      <ModelTrainingJobList
        :jobs="jobs"
        :loading="loading"
        :selected-job-id="selectedJobId"
        :universe-options="universeOptions"
        :now-ms="nowMs"
        :mobile-hidden="isNarrow && mobileShowDetail"
        v-model:status-filter="statusFilter"
        v-model:index-filter="indexFilter"
        @load="loadJobs"
        @select-job="(jobId) => selectJob(jobId, { scrollDetail: true })"
      />

      <main v-if="!selectedJob" class="card detail-card" :class="{ 'mobile-hidden': isNarrow && !mobileShowDetail }">
        <p class="muted detail-empty">请选择一个训练任务。</p>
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
            aria-label="训练任务详情"
            @click.stop
          >
            <div class="detail-toolbar">
              <button v-if="isNarrow" type="button" class="back-btn" @click="backToList">← 任务列表</button>
              <div class="detail-title">
                <h3>{{ selectedJob.name || selectedJob.job_id }}</h3>
                <p class="muted">
                  {{ selectedJob.status }} · {{ selectedJob.job_id }}
                  <span v-if="formatJobElapsedLabel(selectedJob)"> · {{ formatJobElapsedLabel(selectedJob) }}</span>
                  <span v-if="mlJobProgressStageLabel(selectedJob)"> · {{ mlJobProgressStageLabel(selectedJob) }}</span>
                  <span v-if="selectedJob.error_message"> · {{ selectedJob.error_message }}</span>
                </p>
              </div>
              <div class="actions">
                <button type="button" @click="toggleDetailFullscreen">
                  {{ detailMaximized ? '退出全屏' : '全屏' }}
                </button>
                <button
                  type="button"
                  title="让 DSH 诊断这个训练任务（创建任务需显式确认）"
                  @click="askDshAboutSelectedJob"
                >
                  问 DSH
                </button>
                <button
                  type="button"
                  :title="loadParamsHint"
                  @click="loadParamsFromSelectedJob"
                >
                  加载原参数
                </button>
                <button
                  type="button"
                  :disabled="selectedJob.status !== 'completed'"
                  @click="openRetrainDialog"
                >
                  重训新版本
                </button>
                <button
                  type="button"
                  class="danger"
                  :disabled="deleteLoading || selectedJob.status === 'pending' || selectedJob.status === 'running'"
                  :title="deleteDisabledReason"
                  @click="deleteJob"
                >
                  {{ deleteLoading ? '删除中...' : '删除任务' }}
                </button>
              </div>
            </div>

            <div ref="detailBodyRef" class="detail-body">
              <p v-if="dshHint" class="muted dsh-hint">{{ dshHint }}</p>
              <template v-if="resultDetail">
                <div
                  v-if="promotionContext?.effective"
                  class="promotion-banner promotion-banner-effective"
                  :class="promotionPassed(promotionContext.effective) ? 'pass' : 'fail'"
                >
                  <strong>{{ effectivePromotionLabel(promotionContext.effective) }}</strong>
                  <p class="promotion-hint muted">
                    effective 是唯一权威门禁：双池晋升 / 进入 Shadow 以此为准；下方为单池诊断与双池明细。
                  </p>
                </div>
                <div
                  class="promotion-banner"
                  :class="promotionPassed(promotionContext?.single_pool) ? 'pass' : 'fail'"
                >
                  <template v-if="promotionContext?.single_pool">
                    <strong>
                      单池诊断：
                      {{ promotionPassed(promotionContext.single_pool) ? '已过线' : '未过线' }}
                    </strong>
                    <span v-if="!promotionPassed(promotionContext.single_pool) && promotionContext.single_pool?.reason">
                      — {{ promotionReasonLabel(promotionContext.single_pool.reason) }}
                    </span>
                  </template>
                  <template v-else>
                    <strong>
                      旧结果门禁快照：
                      {{ promotionPassed(resultDetail.promotion) ? '通过' : '未通过' }}
                    </strong>
                    <span v-if="!promotionPassed(resultDetail.promotion) && resultDetail.promotion?.reason">
                      — {{ promotionReasonLabel(resultDetail.promotion.reason) }}
                    </span>
                  </template>
                </div>
                <div
                  v-if="promotionContext?.group"
                  class="promotion-banner promotion-banner-group"
                  :class="promotionPassed(promotionContext.group) ? 'pass' : 'fail'"
                >
                  <strong>{{ groupPromotionLabel(promotionContext.group) }}</strong>
                  <p class="promotion-hint muted">
                    与同配方（模型与 walk-forward 参数、代码版本一致）的其它指数任务合并统计；每指数单独训、不拼表。
                  </p>
                  <ul v-if="promotionContext.group.members?.length" class="group-member-list">
                    <li v-for="m in promotionContext.group.members" :key="m.job_id">
                      <button
                        v-if="m.job_id !== selectedJob.job_id"
                        type="button"
                        class="linkish"
                        @click="selectJob(m.job_id, { scrollDetail: true })"
                      >
                        {{ formatGroupMemberLine(m) }}
                      </button>
                      <span v-else>{{ formatGroupMemberLine(m) }}（当前）</span>
                    </li>
                  </ul>
                </div>
              </template>

              <div v-if="resultDetail" class="kpi-grid">
                <div class="kpi">
                  <span>模型 mean IC</span>
                  <strong>{{ formatIc(resultDetail.promotion?.model_mean_ic ?? baselineModelIc) }}</strong>
                </div>
                <div class="kpi">
                  <span>基线 mean IC</span>
                  <strong>{{ formatIc(resultDetail.promotion?.baseline_mean_ic ?? resultDetail.baseline_ic?.mean_ic) }}</strong>
                </div>
                <div class="kpi">
                  <span>置换检验 p</span>
                  <strong>{{ formatPValue(resultDetail.permutation_p) }}</strong>
                </div>
                <div class="kpi">
                  <span>模型类型</span>
                  <strong>{{ resultDetail.model_kind || selectedJob.params?.model_kind || '-' }}</strong>
                </div>
              </div>

              <div class="info-grid">
                <div>
                  <span>创建时间</span>
                  <strong>{{ formatJobDateTime(selectedJob.created_at) }}</strong>
                </div>
                <div>
                  <span>完成时间</span>
                  <strong>{{ formatJobDateTime(selectedJob.completed_at) }}</strong>
                </div>
                <div>
                  <span>snapshot_id</span>
                  <strong>{{ resultDetail?.snapshot_id || '-' }}</strong>
                </div>
                <div>
                  <span>artifact_hash</span>
                  <strong class="mono">{{ resultDetail?.artifact_hash || '-' }}</strong>
                </div>
              </div>

              <section class="research-params">
                <div class="section-header">
                  <div>
                    <h4>训练参数</h4>
                    <p class="muted">创建任务时提交的 params。</p>
                  </div>
                </div>
                <div class="config-grid">
                  <span v-for="row in paramRows" :key="row.key">
                    <strong>{{ row.label }}</strong>{{ row.value }}
                  </span>
                </div>
              </section>

              <section v-if="resultDetail?.parquet_path" class="research-params">
                <div class="section-header">
                  <div>
                    <h4>数据快照</h4>
                  </div>
                </div>
                <p class="mono muted path-line">{{ resultDetail.parquet_path }}</p>
              </section>

              <ModelTrainingFoldPanel
                v-if="resultDetail"
                :fold-rows="foldRows"
                :chart-max-ic="chartMaxIc"
              />

              <p v-else-if="selectedJob.status === 'completed'" class="muted">结果加载中或不可用。</p>
              <p v-else class="muted">任务完成后会显示 walk-forward 结果。</p>
            </div>
          </main>
        </div>
      </Teleport>
    </section>

    <ModelTrainingRetrainDialog
      v-if="retrainOpen"
      :open="retrainOpen"
      :job="retrainSourceJob"
      :submitting="retrainSubmitting"
      :error="retrainError"
      @close="closeRetrainDialog"
      @submit="submitRetrain"
    />

    <ModelTrainingCreateDrawer
      v-if="drawerOpen"
      :open="drawerOpen"
      :form="form"
      :snapshots="snapshots"
      :snapshots-loading="snapshotsLoading"
      :submitting="submitting"
      :title="drawerTitle"
      :subtitle="drawerSubtitle"
      :submit-label="submitButtonLabel"
      @close="closeDrawer"
      @submit="submitJobForm"
      @update:form="onDrawerFormUpdate"
    />
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import '../assets/styles/portfolio-research.css'
import '../assets/styles/model-training.css'
import ModelCatalogDetail from '../components/modelTraining/ModelCatalogDetail.vue'
import ModelCatalogPanel from '../components/modelTraining/ModelCatalogPanel.vue'
import ModelPeriodicTasksPanel from '../components/modelTraining/ModelPeriodicTasksPanel.vue'
import ModelShadowRunsPanel from '../components/modelTraining/ModelShadowRunsPanel.vue'
import ModelTrainingCreateDrawer from '../components/modelTraining/ModelTrainingCreateDrawer.vue'
import ModelTrainingFoldPanel from '../components/modelTraining/ModelTrainingFoldPanel.vue'
import ModelTrainingJobList from '../components/modelTraining/ModelTrainingJobList.vue'
import ModelTrainingRetrainDialog from '../components/modelTraining/ModelTrainingRetrainDialog.vue'
import { retrainModelTrainingJob } from '../api/modelTraining'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'
import { setAssistantTabDetails } from '../utils/assistantContext.js'
import { useDshHandoff } from '../composables/useDshHandoff'
import { useModelPeriodicTasks } from '../composables/useModelPeriodicTasks'
import { useModelRegistry } from '../composables/useModelRegistry'
import { useModelShadowRuns } from '../composables/useModelShadowRuns'
import { useModelTrainingDetail } from '../composables/useModelTrainingDetail'
import { useModelTrainingForm } from '../composables/useModelTrainingForm'
import { useModelTrainingJobs } from '../composables/useModelTrainingJobs'
import {
  ML_UNIVERSE_OPTIONS,
  formatIc,
  formatJobDateTime,
  formatPValue,
  jobElapsedLabel as formatJobElapsedFromView,
  mlJobProgressStageLabel,
  formatGroupMemberLine,
  groupPromotionLabel,
  effectivePromotionLabel,
  promotionPassed,
  promotionReasonLabel,
} from '../utils/modelTrainingView'

const NARROW_MQ = '(max-width: 900px)'

let jobsApi
const {
  selectedJobId,
  selectedJob,
  resultDetail,
  promotionContext,
  deleteLoading,
  deleteDisabledReason,
  detailMaximized,
  detailBodyRef,
  mobileShowDetail,
  paramRows,
  foldRows,
  chartMaxIc,
  toggleDetailFullscreen,
  exitDetailFullscreen,
  backToList,
  selectJob,
  deleteJob,
} = useModelTrainingDetail({
  setMessage: (value) => {
    if (jobsApi) jobsApi.message.value = value
  },
  setErrorMessage: (value) => {
    if (jobsApi) jobsApi.errorMessage.value = value
  },
  loadJobs: () => (jobsApi ? jobsApi.loadJobs() : Promise.resolve()),
})

const {
  jobs,
  statusFilter,
  indexFilter,
  loading,
  message,
  errorMessage,
  nowMs,
  loadJobs,
  refreshAll,
} = (jobsApi = useModelTrainingJobs({
  selectedJobId,
  selectedJob,
  resultDetail,
  refreshSelected: (jobId) => selectJob(jobId, { scrollDetail: false }),
}))

const {
  form,
  drawerOpen,
  submitting,
  drawerTitle,
  drawerSubtitle,
  submitButtonLabel,
  openCreateDrawer,
  closeDrawer,
  onDrawerFormUpdate,
  submitJobForm,
  loadParamsFromSelectedJob,
  loadParamsHint,
  snapshots,
  snapshotsLoading,
} = useModelTrainingForm({
  selectedJob,
  message,
  errorMessage,
  loadJobs,
  selectJob,
})

const universeOptions = ML_UNIVERSE_OPTIONS
const isNarrow = ref(typeof window !== 'undefined' ? window.matchMedia(NARROW_MQ).matches : false)
let narrowMql = null

const { dshHint, openModelTrainingDiagnosis } = useDshHandoff()

function askDshAboutSelectedJob() {
  if (!selectedJob.value) return
  void openModelTrainingDiagnosis(selectedJob.value)
}

const activeView = ref('catalog')
const {
  summary: registrySummary,
  models: registryModels,
  loading: catalogLoading,
  errorMessage: catalogError,
  detailLoading: registryDetailLoading,
  detailError: registryDetailError,
  transitioning: registryTransitioning,
  transitionError: registryTransitionError,
  filters: registryFilters,
  selectedModelId,
  selectedModel: selectedRegistryModel,
  selectModel: selectRegistryModel,
  transitionModel: registryTransitionModel,
  refresh: refreshCatalog,
} = useModelRegistry()

function onRegistryFiltersUpdate(patch) {
  registryFilters.value = { ...registryFilters.value, ...patch }
}

const {
  shadowProfiles: periodicProfiles,
  retrainSchedules: periodicSchedules,
  loading: periodicLoading,
  errorMessage: periodicError,
  loadPeriodicTasks,
} = useModelPeriodicTasks()

const {
  filteredRuns: filteredShadowRuns,
  modelOptions: shadowRunModelOptions,
  loading: shadowRunsLoading,
  errorMessage: shadowRunsError,
  modelFilter: shadowRunModelFilter,
  statusFilter: shadowRunStatusFilter,
  executionFilter: shadowRunExecutionFilter,
  loadShadowRuns,
} = useModelShadowRuns()

async function onRegistryTransition(payload) {
  if (!selectedModelId.value) return
  await registryTransitionModel(selectedModelId.value, payload)
}

async function refreshCurrentView() {
  if (activeView.value === 'catalog') await refreshCatalog()
  else if (activeView.value === 'periodic') await loadPeriodicTasks()
  else if (activeView.value === 'shadow-runs') await loadShadowRuns()
  else await refreshAll()
}

const retrainOpen = ref(false)
const retrainSubmitting = ref(false)
const retrainError = ref('')
const retrainSourceJob = ref(null)

function openRetrainDialog() {
  if (!selectedJob.value) return
  retrainSourceJob.value = selectedJob.value
  retrainError.value = ''
  retrainOpen.value = true
}

function closeRetrainDialog() {
  if (retrainSubmitting.value) return
  retrainOpen.value = false
  retrainError.value = ''
}

async function submitRetrain(payload) {
  const sourceJob = retrainSourceJob.value
  if (!sourceJob) return
  retrainSubmitting.value = true
  retrainError.value = ''
  try {
    const response = await retrainModelTrainingJob(sourceJob.job_id, payload)
    const newJobId = response?.data?.job_id
    retrainOpen.value = false
    if (jobsApi.message) {
      jobsApi.message.value = newJobId
        ? `已创建重训任务 ${newJobId}（来源 ${sourceJob.job_id}）`
        : '已创建重训任务'
    }
    await loadJobs()
  } catch (error) {
    retrainError.value = formatResearchApiError(error, '创建重训任务失败')
  } finally {
    retrainSubmitting.value = false
  }
}

const baselineModelIc = computed(() => {
  const folds = resultDetail.value?.fold_reports || []
  if (!folds.length) return null
  const vals = folds.map((f) => f.model?.mean_ic).filter((v) => Number.isFinite(Number(v)))
  if (!vals.length) return null
  return vals.reduce((a, b) => a + Number(b), 0) / vals.length
})

function formatJobElapsedLabel(job) {
  return formatJobElapsedFromView(job, nowMs.value)
}

watch(
  () => [
    activeView.value,
    selectedJobId.value,
    selectedJob.value?.name || '',
    selectedJob.value?.status || '',
    selectedModelId.value,
    statusFilter.value,
    indexFilter.value,
    shadowRunModelFilter.value,
    shadowRunStatusFilter.value,
    shadowRunExecutionFilter.value,
  ],
  () => {
    const filterText = (value) => String(value ?? '').trim()
    setAssistantTabDetails('model-training', {
      view: activeView.value,
      job_id: selectedJobId.value,
      job_name: selectedJob.value?.name || '',
      job_status: selectedJob.value?.status || '',
      model_id: selectedModelId.value,
      status_filter: filterText(statusFilter.value),
      index_filter: filterText(indexFilter.value),
      shadow_model_filter: filterText(shadowRunModelFilter.value),
      shadow_status_filter: filterText(shadowRunStatusFilter.value),
      shadow_execution_filter: filterText(shadowRunExecutionFilter.value),
    })
  },
  { immediate: true },
)

onMounted(async () => {
  if (typeof window !== 'undefined') {
    narrowMql = window.matchMedia(NARROW_MQ)
    isNarrow.value = narrowMql.matches
    narrowMql.addEventListener('change', (e) => {
      isNarrow.value = e.matches
    })
  }
  await Promise.all([loadJobs(), refreshCatalog(), loadPeriodicTasks(), loadShadowRuns()])
})

onUnmounted(() => {
  if (narrowMql) narrowMql.removeEventListener('change', () => {})
})
</script>
