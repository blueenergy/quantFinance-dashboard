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

    <!-- Token 用量统计 -->
    <div v-if="activeTab === 'token-usage'" class="token-usage-section">
      <LlmTokenUsage />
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
            <th>通道</th>
            <th>节点</th>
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
            <td>
              <span :class="row.executor_transport === 'qmt_shm' ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ row.executor_transport === 'qmt_shm' ? 'shm' : (row.executor_transport === 'qmt_bridge_file' ? 'file' : (row.executor_transport || '-')) }}
              </span>
              <div class="muted" style="font-size:12px">
                {{ row.executor_transport === 'qmt_shm' ? (row.qmt_shm_tag || '-') : (row.qmt_mailbox_root || '-') }}
              </div>
            </td>
            <td>
              <div>{{ row.executor_node_id || '-' }}</div>
              <div v-if="row.executor_transport === 'qmt_shm'" class="muted" style="font-size:12px">
                {{ row.node_online === true ? '节点在线' : (row.node_online === false ? '节点离线' : '节点未上报') }}
              </div>
            </td>
            <td>{{ row.live_trading_enabled ? '已开启' : '关闭' }}</td>
            <td>{{ row.auto_manage ? '是' : '否' }}</td>
            <td>
              <span :class="row.mapping_complete ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ row.mapping_complete ? '完整' : '缺失' }}
              </span>
            </td>
            <td>{{ row.desired_running ? '运行' : '停止' }}</td>
            <td class="muted">
              {{ row.executor_transport === 'qmt_shm' ? 'Windows shm（无容器）' : (row.trader_container_name || '-') }}
            </td>
            <td>
              <span :class="row.health === 'ok' ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                {{ traderHealthText(row.health) }}
              </span>
              <div class="muted" style="font-size:12px">{{ row.health_reason || '' }}</div>
              <div v-if="row.executor_transport === 'qmt_shm'" class="muted" style="font-size:12px">
                网关：{{ row.gateway_ok === true ? '在线' : (row.gateway_ok === false ? '无应答' : '未知') }}
                <span v-if="row.broker_ok_at"> · 快照 {{ formatTs(row.broker_ok_at) }}</span>
              </div>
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
        登记 QMT 端点：file 型为 bqbox 信箱根目录；shm 型为 Windows 共享内存网关（节点、tag、配置、终端日志），
        网关心跳由 Windows 采集器写入并在此显示。shm 端点与账户执行器必须绑定到运行 QMT 的节点。
      </p>
      <datalist id="qmtNodeOptions">
        <option v-for="node in qmtNodes" :key="node.node_id" :value="node.node_id">
          {{ node.hostname || node.node_id }}{{ node.online ? '（在线）' : (node.online === false ? '（离线）' : '') }}
        </option>
      </datalist>
      <div v-if="qmtNodes.length" style="margin-bottom:12px">
        <div class="section-header" style="margin-bottom:8px"><h3 style="font-size:14px">Windows QMT 节点</h3></div>
        <table class="broker-table">
          <thead>
            <tr><th>节点</th><th>主机名</th><th>状态</th><th>supervisor 心跳</th><th>采集器心跳</th><th>纳管账户</th></tr>
          </thead>
          <tbody>
            <tr v-for="node in qmtNodes" :key="node.node_id">
              <td>{{ node.node_id }}</td>
              <td>{{ node.hostname || '-' }}</td>
              <td>
                <span :class="node.online === true ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                  {{ node.online === true ? '在线' : (node.online === false ? '离线' : '未上报') }}
                </span>
              </td>
              <td class="muted">{{ formatTs(node.last_seen_at) }}</td>
              <td class="muted">{{ formatTs(node.collector_seen_at) }}</td>
              <td class="muted">{{ (node.managed_account_ids || []).length }} 个</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="broker-add-bar" style="margin-bottom:10px; flex-wrap: wrap; gap: 6px;">
        <input v-model="newQmtClient.name" placeholder="名称，如 国信证券-交易网关" class="search-input" style="max-width:200px" />
        <input v-model="newQmtClient.broker" placeholder="券商，如 国信证券" class="search-input" style="max-width:140px" />
        <input v-model="newQmtClient.node_id" list="qmtNodeOptions" placeholder="节点 ID（shm 必填）" class="search-input" style="max-width:180px" />
        <select v-model="newQmtClient.transport" class="search-input" style="max-width:140px">
          <option value="file">file（bqbox）</option>
          <option value="shm">shm（共享内存）</option>
        </select>
        <select v-if="newQmtClient.transport === 'shm'" v-model="newQmtClient.endpoint_kind" class="search-input" style="max-width:160px">
          <option value="trade_gateway">trade_gateway 交易网关</option>
          <option value="quote_gateway">quote_gateway 行情网关</option>
        </select>
        <input v-if="newQmtClient.transport === 'file'" v-model="newQmtClient.mailbox_root" placeholder="/mnt/.../bin.x64/bqbox" class="search-input" style="max-width:360px" />
        <template v-else>
          <input v-model="newQmtClient.tag_prefix" placeholder="tag 前缀，如 QMTEV_GS_" class="search-input" style="max-width:170px" />
          <input v-model="newQmtClient.qmt_account_id" placeholder="QMT 账户号" class="search-input" style="max-width:140px" />
          <input v-model="newQmtClient.config_path" placeholder="trader 配置路径（可选）" class="search-input" style="max-width:260px" />
          <input v-model="newQmtClient.terminal_name" placeholder="QMT 终端名（可选）" class="search-input" style="max-width:200px" />
          <input v-model="newQmtClient.log_dir" placeholder="QMT 日志目录（可选）" class="search-input" style="max-width:280px" />
          <input v-model="newQmtClient.model_name" placeholder="网关模型文件名（可选）" class="search-input" style="max-width:220px" />
        </template>
        <button
          class="btn-base btn-gradient-green btn-sm"
          :disabled="qmtClientsLoading || !newQmtClientReady"
          @click="addQmtClient"
        >
          添加端点
        </button>
      </div>
      <div v-if="qmtClients.length === 0" class="empty-msg">暂无 QMT 端点</div>
      <table v-else class="broker-table">
        <thead>
          <tr><th>名称</th><th>券商</th><th>传输</th><th>类型</th><th>节点</th><th>端点信息</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="client in qmtClients" :key="client.id">
            <td>{{ client.name }}</td>
            <td>{{ client.broker }}</td>
            <td>{{ client.transport || (client.mailbox_root ? 'file' : 'shm') }}</td>
            <td>{{ qmtEndpointKindText(client) }}</td>
            <td>{{ client.node_id || '-' }}</td>
            <td class="muted">
              <template v-if="(client.transport || (client.mailbox_root ? 'file' : 'shm')) === 'file'">
                {{ client.mailbox_root || '-' }}
              </template>
              <template v-else>
                <div>{{ client.tag_prefix || '-' }} · 账户 {{ client.qmt_account_id || '-' }}</div>
                <div style="font-size:12px">模型 {{ client.model_name || '-' }}</div>
                <div style="font-size:12px">{{ client.config_path || '' }}</div>
              </template>
            </td>
            <td>
              {{ client.enabled ? '启用' : '停用' }}
              <template v-if="client.status">
                <div>
                  <span :class="client.status.gateway_ok ? 'tag tag-status-active' : 'tag tag-status-inactive'">
                    {{ client.status.gateway_ok ? '网关在线' : '网关异常' }}
                  </span>
                  <span class="muted" style="font-size:12px">{{ clientStatusText(client.status) }}</span>
                </div>
                <div class="muted" style="font-size:12px">{{ client.status.detail || '' }}</div>
              </template>
              <div v-else class="muted" style="font-size:12px">无采集数据</div>
            </td>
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
          映射完整且开启自动托管后：shm 由 Windows qmt_shm_supervisor 起停 trader 进程，
          file 由 host reconciler 起停 Docker 容器。
        </p>
        <div class="executor-form">
          <label>
            执行通道
            <select v-model="executorForm.executor_transport" @change="onExecutorTransportChange">
              <option value="qmt_bridge_file">qmt_bridge_file（Docker + bqbox 信箱）</option>
              <option value="qmt_shm">qmt_shm（Windows 共享内存网关）</option>
            </select>
          </label>
          <label>QMT 账户号<input v-model="executorForm.qmt_account_id" placeholder="如 8885156549" /></label>
          <template v-if="executorForm.executor_transport === 'qmt_shm'">
            <label>
              QMT 网关端点（自动填 tag）
              <select v-model="selectedExecutorClientId" @change="onExecutorClientChange">
                <option value="">自定义 / 未选择</option>
                <option v-for="client in executorClientOptions" :key="client.id" :value="client.id">
                  {{ client.name }}（{{ client.tag_prefix }}）
                </option>
              </select>
            </label>
            <label>执行节点<input v-model="executorForm.executor_node_id" list="qmtNodeOptions" placeholder="如 quantworks" /></label>
            <label>shm tag 前缀<input v-model="executorForm.qmt_shm_tag" placeholder="如 QMTEV_GS_" /></label>
            <label>trader 配置路径（留空则由节点自动生成）<input v-model="executorForm.qmt_shm_config" placeholder="可留空，supervisor 自动生成" /></label>
            <label class="executor-check">
              <input v-model="executorForm.qmt_shm_allow_orders" type="checkbox" />
              允许下单（与 QMT 网关模型 ALLOW_ORDERS 同步）
            </label>
          </template>
          <template v-else>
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
          </template>
          <label class="executor-check">
            <input v-model="executorForm.auto_manage" type="checkbox" />
            自动托管（shm：Windows supervisor；file：host reconciler 容器）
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

    <!-- 权限管理：授权 mapping 与模块属性分两页 -->
    <div v-if="activeTab === 'permissions'" class="permissions-section">
      <div class="perm-subtabs">
        <button
          v-for="sub in permissionSubTabs"
          :key="sub.id"
          :class="['perm-subtab', { active: permissionSubTab === sub.id }]"
          @click="permissionSubTab = sub.id"
        >
          <span class="perm-subtab-icon">{{ sub.icon }}</span>
          <span>{{ sub.name }}</span>
          <small>{{ sub.hint }}</small>
        </button>
      </div>
      <AdminModuleGrants v-if="permissionSubTab === 'grants'" :current-user="currentUser" />
      <AdminModuleCatalog v-else-if="permissionSubTab === 'catalog'" />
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
import LlmTokenUsage from './LlmTokenUsage.vue'
import AdminModuleGrants from './AdminModuleGrants.vue'
import AdminModuleCatalog from './AdminModuleCatalog.vue'
import DataPulse from './DataPulse.vue'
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
    LlmTokenUsage,
    AdminModuleGrants,
    AdminModuleCatalog,
    DataPulse,
    ScheduleManagement
  },
  props: {
    currentUser: Object
  },
  data() {
    return {
      activeTab: 'overview',
      permissionSubTab: 'grants',
      permissionSubTabs: [
        { id: 'grants', name: '模块授权', icon: '🔑', hint: '谁有哪个模块' },
        { id: 'catalog', name: '模块设置', icon: '🧩', hint: '每个模块的属性' },
      ],
      loading: false,
      searchTimer: null,
      
      // 导航标签
      tabs: [
        { id: 'overview', name: '概览', icon: '📊' },
        { id: 'token-usage', name: 'Token 用量', icon: '🪙' },
        { id: 'data-collection', name: '数据采集', icon: '📡' },
        { id: 'data-pulse', name: '数据脉搏', icon: '🛰️' },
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
        executor_transport: 'qmt_bridge_file',
        executor_node_id: '',
        qmt_shm_tag: '',
        qmt_shm_config: '',
        qmt_shm_allow_orders: false,
        auto_manage: false,
      },
      qmtClients: [],
      qmtNodes: [],
      newQmtClient: {
        name: '',
        broker: '',
        node_id: '',
        transport: 'file',
        endpoint_kind: 'trade_gateway',
        mailbox_root: '',
        tag_prefix: '',
        qmt_account_id: '',
        config_path: '',
        terminal_name: '',
        log_dir: '',
        model_name: '',
      },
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
      const transport = this.executorForm.executor_transport === 'qmt_shm' ? 'shm' : 'file'
      return this.qmtClients.filter((client) => {
        if (!client.enabled) return false
        if (broker && client.broker !== broker) return false
        const clientTransport = client.transport || (client.mailbox_root ? 'file' : 'shm')
        if (clientTransport !== transport) return false
        if (
          transport === 'shm'
          && this.executorForm.executor_node_id
          && client.node_id !== this.executorForm.executor_node_id
        ) return false
        const kind = client.endpoint_kind || (clientTransport === 'file' ? 'mailbox' : 'trade_gateway')
        return kind === 'mailbox' || kind === 'trade_gateway'
      })
    },
    newQmtClientReady() {
      if (!this.newQmtClient.name || !this.newQmtClient.broker) return false
      if (this.newQmtClient.transport === 'shm') {
        return Boolean(this.newQmtClient.tag_prefix && this.newQmtClient.node_id)
      }
      return Boolean(this.newQmtClient.mailbox_root)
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
    const savedPermTab = localStorage.getItem('adminPermissionSubTab')
    if (savedPermTab && this.permissionSubTabs.some(t => t.id === savedPermTab)) {
      this.permissionSubTab = savedPermTab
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
      const transport = row.executor_transport
        || (row.qmt_shm_tag ? 'qmt_shm' : 'qmt_bridge_file')
      this.executorForm = {
        qmt_account_id: row.qmt_account_id || row.account_id || '',
        qmt_mailbox_root: row.qmt_mailbox_root || '',
        trader_client_id: row.trader_client_id || `quant-trader-${suffix}`,
        trader_container_name: row.trader_container_name || `quant-trader-${suffix}`,
        executor_transport: transport,
        executor_node_id: row.executor_node_id || '',
        qmt_shm_tag: row.qmt_shm_tag || '',
        qmt_shm_config: row.qmt_shm_config || '',
        qmt_shm_allow_orders: Boolean(row.qmt_shm_allow_orders),
        auto_manage: Boolean(row.auto_manage),
      }
      this.selectedExecutorClientId = ''
      this.executorDialog = true
      await this.loadQmtClients()
      this.matchExecutorClient()
    },

    matchExecutorClient() {
      const candidates = this.executorClientOptions
      if (this.executorForm.executor_transport === 'qmt_shm') {
        const matched = candidates.find(
          (client) => client.tag_prefix === this.executorForm.qmt_shm_tag
        )
        if (matched) {
          this.selectedExecutorClientId = matched.id
          if (!this.executorForm.executor_node_id && matched.node_id) {
            this.executorForm.executor_node_id = matched.node_id
          }
        } else if (!this.executorForm.qmt_shm_tag && candidates.length === 1) {
          this.selectedExecutorClientId = candidates[0].id
          this.onExecutorClientChange()
        }
        return
      }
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

    onExecutorTransportChange() {
      this.selectedExecutorClientId = ''
      this.matchExecutorClient()
    },

    onExecutorClientChange() {
      const client = this.executorClientOptions.find(
        (row) => row.id === this.selectedExecutorClientId
      )
      if (!client) return
      if (this.executorForm.executor_transport === 'qmt_shm') {
        this.executorForm.qmt_shm_tag = client.tag_prefix || ''
        this.executorForm.qmt_shm_config = client.config_path || ''
        if (client.node_id) this.executorForm.executor_node_id = client.node_id
        if (client.qmt_account_id) this.executorForm.qmt_account_id = client.qmt_account_id
      } else {
        this.executorForm.qmt_mailbox_root = client.mailbox_root
      }
    },

    async loadQmtClients() {
      try {
        this.qmtClients = await this.apiGet('/admin/qmt-clients')
      } catch (error) {
        console.error('加载 QMT 客户端失败:', error)
        this.qmtClients = []
      }
      try {
        this.qmtNodes = await this.apiGet('/admin/qmt-nodes')
      } catch (error) {
        console.error('加载 QMT 节点失败:', error)
        this.qmtNodes = []
      }
    },

    async addQmtClient() {
      this.qmtClientsLoading = true
      try {
        const form = this.newQmtClient
        const payload = {
          name: form.name,
          broker: form.broker,
          transport: form.transport,
          endpoint_kind: form.transport === 'shm' ? form.endpoint_kind : 'mailbox',
        }
        if (form.node_id) payload.node_id = form.node_id
        if (form.transport === 'shm') {
          for (const key of ['tag_prefix', 'qmt_account_id', 'config_path', 'terminal_name', 'log_dir', 'model_name']) {
            if (form[key]) payload[key] = form[key]
          }
        } else {
          payload.mailbox_root = form.mailbox_root
        }
        const body = await request({
          method: 'post',
          url: '/admin/qmt-clients',
          data: payload,
        })
        if (!body || body.success !== true) throw new Error(body?.detail || '添加失败')
        this.resetNewQmtClient()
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

    resetNewQmtClient() {
      this.newQmtClient = {
        name: '', broker: '', node_id: '', transport: 'file', endpoint_kind: 'trade_gateway',
        mailbox_root: '', tag_prefix: '', qmt_account_id: '',
        config_path: '', terminal_name: '', log_dir: '', model_name: '',
      }
    },

    async saveExecutorConfig() {
      if (!this.executorTarget) return
      this.executorSaving = true
      try {
        const isShm = this.executorForm.executor_transport === 'qmt_shm'
        const data = {
          qmt_account_id: this.executorForm.qmt_account_id,
          executor_transport: this.executorForm.executor_transport,
          auto_manage: this.executorForm.auto_manage,
        }
        if (this.executorForm.executor_node_id) {
          data.executor_node_id = this.executorForm.executor_node_id
        }
        if (isShm) {
          data.qmt_shm_tag = this.executorForm.qmt_shm_tag
          data.qmt_shm_config = this.executorForm.qmt_shm_config
          data.qmt_shm_allow_orders = Boolean(this.executorForm.qmt_shm_allow_orders)
        } else {
          data.qmt_mailbox_root = this.executorForm.qmt_mailbox_root
          data.trader_client_id = this.executorForm.trader_client_id
          data.trader_container_name = this.executorForm.trader_container_name
        }
        await request({
          method: 'put',
          url: `/admin/securities-accounts/${this.executorTarget.id}/executor`,
          data,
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
        gateway_down: '网关无应答',
        node_down: '节点离线',
        not_managed: '未托管',
        not_live: '未开启实盘',
      }
      return map[health] || (health || '-')
    },

    qmtEndpointKindText(client) {
      const kind = client.endpoint_kind || (client.mailbox_root ? 'mailbox' : 'trade_gateway')
      const map = { mailbox: '信箱', trade_gateway: '交易网关', quote_gateway: '行情网关' }
      return map[kind] || kind
    },

    clientStatusText(status) {
      const parts = []
      if (status.hb_age_seconds !== null && status.hb_age_seconds !== undefined) {
        parts.push(`心跳 ${Math.round(status.hb_age_seconds)}s 前`)
      }
      if (status.map_ok === false) parts.push('map_ok=false')
      if (status.orders_enabled !== null && status.orders_enabled !== undefined) {
        parts.push(`下单 ${status.orders_enabled ? '开' : '关'}`)
      }
      return parts.join(' · ')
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
    },
    permissionSubTab(val) {
      localStorage.setItem('adminPermissionSubTab', val)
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

/* 模块与权限：两个子页（授权 mapping / 模块属性） */
.perm-subtabs {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.perm-subtab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 16px;
  min-width: 160px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #ffffff;
  color: #334155;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.perm-subtab:hover { border-color: #93c5fd; }
.perm-subtab.active {
  border-color: var(--primary-color, #2563eb);
  background: #eff6ff;
  color: #1e3a8a;
}
.perm-subtab-icon { font-size: 16px; }
.perm-subtab small { color: #64748b; font-size: 11px; }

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
