<template>
  <div class="module-catalog">
    <div class="catalog-header">
      <div class="stats">
        <button
          v-for="s in stateFilters"
          :key="s.value"
          :class="['stat', { active: stateFilter === s.value }]"
          @click="stateFilter = s.value"
        >
          <span class="stat-count">{{ s.count }}</span>
          <span class="stat-label">{{ s.label }}</span>
        </button>
        <span class="muted total">共 {{ modules.length }} 个模块</span>
      </div>
      <button class="btn" @click="loadModules">🔄 刷新</button>
    </div>

    <p class="hint">
      模块状态决定可见性与申请入口：<code>default</code> 所有用户默认可见；
      <code>quota</code> 可见但有额度；<code>subscribable</code> 需申请/开通；
      <code>closed</code> 不展示、不生效。<strong>改完立即生效</strong>（线上运行时同一份目录）。
    </p>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <table class="table">
      <thead>
        <tr>
          <th>模块</th>
          <th class="col-group">分组</th>
          <th class="col-state">状态</th>
          <th class="col-admin">仅管理员</th>
          <th class="col-quota">额度（未订阅 / 已订阅）</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="mod in visibleModules" :key="mod.key" :class="{ 'row-closed': mod.state === 'closed' }">
          <td>
            <strong>{{ mod.title }}</strong>
            <br>
            <code class="muted">{{ mod.key }}</code>
            <br>
            <small class="muted">{{ mod.description || '暂无介绍' }}</small>
          </td>
          <td><small class="muted">{{ mod.group || '—' }}</small></td>
          <td>
            <select :value="mod.state" class="select" @change="updateModule(mod, { state: $event.target.value })">
              <option value="default">default 默认开通</option>
              <option value="quota">quota 有额度</option>
              <option value="subscribable">subscribable 可申请</option>
              <option value="closed">closed 不开放</option>
            </select>
            <br>
            <small class="muted">order {{ mod.order }}</small>
          </td>
          <td>
            <input
              type="checkbox"
              :checked="mod.admin_only"
              @change="updateModule(mod, { admin_only: $event.target.checked })"
            >
          </td>
          <td>
            <template v-if="mod.state === 'quota'">
              <div class="quota-row">
                <label>未订阅</label>
                <input v-model.number="quotaDraft[mod.key].default" type="number" min="0" class="num" >
                <span class="muted">/</span>
                <select v-model="quotaPeriod[mod.key].default" class="select">
                  <option value="week">周</option>
                  <option value="month">月</option>
                </select>
              </div>
              <div class="quota-row">
                <label>已订阅</label>
                <input v-model.number="quotaDraft[mod.key].subscribed" type="number" min="0" class="num" >
                <span class="muted">/</span>
                <select v-model="quotaPeriod[mod.key].subscribed" class="select">
                  <option value="week">周</option>
                  <option value="month">月</option>
                </select>
              </div>
              <button class="btn btn-sm" :disabled="!quotaDirty(mod)" @click="saveQuota(mod)">保存额度</button>
            </template>
            <small v-else class="muted">—</small>
          </td>
        </tr>
        <tr v-if="visibleModules.length === 0">
          <td colspan="5" class="muted">没有该状态的模块</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
import { ref, computed, onMounted } from 'vue'
import request from '../utils/request'

const http = request

function extractErrorMessage(err) {
  const data = err.response?.data
  if (data && typeof data === 'object') return data.detail || data.message || '请求失败'
  if (typeof data === 'string' && data.length <= 100) return data
  return err.message || '请求失败'
}

function slotOf(mod, which) {
  const slot = (mod.quota || {})[which] || {}
  return { limit: slot.limit ?? '', period: slot.period || 'week' }
}

