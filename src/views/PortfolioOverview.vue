<template>
  <div class="portfolio-overview">
    <header class="overview-header">
      <h2>📊 组合总览（实盘 + 纸面）</h2>
      <p class="muted">
        按策略参数血缘合并多期计划。实盘表示该组合已向券商发过 live 信号；纸面展示模拟净值与观察周期。
      </p>
    </header>

    <p v-if="message" class="message" :class="{ error: messageIsError }">{{ message }}</p>

    <PortfolioBoard
      v-if="overviewMode === 'board'"
      :cards="boardCards"
      :loading="boardLoading"
      :error="boardError"
      :loaded-at="boardLoadedAt"
      @refresh="loadBoardCards"
      @select="selectPortfolioFromBoard"
    />

    <template v-else>
    <section class="toolbar">
      <button type="button" class="back-button" @click="backToBoard">← 全部组合</button>
      <label class="field">
        <span>选择组合</span>
        <select v-model="selectedPortfolioKey" :disabled="loadingList || !portfolios.length">
          <option value="">请选择</option>
          <option
            v-for="p in portfolios"
            :key="portfolioKey(p)"
            :value="portfolioKey(p)"
            :title="portfolioOptionLabel(p)"
          >
            [{{ executionVenueLabel(p.execution_venue) }}] {{ portfolioShortLabel(p) }}
          </option>
        </select>
      </label>
      <button type="button" :disabled="!selectedPortfolioKey || loadingDetail" @click="refreshOverview">
        <span v-if="loadingDetail" class="spinner" />
        {{ loadingDetail ? '加载中…' : '刷新' }}
      </button>
    </section>

    <template v-if="selectedPortfolioKey && selectedPortfolioDisplay">
      <PortfolioIdentityCard
        :portfolio="selectedPortfolioDisplay"
        :resume-submitting="manualSubmitting"
        @resume-lineage="resumeLineageAction"
      />

      <PortfolioNarrativeCard :narrative="selectedPortfolioDisplay.narrative" />

      <PortfolioReconcileBanner
        v-if="holdingsOutOfSync"
        :reconcile-data="reconcileData"
      />

      <CurrentPeriodStatus
        :timeline-data="timelineData"
        :execution-venue="selectedPortfolio.execution_venue"
        :execution-venue-label="executionVenueLabel(selectedPortfolio.execution_venue)"
        :cycle-progress-pct="cycleProgressPct"
        :pending-action-plan="pendingActionPlan"
        :latest-plan-id="selectedLatestPlanId"
        :operation-plan-id="selectedOperationPlanId"
        :force-rebalance-submitting="forceRebalanceSubmitting"
        :force-rebalance-block-reason="forceRebalanceBlockReason"
        @force-rebalance="submitForceRebalance"
      />

      <div
        v-if="showOverviewCatchUpGrid"
        class="overview-catchup-grid"
        :class="{ 'overview-catchup-grid--single': !(showCatchUpPanel && showPlanCompletionPanel) }"
      >
        <CatchUpPanel
          v-if="showCatchUpPanel"
          :visible="true"
          :loading="catchUpLoading"
          :error="catchUpError"
          :rows="catchUpRows"
          :dialog-open="catchUpDialogOpen"
          :dialog-loading="catchUpDialogLoading"
          :dialog-submitting="catchUpDialogSubmitting"
          :dialog-error="catchUpDialogError"
          :active-order-id="catchUpActiveOrderId"
          :preview="catchUpPreview"
          v-model:limit-price="catchUpLimitPrice"
          v-model:size="catchUpSize"
          v-model:reason="catchUpReason"
          @refresh="loadCatchUp"
          @open="openCatchUp"
          @close="closeCatchUp"
          @confirm="confirmCatchUp"
        />

        <PlanCompletionPanel
          v-if="showPlanCompletionPanel"
          :visible="true"
          :rows="planCompletionRows"
        />
      </div>

      <PlanReviewPanel
        :visible="needsReviewPlan && Boolean(reviewPlanId)"
        :plan-id="reviewPlanId"
        :items="planTargetRows"
        :overlay="liveOverlay"
        :score-snapshot-stale="scoreSnapshotStale"
        :summary="planReviewSummary"
        :risk-summary="planReviewRiskSummary"
        :llm-risk-summary="overviewLlmRiskSummary"
        :approve-submitting="approveSubmitting"
        :reject-submitting="rejectSubmitting"
        :review-ai-risk-loading="reviewAiRiskLoading"
        :review-llm-risk-loading="reviewLlmRiskLoading"
        :can-reselect-items="canReselectItems"
        :selected-reselect-symbols="selectedReselectSymbols"
        :selected-plan-excluded="reselectExcludedSymbols"
        :selected-reselect-count="selectedReselectCount"
        :action-loading="reselectActionLoading"
        :reselect-busy="reselectBusy"
        :pending-reselect-symbol="pendingReselectSymbol"
        :reselect-status="reselectStatus"
        :reselect-task-meta="reselectTaskMeta"
        :last-reselect-summary="lastReselectSummary"
        @approve="approvePendingPlan"
        @reject="rejectPendingPlan"
        @rerun-ai-risk="rerunReviewAiRisk"
        @rerun-llm-risk="() => rerunPlanLlmRisk(reviewPlanId, 'review')"
        @toggle-reselect="toggleReselectSelection"
        @reselect="reselectItem"
        @bulk-reselect="bulkReselectItems"
        @select-high-risk="selectHighRiskReselectItems"
      />

      <PlanOpsPanel
        :visible="showPlanOpsPanel"
        :plan-id="selectedOperationPlanId"
        :plan-status="selectedPlanStatus"
        :execution-mode-label="selectedPlanExecutionModeLabel"
        :execution-venue="selectedPortfolio.execution_venue"
        :execution-venue-label="executionVenueLabel(selectedPortfolio.execution_venue)"
        :overlay="liveOverlay"
        :score-snapshot-stale="scoreSnapshotStale"
        :is-paper="isPaperPortfolio"
        :can-execute-paper-now="canExecutePaperNow"
        :paper-execute-ready-text="paperExecuteReadyText"
        :paper-execute-loading="paperExecuteLoading"
        v-model:selected-live-account-id="selectedLiveAccountId"
        :bound-live-account-id="liveLineageAccountId"
        :live-account-options="liveAccountOptions"
        :can-publish-live-signals="canPublishLiveSignals"
        :has-published-live-signals="selectedPlanHasPublishedLiveSignals"
        :live-publish-loading="livePublishLoading"
        :live-publish-blockers="livePublishBlockers"
        :allow-partial-publish="allowPartialPublish"
        :can-cancel-current-plan="canCancelCurrentPlan"
        :cancel-plan-ready-text="cancelPlanReadyText"
        :cancel-plan-loading="cancelPlanLoading"
        :pending-items="pendingPlanRows"
        :pending-summary="pendingPlanSummary"
        :llm-risk-summary="overviewLlmRiskSummary"
        :llm-risk-loading="opsLlmRiskLoading"
        :remainder-preview="remainderPreview"
        :remainder-rows="remainderRows"
        :remainder-actionable-count="remainderActionableCount"
        :remainder-blockers="remainderBlockers"
        :remainder-skipped="remainderSkipped"
        :remainder-publishable-count="remainderPublishableCount"
        :can-confirm-remainder="canConfirmRemainder"
        :allow-partial-remainder="allowPartialRemainder"
        :remainder-loading="remainderLoading"
        v-model:remainder-reason="remainderReason"
        @execute-paper="executePaperNow"
        @preview-publish="previewLivePublish"
        @preview-remainder="previewRemainder"
        @confirm-remainder="confirmRemainder"
        @update:allow-partial-remainder="setAllowPartialRemainder"
        @cancel-plan="cancelCurrentPlan"
        @rerun-llm-risk="() => rerunPlanLlmRisk(selectedOperationPlanId, 'ops')"
      />

      <PlanPublishPreviewModal
        :visible="showPublishModal"
        :preview="livePublishPreview"
        :loading="livePublishLoading"
        :blocker-messages="livePublishBlockers"
        :allow-partial="allowPartialPublish"
        :confirm-disabled="!canConfirmLivePublish"
        @close="showPublishModal = false"
        @update:allow-partial="setAllowPartialPublish"
        @confirm="publishLiveSignals"
      />

      <div class="overview-panel-tabs" role="tablist" aria-label="组合视图">
        <button
          v-for="tab in overviewPanelTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="overview-panel-tab"
          :class="{ active: activeOverviewPanel === tab.id }"
          :aria-selected="activeOverviewPanel === tab.id"
          @click="activeOverviewPanel = tab.id"
        >{{ tab.label }}</button>
      </div>

      <div v-if="activeOverviewPanel === 'holdings'" class="overview-panel" role="tabpanel">
        <PortfolioSummaryCards
          :position-summary="positionSummary"
          :pnl-summary="latestHoldingsPnlSummary"
          :total-pnl-title="latestHoldingsPnlTitle"
        />

        <HoldingsPanel
          :selected-latest-plan-id="selectedLatestPlanId"
          :risk-loading="riskLoading"
          :manual-change-rows="manualChangeRows"
          :latest-holding-rows="latestHoldingRows"
          :trades-by-symbol="tradesBySymbol"
          :liquidate-submitting="liquidateSubmitting"
          :is-live-portfolio="isLivePortfolio"
          :holdings-risk="holdingsRisk"
          :holdings-risk-by-symbol="holdingsRiskBySymbol"
          :holding-plan-risk-by-symbol="holdingPlanRiskBySymbol"
          :holding-plan-opportunity-by-symbol="holdingPlanOpportunityBySymbol"
          :holding-plan-internal-swot-by-symbol="holdingPlanInternalSwotBySymbol"
          :holdings-risk-by-symbol-high="holdingsRiskBySymbolHigh"
          :bench-data="benchData"
          :bench-expanded="benchExpanded"
          :bench-loading="benchLoading"
          :bench-risk="benchRisk"
          :bench-risk-by-symbol="benchRiskBySymbol"
          :bench-risk-loading="benchRiskLoading"
          :bench-llm-risk-loading="benchLlmRiskLoading"
          :effective-target="effectiveTarget"
          :manual-delta="manualDelta"
          :risk-row-class="riskRowClass"
          :format-risk-time="formatRiskTime"
          :half-target-shares="halfTargetShares"
          :signed-money="signedMoney"
          @load-risk="loadHoldingsRisk(true)"
          @open-manual="openManualModal"
          @open-liquidate="openLiquidateModal"
          @update-target="setManualTarget"
          @open-swap="openSwapModal"
          @quick-reduce="openQuickReduceModal"
          @toggle-bench="benchExpanded = !benchExpanded"
          @load-bench-risk="loadBenchRisk"
          @hover-holding="onHoldingHover"
          @leave-holding="onHoldingCellLeave"
          @load-bench-llm-risk="loadBenchLlmRisk"
        />
        <HoldingKlinePopover
          v-if="hoveredHolding.symbol"
          :symbol="hoveredHolding.symbol"
          :name="hoveredHolding.name"
          :tf="holdingKline.tf.value"
          :rows="holdingKline.rows.value"
          :loading="holdingKline.loading.value"
          :error="holdingKline.error.value"
          :anchor-rect="holdingKline.anchorRect.value"
          @set-tf="holdingKline.setTf"
          @close="onHoldingLeave"
          @hover-enter="onHoldingPopoverEnter"
          @hover-leave="onHoldingPopoverLeave"
          @fullscreen-change="onHoldingKlineFullscreenChange"
        />
      </div>

      <div v-if="activeOverviewPanel === 'cycle'" class="overview-panel" role="tabpanel">
        <LiveExecutionModePanel
          v-if="isLivePortfolio"
          :setting="timelineData?.live_execution_mode_setting"
          :plan-id="selectedLatestPlanId"
          @setting-updated="refreshDetail"
        />

        <TrailingStopMonitorPanel
          v-if="!isLivePortfolio"
          :latest-run="timelineData?.latest_trailing_stop_run"
          :trailing-stop-setting="timelineData?.trailing_stop_setting"
          :plan-id="selectedLatestPlanId"
          :default-expanded="trailingStopDefaultExpanded"
          :triggers-only="trailingStopTriggersOnly"
          @setting-updated="refreshDetail"
        />

        <LineageTimeline
          :entries="foldedTimeline"
          :expanded-plan-id="expandedTimelinePlanId"
          @toggle-detail="toggleTimelineDetail"
        />

        <PortfolioEquityChart
          :equity-rows="equityRows"
          :book-equity="bookEquity"
          :equity-caveat="equityCaveat"
        />
      </div>

      <div v-if="activeOverviewPanel === 'fills'" class="overview-panel" role="tabpanel">
        <ExecutionsPanel
          :rows="tradeDetailRows"
          :totals="tradeTotals"
          :is-live="isLivePortfolio"
        />
      </div>

      <SwapModal
        :visible="showSwapModal"
        :starter="swapStarter"
        :bench-data="benchData"
        :bench-risk="benchRisk"
        :bench-risk-by-symbol="benchRiskBySymbol"
        :bench-risk-loading="benchRiskLoading"
        :bench-llm-risk-loading="benchLlmRiskLoading"
        :submitting="fastActionSubmitting"
        :error="swapError"
        @close="showSwapModal = false"
        @load-bench-risk="loadBenchRisk"
        @load-bench-llm-risk="loadBenchLlmRisk"
        @preview-swap="previewSwap"
      />

      <FastActionModal
        :visible="showFastActionModal"
        :preview="fastActionPreview"
        :submitting="fastActionSubmitting"
        :is-live-portfolio="isLivePortfolio"
        @close="showFastActionModal = false"
        @confirm="confirmFastAction"
      />

      <ManualRebalanceModal
        v-model:exclude-after="excludeAfter"
        :visible="showManualModal"
        :is-live-portfolio="isLivePortfolio"
        :high-risk-rows="holdingsRiskBySymbolHigh"
        :rows="manualChangeRows"
        :will-pause-after-manual="willPauseAfterManual"
        :submitting="manualSubmitting"
        :reconcile-data="reconcileData"
        @close="showManualModal = false"
        @confirm="submitManualRebalance"
      />

      <LiquidateModal
        v-model:exclude-after="liquidateExcludeAfter"
        :visible="showLiquidateModal"
        :is-live-portfolio="isLivePortfolio"
        :targets="liquidateTargets"
        :holding-name-by-symbol="holdingNameBySymbol"
        :holding-shares-by-symbol="holdingSharesBySymbol"
        :submitting="liquidateSubmitting"
        :reconcile-data="reconcileData"
        @close="showLiquidateModal = false"
        @confirm="submitLiveLiquidate"
      />
    </template>
    </template>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import PortfolioIdentityCard from '../components/portfolio/PortfolioIdentityCard.vue'
