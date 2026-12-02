<template>
  <div class="admin-dashboard">
    <!-- 管理员导航 -->
    <div class="admin-nav">
      <h2>🛠️ 管理员控制台</h2>
      <div class="nav-buttons">
        <button 
          v-for="tab in tabs" 
          :key="tab.id"
          @click="switchTab(tab.id)"
          :class="['nav-btn', { active: activeTab === tab.id }]"
        >
          {{ tab.icon }} {{ tab.name }}
        </button>
      </div>
    </div>

    <!-- 统计概览 -->
    <div v-if="activeTab === 'overview'" class="overview-section">
      <h3>系统概览</h3>
      <div class="stats-grid" v-if="statistics">
        <div class="stat-card">
          <div class="stat-content">
            <div class="stat-number">{{ statistics.users.total }}</div>
            <div class="stat-label">总用户数</div>
            <div class="stat-detail">今日新增: {{ statistics.users.today_new }}</div>
          </div>
        </div>
        
        <div class="stat-card">
          <div class="stat-content">
            <div class="stat-number">{{ statistics.users.active }}</div>
            <div class="stat-label">活跃用户</div>
            <div class="stat-detail">管理员: {{ statistics.users.admin }}</div>
          </div>
        </div>
        
        <div class="stat-card">
          <div class="stat-content">
            <div class="stat-number">{{ statistics.logins.successful }}</div>
            <div class="stat-label">成功登录</div>
            <div class="stat-detail">今日: {{ statistics.logins.today_successful }}</div>
          </div>
        </div>
        
        <div class="stat-card">
          <div class="stat-content">
            <div class="stat-number">{{ statistics.logins.failed }}</div>
            <div class="stat-label">失败登录</div>
            <div class="stat-detail">总计: {{ statistics.logins.total }}</div>
          </div>
        </div>
      </div>

      <!-- 登录趋势图 -->
      <div class="trend-chart" v-if="statistics && statistics.trends">
        <h4>📈 近7天登录趋势</h4>
        <div class="chart-container">
          <div 
            v-for="day in statistics.trends.daily_logins" 
            :key="day.date"
            class="chart-bar"
            :style="{ height: `${(day.count / maxLoginCount) * 100}%` }"
          >
            <div class="bar-label">{{ day.date.split('-')[2] }}</div>
            <div class="bar-value">{{ day.count }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 数据采集监控 -->
    <div v-if="activeTab === 'data-collection'" class="data-collection-section">
      <DataCollectionMonitor />
    </div>

    <!-- 数据脉搏：数据合约与评分自查 -->
    <div v-if="activeTab === 'data-pulse'" class="data-pulse-section">
      <DataPulse />
    </div>

    <!-- Worker 节点监控 -->
    <div v-if="activeTab === 'worker-nodes'" class="worker-nodes-section">
      <WorkerNodesMonitor />
    </div>

    <!-- Worker 组监控 -->
    <div v-if="activeTab === 'worker-groups'" class="worker-groups-section">
      <WorkerGroupsMonitor />
    </div>

    <!-- 系统定时任务管理 -->
    <div v-if="activeTab === 'sys-tasks'" class="sys-tasks-section">
      <ScheduleManagement />
    </div>

    <!-- 用户管理 -->
    <div v-if="activeTab === 'users'" class="users-section">
      <div class="section-header">
        <h3>👥 用户管理</h3>
        <div class="search-bar">
          <input
            v-model="userSearch"
            @input="searchUsers"
            placeholder="搜索用户名、邮箱或姓名..."
            class="search-input"
          >
          <button @click="sendBulkReminder" class="btn-base btn-gradient-blue" style="margin-left:10px;white-space:nowrap">
            📧 批量提醒未登录用户
          </button>
        </div>
      </div>
      <div v-if="reminderResult" class="reminder-result" :class="reminderResult.success ? 'reminder-ok' : 'reminder-err'">
        {{ reminderResult.message }}
        <span v-if="reminderResult.data && reminderResult.data.failed > 0" style="margin-left:8px;font-size:12px;opacity:0.8">
          （{{ reminderResult.data.failed }} 封失败：{{ reminderResult.data.failed_users.map(u => u.username).join('、') }}）
        </span>
        <button @click="reminderResult = null" style="margin-left:10px;background:none;border:none;cursor:pointer;font-size:14px">✕</button>
      </div>
      <UsersTable
        :users="users"
        :current-user="currentUser"
        :format-date="formatDate"
        @toggle-status="toggleUserStatus"
        @view-detail="viewUserDetail"
        @send-reminder="sendUserReminder"
      />
      <Pagination v-if="usersPagination" :page="usersPagination.page" :total-pages="usersPagination.total_pages" @change="loadUsers" />
    </div>

    <!-- 券商配置 -->
    <div v-if="activeTab === 'brokers'" class="brokers-section">
      <div class="section-header">
        <h3>🏦 券商配置</h3>
        <div class="broker-add-bar">
          <input
            v-model="newBrokerName"
            placeholder="新增券商名称，如 财通证券"
            class="search-input"
            style="max-width:320px"
            @keyup.enter="addBroker"
          >
          <label style="display:flex;align-items:center;gap:4px;font-size:13px;color:#555;">
            <input v-model="newBrokerQmtSupported" type="checkbox" />
            QMT 支持
          </label>
          <button
            class="btn-base btn-gradient-green btn-sm"
            :disabled="brokerSaving || !newBrokerName.trim()"
            @click="addBroker"
          >
            添加券商
          </button>
        </div>
      </div>
      <p class="broker-hint">这里维护「证券账户 → 券商」下拉选项。停用后新账户不再能选择，但已存在的账户不受影响。</p>
      <div v-if="brokers.length === 0" class="empty-msg">暂无券商选项，请先添加</div>
      <table v-else class="broker-table">
        <thead>
          <tr>
            <th>券商名称</th>
            <th>状态</th>
            <th>QMT 支持</th>
            <th>排序</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="broker in brokers" :key="broker.id">
            <td>{{ broker.name }}</td>
            <td>
              <span :class="broker.enabled ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ broker.enabled ? '启用' : '停用' }}
              </span>
            </td>
            <td>
              <button
                class="btn-base btn-sm"
                :class="broker.qmt_supported ? 'btn-gradient-green' : 'btn-gradient-gray'"
                @click="toggleBrokerQmt(broker)"
              >
                {{ broker.qmt_supported ? 'QMT 支持' : '未接入' }}
              </button>
            </td>
            <td>{{ broker.sort_order }}</td>
            <td>
              <button
                class="btn-base btn-sm"
                :class="broker.enabled ? 'btn-gradient-red' : 'btn-gradient-green'"
                @click="toggleBroker(broker)"
              >
                {{ broker.enabled ? '停用' : '启用' }}
              </button>
              <button
                class="btn-base btn-sm btn-gradient-gray"
                style="margin-left:6px"
                @click="deleteBroker(broker)"
              >
                删除
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 交易实例 -->
    <div v-if="activeTab === 'trader-instances'" class="trader-instances-section">
      <div class="section-header">
        <h3>🧩 交易实例</h3>
        <button class="btn-base btn-gradient-blue btn-sm" @click="loadTraderInstances">刷新</button>
      </div>
      <p class="broker-hint">
        期望运行 = 接收实盘信号 + 自动托管 + QMT 映射完整。host reconciler 每分钟对齐，
        交易时段内异常会发钉钉告警（同一账户 30 分钟一次）。
      </p>
      <div v-if="traderInstances.length === 0" class="empty-msg">暂无真实证券账户</div>
      <table v-else class="broker-table">
        <thead>
          <tr>
            <th>用户</th>
            <th>账户</th>
            <th>券商</th>
            <th>实盘信号</th>
            <th>自动托管</th>
            <th>映射</th>
            <th>期望</th>
            <th>容器</th>
            <th>状态</th>
            <th>账户同步</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in traderInstances" :key="row.id">
            <td>{{ row.username || row.user_id }}</td>
            <td>{{ row.account_id }}</td>
            <td>{{ row.broker }}</td>
            <td>{{ row.live_trading_enabled ? '已开启' : '关闭' }}</td>
            <td>{{ row.auto_manage ? '是' : '否' }}</td>
            <td>
              <span :class="row.mapping_complete ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ row.mapping_complete ? '完整' : '缺失' }}
              </span>
            </td>
            <td>{{ row.desired_running ? '运行' : '停止' }}</td>
            <td class="muted">{{ row.trader_container_name || '-' }}</td>
            <td>
              <span :class="row.health === 'ok' ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ traderHealthText(row.health) }}
              </span>
              <div class="muted" style="font-size:12px">{{ row.health_reason || '' }}</div>
            </td>
            <td class="muted">{{ formatTs(row.account_synced_at) }}</td>
            <td>
              <button class="btn-base btn-gradient-blue btn-sm" @click="openExecutorDialog(row)">
                配置实例
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="section-header" style="margin-top:28px">
        <h3>QMT 客户端</h3>
      </div>
      <p class="broker-hint">
        登记 host 上各 QMT 客户端的 bqbox 根目录；配置实例时直接选择，无需手输路径。
      </p>
      <div class="broker-add-bar" style="margin-bottom:10px">
        <input v-model="newQmtClient.name" placeholder="名称，如 国金证券-实盘" class="search-input" style="max-width:200px" />
        <input v-model="newQmtClient.broker" placeholder="券商，如 国金证券" class="search-input" style="max-width:160px" />
        <input v-model="newQmtClient.mailbox_root" placeholder="/mnt/.../bin.x64/bqbox" class="search-input" style="max-width:360px" />
        <button
          class="btn-base btn-gradient-green btn-sm"
          :disabled="qmtClientsLoading || !newQmtClient.name || !newQmtClient.broker || !newQmtClient.mailbox_root"
          @click="addQmtClient"
        >
          添加客户端
        </button>
      </div>
      <div v-if="qmtClients.length === 0" class="empty-msg">暂无 QMT 客户端</div>
      <table v-else class="broker-table">
        <thead>
          <tr><th>名称</th><th>券商</th><th>bqbox 根目录</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="client in qmtClients" :key="client.id">
            <td>{{ client.name }}</td>
            <td>{{ client.broker }}</td>
            <td class="muted">{{ client.mailbox_root }}</td>
            <td>{{ client.enabled ? '启用' : '停用' }}</td>
            <td>
              <button class="btn-base btn-sm btn-gradient-red" @click="deleteQmtClient(client)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <v-dialog v-model="executorDialog" max-width="560">
      <div class="executor-dialog">
        <h3>配置交易实例</h3>
        <p class="broker-hint">
          账户 {{ executorTarget?.account_id }}（{{ executorTarget?.broker }}）。
          映射完整且开启自动托管后，host reconciler 才会起停对应容器。
        </p>
        <div class="executor-form">
          <label>QMT 账户号<input v-model="executorForm.qmt_account_id" placeholder="如 8885156549" /></label>
          <label>
            QMT 客户端（自动填 mailbox）
            <select v-model="selectedExecutorClientId" @change="onExecutorClientChange">
              <option value="">自定义 / 未选择</option>
              <option v-for="client in executorClientOptions" :key="client.id" :value="client.id">
                {{ client.name }}（{{ client.broker }}）
              </option>
            </select>
          </label>
          <label>QMT mailbox 根目录<input v-model="executorForm.qmt_mailbox_root" placeholder="/mnt/d/.../bin.x64/bqbox" /></label>
          <label>Client ID<input v-model="executorForm.trader_client_id" placeholder="quant-trader-live" /></label>
          <label>容器名<input v-model="executorForm.trader_container_name" placeholder="quant-trader-live" /></label>
          <label class="executor-check">
            <input v-model="executorForm.auto_manage" type="checkbox" />
            自动托管（host reconciler 负责起停）
          </label>
        </div>
        <div class="executor-actions">
          <button class="btn-base btn-gradient-gray btn-sm" @click="executorDialog = false">取消</button>
          <button
            class="btn-base btn-gradient-green btn-sm"
            :disabled="executorSaving"
            @click="saveExecutorConfig"
          >
            保存
          </button>
        </div>
      </div>
    </v-dialog>

    <!-- 权限管理 -->
    <div v-if="activeTab === 'permissions'" class="permissions-section">
      <ModuleAdmin :current-user="currentUser" />
    </div>

    <!-- 登录日志 -->
    <div v-if="activeTab === 'logs'" class="logs-section">
      <div class="section-header">
        <h3>📋 登录日志</h3>
        <div class="log-filters">
          <label>
            <input
              v-model="showSuccessOnly"
              @change="loadLoginLogs(1)"
              type="checkbox"
            >
            仅显示成功登录
          </label>
        </div>
      </div>
      <LoginLogsTable :logs="loginLogs" :format-date="formatDate" :format-user-agent="formatUserAgent" />
      <Pagination v-if="logsPagination" :page="logsPagination.page" :total-pages="logsPagination.total_pages" @change="loadLoginLogs" />
    </div>

    <!-- 管理员操作日志 -->
    <div v-if="activeTab === 'admin-logs'" class="admin-logs-section">
      <div class="section-header">
        <h3>⚙️ 管理员操作日志</h3>
      </div>
      <AdminLogsTable :logs="adminLogs" :format-date="formatDate" />
    </div>

    <!-- 用户详情模态框 -->
    <UserDetailModal :user="selectedUser" :stats="selectedUserStats" :format-date="formatDate" @close="closeUserDetail" />

    <!-- 加载提示 -->
    <div v-if="loading" class="loading">
      <div class="loading-spinner"></div>
      <p>加载中...</p>
    </div>
  </div>
</template>

<script>
import request from '../utils/request'
import Pagination from './Pagination.vue'
import UsersTable from './UsersTable.vue'
import LoginLogsTable from './LoginLogsTable.vue'
import AdminLogsTable from './AdminLogsTable.vue'
import UserDetailModal from './UserDetailModal.vue'
import DataCollectionMonitor from './DataCollectionMonitor.vue'
import WorkerNodesMonitor from './WorkerNodesMonitor.vue'
import ModuleAdmin from './ModuleAdmin.vue'
import DataPulse from './DataPulse.vue'
import WorkerGroupsMonitor from './WorkerGroupsMonitor.vue'
import ScheduleManagement from './ScheduleManagement.vue'

export default {
  name: 'AdminDashboard',
  components: { 
    Pagination, 
    UsersTable, 
    LoginLogsTable, 
    AdminLogsTable, 
    UserDetailModal,
    DataCollectionMonitor,
    WorkerNodesMonitor,
    ModuleAdmin,
    DataPulse,
    WorkerGroupsMonitor,
    ScheduleManagement
  },
  props: {
    currentUser: Object
  },
  data() {
    return {
      activeTab: 'overview',
      loading: false,
      searchTimer: null,
      
      // 导航标签
      tabs: [
        { id: 'overview', name: '概览', icon: '📊' },
        { id: 'data-collection', name: '数据采集', icon: '📡' },
        { id: 'data-pulse', name: '数据脉搏', icon: '🛰️' },
        { id: 'worker-nodes', name: 'Worker节点', icon: '🖥️' },
        { id: 'worker-groups', name: 'Worker组', icon: '📦' },
        { id: 'sys-tasks', name: '后台任务调度', icon: '⏱️' },
        { id: 'users', name: '用户管理', icon: '👥' },
        { id: 'brokers', name: '券商配置', icon: '🏦' },
        { id: 'trader-instances', name: '交易实例', icon: '🧩' },
        { id: 'permissions', name: '模块与权限', icon: '🔐' },
        { id: 'logs', name: '登录日志', icon: '📋' },
        { id: 'admin-logs', name: '管理员日志', icon: '⚙️' }
      ],
      
      // 统计数据
      statistics: null,
      
      // 用户管理
      users: [],
      usersPagination: null,
      userSearch: '',
      selectedUser: null,
      selectedUserStats: null,

      // 券商配置
      brokers: [],
      newBrokerName: '',
      newBrokerQmtSupported: false,
      brokerSaving: false,

      // 交易实例
      traderInstances: [],
      executorDialog: false,
      executorSaving: false,
      executorTarget: null,
      executorForm: {
        qmt_account_id: '',
        qmt_mailbox_root: '',
        trader_client_id: '',
        trader_container_name: '',
        auto_manage: false,
      },
      qmtClients: [],
      newQmtClient: { name: '', broker: '', mailbox_root: '' },
      selectedExecutorClientId: '',

      qmtClientsLoading: false,
      
      // 登录日志
      loginLogs: [],
      logsPagination: null,
      showSuccessOnly: false,

      // 未登录提醒
      reminderResult: null,
      
      // 管理员日志
      adminLogs: [],
      adminLogsPagination: null
    }
  },
  computed: {
    executorClientOptions() {
      const broker = this.executorTarget?.broker
      return this.qmtClients.filter(
        (client) => client.enabled && (!broker || client.broker === broker)
      )
    },
    maxLoginCount() {
      if (!this.statistics?.trends?.daily_logins) return 1
      return Math.max(...this.statistics.trends.daily_logins.map(d => d.count)) || 1
    }
  },
  async mounted() {
    // 恢复上次的管理后台内部标签页
    const savedAdminTab = localStorage.getItem('adminDashboardTab')
    if (savedAdminTab && this.tabs.some(tab => tab.id === savedAdminTab)) {
      this.activeTab = savedAdminTab
      console.log('[AdminDashboard] 恢复管理后台标签页:', savedAdminTab)
    } else {
      // 如果没有保存的标签页，保存当前默认值
      localStorage.setItem('adminDashboardTab', this.activeTab)
      console.log('[AdminDashboard] 首次访问，保存默认标签页:', this.activeTab)
    }
    
    // 并行加载初始数据以降低首屏等待时间
    await Promise.all([
      this.loadStatistics(),
      this.loadUsers()
    ])
  },
  methods: {
    // 切换标签页
    switchTab(tabId) {
      this.activeTab = tabId
      localStorage.setItem('adminDashboardTab', tabId)
      console.log('[AdminDashboard] 切换标签页:', tabId, '已保存到localStorage')
    },
    // 通用 GET 请求助手：成功返回 data.data 部分，失败抛出错误
    async apiGet(url, params = {}) {
      const body = await request({ method: 'get', url, params })
      if (!body || body.success !== true) {
        const msg = body?.message || '请求失败'
        throw new Error(msg)
      }
      return body.data
    },
    // 加载统计数据
    async loadStatistics() {
      try {
        this.loading = true
        const data = await this.apiGet('/admin/statistics')
        this.statistics = data
      } catch (error) {
        console.error('加载统计数据失败:', error)
        alert(error.message || '加载统计数据失败')
      } finally {
        this.loading = false
      }
    },
    
    // 加载用户列表
    async loadUsers(page = 1) {
      try {
        this.loading = true
        const params = { page, page_size: 20 }
        if (this.userSearch) params.search = this.userSearch.trim()
        const data = await this.apiGet('/admin/users', params)
        this.users = data.users
        this.usersPagination = data.pagination
      } catch (error) {
        console.error('加载用户列表失败:', error)
        alert(error.message || '加载用户列表失败')
      } finally {
        this.loading = false
      }
    },
    
    // 搜索用户
    searchUsers() {
      // 输入防抖，减少频繁请求
      if (this.searchTimer) clearTimeout(this.searchTimer)
      this.searchTimer = setTimeout(() => {
        this.loadUsers(1)
      }, 300)
    },
    
    // 切换用户状态
    async toggleUserStatus(user) {
      if (user.username === this.currentUser?.username) {
        alert('不能禁用自己的账户')
        return
      }
      
      const action = user.is_active ? '禁用' : '激活'
      if (!confirm(`确定要${action}用户 ${user.username} 吗？`)) {
        return
      }
      
      try {
        this.loading = true
        const body = await request({
          method: 'put',
          url: `/admin/users/${user.id}/status`,
          data: { is_active: !user.is_active },
        })
        
        if (body.success) {
          alert(body.message)
          await this.loadUsers(this.usersPagination?.page || 1)
          await this.loadStatistics()
        }
      } catch (error) {
        console.error('更新用户状态失败:', error)
        alert('更新用户状态失败')
      } finally {
        this.loading = false
      }
    },
    
    // 查看用户详情
    async viewUserDetail(user) {
      try {
        this.loading = true
        const body = await request({ method: 'get', url: `/admin/users/${user.id}` })
        if (body.success) {
          this.selectedUser = body.data.user
          this.selectedUserStats = body.data.statistics
        }
      } catch (error) {
        console.error('获取用户详情失败:', error)
        alert('获取用户详情失败')
      } finally {
        this.loading = false
      }
    },
    
    // 关闭用户详情
    closeUserDetail() {
      this.selectedUser = null
      this.selectedUserStats = null
    },

    // 批量发送登录提醒
    async sendBulkReminder() {
      if (!confirm('将向所有已审批但从未登录过的用户发送登录提醒邮件，确定继续吗？')) return
      try {
        this.loading = true
        this.reminderResult = null
        const body = await request({ method: 'post', url: '/admin/users/notify-never-logged-in' })
        this.reminderResult = body
      } catch (error) {
        this.reminderResult = {
          success: false,
          message: error.response?.data?.detail || '批量提醒发送失败，请检查 SMTP 配置',
          data: null
        }
      } finally {
        this.loading = false
      }
    },

    // 单个用户发送登录提醒
    async sendUserReminder(user) {
      try {
        this.loading = true
        this.reminderResult = null
        const body = await request({ method: 'post', url: `/admin/users/${user.id}/send-reminder` })
        this.reminderResult = body
      } catch (error) {
        this.reminderResult = {
          success: false,
          message: error.response?.data?.detail || `向 ${user.username} 发送提醒失败`,
          data: null
        }
      } finally {
        this.loading = false
      }
    },
    
    // 加载登录日志
    async loadLoginLogs(page = 1) {
      try {
        this.loading = true
        const params = { page, page_size: 50, success_only: this.showSuccessOnly }
        const data = await this.apiGet('/admin/login-logs', params)
        this.loginLogs = data.logs
        this.logsPagination = data.pagination
      } catch (error) {
        console.error('加载登录日志失败:', error)
        alert(error.message || '加载登录日志失败')
      } finally {
        this.loading = false
      }
    },
    
    // 加载管理员日志
    async loadAdminLogs(page = 1) {
      try {
        this.loading = true
        const data = await this.apiGet('/admin/actions', { page, page_size: 50 })
        this.adminLogs = data.actions
        this.adminLogsPagination = data.pagination
      } catch (error) {
        console.error('加载管理员日志失败:', error)
        alert(error.message || '加载管理员日志失败')
      } finally {
        this.loading = false
      }
    },
    
    // 券商配置
    async loadBrokers() {
      try {
        this.brokers = await this.apiGet('/admin/brokers')
      } catch (error) {
        console.error('加载券商配置失败:', error)
        alert(error.message || '加载券商配置失败')
      }
    },

    async addBroker() {
      const name = this.newBrokerName.trim()
      if (!name) return
      this.brokerSaving = true
      try {
        const body = await request({
          method: 'post',
          url: '/admin/brokers',
          data: { name, qmt_supported: this.newBrokerQmtSupported },
        })
        if (!body || body.success !== true) throw new Error(body?.detail || '添加失败')
        this.newBrokerName = ''
        this.newBrokerQmtSupported = false
        await this.loadBrokers()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '添加券商失败')
      } finally {
        this.brokerSaving = false
      }
    },

    async toggleBrokerQmt(broker) {
      const next = !broker.qmt_supported
      if (next && !confirm(`确认将「${broker.name}」标记为已接入 QMT？该券商下的真实账户将可以开启实盘信号。`)) {
        return
      }
      try {
        await request({
          method: 'put',
          url: `/admin/brokers/${broker.id}`,
          data: { qmt_supported: next },
        })
        await this.loadBrokers()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '更新 QMT 支持失败')
      }
    },

    async openExecutorDialog(row) {
      this.executorTarget = row
      const suffix = row.account_id || row.id
      this.executorForm = {
        qmt_account_id: row.qmt_account_id || row.account_id || '',
        qmt_mailbox_root: row.qmt_mailbox_root || '',
        trader_client_id: row.trader_client_id || `quant-trader-${suffix}`,
        trader_container_name: row.trader_container_name || `quant-trader-${suffix}`,
        auto_manage: Boolean(row.auto_manage),
      }
      this.selectedExecutorClientId = ''
      this.executorDialog = true
      await this.loadQmtClients()
      const candidates = this.executorClientOptions
      if (!this.executorForm.qmt_mailbox_root && candidates.length === 1) {
        this.selectedExecutorClientId = candidates[0].id
        this.executorForm.qmt_mailbox_root = candidates[0].mailbox_root
      } else {
        const matched = candidates.find(
          (client) => client.mailbox_root === this.executorForm.qmt_mailbox_root
        )
        if (matched) this.selectedExecutorClientId = matched.id
      }
    },

    onExecutorClientChange() {
      const client = this.executorClientOptions.find(
        (row) => row.id === this.selectedExecutorClientId
      )
      if (client) this.executorForm.qmt_mailbox_root = client.mailbox_root
    },

    async loadQmtClients() {
      try {
        this.qmtClients = await this.apiGet('/admin/qmt-clients')
      } catch (error) {
        console.error('加载 QMT 客户端失败:', error)
        this.qmtClients = []
      }
    },

    async addQmtClient() {
      this.qmtClientsLoading = true
      try {
        const body = await request({
          method: 'post',
          url: '/admin/qmt-clients',
          data: this.newQmtClient,
        })
        if (!body || body.success !== true) throw new Error(body?.detail || '添加失败')
        this.newQmtClient = { name: '', broker: '', mailbox_root: '' }
        await this.loadQmtClients()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '添加 QMT 客户端失败')
      } finally {
        this.qmtClientsLoading = false
      }
    },

    async deleteQmtClient(client) {
      if (!confirm(`确定删除 QMT 客户端「${client.name}」吗？已引用该路径的账户不受影响。`)) return
      try {
        await request({ method: 'delete', url: `/admin/qmt-clients/${client.id}` })
        await this.loadQmtClients()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '删除 QMT 客户端失败')
      }
    },

    async saveExecutorConfig() {
      if (!this.executorTarget) return
      this.executorSaving = true
      try {
        await request({
          method: 'put',
          url: `/admin/securities-accounts/${this.executorTarget.id}/executor`,
          data: {
            qmt_account_id: this.executorForm.qmt_account_id,
            qmt_mailbox_root: this.executorForm.qmt_mailbox_root,
            trader_client_id: this.executorForm.trader_client_id,
            trader_container_name: this.executorForm.trader_container_name,
            auto_manage: this.executorForm.auto_manage,
          },
        })
        this.executorDialog = false
        await this.loadTraderInstances()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '保存实例配置失败')
      } finally {
        this.executorSaving = false
      }
    },

    async loadTraderInstances() {
      try {
        const [instances] = await Promise.all([
          this.apiGet('/admin/trader-instances'),
          this.loadQmtClients(),
        ])
        this.traderInstances = instances
      } catch (error) {
        console.error('加载交易实例失败:', error)
        alert(error.message || '加载交易实例失败')
      }
    },

    traderHealthText(health) {
      const map = {
        ok: '正常',
        not_running: '未运行',
        sync_stale: '同步过期',
        no_mapping: '缺映射',
        worker_stale: '心跳过期',
        not_managed: '未托管',
      }
      return map[health] || (health || '-')
    },

    formatTs(ts) {
      if (!ts || !Number(ts)) return '-'
      return new Date(Number(ts) * 1000).toLocaleString('zh-CN')
    },

    async toggleBroker(broker) {
      try {
        await request({
          method: 'put',
          url: `/admin/brokers/${broker.id}`,
          data: { enabled: !broker.enabled },
        })
        await this.loadBrokers()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '更新券商失败')
      }
    },

    async deleteBroker(broker) {
      if (!confirm(`确定删除券商「${broker.name}」吗？已使用该名称的证券账户不受影响。`)) return
      try {
        await request({ method: 'delete', url: `/admin/brokers/${broker.id}` })
        await this.loadBrokers()
      } catch (error) {
        alert(error.response?.data?.detail || error.message || '删除券商失败')
      }
    },

    // 监听标签切换
    async tabChanged() {
      if (this.activeTab === 'logs' && this.loginLogs.length === 0) {
        await this.loadLoginLogs()
      } else if (this.activeTab === 'admin-logs' && this.adminLogs.length === 0) {
        await this.loadAdminLogs()
      } else if (this.activeTab === 'brokers' && this.brokers.length === 0) {
        await this.loadBrokers()
      } else if (this.activeTab === 'trader-instances' && this.traderInstances.length === 0) {
        await this.loadTraderInstances()
      }
    },
    
    // 格式化日期
    formatDate(dateStr) {
      if (!dateStr) return null
      return new Date(dateStr).toLocaleString('zh-CN')
    },
    
    // 格式化User Agent
    formatUserAgent(ua) {
      if (!ua) return 'Unknown'
      
      // 简化显示
      if (ua.includes('Chrome')) return 'Chrome'
      if (ua.includes('Firefox')) return 'Firefox'
      if (ua.includes('Safari')) return 'Safari'
      if (ua.includes('Edge')) return 'Edge'
      
      return ua.length > 50 ? ua.substring(0, 50) + '...' : ua
    }
  },
  watch: {
    activeTab() {
      this.tabChanged()
    }
  }
}
</script>

