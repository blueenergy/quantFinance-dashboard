<template>
  <section class="card periodic-tasks-card">
    <div class="periodic-header">
      <div>
        <div class="title-line">
          <h3>周期训练</h3>
          <span class="readonly-badge">只读</span>
        </div>
        <p class="muted">
          定义哪些模型/计划会周期性运行。启停控制将在调度数据化后开放：当前早批 18:40 固定跑
          csi1000-live-raw5 / csi1000-wf-raw5-defensive-20d，晚批 22:10 跑全部 enabled profile；
          周期重训由工作日 17:30 cron 触发。
        </p>
      </div>
      <button type="button" :disabled="loading" @click="$emit('refresh')">刷新</button>
    </div>

    <p v-if="errorMessage" class="error">{{ errorMessage }}</p>
    <p v-else-if="loading" class="muted">加载中...</p>

    <template v-else>
      <section class="periodic-section">
        <div class="section-head">
          <h4>每日 shadow 批次</h4>
          <span class="muted">
            {{ enabledProfileCount }} / {{ profiles.length }} enabled
          </span>
        </div>
        <p v-if="!profiles.length" class="muted">暂无 shadow profile。</p>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Profile / 模型</th>
                <th>执行方式</th>
                <th>调度窗口</th>
                <th>状态</th>
                <th>上次运行</th>
                <th>信号日</th>
                <th>上次开始</th>
                <th>错误</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="profile in profiles" :key="profile.profile_id">
                <td>
                  <strong class="mono">{{ profile.model_id || '-' }}</strong>
                  <small class="muted">{{ profile.profile_id || '-' }}</small>
                </td>
                <td>
                  <span class="type-badge" :class="executionClass(profile)">
                    {{ executionLabel(profile) }}
                  </span>
                </td>
                <td>{{ runSlotsLabel(profile.run_slots) }}</td>
                <td>
                  <span class="state-badge" :class="profile.enabled ? 'enabled' : 'disabled'">
                    {{ profile.enabled ? 'enabled' : 'disabled' }}
                  </span>
                </td>
                <td>
                  <template v-if="profile.last_run">
                    <span class="state-badge" :class="profile.last_run.status || 'unknown'">
                      {{ profile.last_run.status || 'unknown' }}
                    </span>
                  </template>
                  <span v-else class="muted">暂无记录</span>
                </td>
                <td>{{ profile.last_run?.trade_date || '-' }}</td>
                <td>
                  {{ profile.last_run ? formatJobDateTime(profile.last_run.started_at || profile.last_run.created_at) : '-' }}
                </td>
                <td class="error-cell">{{ profile.last_run?.error_message || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="periodic-section">
        <div class="section-head">
          <h4>月度 / 季度重训计划</h4>
          <span class="muted">
            {{ enabledScheduleCount }} / {{ schedules.length }} enabled
          </span>
        </div>
        <p v-if="!schedules.length" class="muted">暂无周期重训计划。</p>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Schedule</th>
                <th>模型族</th>
                <th>周期</th>
                <th>下次运行</th>
                <th>状态</th>
                <th>上次运行</th>
                <th>上次结果</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="schedule in schedules" :key="schedule.schedule_id">
                <td>
                  <strong class="mono">{{ schedule.schedule_id }}</strong>
                  <small v-if="schedule.last_model_id" class="muted">{{ schedule.last_model_id }}</small>
                </td>
                <td>{{ schedule.family_id || schedule.model_id_prefix || '-' }}</td>
                <td>{{ cadenceLabel(schedule.cadence) }}</td>
                <td>{{ schedule.next_run_date || '-' }}</td>
                <td>
                  <span class="state-badge" :class="schedule.enabled ? 'enabled' : 'disabled'">
                    {{ schedule.enabled ? 'enabled' : 'disabled' }}
                  </span>
                </td>
                <td>{{ schedule.last_run_date || '-' }}</td>
                <td class="error-cell">{{ lastResultLabel(schedule) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { formatJobDateTime } from '../../utils/portfolioResearchView'
import {
  shadowRunExecutionType,
  shadowRunTypeClass,
  shadowRunTypeLabel,
} from '../../utils/modelShadowRunType'

const props = defineProps({
  profiles: { type: Array, default: () => [] },
  schedules: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' },
})

defineEmits(['refresh'])

const enabledProfileCount = computed(
  () => props.profiles.filter((profile) => profile.enabled).length,
)
const enabledScheduleCount = computed(
  () => props.schedules.filter((schedule) => schedule.enabled).length,
)

function executionLabel(profile) {
  return shadowRunTypeLabel(shadowRunExecutionType(profile))
}

function executionClass(profile) {
  return shadowRunTypeClass(shadowRunExecutionType(profile))
}

function runSlotsLabel(slots) {
  const values = Array.isArray(slots) ? slots : []
  if (values.includes('early') && values.includes('full')) return '早批 18:40 + 晚批 22:10'
  if (values.includes('early')) return '早批 18:40'
  if (values.includes('full')) return '晚批 22:10'
  return '-'
}

function cadenceLabel(cadence) {
  if (cadence === 'quarterly') return '每季'
  if (cadence === 'monthly') return '每月'
  return cadence || '-'
}

function lastResultLabel(schedule) {
  if (schedule.last_error) return schedule.last_error
  if (schedule.last_job_status) return schedule.last_job_status
  if (schedule.last_skipped) return schedule.last_skipped
  return '-'
}
</script>

<style scoped>
.periodic-tasks-card {
  padding: 16px;
}

.periodic-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.periodic-header h3 {
  margin: 0;
  color: #0f172a;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.periodic-header p {
  margin: 0;
  font-size: 12px;
  max-width: 860px;
}

.periodic-header button {
  padding: 6px 8px;
  border: 1px solid #d7dde7;
  border-radius: 8px;
  background: #fff;
  color: #172033;
  font-size: 12px;
  cursor: pointer;
}

.readonly-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #f1f5f9;
  color: #475569;
}

.periodic-section {
  margin-top: 16px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.section-head h4 {
  margin: 0;
  color: #0f172a;
  font-size: 13px;
}

.section-head .muted {
  font-size: 12px;
}

.table-wrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

th,
td {
  padding: 8px 10px;
  border-bottom: 1px solid #eef1f5;
  text-align: left;
  vertical-align: top;
  white-space: nowrap;
}

th {
  color: #64748b;
  font-weight: 600;
  background: #f8fafc;
}

td small {
  display: block;
  color: #64748b;
}

.mono {
  font-family: ui-monospace, monospace;
  word-break: break-all;
}

.type-badge,
.state-badge {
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

.state-badge.enabled,
.state-badge.completed {
  background: #dcfce7;
  color: #047857;
}

.state-badge.disabled {
  background: #f1f5f9;
  color: #64748b;
}

.state-badge.running,
.state-badge.pending {
  background: #dbeafe;
  color: #1d4ed8;
}

.state-badge.failed {
  background: #fee2e2;
  color: #b91c1c;
}

.error-cell {
  color: #b91c1c;
  white-space: normal;
  min-width: 140px;
}
</style>