import PortfolioNarrativeCard from '../components/portfolio/PortfolioNarrativeCard.vue'
import CurrentPeriodStatus from '../components/portfolio/CurrentPeriodStatus.vue'
import CatchUpPanel from '../components/portfolio/CatchUpPanel.vue'
import PlanCompletionPanel from '../components/portfolio/PlanCompletionPanel.vue'
import TrailingStopMonitorPanel from '../components/portfolio/TrailingStopMonitorPanel.vue'
import LiveExecutionModePanel from '../components/portfolio/LiveExecutionModePanel.vue'
import PlanReviewPanel from '../components/portfolio/PlanReviewPanel.vue'
import PlanOpsPanel from '../components/portfolio/PlanOpsPanel.vue'
import PlanPublishPreviewModal from '../components/portfolio/PlanPublishPreviewModal.vue'
import { usePortfolioCatchUp } from '../composables/usePortfolioCatchUp'
import { usePortfolioBoard } from '../composables/usePortfolioBoard'
import PortfolioBoard from '../components/portfolio/PortfolioBoard.vue'
import LineageTimeline from '../components/portfolio/LineageTimeline.vue'
import PortfolioEquityChart from '../components/portfolio/PortfolioEquityChart.vue'
import PortfolioReconcileBanner from '../components/portfolio/PortfolioReconcileBanner.vue'
import PortfolioSummaryCards from '../components/portfolio/PortfolioSummaryCards.vue'
import HoldingKlinePopover from '../components/portfolio/HoldingKlinePopover.vue'
import SwapModal from '../components/portfolio/SwapModal.vue'
import FastActionModal from '../components/portfolio/FastActionModal.vue'
import ManualRebalanceModal from '../components/portfolio/ManualRebalanceModal.vue'
import LiquidateModal from '../components/portfolio/LiquidateModal.vue'
import { useHoldingsOps } from '../composables/useHoldingsOps'
import { usePlanOps } from '../composables/usePlanOps'
import { useReselectPlanItems } from '../composables/useReselectPlanItems'
import { sharedHoldingKlineLoader, useHoldingKline } from '../composables/useHoldingKline'
import {
  buildPlanCompletionRows,
  buildPlanReviewRiskSummary,
  buildPlanSignalMaps,
  buildPlanTargetRows,
  summarizePlanRows,
  usePlanExecutionState,
} from '../composables/usePortfolioPlanViewModel'
import { usePortfolioOverviewWorkbench } from '../composables/usePortfolioOverviewWorkbench'
import {
  cycleProgressPct as calculateCycleProgressPct,
  executionVenueLabel,
  foldedTimeline as foldTimeline,
  overviewPanelFromPending,
  overviewPortfolioKeyFromParams,
  planCompletionIncompleteCount,
  portfolioKey,
  portfolioOptionLabel,
  portfolioShortLabel,
  shouldShowCatchUpPanel,
  shouldShowOverviewCatchUpGrid,
  shouldShowPlanCompletionPanel,
  shouldShowPlanOpsPanel,
  trailingStopDefaultExpanded as shouldExpandTrailingStop,
  trailingStopTriggersOnly as showTrailingStopTriggersOnly,
} from '../utils/portfolioOverviewFormat'

