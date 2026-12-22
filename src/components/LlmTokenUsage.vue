<template>
  <div class="llm-token-usage">
    <div class="section-header">
      <div>
        <h3>🪙 LLM Token 用量</h3>
        <p class="subtitle">按任务发起用户统计（数据源：analysis_tasks.llm_audit）</p>
      </div>
      <div class="toolbar">
        <div class="range-group">
          <button
            v-for="opt in dayOptions"
            :key="opt.value"
            type="button"
            class="range-btn"
            :class="{ active: days === opt.value }"
            @click="selectDays(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
        <button type="button" class="refresh-btn" :disabled="loading" @click="load">
          {{ loading ? '加载中...' : '🔄 刷新' }}
        </button>
      </div>
    </div>

    <div v-if="error" class="error-box">
      <span>{{ error }}</span>
      <button type="button" class="retry-btn" @click="load">重试</button>
    </div>

    <template v-if="summary">
      <div class="summary-cards">
        <div class="stat-card">
          <div class="stat-label">总 Token</div>
          <div class="stat-value">{{ formatNumber(summary.total_tokens) }}</div>
          <div class="stat-sub">Prompt {{ formatNumber(summary.prompt_tokens) }} / Completion {{ formatNumber(summary.completion_tokens) }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">调用次数</div>
          <div class="stat-value">{{ formatNumber(summary.calls) }}</div>
          <div class="stat-sub">含失败调用尝试</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">有调用任务数</div>
          <div class="stat-value">{{ formatNumber(summary.tasks) }}</div>
          <div class="stat-sub">区间：{{ summary.start_date || '—' }} ~ {{ summary.end_date || '—' }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">活跃用户</div>
          <div class="stat-value">{{ formatNumber(summary.active_users) }}</div>
          <div class="stat-sub">不含系统任务</div>
        </div>
      </div>

      <div class="table-wrap" v-if="rows.length">
        <table class="usage-table">
          <thead>
            <tr>
              <th>用户</th>
              <th class="num">任务数</th>
              <th class="num">调用次数</th>
              <th class="num">Prompt</th>
              <th class="num">Completion</th>
              <th class="num">Total</th>
              <th>占比</th>
              <th>最近使用</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in rows" :key="row.username">
              <tr class="data-row" @click="toggleRow(row.username)">
                <td class="user-cell">
                  <span class="expand-icon">{{ expanded[row.username] ? '▾' : '▸' }}</span>
                  <span class="username">{{ displayUser(row.username) }}</span>
                  <span v-if="row.user_id" class="uid">{{ row.user_id }}</span>
                </td>
                <td class="num">{{ formatNumber(row.tasks) }}</td>
                <td class="num">{{ formatNumber(row.calls) }}</td>
                <td class="num">{{ formatNumber(row.prompt_tokens) }}</td>
                <td class="num">{{ formatNumber(row.completion_tokens) }}</td>
                <td class="num total-cell">{{ formatNumber(row.total_tokens) }}</td>
                <td class="share-cell">
                  <div class="share-bar">
                    <div class="share-fill" :style="{ width: `${Math.min(row.share_pct, 100)}%` }"></div>
                  </div>
                  <span class="share-pct">{{ row.share_pct.toFixed(1) }}%</span>
                </td>
                <td class="mono time-cell">{{ row.last_used_at || '—' }}</td>
              </tr>
              <tr v-if="expanded[row.username]" class="detail-row">
                <td colspan="8">
                  <div v-if="row.accounts && row.accounts.length" class="detail-wrap">
                    <table class="detail-table">
                      <thead>
                        <tr>
                          <th>凭证账号（Provider / Model）</th>
                          <th>凭证来源</th>
                          <th>Key 归属</th>
                          <th class="num">任务</th>
                          <th class="num">调用</th>
                          <th class="num">Prompt</th>
                          <th class="num">Completion</th>
                          <th class="num">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="acct in row.accounts" :key="`${acct.provider}|${acct.model}|${acct.credential_source}|${acct.credential_owner}`">
                          <td>
                            <span class="provider-tag">{{ acct.provider || '未知' }}</span>
                            <span class="model-name">{{ acct.model || '—' }}</span>
                          </td>
                          <td>{{ sourceLabel(acct.credential_source) }}</td>
                          <td>{{ acct.credential_owner || '—' }}</td>
                          <td class="num">{{ formatNumber(acct.tasks) }}</td>
                          <td class="num">{{ formatNumber(acct.calls) }}</td>
                          <td class="num">{{ formatNumber(acct.prompt_tokens) }}</td>
                          <td class="num">{{ formatNumber(acct.completion_tokens) }}</td>
                          <td class="num total-cell">{{ formatNumber(acct.total_tokens) }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div v-else class="detail-empty">暂无凭证明细</div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <div v-else-if="!loading" class="empty-state">该时间区间暂无 LLM 调用记录</div>

      <p class="note">
        {{ note }}
        <span v-if="summary.generated_at"> · 生成于 {{ summary.generated_at }}</span>
      </p>
    </template>
    <div v-else-if="loading" class="loading-state">加载中...</div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import request from '../utils/request'

const dayOptions = [
  { label: '近7天', value: 7 },
  { label: '近30天', value: 30 },
  { label: '近90天', value: 90 },
  { label: '全部', value: 0 },
]

const days = ref(30)
const loading = ref(false)
const error = ref('')
const payload = ref(null)
const expanded = reactive({})

const summary = computed(() => payload.value?.summary || null)
const rows = computed(() => payload.value?.rows || [])
const note = computed(
  () => payload.value?.note || '仅统计 analysis_tasks.llm_audit 已记录的调用。'
)

function formatNumber(n) {
  const num = Number(n || 0)
  return num.toLocaleString('en-US')
}

function displayUser(username) {
  if (!username || username === 'system') return '系统任务'
  return username
}

function sourceLabel(source) {
  const map = {
    platform_default: '平台默认',
    user_active_config: '用户当前配置',
    user_legacy: '用户旧配置',
    env_fallback: '环境变量兜底',
  }
  return map[source] || source || '—'
}

function toggleRow(username) {
  expanded[username] = !expanded[username]
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const body = await request({
      method: 'get',
      url: '/admin/llm-token-usage',
      params: { days: days.value },
    })
    if (!body || body.success !== true) {
      throw new Error(body?.message || '请求失败')
    }
    payload.value = body.data
  } catch (err) {
    error.value = err.response?.data?.detail || err.message || '加载 Token 用量失败'
  } finally {
    loading.value = false
  }
}

function selectDays(value) {
  if (days.value === value) return
  days.value = value
  load()
}

onMounted(load)
</script>

<style scoped>
.llm-token-usage {
  background: var(--surface-bg, #fff);
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.section-header h3 {
  margin: 0 0 4px;
  font-size: 18px;
  color: #0f172a;
}

.subtitle {
  margin: 0;
  font-size: 12px;
  color: #64748b;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.range-group {
  display: inline-flex;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  overflow: hidden;
}

.range-btn {
  border: none;
  background: #fff;
  color: #475569;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
  border-right: 1px solid #e2e8f0;
}

.range-btn:last-child {
  border-right: none;
}

.range-btn.active {
  background: #2563eb;
  color: #fff;
}

.refresh-btn,
.retry-btn {
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #1e293b;
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  margin-bottom: 14px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  border-radius: 6px;
  font-size: 13px;
}

.summary-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.stat-card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
}

.stat-label {
  font-size: 12px;
  color: #64748b;
  margin-bottom: 4px;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.2;
}

.stat-sub {
  margin-top: 4px;
  font-size: 11px;
  color: #94a3b8;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.usage-table,
.detail-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.usage-table th,
.usage-table td,
.detail-table th,
.detail-table td {
  padding: 10px 12px;
  border-bottom: 1px solid #eef2f7;
  text-align: left;
  white-space: nowrap;
}

.usage-table thead th,
.detail-table thead th {
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  font-size: 12px;
}

.usage-table tbody tr:last-child td,
.detail-table tbody tr:last-child td {
  border-bottom: none;
}

.num {
  text-align: right !important;
  font-variant-numeric: tabular-nums;
}

.data-row {
  cursor: pointer;
}

.data-row:hover {
  background: #f8fbff;
}

.user-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.expand-icon {
  color: #94a3b8;
  width: 12px;
  display: inline-block;
}

.username {
  font-weight: 600;
  color: #1e293b;
}

.uid {
  color: #94a3b8;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.total-cell {
  font-weight: 600;
  color: #1d4ed8;
}

.share-cell {
  min-width: 140px;
}

.share-bar {
  width: 84px;
  height: 6px;
  background: #e2e8f0;
  border-radius: 3px;
  overflow: hidden;
  display: inline-block;
  vertical-align: middle;
  margin-right: 6px;
}

.share-fill {
  height: 100%;
  background: linear-gradient(90deg, #3b82f6, #2563eb);
}

.share-pct {
  font-size: 12px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}

.time-cell {
  color: #64748b;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.detail-row td {
  background: #f8fafc;
  padding: 12px 16px;
  white-space: normal;
}

.detail-wrap {
  overflow-x: auto;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
}

.provider-tag {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 4px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  margin-right: 6px;
}

.model-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: #334155;
}

.detail-empty,
.empty-state,
.loading-state {
  padding: 24px;
  text-align: center;
  color: #64748b;
  font-size: 13px;
}

.note {
  margin: 12px 0 0;
  color: #94a3b8;
  font-size: 11px;
}
</style>
