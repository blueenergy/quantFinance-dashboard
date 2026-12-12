import { onBeforeUnmount, ref } from 'vue'
import { listPortfolioCards } from '../api/portfolioPlans'
import { formatApiDetail } from './usePortfolioOverviewWorkbench'

/**
 * Cross-lineage cards for the overview board. The board is the default view,
 * so cards are fetched lazily when the board becomes visible.
 */
export function usePortfolioBoard() {
  const cards = ref([])
  const loading = ref(false)
  const error = ref('')
  const loadedAt = ref('')

  let active = true
  let epoch = 0

  async function loadCards() {
    const current = ++epoch
    loading.value = true
    error.value = ''
    try {
      const response = await listPortfolioCards()
      if (!active || epoch !== current) return
      cards.value = Array.isArray(response.data?.cards) ? response.data.cards : []
      loadedAt.value = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch (failure) {
      if (!active || epoch !== current) return
      error.value = formatApiDetail(failure.response?.data?.detail)
        || failure.message
        || '加载组合卡片失败'
    } finally {
      if (active && epoch === current) loading.value = false
    }
  }

  onBeforeUnmount(() => {
    active = false
    epoch += 1
  })

  return {
    cards,
    loading,
    error,
    loadedAt,
    loadCards,
  }
}