const ExecutionsPanel = defineAsyncComponent(() => import('../components/portfolio/ExecutionsPanel.vue'))
const HoldingsPanel = defineAsyncComponent(() => import('../components/portfolio/HoldingsPanel.vue'))

const props = defineProps({
  pendingNavigation: {
    type: Object,
    default: null,
  },
})

const overviewPanelTabs = [
  { id: 'holdings', label: '持仓' },
  { id: 'cycle', label: '周期' },
  { id: 'fills', label: '成交' },
]
const activeOverviewPanel = ref('holdings')
let appliedPanelRequestId = null

// Board is the landing view; a deep link that names a lineage opens the detail
// workbench directly. The switch is local state only (selection never writes
// the URL), so the existing deep-link contract stays untouched.
function initialOverviewMode(pending) {
  return pending && overviewPortfolioKeyFromParams(pending) ? 'detail' : 'board'
}
const overviewMode = ref(initialOverviewMode(props.pendingNavigation))

const {
  cards: boardCards,
  loading: boardLoading,
  error: boardError,
  loadedAt: boardLoadedAt,
  loadCards: loadBoardCards,
} = usePortfolioBoard()

watch(
  () => props.pendingNavigation,
  (detail) => {
    if (!detail || detail.requestId == null) return
    if (overviewPortfolioKeyFromParams(detail)) overviewMode.value = 'detail'
    if (appliedPanelRequestId === detail.requestId) return
    appliedPanelRequestId = detail.requestId
    const nextPanel = overviewPanelFromPending(detail)
    if (nextPanel) activeOverviewPanel.value = nextPanel
  },
  { immediate: true },
)

