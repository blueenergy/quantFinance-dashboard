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
      </div>
      <div class="tools">
        <input v-model="keyword" class="input" placeholder="搜索模块名 / key" @keyup.enter="keyword = keyword" >
        <label class="checkline">
          <input v-model="groupBy" type="checkbox">
          按分组显示
        </label>
        <label
          :class="['edit-toggle', { on: editing }]"
          :title="editing ? '当前可编辑，点击退出' : '只读预览，点击开始编辑'"
        >
          <input v-model="editing" type="checkbox">
          {{ editing ? '✏️ 编辑中（点击退出）' : '✏️ 编辑' }}
        </label>
        <button class="btn" @click="loadModules">🔄 刷新</button>
      </div>
    </div>

    <p v-if="editing" class="edit-banner">
      ✏️ 编辑中：改一个格子就会弹确认并立即对全部用户生效；关掉「编辑」回到只读速览。
    </p>
    <p class="hint">
      模块状态决定可见性与申请入口：<code>default</code> 全员可见 · <code>quota</code> 可见但有额度 ·
      <code>subscribable</code> 需申请 · <code>closed</code> 不展示。<strong>改完立即生效</strong>，不可改的格子是只读。
    </p>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <table class="catalog-table">
      <thead>
        <tr>
          <th class="col-mod">模块</th>
          <th class="col-state">状态</th>
          <th class="col-admin">仅管理员</th>
          <th class="col-quota">额度（未订阅 / 已订阅）</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="row in rows" :key="row.type === 'group' ? 'g-' + row.name : row.mod.key">
          <tr v-if="row.type === 'group'" class="group-row">
            <td colspan="4">{{ row.name }}<small> · {{ row.count }} 个</small></td>
          </tr>
          <tr v-else :class="['mod-row', { 'row-closed': row.mod.state === 'closed' }]">
            <td class="col-mod">
              <div class="mod-title">
                <strong>{{ row.mod.title }}</strong>
                <code class="muted">{{ row.mod.key }}</code>
                <span class="muted order">#{{ row.mod.order }}</span>
              </div>
              <div class="mod-desc muted">{{ row.mod.description || '暂无介绍' }}</div>
            </td>
            <td>
              <select
                :value="row.mod.state"
                class="select state-select"
                :disabled="!editing"
                @change="updateModule(row.mod, { state: $event.target.value })"
              >
                <option value="default">default 默认开通</option>
                <option value="quota">quota 有额度</option>
                <option value="subscribable">subscribable 可申请</option>
                <option value="closed">closed 不开放</option>
              </select>
            </td>
            <td class="col-admin">
              <input
                type="checkbox"
                :checked="row.mod.admin_only"
                :disabled="!editing"
                @change="updateModule(row.mod, { admin_only: $event.target.checked })"
              >
            </td>
            <td class="col-quota">
              <template v-if="row.mod.state === 'quota'">
                <div class="quota-row">
                  <span class="q-label">未订阅</span>
                  <template v-if="editing">
                    <input v-model.number="quotaDraft[row.mod.key].default" type="number" min="0" class="num" >
                    <select v-model="quotaPeriod[row.mod.key].default" class="select mini">
                      <option value="week">周</option>
                      <option value="month">月</option>
                    </select>
                  </template>
                  <span v-else class="q-value">{{ row.mod.quota?.default?.limit ?? 0 }}<small> / {{ periodLabel(row.mod.quota?.default?.period) }}</small></span>
                </div>
                <div class="quota-row">
                  <span class="q-label">已订阅</span>
                  <template v-if="editing">
                    <input v-model.number="quotaDraft[row.mod.key].subscribed" type="number" min="0" class="num" >
                    <select v-model="quotaPeriod[row.mod.key].subscribed" class="select mini">
                      <option value="week">周</option>
                      <option value="month">月</option>
                    </select>
                  </template>
                  <span v-else class="q-value">{{ row.mod.quota?.subscribed?.limit ?? 0 }}<small> / {{ periodLabel(row.mod.quota?.subscribed?.period) }}</small></span>
                </div>
                <button v-if="editing" class="btn btn-sm" :disabled="!quotaDirty(row.mod)" @click="saveQuota(row.mod)">保存</button>
              </template>
              <span v-else class="muted">—</span>
            </td>
          </tr>
        </template>
        <tr v-if="rows.length === 0">
          <td colspan="4" class="muted empty">没有符合条件的模块</td>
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

const STATE_LABELS = {
  default: 'default 默认开通（所有用户可见）',
  quota: 'quota 有额度（所有用户可见）',
  subscribable: 'subscribable 可申请（需开通）',
  closed: 'closed 不开放（不展示、不生效）',
}