export default {
  name: 'AdminModuleCatalog',
  setup() {
    const modules = ref([])
    const stateFilter = ref('all')
    const quotaDraft = ref({})
    const quotaPeriod = ref({})
    const errorMessage = ref('')
    const resultMessage = ref('')

    function resetQuotaDraft(list) {
      const draft = {}
      const period = {}
      for (const mod of list) {
        if (mod.state !== 'quota') continue
        const d = slotOf(mod, 'default')
        const s = slotOf(mod, 'subscribed')
        draft[mod.key] = { default: d.limit, subscribed: s.limit }
        period[mod.key] = { default: d.period, subscribed: s.period }
      }
      quotaDraft.value = draft
      quotaPeriod.value = period
    }

    const stateFilters = computed(() => {
      const count = s => modules.value.filter(m => m.state === s).length
      return [
        { value: 'all', label: '全部', count: modules.value.length },
        { value: 'default', label: 'default 默认', count: count('default') },
        { value: 'quota', label: 'quota 额度', count: count('quota') },
        { value: 'subscribable', label: 'subscribable 可申请', count: count('subscribable') },
        { value: 'closed', label: 'closed 不开放', count: count('closed') },
      ]
    })

    const visibleModules = computed(() => {
      const list = modules.value
      if (stateFilter.value === 'all') return list
      return list.filter(m => m.state === stateFilter.value)
    })

    function quotaDirty(mod) {
      const d = quotaDraft.value[mod.key]
      const p = quotaPeriod.value[mod.key]
      if (!d || !p) return false
      const cur = slotOf(mod, 'default')
      const curS = slotOf(mod, 'subscribed')
      const clean = v => (v === '' || v === null || v === undefined ? '' : Number(v))
      return clean(d.default) !== clean(cur.limit)
        || clean(d.subscribed) !== clean(curS.limit)
        || p.default !== cur.period
        || p.subscribed !== curS.period
    }

    async function loadModules() {
      errorMessage.value = ''
      try {
        const data = await http({ method: 'get', url: '/admin/modules' })
        modules.value = data.modules || []
        resetQuotaDraft(modules.value)
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    const STATE_LABELS = {
      default: 'default 默认开通（所有用户可见）',
      quota: 'quota 有额度（所有用户可见）',
      subscribable: 'subscribable 可申请（需开通）',
      closed: 'closed 不开放（不展示、不生效）',
    }

    // 模块状态 / 仅管理员 / 额度都是全员生效，改前确认。
    function confirmUpdate(mod, patch) {
      let change = ''
      if (patch.state !== undefined && patch.state !== mod.state) {
        change = `状态：${STATE_LABELS[mod.state] || mod.state} → ${STATE_LABELS[patch.state] || patch.state}`
      } else if (patch.admin_only !== undefined) {
        change = patch.admin_only ? '改为仅管理员可见' : '取消仅管理员限制'
      } else if (patch.quota) {
        change = `额度：未订阅 ${patch.quota.default.limit}/${periodLabel(patch.quota.default.period)}，`
          + `已订阅 ${patch.quota.subscribed.limit}/${periodLabel(patch.quota.subscribed.period)}`
      } else {
        return true
      }
      return window.confirm(`确认修改模块「${mod.title}」？\n${change}\n立即对全部用户生效。`)
    }

    function periodLabel(period) {
      return period === 'month' ? '月' : '周'
    }

    async function updateModule(mod, patch) {
      if (!confirmUpdate(mod, patch)) {
        await loadModules()  // 取消时把控件回滚到服务端值
        return
      }
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await http({ method: 'put', url: `/admin/modules/${mod.key}`, data: patch })
        resultMessage.value = `「${mod.title}」已更新`
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
      await loadModules()
    }

    async function saveQuota(mod) {
      const d = quotaDraft.value[mod.key]
      const p = quotaPeriod.value[mod.key]
      const quota = {
        default: { limit: Number(d.default) || 0, period: p.default },
        subscribed: { limit: Number(d.subscribed) || 0, period: p.subscribed },
      }
      if (!confirmUpdate(mod, { quota })) return
      try {
        await http({
          method: 'put',
          url: `/admin/modules/${mod.key}`,
          data: { quota },
        })
        resultMessage.value = `「${mod.title}」额度已更新`
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
      await loadModules()
    }

    onMounted(loadModules)

    return {
      modules, visibleModules, stateFilters, stateFilter,
      quotaDraft, quotaPeriod,
      errorMessage, resultMessage,
      loadModules, updateModule, saveQuota, quotaDirty,
    }
  },
}
</script>

<style scoped>
.module-catalog { padding: 4px; }
.catalog-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; flex-wrap: wrap; }
.stats { display: flex; gap: 8px; align-items: stretch; flex-wrap: wrap; }
.stat { display: flex; flex-direction: column; align-items: flex-start; padding: 4px 10px; border: 1px solid #dcdfe6; border-radius: 6px; background: #fff; cursor: pointer; }
.stat.active { border-color: #1565c0; background: #e3f2fd; }
.stat-count { font-size: 16px; font-weight: 600; }
.stat-label { font-size: 12px; color: #666; }
.total { align-self: center; }
.hint { font-size: 12px; color: #666; margin: 6px 0 12px; line-height: 1.6; }
.hint code { background: #f5f5f5; padding: 0 3px; border-radius: 3px; }
.select, .num { padding: 3px 6px; border: 1px solid #dcdfe6; border-radius: 4px; }
.num { width: 64px; }
.quota-row { display: flex; align-items: center; gap: 4px; margin-bottom: 4px; }
.quota-row label { width: 46px; font-size: 12px; color: #666; }
.btn-sm { font-size: 12px; padding: 2px 8px; }
.row-closed { opacity: 0.6; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
.col-state { width: 180px; }
.col-admin { width: 70px; text-align: center; }
.col-quota { width: 220px; }
.col-group { width: 80px; }
</style>