watch(overviewMode, (mode) => {
  if (mode === 'board') loadBoardCards()
}, { immediate: true })

const {
  portfolios,
  selectedPortfolioKey,
  portfolioSummary,
  loadingList,
  loadingDetail,
  message,
  messageIsError,
  equityRows,
  equityCaveat,
  bookEquity,
  positionRows,
  positionSummary,
  tradeRows,
  timelineData,
  latestPlanDetail,
  expandedTimelinePlanId,
  reviewAiRiskLoading,
  reviewLlmRiskLoading,
  opsLlmRiskLoading,
  forceRebalanceSubmitting,
  securitiesAccounts,
  selectedLiveAccountId,
  liveLineageAccountId,
  selectedPortfolio,
  selectedPortfolioDisplay,
  selectedLatestPlanId,
  selectedOperationPlanId,
  benchPlanId,
  pendingActionPlan,
  openLineageTradePlan,
  executionVenue,
  isLivePortfolio,
  isPaperPortfolio,
  loadPortfolios,
  refreshDetail,
  rerunReviewAiRisk,
  rerunPlanLlmRisk,
  submitForceRebalance,
  resumeLineageAction,
  pollGenerationTask,
  toggleTimelineDetail,
} = usePortfolioOverviewWorkbench({
  pendingNavigation: () => props.pendingNavigation,
  onBeforeSelect: () => {
    resetHoldingsOpsState()
    resetPlanOpsState()
    clearReselectUi()
  },
  onPlanDetailLoaded: () => resetPlanOpsState(),
  onDetailLoaded: () => syncManualTargets(),
  onLoadBench: (options) => loadBench(options),
  onLoadReconcile: () => loadReconcile(),
  onReconcileData: (data) => {
    reconcileData.value = data
  },
  onResumeSubmitting: (value) => {
    manualSubmitting.value = value
  },
  getForceRebalanceBlockReason: () => forceRebalanceBlockReason.value,
})

