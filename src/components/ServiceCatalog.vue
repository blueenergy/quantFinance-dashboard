<template>
  <div class="service-catalog">
    <h3>🧩 服务目录</h3>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <!-- 模块详情：先看介绍，再引导订阅 -->
    <div v-if="selected" class="module-detail">
      <div class="detail-head">
        <span class="detail-title">{{ selected.title }}</span>
        <button class="detail-close" @click="selected = null">×</button>
      </div>
      <p class="detail-desc">{{ selected.description || '暂无模块介绍。' }}</p>
      <div class="detail-meta">
        当前状态：<strong>{{ stateLabel(selected) }}</strong>
        <span v-if="selected.state === 'quota' && selected.quota" class="muted">
          · 未开通 {{ selected.quota.default?.limit }}/{{ periodLabel(selected.quota.default?.period) }}，
          开通后 {{ selected.quota.subscribed?.limit }}/{{ periodLabel(selected.quota.subscribed?.period) }}
        </span>
      </div>
      <div class="detail-steps">
        <h5>如何开通</h5>
        <ol>
          <li>确认上面的服务介绍是否符合你的需要。</li>
          <li>点击「申请开通」提交申请；线下已付款的，管理员会直接为你开通。</li>
          <li>管理员审批通过后，该模块会出现在左侧导航栏。</li>
        </ol>
      </div>
      <div class="detail-action">
        <button
          v-if="canRequest(selected)"
          class="btn btn-primary"
          :disabled="busyKey === selected.key"
          @click="requestModule(selected)"
        >
          {{ busyKey === selected.key ? '提交中…' : '申请开通' }}
        </button>
        <span v-else-if="pendingKeys.has(selected.key)" class="muted">已提交，等待管理员审批</span>
        <span v-else-if="selected.available" class="muted">该模块已开通，可在导航栏直接使用</span>
      </div>
    </div>

    <div v-for="group in groupedModules" :key="group.id" class="group">
      <h4>{{ group.label }}</h4>
      <div class="module-list">
        <div
          v-for="mod in group.modules"
          :key="mod.key"
          class="module-row"
          :class="{ selected: selected && selected.key === mod.key }"
          @click="selected = mod"
        >
          <div class="module-main">
            <span class="module-title">{{ mod.title }}</span>
            <span class="module-state" :class="stateClass(mod)">{{ stateLabel(mod) }}</span>
          </div>
          <div class="module-action">
            <button
              v-if="canRequest(mod)"
              class="btn btn-primary"
              :disabled="busyKey === mod.key"
              @click.stop="requestModule(mod)"
            >
              {{ busyKey === mod.key ? '提交中…' : '申请开通' }}
            </button>
            <span v-else-if="pendingKeys.has(mod.key)" class="muted">待审批</span>
          </div>
        </div>
      </div>
    </div>

    <div v-if="myRequests.length" class="user-block">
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
  overview: '总览', market: '盘面', macro: '宏观', stock: '个股',
  screening: '选股', strategy: '策略', trading: '交易', data: '数据', system: '系统',
}

const STATE_LABELS = {
  default: '已开通', quota: '额度已开通', subscribable: '可申请', closed: '未开放',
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
    currentUser: { type: Object, default: () => ({}) },
  },
  setup() {
    const modules = ref([])
    const myRequests = ref([])
    const selected = ref(null)
    const busyKey = ref('')
    const errorMessage = ref('')
    const resultMessage = ref('')

    const pendingKeys = computed(() => new Set(
      myRequests.value.filter(r => r.status === 'pending').map(r => r.module_key),
    ))

    const groupedModules = computed(() => {
      const groups = {}
      for (const mod of modules.value) {
        if (mod.state === 'closed') continue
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

    async function reload() {
      errorMessage.value = ''
      try {
        const data = await request({ method: 'get', url: '/entitlements/catalog' })
        modules.value = data.modules || []
        const mine = await request({ method: 'get', url: '/entitlements/requests' })
        myRequests.value = mine.requests || []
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

    onMounted(reload)
    watch(() => props.currentUser?.username, reload)

    return {
      modules, myRequests, selected, busyKey, errorMessage, resultMessage,
      pendingKeys, groupedModules, moduleTitle, stateLabel, stateClass,
      canRequest, periodLabel, statusLabel, formatTime, requestModule,
    }
  },
}
</script>

<style scoped>
.service-catalog { margin-top: 12px; }
.group { margin-bottom: 18px; }
.module-list { border: 1px solid #eee; border-radius: 6px; overflow: hidden; }
.module-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #f2f2f2; cursor: pointer; }
.module-row:last-child { border-bottom: none; }
.module-row.selected { background: #eef4ff; }
.module-title { margin-right: 8px; }
.module-state { font-size: 12px; padding: 1px 6px; border-radius: 10px; }
.module-state.ok { background: #e8f5e9; color: #2e7d32; }
.module-state.locked { background: #fff3e0; color: #e65100; }
.module-state.off { background: #eceff1; color: #607d8b; }
.module-detail { border: 1px solid #e3e8ef; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; background: #fafbfc; }
.detail-head { display: flex; justify-content: space-between; align-items: center; }
.detail-title { font-size: 15px; font-weight: 600; }
.detail-close { border: none; background: none; font-size: 18px; cursor: pointer; color: #888; }
.detail-desc { margin: 8px 0; color: #444; line-height: 1.6; }
.detail-meta { font-size: 13px; color: #555; margin-bottom: 10px; }
.detail-steps h5 { margin: 4px 0; font-size: 13px; color: #333; }
.detail-steps ol { margin: 4px 0 12px 18px; padding: 0; font-size: 13px; color: #555; line-height: 1.7; }
.detail-action { margin-top: 4px; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
</style>
