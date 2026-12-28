<template>
  <div class="module-grants">
    <div class="grants-header">
      <span class="muted">
        共 {{ userTotal }} 人 · 模块目录 {{ totalModules }} 个（模块的可见性规则在「模块设置」里改）
      </span>
      <button class="btn" @click="reloadAll">🔄 刷新</button>
    </div>

    <div v-if="errorMessage" class="result error">{{ errorMessage }}</div>
    <div v-if="resultMessage" class="result success">{{ resultMessage }}</div>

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
              <button class="btn btn-success" @click="decide(req._id, 'approved')">批准</button>
              <button class="btn btn-danger" @click="decide(req._id, 'rejected')">拒绝</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 用户 × 模块 mapping -->
    <div class="block">
      <h4>用户 × 模块总览</h4>
      <div class="row">
        <input v-model="userSearch" class="input" placeholder="搜索用户名" @keyup.enter="reloadUsers(1)" >
        <label class="checkline">
          <input v-model="baseOnly" type="checkbox" @change="reloadUsers(1)" >
          只看无额外授权
        </label>
        <button class="btn" :disabled="usersLoading" @click="reloadUsers(1)">🔍 查询</button>
        <button class="btn" :disabled="usersLoading" @click="expandAll(false)">全部收起</button>
        <button class="btn" :disabled="usersLoading" @click="expandAll(true)">全部展开</button>
      </div>
      <p v-if="usersLoading" class="muted">加载中…</p>
      <table v-else class="table slim">
        <thead>
          <tr>
            <th class="col-user">用户</th>
            <th>角色</th>
            <th>显式授权</th>
            <th>可访问</th>
            <th>权限明细</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="u in users" :key="u.username">
            <tr>
              <td class="col-user">
                <strong>{{ u.username }}</strong><br>
                <small class="muted">{{ u.service_level || '—' }}</small>
              </td>
              <td>
                <span v-if="u.is_admin" class="tag tag-admin">管理员</span>
                <span v-else class="tag">用户</span>
              </td>
              <td>
                <div v-if="u.granted.length" class="mini-chips">
                  <span
                    v-for="m in u.granted"
                    :key="'int-gr-' + u.username + '-' + m.key"
                    :class="['chip', isStale(m) ? 'chip-stale' : 'chip-granted']"
                    :title="m.key + ' · state=' + m.state + ' · 点 × 撤销'"
                  >
                    {{ m.title }}
                    <button class="chip-x" title="撤销" @click="grantFor(u.username, false, m.key)">×</button>
                  </span>
                </div>
                <span v-else class="muted">无</span>
              </td>
              <td>
                <span v-if="u.is_admin" title="管理员可访问除 closed 外全部模块">全部（{{ u.effective_count }}）</span>
                <span v-else>{{ u.effective_count }} 个</span>
              </td>
              <td>
                <button class="btn btn-link" @click="toggleUser(u.username)">
                  {{ expanded[u.username] ? '收起' : '展开生效模块' }}
                </button>
              </td>
            </tr>
            <tr v-show="expanded[u.username]" class="detail-row">
              <td colspan="5">
                <div class="detail">
                  <div class="detail-head">
                    <strong>{{ u.username }}</strong>
                    <span class="muted">· 生效模块 {{ u.effective_count }} 个</span>
                    <span class="spacer"></span>
                    <input v-model="detailGrantModule[u.username]" class="select" list="module-options" placeholder="选择模块" >
                    <button class="btn btn-primary" :disabled="!detailGrantModule[u.username]" @click="grantFor(u.username, true)">开通</button>
                  </div>
                  <div class="chips">
                    <span v-if="u.is_admin" class="chip chip-admin">
                      <strong>全部开放模块</strong>
                      <small>管理员在运行时额外获得全部非 closed 模块</small>
                    </span>
                    <span
                      v-for="m in u.effective"
                      :key="'eff-' + u.username + '-' + m.key"
                      :class="['chip', m.via === 'granted' ? 'chip-granted' : 'chip-' + m.state]"
                      :title="m.key + ' · state=' + m.state + (m.via === 'granted' ? ' · 显式开通' : '')"
                    >
                      {{ m.title }}
                      <small v-if="m.via === 'granted'">显式</small>
                    </span>
                  </div>
                  <div class="legend">
                    <span class="chip chip-granted">显式开通</span>
                    <span class="chip chip-default">default</span>
                    <span class="chip chip-quota">quota</span>
                    <span class="chip chip-admin">管理员全开</span>
                    <span class="chip chip-stale">失效（closed/未知 key）</span>
                  </div>
                </div>
              </td>
            </tr>
          </template>
          <tr v-if="users.length === 0">
            <td colspan="5" class="muted">没有符合条件的用户</td>
          </tr>
        </tbody>
      </table>
      <div v-if="userTotalPages > 1" class="pager">
        <button class="btn" :disabled="userPage <= 1 || usersLoading" @click="reloadUsers(userPage - 1)">上一页</button>
        <span class="muted">第 {{ userPage }} / {{ userTotalPages }} 页</span>
        <button class="btn" :disabled="userPage >= userTotalPages || usersLoading" @click="reloadUsers(userPage + 1)">下一页</button>
      </div>
    </div>

    <datalist id="module-options">
      <option v-for="mod in modules" :key="'opt-' + mod.key" :value="mod.key">{{ mod.title }}</option>
    </datalist>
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