async function selectPortfolioFromBoard(card) {
  const key = portfolioKey(card)
  if (!key) return
  if (!portfolios.value.length || loadingList.value) {
    await loadPortfolios()
  }
  let found = portfolios.value.some((row) => portfolioKey(row) === key)
  if (!found) {
    // The board can be newer than the list (a lineage created in another tab),
    // so retry once before reporting a mismatch.
    await loadPortfolios()
    found = portfolios.value.some((row) => portfolioKey(row) === key)
  }
  if (!found) {
    if (!message.value) {
      message.value = '该组合不在当前列表中，请刷新后重试。'
      messageIsError.value = true
    }
    return
  }
  overviewMode.value = 'detail'
  if (selectedPortfolioKey.value === key) {
    await refreshDetail()
  } else {
    selectedPortfolioKey.value = key
  }
}

function backToBoard() {
  overviewMode.value = 'board'
  message.value = ''
  messageIsError.value = false
}

const {
  loading: catchUpLoading,
  error: catchUpError,
  rows: catchUpRows,
  dialogOpen: catchUpDialogOpen,
  dialogLoading: catchUpDialogLoading,
  dialogSubmitting: catchUpDialogSubmitting,
  dialogError: catchUpDialogError,
  activeOrderId: catchUpActiveOrderId,
  preview: catchUpPreview,
  limitPrice: catchUpLimitPrice,
  size: catchUpSize,
  reason: catchUpReason,
  loadCatchUp,
  openCatchUp,
  closeCatchUp,
  confirmCatchUp,
} = usePortfolioCatchUp({
  planId: selectedOperationPlanId,
  extraPlanIds: selectedLatestPlanId,
  enabled: isLivePortfolio,
  onAfterConfirm: async () => {
    await refreshDetail()
  },
})

async function refreshOverview() {
  await refreshDetail()
  await loadCatchUp()
}

const {
  holdingsRisk,
  excludeAfter,
  showManualModal,
  manualSubmitting,
  riskLoading,
  showLiquidateModal,
  liquidateSubmitting,
  liquidateExcludeAfter,
  liquidateTargets,
  benchData,
  benchLoading,
  benchRisk,
  benchRiskLoading,
  benchLlmRiskLoading,
  benchExpanded,
  reconcileData,
  showSwapModal,
  swapStarter,
  swapError,
  showFastActionModal,
  fastActionSubmitting,
  fastActionPreview,
  latestHoldingRows,
  holdingsRiskBySymbol,
  holdingsRiskBySymbolHigh,
  benchRiskBySymbol,
  holdingNameBySymbol,
  holdingSharesBySymbol,
  manualChangeRows,
  willPauseAfterManual,
  holdingsOutOfSync,
  syncManualTargets,
  manualDelta,
  riskRowClass,
  formatRiskTime,
  openManualModal,
  loadHoldingsRisk,
  submitManualRebalance,
  halfTargetShares,
  openSwapModal,
  openQuickReduceModal,
  previewSwap,
  confirmFastAction,
  loadBench,
  loadBenchRisk,
  loadBenchLlmRisk,
  loadReconcile,
  openLiquidateModal,
  submitLiveLiquidate,
  effectiveTarget,
  setManualTarget,
  resetHoldingsOpsState,
} = useHoldingsOps({
  selectedPortfolio,
  selectedLatestPlanId,
  benchPlanId,
  isLivePortfolio,
  positionRows,
  tradeRows,
  pollGenerationTask,
  onRefresh: async () => {
    await loadPortfolios()
    await refreshDetail()
    await loadCatchUp()
  },
  onMessage: (msg, isError) => {
    message.value = msg
    messageIsError.value = isError
  },
  getMessage: () => message.value,
})

