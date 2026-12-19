import { computed, ref } from 'vue'
import { listPeriodicModelTasks } from '../api/modelTraining'
import { formatResearchApiError } from '../utils/portfolioResearchPayload'

export function useModelPeriodicTasks() {
  const shadowProfiles = ref([])
  const retrainSchedules = ref([])
  const loading = ref(false)
  const errorMessage = ref('')

  const enabledProfileCount = computed(
    () => shadowProfiles.value.filter((profile) => profile.enabled).length,
  )
  const enabledScheduleCount = computed(
    () => retrainSchedules.value.filter((schedule) => schedule.enabled).length,
  )

  async function loadPeriodicTasks() {
    loading.value = true
    errorMessage.value = ''
    try {
      const res = await listPeriodicModelTasks()
      const data = res?.data || {}
      shadowProfiles.value = data.shadow_profiles || []
      retrainSchedules.value = data.retrain_schedules || []
    } catch (err) {
      errorMessage.value = formatResearchApiError(err, '加载周期训练计划失败')
    } finally {
      loading.value = false
    }
  }

  return {
    shadowProfiles,
    retrainSchedules,
    loading,
    errorMessage,
    enabledProfileCount,
    enabledScheduleCount,
    loadPeriodicTasks,
  }
}