<style scoped>
/* 管理员蓝白色调UI样式 - 专业、清爽、现代 */
.admin-dashboard {
  background: var(--surface-bg-muted);
  color: #1e293b;
  font-family: 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif;
  padding: 20px;
  line-height: 1.6;
}

/* 导航样式 - 蓝白专业工具栏 */
.admin-nav {
  margin-bottom: 40px;
  background: var(--surface-bg);
  padding: 32px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.admin-nav h2 {
  margin: 0 0 24px 0;
  color: #0f172a;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.2px;
}

.nav-buttons {
  display: flex;
  gap: 1px;
  flex-wrap: wrap;
  background: #e2e8f0;
  border-radius: 6px;
  overflow: hidden;
}

.nav-btn {
  padding: 12px 20px;
  background: #f1f5f9;
  color: #64748b;
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;
  font-weight: 500;
  font-size: 14px;
  min-width: 120px;
  text-align: center;
}

.nav-btn:hover {
  background: #e2e8f0;
  color: #475569;
}

.nav-btn.active {
  background: #3b82f6;
  color: #ffffff;
}

/* 统计概览样式 - 蓝白数据卡片 */
.overview-section {
  margin-bottom: 40px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1px;
  margin-bottom: 40px;
  background: #e2e8f0;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
}

.stat-card {
  background: #ffffff;
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 120px;
  transition: background-color 0.15s ease;
}

.stat-card:hover {
  background: #f8fafc;
}

.stat-content {
  text-align: center;
}

.stat-number {
  font-size: 36px;
  font-weight: 700;
  color: #1e40af;
  margin: 0 0 8px 0;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 12px;
  color: #64748b;
  margin: 0;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-weight: 500;
}

.stat-detail {
  font-size: 11px;
  color: #94a3b8;
  margin: 4px 0 0 0;
  font-weight: 400;
}

/* 趋势图样式 - 蓝白图表设计 */
.trend-chart {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  backdrop-filter: blur(10px);
  border-radius: 15px;
  padding: 20px;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.trend-chart h4 {
  margin-bottom: 20px;
  color: #8a2be2;
}

.chart-container {
  display: flex;
  align-items: end;
  justify-content: space-between;
  height: 200px;
  gap: 10px;
}

.chart-bar {
  flex: 1;
  background: linear-gradient(to top, #8a2be2, #9a4cf2);
  border-radius: 5px 5px 0 0;
  position: relative;
  min-height: 20px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  transition: all 0.3s ease;
}

.chart-bar:hover {
  background: linear-gradient(to top, #9a2bf2, #aa5cf3);
  transform: scale(1.05);
}

.bar-label {
  position: absolute;
  bottom: -25px;
  font-size: 0.8em;
  color: #cccccc;
}

.bar-value {
  position: absolute;
  top: -25px;
  font-size: 0.9em;
  color: #ffffff;
  font-weight: bold;
}

/* 表格样式 */
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.section-header h3 {
  color: #8a2be2;
  margin: 0;
}

.search-bar {
  flex: 1;
  max-width: 400px;
  margin-left: 20px;
}

.search-input {
  width: 100%;
  padding: 12px 15px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 25px;
  color: white;
  font-size: 14px;
}

.search-input::placeholder {
  color: #6b7280;
}

.reminder-result {
  display: flex;
  align-items: center;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 13px;
  margin-bottom: 12px;
}
.reminder-ok {
  background: rgba(34, 197, 94, 0.15);
  border: 1px solid rgba(34, 197, 94, 0.4);
  color: #16a34a;
}
.reminder-err {
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.35);
  color: #dc2626;
}

/* 数据表格样式 - 蓝白专业设计 */
.users-table, .logs-table {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 40px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

/* 权限管理样式 */
.permissions-section {
  margin-bottom: 40px;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th, td {
  padding: 16px 20px;
  text-align: left;
  border-bottom: 1px solid #f1f5f9;
}

th {
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 1px;
  border-bottom: 1px solid #e2e8f0;
}

td {
  color: #1e293b;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

tr:hover {
  background: #f8fafc;
}

tr:last-child td {
  border-bottom: none;
}


/* 模态框样式 - 蓝白对话框 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
}

.modal-content {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 40px;
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: 0 25px 50px rgba(15, 23, 42, 0.25);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
  padding-bottom: 16px;
  border-bottom: 1px solid #f1f5f9;
}

.modal-header h3 {
  margin: 0;
  color: #0f172a;
  font-size: 18px;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #64748b;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  transition: all 0.15s ease;
}

.close-btn:hover {
  color: #1e293b;
  background: #f1f5f9;
}

.modal-body {
  color: #1e293b;
  line-height: 1.6;
}

.user-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 32px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-label {
  font-size: 11px;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-weight: 500;
}

.info-value {
  font-size: 14px;
  color: #0f172a;
  font-weight: 500;
}

/* 搜索输入框 */
.search-section {
  margin-bottom: 32px;
}

.search-input {
  width: 100%;
  padding: 12px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 14px;
  background: #ffffff;
  color: #1e293b;
  transition: all 0.15s ease;
}

.search-input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.search-input::placeholder {
  color: #94a3b8;
}

/* 图表容器 */
.chart-section {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 24px;
  margin-bottom: 30px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.chart-section h3 {
  margin: 0 0 20px 0;
  color: #0f172a;
  font-size: 18px;
  font-weight: 600;
}

.chart-container {
  display: flex;
  align-items: end;
  justify-content: space-between;
  height: 200px;
  gap: 12px;
  padding: 0 10px;
}

.chart-bar {
  flex: 1;
  background: linear-gradient(to top, #3b82f6, #60a5fa);
  border-radius: 4px 4px 0 0;
  position: relative;
  min-height: 10px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  transition: all 0.3s ease;
  border: 1px solid #2563eb;
}

.chart-bar:hover {
  background: linear-gradient(to top, #2563eb, #3b82f6);
  transform: scaleY(1.05);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
}

.bar-label {
  position: absolute;
  bottom: -25px;
  font-size: 12px;
  color: #64748b;
  font-weight: 500;
}

.bar-value {
  position: absolute;
  top: -25px;
  font-size: 13px;
  color: #0f172a;
  font-weight: 600;
  background: #f8fafc;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid #e2e8f0;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }
  
  .nav-buttons {
    flex-direction: column;
  }
  
  .nav-btn {
    border-radius: 6px;
    margin-bottom: 1px;
  }
  
  .user-info {
    grid-template-columns: 1fr;
  }
  
  .modal-content {
    width: 95%;
    margin: 20px;
    padding: 24px;
  }
}


/* 模态框样式 - 极简对话框 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(255, 255, 255, 0.95);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.status {
  padding: 4px 12px;
  border-radius: 15px;
  font-size: 0.85em;
  font-weight: bold;
}

.status.active, .status.success {
  background: rgba(46, 204, 113, 0.2);
  color: #2ecc71;
  border: 1px solid #2ecc71;
}

.status.inactive, .status.failed {
  background: rgba(231, 76, 60, 0.2);
  color: #e74c3c;
  border: 1px solid #e74c3c;
}

.role {
  padding: 4px 12px;
  border-radius: 15px;
  font-size: 0.85em;
  font-weight: bold;
}

.role.admin {
  background: rgba(230, 126, 34, 0.2);
  color: #e67e22;
  border: 1px solid #e67e22;
}

.role.user {
  background: rgba(52, 152, 219, 0.2);
  color: #3498db;
  border: 1px solid #3498db;
}

.action-btn {
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.85em;
  margin-right: 5px;
  transition: all 0.3s ease;
}

.action-btn.enable {
  background: #2ecc71;
  color: white;
}

.action-btn.disable {
  background: #e74c3c;
  color: white;
}

.action-btn.view {
  background: #3498db;
  color: white;
}

.action-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}


/* 模态框样式 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.modal-content {
  background: linear-gradient(135deg, #2a2a5e 0%, #3a3a7e 100%);
  border-radius: 15px;
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
  border: 1px solid rgba(138, 43, 226, 0.3);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.modal-header h3 {
  margin: 0;
  color: #8a2be2;
}

.close-btn {
  background: none;
  border: none;
  color: #ffffff;
  font-size: 1.5em;
  cursor: pointer;
  padding: 0;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.modal-body {
  padding: 20px;
}

.user-info p {
  margin: 10px 0;
  color: #ffffff;
}

.user-stats {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.user-stats h4 {
  color: #8a2be2;
  margin-bottom: 15px;
}

.recent-logins {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.login-record {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
}

.login-time {
  color: #ffffff;
  font-size: 0.9em;
}

.login-ip {
  color: #cccccc;
  font-size: 0.85em;
}

.login-status {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 0.8em;
  font-weight: bold;
}

/* 过滤器样式 */
.log-filters {
  display: flex;
  gap: 20px;
  align-items: center;
}

.log-filters label {
  color: #ffffff;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.log-filters input[type="checkbox"] {
  accent-color: #8a2be2;
}

/* 长文本处理 */
.user-agent, .details {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 加载样式 */
.loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  color: #8a2be2;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 4px solid rgba(138, 43, 226, 0.3);
  border-top: 4px solid #8a2be2;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 15px;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

/* 响应式设计 */
@media (max-width: 768px) {
  .admin-dashboard {
    padding: 10px;
  }
  
  .nav-buttons {
    flex-direction: column;
  }
  
  .stats-grid {
    grid-template-columns: 1fr;
  }
  
  .section-header {
    flex-direction: column;
    align-items: stretch;
    gap: 15px;
  }
  
  .search-bar {
    margin-left: 0;
    max-width: none;
  }
  
  table {
    font-size: 0.85em;
  }
  
  th, td {
    padding: 10px 8px;
  }
  
  .modal-content {
    width: 95%;
    margin: 20px;
    padding: 24px;
  }
}

.modal-content {
  background: #ffffff;
  border: 1px solid #e0e0e0;
  border-radius: 0;
  padding: 40px;
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 32px;
  padding-bottom: 16px;
  border-bottom: 1px solid #f0f0f0;
}

.modal-header h3 {
  margin: 0;
  color: #1a1a1a;
  font-size: 18px;
  font-weight: 500;
}

.close-btn {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #666666;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-btn:hover {
  color: #000000;
}

.modal-body {
  color: #2c2c2c;
  line-height: 1.6;
}

.user-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 32px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-label {
  font-size: 11px;
  color: #888888;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-weight: 500;
}

.info-value {
  font-size: 14px;
  color: #1a1a1a;
  font-weight: 400;
}

/* 搜索输入框 */
.search-section {
  margin-bottom: 32px;
}

.search-input {
  width: 100%;
  padding: 12px 16px;
  border: 1px solid #e0e0e0;
  border-radius: 0;
  font-size: 14px;
  background: #ffffff;
  color: #2c2c2c;
  transition: border-color 0.15s ease;
}

.search-input:focus {
  outline: none;
  border-color: #000000;
}

.search-input::placeholder {
  color: #aaaaaa;
}

/* 券商配置 */
.broker-add-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.broker-hint {
  margin: 0 0 14px;
  font-size: 13px;
  color: #666;
}

.broker-table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
}

.broker-table th,
.broker-table td {
  padding: 10px 12px;
  border-bottom: 1px solid #eee;
  text-align: left;
  font-size: 14px;
}

.broker-table th {
  background: #f5f5f5;
  font-weight: 600;
}

.empty-msg {
  padding: 24px;
  text-align: center;
  color: #999;
  background: #fff;
}

.executor-dialog {
  background: #fff;
  padding: 20px;
  border-radius: 8px;
}

.executor-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 12px 0 18px;
}

.executor-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: #444;
}

.executor-form input,
.executor-form select {
  padding: 8px 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  background: #fff;
}

.executor-check {
  flex-direction: row !important;
  align-items: center;
  gap: 8px !important;
}

.executor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
