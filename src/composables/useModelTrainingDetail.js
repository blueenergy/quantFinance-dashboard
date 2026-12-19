import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  deleteModelTrainingJob,
  getModelTrainingJob,
  getModelTrainingPromotionContext,
  getModelTrainingResults,
} from '../api/modelTraining'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'
import {
  buildFoldComparisonRows,
  buildModelTrainingParamRows,
  maxAbsIcForChart,
} from '../utils/modelTrainingView'
import { isRequestCanceled } from '../utils/request'

export function useModelTrainingDetail({
  setMessage = () => {},
  setErrorMessage = () => {},
  loadJobs = async () => {},
} = {}) {
  const selectedJobId = ref('')
  const selectedJob = ref(null)
  const resultDetail = ref(null)
  const promotionContext = ref(null)
  const deleteLoading = ref(false)
  const detailMaximized = ref(false)
  const detailBodyRef = ref(null)
  let selectSeq = 0

  const mobileShowDetail = computed(() => Boolean(selectedJobId.value))
  const paramRows = computed(() => buildModelTrainingParamRows(selectedJob.value))
  const foldRows = computed(() => buildFoldComparisonRows(resultDetail.value?.fold_reports))
  const chartMaxIc = computed(() => maxAbsIcForChart(resultDetail.value?.fold_reports))
  const deleteDisabledReason = computed(() => {
    const status = selectedJob.value?.status
    if (status === 'pending' || status === 'running') {
      return '任务仍在排队或运行中，完成后可删除'
    }
    return '删除训练任务与结果记录；模型注册表条目、产物文件与数据集快照会保留；被重训计划引用时不能删除'
  })

  function scrollDetailToTop() {
    if (detailBodyRef.value) detailBodyRef.value.scrollTop = 0
  }

  function toggleDetailFullscreen() {
    detailMaximized.value = !detailMaximized.value
  }

  function exitDetailFullscreen() {
    detailMaximized.value = false
  }

  function backToList() {
    detailMaximized.value = false
    selectedJobId.value = ''
    selectedJob.value = null
    resultDetail.value = null
    promotionContext.value = null
  }

  function onDetailFullscreenKeydown(event) {
    if (event.key === 'Escape' && detailMaximized.value) {
      event.preventDefault()
      event.stopPropagation()
      exitDetailFullscreen()
    }
  }

  watch(detailMaximized, (value) => {
    document.body.style.overflow = value ? 'hidden' : ''
    if (value) {
      window.addEventListener('keydown', onDetailFullscreenKeydown, true)
    } else {
      window.removeEventListener('keydown', onDetailFullscreenKeydown, true)
    }
  })

  watch(selectedJobId, () => {
    detailMaximized.value = false
  })

  onBeforeUnmount(() => {
    document.body.style.overflow = ''
    window.removeEventListener('keydown', onDetailFullscreenKeydown, true)
  })

  async function selectJob(jobId, { scrollDetail = false } = {}) {
    if (!jobId) return
    const seq = ++selectSeq
    const isCurrent = () => seq === selectSeq && selectedJobId.value === jobId
    selectedJobId.value = jobId
    if (scrollDetail) {
      resultDetail.value = null
      promotionContext.value = null
    }
    try {
      const jobRes = await getModelTrainingJob(jobId)
      if (!isCurrent()) return
      selectedJob.value = jobRes.data
      if (selectedJob.value?.result_id || selectedJob.value?.status === 'completed') {
        try {
          const [resultRes, promoRes] = await Promise.all([
            getModelTrainingResults(jobId),
            getModelTrainingPromotionContext(jobId).catch(() => ({ data: null })),
          ])
          if (!isCurrent()) return
          resultDetail.value = resultRes.data
          promotionContext.value = promoRes?.data || null
        } catch (err) {
          if (!isCurrent() || isRequestCanceled(err)) return
          if (selectedJob.value?.status === 'completed') {
            setErrorMessage(formatResearchApiError(err, '加载训练结果失败'))
          }
        }
      } else if (scrollDetail) {
        resultDetail.value = null
        promotionContext.value = null
      }
      if (scrollDetail) {
        await nextTick()
        if (isCurrent()) scrollDetailToTop()
      }
    } catch (err) {
      if (!isCurrent() || isRequestCanceled(err)) return
      setErrorMessage(formatResearchApiError(err, '加载训练任务失败'))
    }
  }

  async function deleteJob() {
    if (!selectedJobId.value || !selectedJob.value) return
    const jobId = selectedJobId.value
    const name = selectedJob.value.name || jobId
    const confirmed = window.confirm(
      `确认删除训练任务「${name}」？\n将删除该任务及其结果记录，且不可恢复。\n模型注册表条目、产物文件与数据集快照会保留；被重训计划引用的任务不能删除。`,
    )
    if (!confirmed) return

    deleteLoading.value = true
    setMessage('')
    setErrorMessage('')
    try {
      const res = await deleteModelTrainingJob(jobId)
      const preserved = res?.data?.preserved_model_id
      setMessage(
        preserved
          ? `已删除训练任务 ${jobId}（模型注册表条目 ${preserved} 已保留）`
          : `已删除训练任务 ${jobId}`,
      )
      if (selectedJobId.value === jobId) {
        backToList()
      }
      await loadJobs()
    } catch (err) {
      if (!isRequestCanceled(err)) {
        setErrorMessage(formatResearchApiError(err, '删除训练任务失败'))
      }
    } finally {
      deleteLoading.value = false
    }
  }

  return {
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
  }
}
