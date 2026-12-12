import { onBeforeUnmount, ref, watch } from 'vue'
import { getPortfolioResearchScorecard } from '../api/portfolioResearch'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'

/**
 * Cluster diagnostics for the 2-4 jobs currently in the comparison view.
 * The list endpoint only returns best_row; these are loaded on demand because
 * each response reads the full sweep rows (artifact first, Mongo preview
 * fallback).
 */
export function useResearchScorecards(jobsRef) {
  const scorecards = ref(new Map())
  const loading = ref(false)
  const error = ref('')

  let active = true
  let epoch = 0

  async function loadScorecards() {
    const jobs = jobsRef?.value || []
    const current = ++epoch
    error.value = ''
    if (!jobs.length) {
      scorecards.value = new Map()
      loading.value = false
      return
    }

    loading.value = true
    const entries = []
    const failures = []
    await Promise.all(jobs.map(async (job) => {
      try {
        const response = await getPortfolioResearchScorecard(job.job_id)
        entries.push([job.job_id, response.data])
      } catch (failure) {
        failures.push(formatResearchApiError(
          failure,
          `加载 ${job.job_id} 选簇诊断失败`,
        ))
      }
    }))
    if (!active || epoch !== current) return
    scorecards.value = new Map(entries)
    error.value = failures.join('；')
    loading.value = false
  }

  watch(
    () => (jobsRef?.value || []).map((job) => job.job_id).join('|'),
    () => { void loadScorecards() },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    active = false
    epoch += 1
  })

  return {
    scorecards,
    loading,
    error,
    loadScorecards,
  }
}
