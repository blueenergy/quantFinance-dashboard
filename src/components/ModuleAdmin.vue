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

    <!-- 用户权限总览 -->
    <div class="block">
      <h4>用户权限总览</h4>
      <div class="grant-row">
        <input v-model="userSearch" class="input" placeholder="搜索用户名" @keyup.enter="reloadUsers(1)" />
        <label class="checkline">
          <input v-model="baseOnly" type="checkbox" @change="reloadUsers(1)" />
          只看无额外授权
        </label>
        <button class="btn" :disabled="usersLoading" @click="reloadUsers(1)">🔍 查询</button>
        <button class="btn" :disabled="usersLoading" @click="expandAll(false)">全部收起</button>
        <button class="btn" :disabled="usersLoading" @click="expandAll(true)">全部展开</button>
        <span class="muted">
          共 {{ userTotal }} 人 · 模块目录 {{ userModulesTotal }} 个
        </span>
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
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u.username">
            <td class="col-user">
              <strong>{{ u.username }}</strong><br>
              <small class="muted">{{ u.service_level || '—' }}</small>
            </td>
            <td>
              <span v-if="u.is_admin" class="tag tag-admin">管理员</span>
              <span v-else class="tag">用户</span>
            </td>
            <td>
              <span :title="grantedTitle(u)">{{ u.granted_count }} 个</span>
            </td>
            <td>
              <span v-if="u.is_admin" title="管理员可访问除 closed 外全部模块">全部（{{ u.effective_count }}）</span>
              <span v-else>{{ u.effective_count }} 个</span>
            </td>
            <td>
              <button class="btn btn-link" @click="toggleUser(u.username)">
                {{ expanded[u.username] ? '收起' : '查看' }}
              </button>
            </td>
            <td>
              <button class="btn" @click="quickToggleUser(u.username)">编辑</button>
            </td>
          </tr>
          <tr v-if="users.length === 0">
            <td colspan="6" class="muted">没有符合条件的用户</td>
          </tr>
        </tbody>
      </table>
      <div v-if="userTotalPages > 1" class="pager">
        <button class="btn" :disabled="userPage <= 1 || usersLoading" @click="reloadUsers(userPage - 1)">上一页</button>
        <span class="muted">第 {{ userPage }} / {{ userTotalPages }} 页</span>
        <button class="btn" :disabled="userPage >= userTotalPages || usersLoading" @click="reloadUsers(userPage + 1)">下一页</button>
      </div>

      <!-- 展开后的明细 -->
      <div v-for="u in users" :key="'detail-' + u.username" v-show="expanded[u.username]" class="detail">
        <div class="detail-head">
          <strong>{{ u.username }}</strong>
          <span class="muted">· 生效模块 {{ u.effective_count }} 个</span>
          <span class="spacer"></span>
          <input v-model="detailGrantModule[u.username]" class="select" list="module-options" placeholder="选择模块" />
          <button class="btn btn-primary" :disabled="!detailGrantModule[u.username]" @click="grantFor(u.username, true)">开通</button>
          <button class="btn btn-danger" :disabled="!detailGrantModule[u.username]" @click="grantFor(u.username, false)">撤销</button>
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
        <div v-if="u.granted.length" class="granted-line">
          <strong>显式开通（users.entitlements）：</strong>
          <span
            v-for="m in u.granted"
            :key="'gr-' + u.username + '-' + m.key"
            :class="['chip', m.state === 'closed' || m.state === 'unknown' ? 'chip-stale' : 'chip-granted']"
            :title="m.key + ' · state=' + m.state"
          >
            {{ m.title }}<small v-if="m.state !== 'subscribable'">（{{ m.state }}）</small>
            <button class="chip-x" title="撤销" @click="grantFor(u.username, false, m.key)">×</button>
          </span>
        </div>
        <p v-else class="muted">没有额外显式开通，只有默认可见模块。</p>
      </div>
    </div>

    <datalist id="module-options">
      <option v-for="mod in modules" :key="'opt-' + mod.key" :value="mod.key">{{ mod.title }}</option>
    </datalist>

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
    const users = ref([])
    const userSearch = ref('')
    const baseOnly = ref(false)
    const userPage = ref(1)
    const userPageSize = 50
    const userTotal = ref(0)
    const userTotalPages = ref(1)
    const userModulesTotal = ref(0)
    const usersLoading = ref(false)
    const expanded = ref({})
    const detailGrantModule = ref({})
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
        userModulesTotal.value = data.total_modules || 0
        const pg = data.pagination || {}
        userPage.value = pg.page || page
        userTotal.value = pg.total || 0
        userTotalPages.value = pg.total_pages || 1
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

    function toggleUser(username) {
      expanded.value = { ...expanded.value, [username]: !expanded.value[username] }
    }

    function expandAll(open) {
      const next = {}
      for (const u of users.value) next[u.username] = open
      expanded.value = next
    }

    function grantedTitle(u) {
      if (!u.granted || u.granted.length === 0) return '无额外授权'
      return u.granted.map(m => m.title).join('、')
    }

    function quickToggleUser(username) {
      expanded.value = { ...expanded.value, [username]: true }
      if (!detailGrantModule.value[username]) {
        detailGrantModule.value = { ...detailGrantModule.value, [username]: '' }
      }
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

    async function reload() {
      errorMessage.value = ''
      try {
        await loadModules()
        await loadPending()
        await loadUsers(1)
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
      users, userSearch, baseOnly, userPage, userTotal, userTotalPages,
      userModulesTotal, usersLoading, expanded, detailGrantModule,
      moduleTitle, periodLabel, formatTime,
      reload, reloadUsers, toggleUser, expandAll, grantedTitle,
      quickToggleUser, grantFor,
      decide, updateModule, grant,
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
.table.slim td { vertical-align: top; }
.col-user { min-width: 110px; }
.checkline { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; }
.pager { display: flex; gap: 12px; align-items: center; margin-top: 8px; }
.btn-link { background: none; border: none; color: #1565c0; cursor: pointer; padding: 0; }
.tag { display: inline-block; padding: 0 6px; border-radius: 3px; background: #eceff1; font-size: 12px; }
.tag-admin { background: #e3f2fd; color: #1565c0; }
.detail { margin: 8px 0 16px; padding: 10px 12px; border: 1px solid #e0e0e0; border-radius: 6px; background: #fafafa; }
.detail-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.detail-head .spacer { flex: 1; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 12px; font-size: 12px; background: #eceff1; border: 1px solid transparent; }
.chip small { color: #666; font-size: 11px; }
.chip-granted { background: #e8f5e9; border-color: #a5d6a7; }
.chip-default { background: #eceff1; }
.chip-quota { background: #fff8e1; border-color: #ffe082; }
.chip-admin { background: #e3f2fd; border-color: #90caf9; }
.chip-stale { background: #ffebee; border-color: #ef9a9a; }
.chip-x { background: none; border: none; color: #c62828; cursor: pointer; padding: 0 0 0 2px; line-height: 1; }
.granted-line { margin-top: 8px; font-size: 12px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
</style>
