<template>
  <div class="service-catalog">
    <h3>🧩 服务目录</h3>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <!-- 管理员：待审批申请 -->
    <div v-if="isAdmin" class="admin-block">
      <h4>待审批申请</h4>
      <p v-if="adminRequests.length === 0" class="muted">暂无待处理申请</p>
      <table v-else class="table">
        <thead>
          <tr><th>用户</th><th>模块</th><th>理由</th><th>时间</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="req in adminRequests" :key="req._id">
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

    <!-- 管理员：模块状态配置 -->
    <div v-if="isAdmin" class="admin-block">
      <h4>模块状态（改完立即生效）</h4>
      <table class="table">
        <thead>
          <tr><th>模块</th><th>状态</th><th>说明</th></tr>
        </thead>
        <tbody>
          <tr v-for="mod in modules" :key="mod.key">
            <td>{{ mod.title }}<br><small class="muted">{{ mod.key }}</small></td>
            <td>
              <select :value="mod.state" class="select" @change="updateState(mod, $event.target.value)">
                <option value="default">default 默认开通</option>
                <option value="quota">quota 有额度</option>
                <option value="subscribable">subscribable 可申请</option>
                <option value="closed">closed 不开放</option>
              </select>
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

    <!-- 用户：可开通的模块 -->
    <div v-if="!isAdmin" class="user-block">
      <div v-for="group in groupedModules" :key="group.id" class="group">
        <h4>{{ group.label }}</h4>
        <div class="module-list">
          <div v-for="mod in group.modules" :key="mod.key" class="module-row">
            <div class="module-main">
              <span class="module-title">{{ mod.title }}</span>
              <span class="module-state" :class="stateClass(mod)">{{ stateLabel(mod) }}</span>
            </div>
            <div class="module-action">
              <button
                v-if="canRequest(mod)"
                class="btn btn-primary"
                :disabled="busyKey === mod.key"
                @click="requestModule(mod)"
              >
                {{ busyKey === mod.key ? '提交中…' : '申请开通' }}
              </button>
              <span v-else-if="pendingKeys.has(mod.key)" class="muted">待审批</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 用户：我的申请记录 -->
    <div v-if="!isAdmin && myRequests.length" class="user-block">
      <h4>我的申请记录</h4>
      <table class="table">
        <thead><tr><th>模块</th><th>状态</th><th>时间</th></tr></thead>
        <tbody>
          <tr v-for="req in myRequests" :key="req._id">
            <td>{{ moduleTitle(req.module_key) }}</td>
            <td>{{ statusLabel(req.status) }}</td>
            <td>{{ formatTime(req.created_at) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted, watch } from 'vue'
import request from '../utils/request'

const GROUP_LABELS = {
  overview: '总览',
  market: '盘面',
  macro: '宏观',
  stock: '个股',
  screening: '选股',
  strategy: '策略',
  trading: '交易',
  system: '系统',
}

const STATE_LABELS = {
  default: '已开通',
  quota: '额度已开通',
  subscribable: '可申请',
  closed: '未开放',
}

function extractErrorMessage(err) {
  const data = err.response?.data
  if (data && typeof data === 'object') return data.detail || data.message || '请求失败'
  if (typeof data === 'string' && data.length <= 100) return data
  return err.message || '请求失败'
}

export default {
  name: 'ServiceCatalog',
  props: {
    currentUser: {
      type: Object,
      default: () => ({}),
    },
  },
  setup(props) {
    const modules = ref([])
    const granted = ref([])
    const myRequests = ref([])
    const adminRequests = ref([])
    const busyKey = ref('')
    const errorMessage = ref('')
    const resultMessage = ref('')

    const isAdmin = computed(() => props.currentUser?.is_admin === true)
    const pendingKeys = computed(() => new Set(
      myRequests.value.filter(r => r.status === 'pending').map(r => r.module_key),
    ))

    const groupedModules = computed(() => {
      const groups = {}
      for (const mod of modules.value) {
        if (mod.state === 'closed' && !isAdmin.value) continue
        const gid = mod.group || 'system'
        if (!groups[gid]) groups[gid] = { id: gid, label: GROUP_LABELS[gid] || gid, modules: [] }
        groups[gid].modules.push(mod)
      }
      return Object.values(groups).sort((a, b) => a.modules[0].order - b.modules[0].order)
    })

    function moduleTitle(key) {
      return modules.value.find(m => m.key === key)?.title || key
    }

    function stateLabel(mod) {
      if (mod.state === 'subscribable' && mod.available) return '已开通'
      return STATE_LABELS[mod.state] || mod.state
    }

    function stateClass(mod) {
      if (mod.available) return 'ok'
      if (mod.state === 'closed') return 'off'
      return 'locked'
    }

    function canRequest(mod) {
      return mod.state === 'subscribable' && !mod.available && !pendingKeys.value.has(mod.key)
    }

    function periodLabel(period) {
      return period === 'month' ? '月' : '周'
    }

    function statusLabel(status) {
      return { pending: '待审批', approved: '已开通', rejected: '已拒绝' }[status] || status
    }

    function formatTime(value) {
      if (!value) return '—'
      try {
        return new Date(value).toLocaleString('zh-CN')
      } catch (e) {
        return String(value)
      }
    }

    async function loadCatalog() {
      const data = await request({ method: 'get', url: '/entitlements/catalog' })
      modules.value = data.modules || []
      granted.value = data.granted || []
    }

    async function loadMyRequests() {
      const data = await request({ method: 'get', url: '/entitlements/requests' })
      myRequests.value = data.requests || []
    }

    async function loadAdminRequests() {
      const data = await request({ method: 'get', url: '/admin/module-requests', params: { status: 'pending' } })
      adminRequests.value = data.requests || []
    }

    async function reload() {
      errorMessage.value = ''
      try {
        await loadCatalog()
        if (isAdmin.value) {
          await loadAdminRequests()
        } else {
          await loadMyRequests()
        }
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function requestModule(mod) {
      busyKey.value = mod.key
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        const data = await request({
          method: 'post',
          url: '/entitlements/request',
          data: { module_key: mod.key },
        })
        resultMessage.value = data.message || '申请已提交'
        await reload()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busyKey.value = ''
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

    async function updateState(mod, state) {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await request({
          method: 'put',
          url: `/admin/modules/${mod.key}`,
          data: { state },
        })
        resultMessage.value = `「${mod.title}」已改为 ${state}`
        await reload()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
        await reload()
      }
    }

    onMounted(reload)
    watch(() => props.currentUser?.username, reload)

    return {
      modules,
      granted,
      myRequests,
      adminRequests,
      busyKey,
      errorMessage,
      resultMessage,
      isAdmin,
      groupedModules,
      pendingKeys,
      moduleTitle,
      stateLabel,
      stateClass,
      canRequest,
      periodLabel,
      statusLabel,
      formatTime,
      requestModule,
      decide,
      updateState,
    }
  },
}
</script>

<style scoped>
.service-catalog { margin-top: 12px; }
.group { margin-bottom: 18px; }
.module-list { border: 1px solid #eee; border-radius: 6px; overflow: hidden; }
.module-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #f2f2f2; }
.module-row:last-child { border-bottom: none; }
.module-title { margin-right: 8px; }
.module-state { font-size: 12px; padding: 1px 6px; border-radius: 10px; }
.module-state.ok { background: #e8f5e9; color: #2e7d32; }
.module-state.locked { background: #fff3e0; color: #e65100; }
.module-state.off { background: #eceff1; color: #607d8b; }
.admin-block { margin-bottom: 24px; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
</style>
