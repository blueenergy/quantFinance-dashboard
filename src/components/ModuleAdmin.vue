<template>
  <div class="module-admin">
    <div class="section-header">
      <h3>🧩 模块权限管理</h3>
      <button class="btn" @click="reload">🔄 刷新</button>
    </div>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <!-- 直接授权（线下收款后的手工开通） -->
    <div class="block">
      <h4>直接授权 / 撤销</h4>
      <div class="grant-row">
        <input v-model="grantUsername" class="input" placeholder="用户名" />
        <select v-model="grantModule" class="select">
          <option value="">选择模块</option>
          <option v-for="mod in modules" :key="mod.key" :value="mod.key">
            {{ mod.title }}（{{ mod.key }}）
          </option>
        </select>
        <button class="btn btn-primary" :disabled="!grantUsername || !grantModule || busy" @click="grant(true)">开通</button>
        <button class="btn btn-danger" :disabled="!grantUsername || !grantModule || busy" @click="grant(false)">撤销</button>
      </div>
    </div>

    <!-- 待审批申请 -->
    <div class="block">
      <h4>待审批申请</h4>
      <p v-if="pending.length === 0" class="muted">暂无待处理申请</p>
      <table v-else class="table">
        <thead><tr><th>用户</th><th>模块</th><th>理由</th><th>时间</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="req in pending" :key="req._id">
            <td>{{ req.username }}</td>
            <td>{{ moduleTitle(req.module_key) }}</td>
            <td>{{ req.reason || '—' }}</td>
            <td>{{ formatTime(req.created_at) }}</td>
            <td>
              <button class="btn btn-success" @click="decide(req._id, 'approved')">批准</button>
              <button class="btn btn-danger" @click="decide(req._id, 'rejected')">拒绝</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 模块状态配置 -->
    <div class="block">
      <h4>模块状态（改完立即生效）</h4>
      <table class="table">
        <thead><tr><th>模块</th><th>状态</th><th>管理员专用</th><th>说明</th></tr></thead>
        <tbody>
          <tr v-for="mod in modules" :key="mod.key">
            <td>
              {{ mod.title }}<br>
              <small class="muted">{{ mod.key }}</small><br>
              <small class="muted">{{ mod.description || '暂无介绍' }}</small>
            </td>
            <td>
              <select :value="mod.state" class="select" @change="updateModule(mod, { state: $event.target.value })">
                <option value="default">default 默认开通</option>
                <option value="quota">quota 有额度</option>
                <option value="subscribable">subscribable 可申请</option>
                <option value="closed">closed 不开放</option>
              </select>
            </td>
            <td>
              <input
                type="checkbox"
                :checked="mod.admin_only"
                @change="updateModule(mod, { admin_only: $event.target.checked })"
              />
            </td>
            <td>
              <small v-if="mod.state === 'quota' && mod.quota" class="muted">
                未订阅 {{ mod.quota.default?.limit }}/{{ periodLabel(mod.quota.default?.period) }}，
                订阅 {{ mod.quota.subscribed?.limit }}/{{ periodLabel(mod.quota.subscribed?.period) }}
              </small>
              <small v-else class="muted">—</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted } from 'vue'
import request from '../utils/request'

function extractErrorMessage(err) {
  const data = err.response?.data
  if (data && typeof data === 'object') return data.detail || data.message || '请求失败'
  if (typeof data === 'string' && data.length <= 100) return data
  return err.message || '请求失败'
}

export default {
  name: 'ModuleAdmin',
  props: {
    currentUser: { type: Object, default: () => ({}) },
  },
  setup() {
    const modules = ref([])
    const pending = ref([])
    const grantUsername = ref('')
    const grantModule = ref('')
    const busy = ref(false)
    const errorMessage = ref('')
    const resultMessage = ref('')

    function moduleTitle(key) {
      return modules.value.find(m => m.key === key)?.title || key
    }

    function periodLabel(period) {
      return period === 'month' ? '月' : '周'
    }

    function formatTime(value) {
      if (!value) return '—'
      try {
        return new Date(value).toLocaleString('zh-CN')
      } catch (e) {
        return String(value)
      }
    }

    async function loadModules() {
      const data = await request({ method: 'get', url: '/admin/modules' })
      modules.value = data.modules || []
    }

    async function loadPending() {
      const data = await request({
        method: 'get',
        url: '/admin/module-requests',
        params: { status: 'pending' },
      })
      pending.value = data.requests || []
    }

    async function reload() {
      errorMessage.value = ''
      try {
        await loadModules()
        await loadPending()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function decide(requestId, status) {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await request({
          method: 'put',
          url: `/admin/module-requests/${requestId}`,
          data: { status },
        })
        resultMessage.value = status === 'approved' ? '已批准' : '已拒绝'
        await reload()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function updateModule(mod, patch) {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await request({
          method: 'put',
          url: `/admin/modules/${mod.key}`,
          data: patch,
        })
        resultMessage.value = `「${mod.title}」已更新`
        await loadModules()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
        await loadModules()
      }
    }

    async function grant(granted) {
      busy.value = true
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await request({
          method: 'put',
          url: `/admin/entitlements/user/${encodeURIComponent(grantUsername.value)}`,
          data: { module_key: grantModule.value, granted },
        })
        resultMessage.value = granted ? '已开通' : '已撤销'
        await reload()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busy.value = false
      }
    }

    onMounted(reload)

    return {
      modules, pending, grantUsername, grantModule, busy,
      errorMessage, resultMessage,
      moduleTitle, periodLabel, formatTime,
      reload, decide, updateModule, grant,
    }
  },
}
</script>

<style scoped>
.module-admin { padding: 4px; }
.block { margin-bottom: 24px; }
.grant-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.input, .select { padding: 4px 8px; border: 1px solid #dcdfe6; border-radius: 4px; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
</style>