const latestPlan = computed(() => latestPlanDetail.value?.plan || null)
const executionStatus = computed(() => latestPlanDetail.value?.execution_status || {})
const operationPlanStatus = computed(() => timelineData.value?.operation_plan?.status || '')
const selectedPlanStatus = computed(() => latestPlan.value?.status || operationPlanStatus.value || '')
const selectedPlanExecutionMode = computed(() => latestPlanDetail.value?.execution_mode || 'not_executed')
const liveExecutionContext = computed(() => latestPlanDetail.value?.live_execution_context || {})
const {
  hasPaperExecution,
  selectedPlanHasLiveSignals,
  selectedPlanHasPublishedLiveSignals,
  selectedPlanLiveSignalCount,
  canExecutePaperNow,
  canPublishLiveSignals,
  canCancelCurrentPlan,
  paperExecuteReadyText,
  cancelPlanReadyText,
  selectedPlanExecutionModeLabel,
} = usePlanExecutionState({
  plan: latestPlan,
  planStatus: selectedPlanStatus,
  executionStatus,
  executionMode: selectedPlanExecutionMode,
  liveExecutionContext,
  venue: executionVenue,
})
const latestPlanItems = computed(() => latestPlanDetail.value?.items || [])
const liveOverlay = computed(() => latestPlanDetail.value?.live_overlay || null)
const scoreSnapshotStale = computed(() => Boolean(liveOverlay.value?.score_snapshot_stale))
const hasApprovedPlanAwaitingAction = computed(() => (
  selectedPlanStatus.value === 'approved'
  && !selectedPlanHasLiveSignals.value
  && !hasPaperExecution.value
))
const forceRebalanceBlockReason = computed(() => {
  const openPlan = openLineageTradePlan.value
  if (openPlan?.status === 'needs_review') {
    return '当前已有待审批交易计划，请先批准或拒绝后再重新生成'
  }
  if (openPlan?.status === 'approved' || hasApprovedPlanAwaitingAction.value) {
    return '当前已有已批准交易计划，请先发布/执行或拒绝后再重新生成'
  }
  return ''
})
const liveAccountOptions = computed(() => securitiesAccounts.value.map((account) => ({
  id: account.id || account._id,
  label: `${account.broker || '-'} / ${account.account_id || '-'}${account.live_trading_enabled ? ' / live on' : ''}${account.live_trading_enabled && !account.trading_ready ? ' / 未就绪' : ''}`,
  ready: Boolean(account.trading_ready),
  reason: account.trading_status_reason || '',
})))
// Normalized plan target list (buy/sell/hold, skip filtered, score-sorted).
// AI risk (ai_risk) is written onto each item by the plan-generation worker, so
// it is available as soon as the plan exists — including while it is still
// needs_review. The display gating below is purely about *which lifecycle
// states* should surface this table, not about data availability.
const planTargetRows = computed(() => (
  buildPlanTargetRows(latestPlanItems.value)
))
const planCompletionRows = computed(() => buildPlanCompletionRows(latestPlanItems.value))
const planCompletionGapCount = computed(() => (
  planCompletionIncompleteCount(planCompletionRows.value)
))
const showCatchUpPanel = computed(() => shouldShowCatchUpPanel({
  isLivePortfolio: isLivePortfolio.value,
  operationPlanId: selectedOperationPlanId.value,
  catchUpRowCount: catchUpRows.value.length,
}))
const showPlanCompletionPanel = computed(() => shouldShowPlanCompletionPanel({
  isLivePortfolio: isLivePortfolio.value,
  operationPlanId: selectedOperationPlanId.value,
  incompleteCount: planCompletionGapCount.value,
}))
const showOverviewCatchUpGrid = computed(() => shouldShowOverviewCatchUpGrid({
  showCatchUp: showCatchUpPanel.value,
  showCompletion: showPlanCompletionPanel.value,
}))
const planSignalMaps = computed(() => buildPlanSignalMaps(planTargetRows.value))
const holdingPlanRiskBySymbol = computed(() => planSignalMaps.value.holdingPlanRiskBySymbol)
const holdingPlanOpportunityBySymbol = computed(() => planSignalMaps.value.holdingPlanOpportunityBySymbol)
const holdingPlanInternalSwotBySymbol = computed(() => planSignalMaps.value.holdingPlanInternalSwotBySymbol)
const needsReviewPlan = computed(() => selectedPlanStatus.value === 'needs_review')
// Single source of truth for which plan the review card acts on. Prefer the
// timeline's action-required node, but fall back to the currently selected
// latest plan so approve/reject always target the plan the user is looking at.
const reviewPlanId = computed(() => pendingActionPlan.value?.plan_id || selectedOperationPlanId.value || '')
const planReviewRiskSummary = computed(() => buildPlanReviewRiskSummary(planTargetRows.value))
const pendingPlanRows = computed(() => (
  hasApprovedPlanAwaitingAction.value ? planTargetRows.value : []
))
const pendingPlanSummary = computed(() => summarizePlanRows(pendingPlanRows.value))
const planReviewSummary = computed(() => summarizePlanRows(planTargetRows.value))
const overviewLlmRiskSummary = computed(() => latestPlan.value?.summary?.ai_risk_llm_summary || null)

