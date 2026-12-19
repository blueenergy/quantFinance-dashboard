<template>
  <section class="card shadow-runs-card">
    <div class="runs-toolbar">
      <div>
        <h3>每日重训 / 推理</h3>
        <p class="muted">
          quant-model-trainer 的 shadow batch 运行记录：walk-forward 每日重训、全样本重训、
          已保存 artifact 仅推理。手动提交的研究训练见「训练任务」。
        </p>
      </div>
      <div class="runs-filters">
        <select
          :value="executionFilter"
          aria-label="执行方式筛选"
          @change="$emit('update:executionFilter', $event.target.value)"
        >
          <option value="">全部执行方式</option>
          <option v-for="item in runTypeOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <select
          :value="modelFilter"
          aria-label="模型筛选"
          @change="$emit('update:modelFilter', $event.target.value)"
        >
          <option value="">全部模型</option>
          <option v-for="modelId in modelOptions" :key="modelId" :value="modelId">{{ modelId }}</option>
        </select>
        <select
          :value="statusFilter"
          aria-label="状态筛选"
          @change="$emit('update:statusFilter', $event.target.value)"
        >
          <option value="">全部状态</option>
          <option value="running">running</option>
          <option value="completed">completed</option>
          <option value="failed">failed</option>
        </select>
        <button type="button" :disabled="loading" @click="$emit('refresh')">刷新</button>
      </div>
    </div>

    <p v-if="errorMessage" class="error">{{ errorMessage }}</p>
    <p v-else-if="loading" class="muted">加载中...</p>
    <p v-else-if="!runs.length" class="muted">暂无 shadow 运行记录。</p>

    <div v-else class="runs-table-wrap">
      <table class="runs-table">
        <thead>
          <tr>
            <th>模型 / profile</th>
            <th>执行方式</th>
            <th>状态</th>
            <th>信号日</th>
            <th>训练模式</th>
            <th>train_end</th>
            <th>训练日数</th>
            <th>预测条数</th>
            <th>触发</th>
            <th>开始</th>
            <th>耗时</th>
            <th>错误</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="run in runs" :key="run.job_id" :class="run.status">
            <td>
              <strong class="mono">{{ modelIdOf(run) }}</strong>
              <small v-if="run.profile_id" class="muted">{{ run.profile_id }}</small>
            </td>
            <td>
              <span class="type-badge" :class="runTypeClass(run)">
                {{ runTypeLabel(run) }}
              </span>
            </td>
            <td>
              <span class="status-badge" :class="run.status">{{ run.status }}</span>
            </td>
            <td>{{ run.trade_date || run.params?.trade_date || '-' }}</td>
            <td>{{ run.train_mode || '-' }}</td>
            <td>{{ run.train_end || '-' }}</td>
            <td>{{ run.n_train_dates ?? '-' }}</td>
            <td>{{ run.n_predictions ?? '-' }}</td>
            <td>{{ run.trigger || '-' }}</td>
            <td>{{ formatJobDateTime(run.started_at || run.created_at) }}</td>
            <td>{{ jobElapsedLabel(run, nowMs) || '-' }}</td>
            <td class="error-cell">{{ run.error_message || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
import { formatJobDateTime, jobElapsedLabel } from '../../utils/portfolioResearchView'
import {
  SHADOW_RUN_TYPE_OPTIONS,
  shadowRunExecutionType,
  shadowRunTypeClass,
  shadowRunTypeLabel,
} from '../../utils/modelShadowRunType'

defineProps({
  runs: { type: Array, default: () => [] },
  modelOptions: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' },
  modelFilter: { type: String, default: '' },
  statusFilter: { type: String, default: '' },
  executionFilter: { type: String, default: '' },
  nowMs: { type: Number, default: () => Date.now() },
})

defineEmits([
  'update:modelFilter',
  'update:statusFilter',
  'update:executionFilter',
  'refresh',
])

const runTypeOptions = SHADOW_RUN_TYPE_OPTIONS

function modelIdOf(run) {
  return run?.model_id || run?.params?.model_id || run?.profile_id || '-'
}

function runTypeClass(run) {
  return shadowRunTypeClass(shadowRunExecutionType(run))
}

function runTypeLabel(run) {
  return shadowRunTypeLabel(shadowRunExecutionType(run))
}
</script>

<style scoped>
.shadow-runs-card {
  padding: 16px;
}

.runs-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.runs-toolbar h3 {
  margin: 0 0 4px;
  color: #0f172a;
}

.runs-toolbar p {
  margin: 0;
  font-size: 12px;
}

.runs-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.runs-filters select,
.runs-filters button {
  padding: 6px 8px;
  border: 1px solid #d7dde7;
  border-radius: 8px;
  background: #fff;
  color: #172033;
  font-size: 12px;
}

.runs-filters button {
  cursor: pointer;
}

.runs-table-wrap {
  overflow-x: auto;
}

.runs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.runs-table th,
.runs-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #eef1f5;
  text-align: left;
  vertical-align: top;
  white-space: nowrap;
}

.runs-table th {
  color: #64748b;
  font-weight: 600;
  background: #f8fafc;
}

.runs-table td small {
  display: block;
  color: #64748b;
}

.runs-table .mono {
  font-family: ui-monospace, monospace;
  word-break: break-all;
}

.type-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #f1f5f9;
  color: #475569;
}

.type-badge.walk-forward {
  background: #e0f2fe;
  color: #0369a1;
}

.type-badge.full-sample {
  background: #fef3c7;
  color: #b45309;
}

.type-badge.inference {
  background: #f1f5f9;
  color: #475569;
}

.status-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #f1f5f9;
  color: #475569;
}

.status-badge.completed {
  background: #dcfce7;
  color: #047857;
}

.status-badge.running,
.status-badge.pending {
  background: #dbeafe;
  color: #1d4ed8;
}

.status-badge.failed {
  background: #fee2e2;
  color: #b91c1c;
}

.error-cell {
  color: #b91c1c;
  white-space: normal;
  min-width: 160px;
}
</style>