export default {
  name: 'AdminModuleGrants',
  setup() {
    const modules = ref([])
    const pending = ref([])
    const totalModules = ref(0)
    const grantUsername = ref('')
    const grantModule = ref('')
    const users = ref([])
    const userSearch = ref('')
    const baseOnly = ref(false)
    const userPage = ref(1)
    const userPageSize = 50
    const userTotal = ref(0)
    const userTotalPages = ref(1)
    const usersLoading = ref(false)
    const expanded = ref({})
    const detailGrantModule = ref({})
    const busy = ref(false)
    const matrix = ref({ rows: [], columns: [], truncated: false })
    const matrixSearch = ref('')
    const includeClosed = ref(false)
    const matrixLoading = ref(false)
    const errorMessage = ref('')
    const resultMessage = ref('')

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

    function isStale(m) {
      return m.state === 'closed' || m.state === 'unknown'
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

    async function loadUsers(page = userPage.value) {
      usersLoading.value = true
      try {
        const data = await request({
          method: 'get',
          url: '/admin/entitlements/users',
          params: {
            page,
            page_size: userPageSize,
            search: userSearch.value || '',
            base_only: baseOnly.value,
          },
        })
        users.value = data.users || []
        totalModules.value = data.total_modules || 0
        const pg = data.pagination || {}
        userPage.value = pg.page || page
        userTotal.value = pg.total || 0
        userTotalPages.value = pg.total_pages || 1
        // 未展开的用户默认保持收起
        const next = {}
        for (const u of users.value) next[u.username] = !!expanded.value[u.username]
        expanded.value = next
      } finally {
        usersLoading.value = false
      }
    }

    async function reloadUsers(page = 1) {
      errorMessage.value = ''
      try {
        await loadUsers(page)
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function reloadAll() {
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await loadModules()
        await loadPending()
        await loadUsers(1)
        await loadMatrix()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    function toggleUser(username) {
      expanded.value = { ...expanded.value, [username]: !expanded.value[username] }
    }

    function expandAll(open) {
      const next = {}
      for (const u of users.value) next[u.username] = open
      expanded.value = next
    }

    async function grantFor(username, granted, moduleKey) {
      const key = moduleKey || detailGrantModule.value[username]
      if (!username || !key) return
      busy.value = true
      errorMessage.value = ''
      resultMessage.value = ''
      try {
        await request({
          method: 'put',
          url: `/admin/entitlements/user/${encodeURIComponent(username)}`,
          data: { module_key: key, granted },
        })
        resultMessage.value = `${username} · ${moduleTitle(key)} 已${granted ? '开通' : '撤销'}`
        await loadUsers()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busy.value = false
      }
    }

    async function grant(granted) {
      await grantFor(grantUsername.value, granted, grantModule.value)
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
        await reloadAll()
      } catch (err) {
        errorMessage.value = extractErrorMessage(err)
      }
    }

    async function loadMatrix() {
      matrixLoading.value = true
      errorMessage.value = ''
      try {
        const data = await request({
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
        await request({
          method: 'put',
          url: `/admin/entitlements/user/${encodeURIComponent(row.username)}`,
          data: { module_key: col.key, granted },
        })
        resultMessage.value = `${row.username} · ${col.title} 已${granted ? '开通' : '取消'}`
        await loadMatrix()
        await loadUsers()
      } catch (err) {
        row.cells = prev
        errorMessage.value = extractErrorMessage(err)
      } finally {
        busy.value = false
      }
    }

    onMounted(reloadAll)

    return {
      modules, pending, totalModules, grantUsername, grantModule,
      users, userSearch, baseOnly, userPage, userTotal, userTotalPages,
      usersLoading, expanded, detailGrantModule, busy,
      errorMessage, resultMessage,
      matrix, matrixSearch, includeClosed, matrixLoading,
      moduleTitle, formatTime, isStale,
      loadMatrix, cellMark, cellClass, cellTitle, toggleCell,
      reloadAll, reloadUsers, toggleUser, expandAll, grantFor, grant, decide,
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
.btn-link { background: none; border: none; color: #1565c0; cursor: pointer; padding: 0; }
.tag { display: inline-block; padding: 0 6px; border-radius: 3px; background: #eceff1; font-size: 12px; }
.tag-admin { background: #e3f2fd; color: #1565c0; }
.mini-chips { display: flex; flex-wrap: wrap; gap: 4px; max-width: 360px; }
.detail-row > td { padding: 0 0 8px; }
.detail { padding: 10px 12px; border: 1px solid #e0e0e0; border-radius: 6px; background: #fafafa; }
.detail-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.detail-head .spacer { flex: 1; }
.chips, .legend { display: flex; flex-wrap: wrap; gap: 6px; }
.legend { margin-top: 8px; font-size: 11px; opacity: 0.9; }
.chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 12px; font-size: 12px; background: #eceff1; border: 1px solid transparent; }
.chip small { color: #666; font-size: 11px; }
.chip-granted { background: #e8f5e9; border-color: #a5d6a7; }
.chip-default { background: #eceff1; }
.chip-quota { background: #fff8e1; border-color: #ffe082; }
.chip-admin { background: #e3f2fd; border-color: #90caf9; }
.chip-stale { background: #ffebee; border-color: #ef9a9a; }
.chip-x { background: none; border: none; color: #c62828; cursor: pointer; padding: 0 0 0 2px; line-height: 1; }
.matrix-wrap { overflow: auto; max-height: 62vh; border: 1px solid #e2e8f0; border-radius: 6px; margin-top: 8px; }
.matrix { border-collapse: separate; border-spacing: 0; font-size: 12px; }
.matrix th, .matrix td { border-bottom: 1px solid #eef2f7; border-right: 1px solid #eef2f7; padding: 0; }
.matrix thead th { position: sticky; top: 0; z-index: 2; background: #f8fafc; vertical-align: bottom; }
.sticky-user { position: sticky; left: 0; z-index: 3; background: #fff; text-align: left; padding: 4px 8px !important; min-width: 120px; white-space: nowrap; }
thead .sticky-user { z-index: 4; background: #f8fafc; }
.col-level { padding: 4px 8px !important; white-space: nowrap; }
.col-mod { writing-mode: vertical-rl; transform: rotate(180deg); padding: 8px 2px !important; white-space: nowrap; max-height: 140px; font-weight: 500; }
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