const {
  livePublishPreview,
  livePublishLoading,
  showPublishModal,
  allowPartialPublish,
  livePublishBlockers,
  canConfirmLivePublish,
  paperExecuteLoading,
  cancelPlanLoading,
  remainderPreview,
  remainderLoading,
  remainderReason,
  allowPartialRemainder,
  remainderRows,
  remainderActionableCount,
  remainderBlockers,
  remainderSkipped,
  remainderPublishableCount,
  canConfirmRemainder,
  approveSubmitting,
  rejectSubmitting,
  previewLivePublish,
  publishLiveSignals,
  setAllowPartialPublish,
  previewRemainder,
  confirmRemainder,
  setAllowPartialRemainder,
  executePaperNow,
  cancelCurrentPlan,
  approvePendingPlan,
  rejectPendingPlan,
  resetPlanOpsState,
} = usePlanOps({
  selectedOperationPlanId,
  selectedLiveAccountId,
  canPublishLiveSignals,
  canExecutePaperNow,
  canCancelCurrentPlan,
  reviewPlanId,
  onRefresh: async () => {
    await loadPortfolios()
    await refreshDetail()
    await loadCatchUp()
  },
  onMessage: (msg, isError) => {
    message.value = msg
    messageIsError.value = isError
  },
})

const showPlanOpsPanel = computed(() => shouldShowPlanOpsPanel({
  operationPlanId: selectedOperationPlanId.value,
  planStatus: selectedPlanStatus.value,
  isPaperPortfolio: isPaperPortfolio.value,
  isLivePortfolio: isLivePortfolio.value,
  awaitingPublishOrExecute: hasApprovedPlanAwaitingAction.value,
  canExecutePaperNow: canExecutePaperNow.value,
  remainderActionableCount: remainderActionableCount.value,
  completionIncompleteCount: planCompletionGapCount.value,
}))

const cycleProgressPct = computed(() => calculateCycleProgressPct(timelineData.value))

const trailingStopTriggersOnly = computed(() => (
  showTrailingStopTriggersOnly(timelineData.value?.latest_trailing_stop_run)
))

const trailingStopDefaultExpanded = computed(() => (
  shouldExpandTrailingStop(timelineData.value?.latest_trailing_stop_run)
))

const foldedTimeline = computed(() => foldTimeline(timelineData.value?.timeline))

const {
  actionLoading: reselectActionLoading,
  pendingReselect,
  lastReselectSummary,
  reselectStatus,
  reselectTaskMeta,
  selectedReselectSymbols,
  reselectBusy,
  selectedReselectCount,
  selectedPlanExcluded: reselectExcludedSymbols,
  clearReselectUi,
  toggleReselectSelection,
  selectHighRiskReselectItems,
  reselectItem,
  bulkReselectItems,
} = useReselectPlanItems({
  getPlanId: () => reviewPlanId.value,
  getContextKey: () => selectedPortfolioKey.value,
  getItems: () => latestPlanItems.value,
  getExcluded: () => latestPlan.value?.excluded_symbols || [],
  setMessage: (text, isError = false) => {
    message.value = text
    messageIsError.value = isError
  },
  runTask: async (taskId) => {
    const capturedKey = selectedPortfolioKey.value
    const task = await pollGenerationTask(taskId, { portfolioKey: capturedKey })
    if (!task || task.cancelled || selectedPortfolioKey.value !== capturedKey) {
      return { cancelled: true }
    }
    if (task.status === 'failed') {
      throw new Error(task.error_message || '生成计划失败')
    }
    await loadPortfolios()
    if (selectedPortfolioKey.value !== capturedKey) return { cancelled: true }
    await refreshDetail()
    if (selectedPortfolioKey.value !== capturedKey) return { cancelled: true }
    return task
  },
})

