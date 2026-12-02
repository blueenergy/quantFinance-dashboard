<template>
  <div class="news-flash-widget">
    <div class="news-header">
      <span class="news-label">📰 新闻快讯</span>
      <span v-if="fetchedAt" class="news-fetched">数据源 BBC / CNBC / Yahoo Finance · {{ fetchedAt }}</span>
    </div>

    <div v-if="loading" class="panel-loading">
      <v-progress-circular indeterminate size="20" width="2" color="primary" />
    </div>
    <div v-else-if="!newsData || Object.keys(newsData).length === 0" class="panel-empty">
      暂无新闻数据
    </div>
    <div v-else class="news-grid">
      <div v-for="(items, category) in newsData" :key="category" class="news-category">
        <div class="category-header">
          <span class="cat-icon">{{ categoryIcon(category) }}</span>
          <span class="cat-name">{{ category }}</span>
        </div>
        <div v-for="(item, idx) in items" :key="idx" class="news-item">
          <a
            v-if="item.url"
            class="news-title news-link"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ displayNewsTitle(item) }}
          </a>
          <span v-else class="news-title">{{ displayNewsTitle(item) }}</span>
          <span v-if="showOriginalTitle(item)" class="news-title-original">{{ item.title }}</span>
          <span class="news-meta">
            <span class="news-source">{{ item.source }}</span>
            <span v-if="item.published" class="news-time">{{ item.published }}</span>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, onMounted } from 'vue'
import { fetchDataPulseNews } from '../api/dataPulse.js'

const CATEGORY_ICONS = {
  '地缘政治': '🌍', '大宗商品': '🛢️', '央行/利率': '🏦',
  '科技/AI': '🤖', '全球经济': '📉', '其他重要': '📌',
}

export default {
  name: 'NewsFlash',
  setup() {
    const newsData = ref(null)
    const fetchedAt = ref(null)
    const loading = ref(false)

    function categoryIcon(cat) {
      return CATEGORY_ICONS[cat] || '📰'
    }

    function displayNewsTitle(item) {
      if (!item) return ''
      const zh = (item.title_zh || '').trim()
      return zh || item.title || ''
    }

    function showOriginalTitle(item) {
      if (!item) return false
      const zh = (item.title_zh || '').trim()
      const en = (item.title || '').trim()
      return Boolean(zh && en && zh !== en)
    }

    async function loadNews() {
      loading.value = true
      try {
        const res = await fetchDataPulseNews()
        if (res.success) {
          newsData.value = res.categories
          fetchedAt.value = res.fetched_at
        }
      } catch (e) {
        console.warn('[NewsFlash] Failed to load news:', e)
      } finally {
        loading.value = false
      }
    }

    onMounted(loadNews)

    return { newsData, fetchedAt, loading, categoryIcon, displayNewsTitle, showOriginalTitle }
  },
}
</script>

<style scoped>
.news-flash-widget { padding: 4px; }
.news-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.news-label { font-weight: 600; font-size: 15px; }
.news-fetched { color: #718096; font-size: 12px; }
.panel-loading, .panel-empty { padding: 20px; text-align: center; color: #718096; }

.news-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
.news-category { background: #f7fafc; border-radius: 8px; padding: 8px 10px; border: 1px solid #edf2f7; min-width: 0; }
.category-header { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; }
.cat-icon { font-size: 14px; }
.cat-name { font-size: 13px; font-weight: 600; color: #2d3748; letter-spacing: 0.3px; }
.news-item { padding: 4px 0; border-bottom: 1px dashed #edf2f7; }
.news-item:last-child { border-bottom: none; }
.news-title { display: block; font-size: 13px; color: #2d3748; line-height: 1.4; margin-bottom: 2px; }
.news-title-original { display: block; font-size: 11px; color: #718096; line-height: 1.3; margin-bottom: 2px; }
.news-link { color: #2b6cb0; text-decoration: none; }
.news-link:hover { text-decoration: underline; }
.news-meta { display: flex; gap: 8px; font-size: 11px; color: #a0aec0; }
</style>
