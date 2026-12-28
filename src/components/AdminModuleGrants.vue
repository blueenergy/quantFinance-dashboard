<template>
  <div class="module-grants">
    <div class="grants-header">
      <span class="muted">
        {{ matrix.rows.length }} 人 · {{ matrix.columns.length }} 个模块（模块的可见性规则在「模块设置」里改）
      </span>
      <button class="btn" @click="reloadAll">🔄 刷新</button>
    </div>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

    <p class="muted perm-note">
      原「用户权限总览」列表已由矩阵取代（同样带 service_level、管理员标记与逐模块状态），
      接口 <code>/api/admin/entitlements/users</code> 仍保留供脚本/排查使用。
    </p>

    <!-- 直接授权（线下收款后的手工开通；mapping 之外的入口） -->
    <div class="block">
      <h4>直接授权 / 撤销</h4>
      <div class="row">
        <input v-model="grantUsername" class="input" placeholder="用户名" >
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

    <!-- 用户 × 模块 矩阵（格子打勾） -->
    <div class="block">
      <h4>授权矩阵（点格子即开通 / 取消）</h4>
      <div class="row">
        <input v-model="matrixSearch" class="input" placeholder="搜索用户名" @keyup.enter="loadMatrix" >
        <label class="checkline">
          <input v-model="includeClosed" type="checkbox" @change="loadMatrix">
          含 closed / 无人开通模块
        </label>
        <button class="btn" :disabled="matrixLoading" @click="loadMatrix">🔍 查询</button>
        <span class="muted">
          {{ matrix.rows.length }} 行 × {{ matrix.columns.length }} 列
          <template v-if="matrix.truncated">（已截断，请用搜索收窄）</template>
        </span>
      </div>
      <div class="legend">
        <span class="chip chip-default">default 全员</span>
        <span class="chip chip-quota">quota 全员可用</span>
        <span class="chip chip-granted">√ 显式开通（可取消）</span>
        <span class="chip chip-admin">管理员全开</span>
        <span class="muted">空格 = 未开通，点击即开通</span>
      </div>
      <p v-if="matrixLoading" class="muted">加载中…</p>
      <div v-else-if="matrix.columns.length === 0" class="muted">暂无模块</div>
      <div v-else class="matrix-wrap">
        <table class="matrix">
          <thead>
            <tr>
              <th class="sticky-user">用户</th>
              <th class="col-level">等级</th>
              <th
                v-for="col in matrix.columns"
                :key="'h-' + col.key"
                :class="['col-mod', 'state-' + col.state]"
                :title="col.key + ' · state=' + col.state + (col.admin_only ? ' · 仅管理员' : '') + ' · 显式开通 ' + col.explicit_users + ' 人'"
              >
                <span class="col-title">{{ col.title }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in matrix.rows" :key="row.username">
              <th class="sticky-user">
                {{ row.username }}
                <small v-if="row.is_admin" class="tag tag-admin">管理员</small>
              </th>
              <td class="col-level muted">{{ row.service_level || '—' }}</td>
              <td
                v-for="col in matrix.columns"
                :key="row.username + '-' + col.key"
                :class="['cell', cellClass(row, col)]"
                :title="cellTitle(row, col)"
                @click="toggleCell(row, col)"
              >
                <span v-if="cellMark(row, col) === 'granted'">✓</span>
                <span v-else-if="cellMark(row, col) === 'admin'" class="dot admin-dot" title="管理员全开">◼</span>
                <span v-else-if="cellMark(row, col) === 'default'" class="dot">●</span>
                <span v-else-if="cellMark(row, col) === 'quota'" class="dot quota-dot">●</span>
                <span v-else class="plus">+</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint">
        格子含义：灰点 = default 全员可见；黄点 = quota 全员可用（悬停看本周用量）；✓ = 显式开通，再点取消；
        + = 未开通，点一下开通；◼ = 管理员在运行时全开。default / quota / 管理员格子不可改，要改请到「模块设置」改模块状态。
      </p>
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
              <button class="btn btn-success" @click="decide(req, 'approved')">批准</button>
              <button class="btn btn-danger" @click="decide(req, 'rejected')">拒绝</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

  </div>
</template>

<script>
import { ref, onMounted } from 'vue'
import request from '../utils/request'

function extractErrorMessage(err) {
  const data = err.response?.data
  if (data && typeof data === 'object') return data.detail || data.message || '请求失败'
  if (typeof data === 'string' && data.length <= 100) return data
  return err.message || '请求失败'
}

// 请求器与内置 window 并存时改名，避免 setup 里 request 被 await 调用遮蔽歧义。
const http = request

export default {
  name: 'AdminModuleGrants',
  setup() {
    const modules = ref([])
    const pending = ref([])
    const grantUsername = ref('')
    const grantModule = ref('')
    const busy = ref(false)
    const matrix = ref({ rows: [], columns: [], truncated: false })
    const matrixSearch = ref('')
    const includeClosed = ref(false)
    const matrixLoading = ref(false)
    const errorMessage = ref('')
    const resultMessage = ref('')

    // 误点一次就会改线上权限，所有写入前都确认一次。
    // 撤销类给明显提示；开通类说明立即生效。
    function confirmChange({ username, moduleKey, granted }) {
      const title = moduleTitle(moduleKey)
      const action = granted ? '开通' : '取消'
      const warn = granted
        ? `确认给「${username}」${action}「${title}」？\n立即生效，该用户下次打开页面即可访问。`
        : `确认取消「${username}」的「${title}」？\n立即生效，该用户将失去对该模块的访问。`
      return window.confirm(warn)
    }

    function moduleTitle(key) {
      return modules.value.find(m => m.key === key)?.title || key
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
      const data = await http({ method: 'get', url: '/admin/modules' })
      modules.value = data.modules || []
    }

    async function loadPending() {
      const data = await http({
        method: 'get',
        url: '/admin/module-requests',
        params: { status: 'pending' },
      })
      pending.value = data.requests || []
    }

    async function reloadAll() {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await loadModules()
        await loadPending()
        await loadMatrix()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function grantFor(username, granted, moduleKey) {
      const key = moduleKey
      if (!username || !key) return
      if (!confirmChange({ username, moduleKey: key, granted })) return
      busy.value = true
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await http({
          method: 'put',
          url: `/admin/entitlements/user/${encodeURIComponent(username)}`,
          data: { module_key: key, granted },
        })
        resultMessage.value = `${username} · ${moduleTitle(key)} 已${granted ? '开通' : '撤销'}`
        await loadMatrix()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busy.value = false
      }
    }

    async function grant(granted) {
      await grantFor(grantUsername.value, granted, grantModule.value)
    }

    async function decide(req, status) {
      const verb = status === 'approved' ? '批准' : '拒绝'
      const extra = status === 'approved' ? '\n批准后立即开通该模块。' : ''
      if (!window.confirm(`确认${verb}「${req.username || ''}」申请的「${moduleTitle(req.module_key)}」？${extra}`)) return
      await decideRequest(req._id, status)
    }

    async function decideRequest(requestId, status) {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await http({
          method: 'put',
          url: `/admin/module-requests/${requestId}`,
          data: { status },
        })
        resultMessage.value = status === 'approved' ? '已批准' : '已拒绝'
        await reloadAll()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function loadMatrix() {
      matrixLoading.value = true
      errorMessage.value = ''
      try {
        const data = await http({
          method: 'get',
          url: '/admin/entitlements/matrix',
          params: { search: matrixSearch.value || '', include_closed: includeClosed.value },
        })
        matrix.value = {
          rows: data.rows || [],
          columns: data.columns || [],
          truncated: !!data.truncated,
        }
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      } finally {
        matrixLoading.value = false
      }
    }

    function cellMark(row, col) {
      return (row.cells && row.cells[col.key] && row.cells[col.key].mark) || ''
    }

    function cellClass(row, col) {
      const mark = cellMark(row, col)
      if (mark === 'granted') return 'c-granted'
      if (mark === 'admin') return 'c-admin'
      if (mark === 'default') return 'c-default'
      if (mark === 'quota') return 'c-quota'
      return 'c-off'
    }

    function cellTitle(row, col) {
      const mark = cellMark(row, col)
      const used = row.cells?.[col.key]?.used
      const usage = used !== undefined ? ` · 本周已用 ${used}` : ''
      if (mark === 'granted') return `${col.title}：显式开通，点击取消${usage}`
      if (mark) return `${col.title}：${col.state === 'quota' ? 'quota 全员可用' : 'default 全员可见'}${usage}`
      return `${col.title}：未开通，点击开通`
    }

    async function toggleCell(row, col) {
      const mark = cellMark(row, col)
      if (mark === 'granted' || mark === '') {
        // 只有显式开通/未开通的格子可改
        await setCell(row, col, mark !== 'granted')
      }
    }

    async function setCell(row, col, granted) {
      if (!confirmChange({ username: row.username, moduleKey: col.key, granted })) return
      // 乐观更新
      const prev = JSON.parse(JSON.stringify(row.cells || {}))
      if (granted) row.cells = { ...row.cells, [col.key]: { mark: 'granted', revocable: true } }
      else {
        const next = { ...row.cells }
        delete next[col.key]
        row.cells = next
      }
      busy.value = true
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await http({
          method: 'put',
          url: `/admin/entitlements/user/${encodeURIComponent(row.username)}`,
          data: { module_key: col.key, granted },
        })
        resultMessage.value = `${row.username} · ${col.title} 已${granted ? '开通' : '取消'}`
        await loadMatrix()
      } catch (err) {
        row.cells = prev
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busy.value = false
      }
    }

    onMounted(reloadAll)

    return {
      modules, pending, grantUsername, grantModule, busy,
      errorMessage, resultMessage,
      matrix, matrixSearch, includeClosed, matrixLoading,
      moduleTitle, formatTime,
      loadMatrix, cellMark, cellClass, cellTitle, toggleCell,
      reloadAll, grant, decide,
    }
  },
}
</script>

<style scoped>
.module-grants { padding: 4px; }
.grants-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.block { margin-bottom: 24px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.input, .select { padding: 4px 8px; border: 1px solid #dcdfe6; border-radius: 4px; }
.result { margin: 8px 0; padding: 6px 10px; border-radius: 4px; }
.result.success { background: #e8f5e9; color: #2e7d32; }
.result.error { background: #ffebee; color: #c62828; }
.muted { color: #888; }
.table.slim td { vertical-align: top; }
.col-user { min-width: 110px; }
.checkline { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; }
.pager { display: flex; gap: 12px; align-items: center; margin-top: 8px; }
.tag { display: inline-block; padding: 0 6px; border-radius: 3px; background: #eceff1; font-size: 12px; }
.tag-admin { background: #e3f2fd; color: #1565c0; }
.chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 12px; font-size: 12px; background: #eceff1; border: 1px solid transparent; }
.chip-granted { background: #e8f5e9; border-color: #a5d6a7; }
.perm-note { font-size: 12px; margin: -8px 0 20px; }
.perm-note code { background: #f5f5f5; padding: 0 3px; border-radius: 3px; }
.chip-default { background: #eceff1; }
.chip-quota { background: #fff8e1; border-color: #ffe082; }
.chip-admin { background: #e3f2fd; border-color: #90caf9; }
.matrix-wrap { overflow: auto; max-height: 62vh; border: 1px solid #e2e8f0; border-radius: 6px; margin-top: 8px; }
.matrix { border-collapse: separate; border-spacing: 0; font-size: 12px; }
.matrix th, .matrix td { border-bottom: 1px solid #eef2f7; border-right: 1px solid #eef2f7; padding: 0; }
.matrix thead th { position: sticky; top: 0; z-index: 2; background: #f8fafc; vertical-align: bottom; }
.sticky-user { position: sticky; left: 0; z-index: 3; background: #fff; text-align: left; padding: 4px 8px !important; min-width: 120px; white-space: nowrap; }
thead .sticky-user { z-index: 4; background: #f8fafc; }
.col-level { padding: 4px 8px !important; white-space: nowrap; }
.col-mod { writing-mode: vertical-rl; padding: 8px 2px !important; white-space: nowrap; max-height: 140px; font-weight: 500; text-orientation: mixed; }
.col-mod.state-closed { color: #b91c1c; }
.col-mod.state-subscribable { color: #1d4ed8; }
.col-title { display: inline-block; max-height: 130px; overflow: hidden; text-overflow: ellipsis; }
.cell { width: 30px; height: 26px; text-align: center; cursor: pointer; user-select: none; }
.cell:hover { outline: 2px solid #93c5fd; outline-offset: -2px; }
.c-default { background: #eceff1; color: #78909c; cursor: default; }
.c-quota { background: #fff8e1; color: #f59e0b; cursor: default; }
.c-granted { background: #e8f5e9; color: #2e7d32; font-weight: 700; }
.c-admin { background: #e3f2fd; color: #1565c0; cursor: default; }
.c-off { background: #fff; color: #cbd5e1; }
.c-off:hover { background: #eff6ff; color: #1d4ed8; }
.plus { font-weight: 700; }
.dot { font-size: 10px; }
.quota-dot { color: #f59e0b; }
.admin-dot { font-size: 11px; }
</style>