export default {
  name: 'AdminModuleCatalog',
  setup() {
    const modules = ref([])
    const stateFilter = ref('all')
    const keyword = ref('')
    const groupBy = ref(true)
    const editing = ref(false)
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
        { value: 'default', label: 'default', count: count('default') },
        { value: 'quota', label: 'quota', count: count('quota') },
        { value: 'subscribable', label: 'subscribable', count: count('subscribable') },
        { value: 'closed', label: 'closed', count: count('closed') },
      ]
    })

    const visibleModules = computed(() => {
      const kw = keyword.value.trim().toLowerCase()
      return modules.value.filter(m => {
        if (stateFilter.value !== 'all' && m.state !== stateFilter.value) return false
        if (!kw) return true
        return `${m.title || ''} ${m.key || ''}`.toLowerCase().includes(kw)
      })
    })

    // 授权矩阵列顺序（模块 order）；按分组显示时再按 group 聚合。
    const rows = computed(() => {
      const list = visibleModules.value
      if (!groupBy.value) return list.map(mod => ({ type: 'mod', mod }))
      const groups = new Map()
      for (const mod of list) {
        const name = mod.group || '未分组'
        if (!groups.has(name)) groups.set(name, [])
        groups.get(name).push(mod)
      }
      const out = []
      for (const [name, mods] of groups) {
        out.push({ type: 'group', name, count: mods.length })
        for (const mod of mods) out.push({ type: 'mod', mod })
      }
      return out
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

    function periodLabel(period) {
      return period === 'month' ? '月' : '周'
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
      modules, rows, visibleModules, stateFilters, stateFilter,
      keyword, groupBy, editing,
      quotaDraft, quotaPeriod,
      errorMessage, resultMessage,
      loadModules, updateModule, saveQuota, quotaDirty, periodLabel,
    }
  },
}
</script>

<style scoped>
.module-catalog { padding: 4px; }
.catalog-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
.stats { display: flex; gap: 6px; flex-wrap: wrap; }
.stat { display: flex; flex-direction: column; align-items: flex-start; padding: 3px 10px; border: 1px solid #dcdfe6; border-radius: 6px; background: #fff; cursor: pointer; line-height: 1.3; }
.stat.active { border-color: #1565c0; background: #e3f2fd; }
.stat-count { font-size: 15px; font-weight: 600; }
.stat-label { font-size: 11px; color: #666; text-transform: lowercase; }
.tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.input, .select, .num { padding: 3px 6px; border: 1px solid #dcdfe6; border-radius: 4px; }
.num { width: 56px; }
.select.mini { padding: 1px 2px; font-size: 12px; }
.checkline { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; }
.edit-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; padding: 4px 12px; border: 1px solid #cbd5e1; border-radius: 999px; cursor: pointer; user-select: none; background: #fff; }
.edit-toggle.on { border-color: #f59e0b; background: #fffbeb; color: #92400e; font-weight: 600; }
.edit-toggle input { cursor: pointer; }
.hint { font-size: 12px; color: #666; margin: 2px 0 10px; line-height: 1.6; }
.hint code { background: #f5f5f5; padding: 0 3px; border-radius: 3px; }
.edit-banner { background: #fff8e1; border: 1px solid #ffe082; color: #8d6e00; border-radius: 4px; padding: 4px 8px; font-size: 12px; margin: 2px 0 8px; }

.catalog-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.catalog-table thead th {
  position: sticky; top: 0; z-index: 1;
  background: #f8fafc; text-align: left; font-weight: 600; color: #475569;
  padding: 6px 8px; border-bottom: 1px solid #e2e8f0; white-space: nowrap;
}
.catalog-table td { padding: 6px 8px; vertical-align: top; border-bottom: 1px solid #f1f5f9; }
.mod-row:hover { background: #fafcff; }
.group-row td { background: #f8fafc; color: #475569; font-weight: 600; padding: 4px 8px; }
.group-row small { font-weight: 400; color: #94a3b8; }

.col-mod { width: 42%; }
.col-state { width: 160px; }
.col-admin { width: 56px; text-align: center; }
.col-quota { width: 200px; }
.mod-title { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.mod-title code { font-size: 11px; }
.mod-title .order { font-size: 11px; margin-left: auto; }
.mod-desc { font-size: 11px; margin-top: 2px; line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; }
.quota-row { display: flex; align-items: center; gap: 4px; margin-bottom: 3px; }
.q-label { width: 44px; font-size: 12px; color: #666; }
.q-value { font-size: 12px; }
.q-value small { color: #888; }
.btn-sm { font-size: 12px; padding: 2px 8px; }
.row-closed { opacity: 0.55; }
.empty { padding: 12px !important; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
</style>