const canReselectItems = computed(() => (
  Boolean(reviewPlanId.value)
  && selectedPlanStatus.value === 'needs_review'
  && !selectedPlanHasLiveSignals.value
  && !selectedPlanHasPublishedLiveSignals.value
  && selectedPlanLiveSignalCount.value === 0
  && !reviewAiRiskLoading.value
  && !reviewLlmRiskLoading.value
  && !approveSubmitting.value
  && !rejectSubmitting.value
))

const pendingReselectSymbol = computed(() => pendingReselect.value?.symbol || '')

const tradeDetailRows = computed(() => tradeRows.value)

const tradeTotals = computed(() => {
  const rows = tradeDetailRows.value
  let netPnl = 0
  let fee = 0
  let buyAmount = 0
  let closedCount = 0
  let openCount = 0
  for (const row of rows) {
    const pnl = Number(row.net_pnl)
    if (Number.isFinite(pnl)) netPnl += pnl
    const f = Number(row.fee)
    if (Number.isFinite(f)) fee += f
    const amt = Number(row.buy_amount)
    if (Number.isFinite(amt)) buyAmount += amt
    if (row.status === 'open') openCount += 1
    else closedCount += 1
  }
  return { count: rows.length, closedCount, openCount, netPnl, fee, buyAmount }
})

const tradesBySymbol = computed(() => {
  /** @type {Record<string, any[]>} */
  const map = {}
  for (const row of tradeDetailRows.value) {
    const symbol = row.symbol
    if (!symbol) continue
    if (!map[symbol]) map[symbol] = []
    map[symbol].push(row)
  }
  return map
})

function signedMoney(value) {
  if (value === null || value === undefined || value === '') return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  const formatted = Math.abs(number).toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  return `${number >= 0 ? '+' : '-'}${formatted}`
}

function numericOrZero(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

const latestHoldingsPnlSummary = computed(() => {
  let realized = 0
  let unrealized = 0
  for (const row of latestHoldingRows.value || []) {
    realized += numericOrZero(row?.realized_pnl)
    unrealized += numericOrZero(row?.unrealized_pnl)
  }
  return {
    realized,
    unrealized,
    total: realized + unrealized,
  }
})

const latestHoldingsPnlTitle = computed(() => {
  const summary = latestHoldingsPnlSummary.value
  return [
    `当前持仓已实现：${signedMoney(summary.realized)}`,
    `当前持仓浮动：${signedMoney(summary.unrealized)}`,
    `当前持仓合计：${signedMoney(summary.total)}`,
  ].join('\n')
})

watch(latestHoldingRows, () => {
  syncManualTargets()
  onHoldingLeave()
}, { immediate: true })

watch(selectedLatestPlanId, (planId, previousPlanId) => {
  if (previousPlanId && planId !== previousPlanId) {
    onHoldingLeave()
    resetHoldingsOpsState()
  }
})

const holdingKline = useHoldingKline({ loader: sharedHoldingKlineLoader() })
const hoveredHolding = ref({ symbol: '', name: '' })
const holdingKlineFullscreen = ref(false)
let holdingLeaveTimer = null
// Generous grace period: the pointer has to cross the 4px seam between the
// code cell and the panel; 600ms makes the hand-off reliable while still
// closing promptly when the user really leaves.
const HOLDING_LEAVE_DELAY_MS = 600

function clearHoldingLeaveTimer() {
  if (holdingLeaveTimer) {
    clearTimeout(holdingLeaveTimer)
    holdingLeaveTimer = null
  }
}

function scheduleHoldingLeave() {
  // While the preview is expanded to fullscreen the pointer necessarily
  // leaves the popover; unmounting it would destroy the fullscreen chart.
  if (holdingKlineFullscreen.value) return
  clearHoldingLeaveTimer()
  holdingLeaveTimer = setTimeout(() => {
    holdingLeaveTimer = null
    onHoldingLeave()
  }, HOLDING_LEAVE_DELAY_MS)
}

function onHoldingHover({ symbol, name } = {}, event) {
  const code = String(symbol || '').trim()
  if (!code) return
  clearHoldingLeaveTimer()
  hoveredHolding.value = { symbol: code, name: name || '' }
  holdingKline.hover(code, event)
}

// Leaving the code cell does not close instantly: the pointer is usually on
// its way to the panel that now sits flush against the cell.
function onHoldingCellLeave() {
  scheduleHoldingLeave()
}

function onHoldingLeave() {
  clearHoldingLeaveTimer()
  holdingKlineFullscreen.value = false
  hoveredHolding.value = { symbol: '', name: '' }
  holdingKline.leave()
}

function onHoldingKlineFullscreenChange(value) {
  holdingKlineFullscreen.value = Boolean(value)
  if (!value) return
  clearHoldingLeaveTimer()
}

function onHoldingPopoverEnter() {
  clearHoldingLeaveTimer()
}

function onHoldingPopoverLeave() {
  scheduleHoldingLeave()
}

onBeforeUnmount(() => {
  clearHoldingLeaveTimer()
})
</script>

<style src="../assets/styles/portfolio-overview.css"></style>
