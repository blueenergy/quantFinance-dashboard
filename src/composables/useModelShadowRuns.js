import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { listModelShadowRuns } from '../api/modelTraining'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'
import { shadowRunExecutionType } from '../utils/modelShadowRunType'

export function useModelShadowRuns() {
  const runs = ref([])
  const loading = ref(false)
  const errorMessage = ref('')
  const modelFilter = ref('')
  const statusFilter = ref('')
  const executionFilter = ref('')
  let pollTimer = null

  const modelOptions = computed(() => {
    const ids = new Set(
      runs.value
        .map((run) => run.model_id || run.params?.model_id || '')
        .filter(Boolean),
    )
    return Array.from(ids).sort()
  })

  const filteredRuns = computed(() => runs.value.filter((run) => {
    const modelId = run.model_id || run.params?.model_id || ''
    if (modelFilter.value && modelId !== modelFilter.value) return false
    if (statusFilter.value && run.status !== statusFilter.value) return false
    if (executionFilter.value && shadowRunExecutionType(run) !== executionFilter.value) return false
    return true
  }))

  const hasRunning = computed(() => runs.value.some(
    (run) => run.status === 'running' || run.status === 'pending',
  ))

  async function loadShadowRuns({ silent = false } = {}) {
    if (!silent) {
      loading.value = true
      errorMessage.value = ''
    }
    try {
      const res = await listModelShadowRuns({ limit: 100 })
      runs.value = res?.data || []
      if (silent) errorMessage.value = ''
    } catch (err) {
      if (!silent) errorMessage.value = formatResearchApiError(err, '加载每日重训记录失败')
    } finally {
      if (!silent) loading.value = false
    }
  }

  function updatePolling() {
    if (hasRunning.value && pollTimer === null) {
      pollTimer = setInterval(() => {
        loadShadowRuns({ silent: true })
      }, 15000)
    } else if (!hasRunning.value && pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  watch(hasRunning, updatePolling)

  onBeforeUnmount(() => {
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  })

  return {
    runs,
    filteredRuns,
    modelOptions,
    loading,
    errorMessage,
    modelFilter,
    statusFilter,
    executionFilter,
    hasRunning,
    loadShadowRuns,
  }
}
