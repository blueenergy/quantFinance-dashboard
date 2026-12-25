# 移动端 PWA（`/m/`）

手机访问入口：`https://www.wukongquant.top/m/`（Safari「添加到主屏幕」后全屏运行）。
完整背景与踩坑记录见 vault：
`/home/shuyolin/trading/llm-wiki/projects/trading/repos/quantFinance-dashboard/mobile-pwa-20261225.md`

**扩展移动端功能前必读**（设计原则 + 取舍清单）：
`/home/shuyolin/trading/llm-wiki/projects/trading/repos/quantFinance-dashboard/mobile-expansion-design-principles-20261225.md`

## 目录

```
mobile/
├── index.html          # iOS standalone meta + manifest
├── vite.config.mjs     # 独立 Vite root，base=/m/，outDir=../dist/m
├── public/             # manifest.webmanifest, sw.js, icons/
├── scripts/gen_icons.py
└── src/
    ├── App.vue         # 外壳：登录态、底部 tab、深链、推送消息
    ├── api.js          # fetch 客户端（共享桌面 localStorage JWT）
    ├── styles.css
    ├── utils/
    └── views/
```

## 常用命令

```bash
npm run dev:mobile    # Vite dev :5174，/api 代理到 3001
npm run build:mobile  # 构建到 dist/m
npm run build         # 桌面 + mobile 一起构建（CI 用这个）
npx vitest --run mobile/src/__tests__
```

本地验证：mock API + Playwright iPhone 13 视口（390px，无横向溢出、无 console error）。
真实登录态/推送只能线上真机验证。

## 设计硬规则（改 mobile/ 前逐条确认）

1. **只搬「3 秒决策 / 一屏 / 一次交互」的功能**。复杂编辑（策略参数、计划、回测/
   训练提交）和交易执行（下单/撤单/改单）不做；长耗时任务只展示状态 + 推送。
2. **底部 tab ≤ 5**。新功能进现有 tab 的二级页或「我的」hub，不再加 tab。
3. **推送是一等公民**。新事件先接 `notifications` / `dispatch_push_for_notification`；
   新增通知类型要更新 `quantFinance/services/web_push.py` 的 type→tab 映射和
   `mobile/src/utils/notifications.js` 的 `resolveNotificationTab`。
4. **权限三件套一起改**：① `/api/user/navigation-tabs` 可见性
   ② 后端路由 `require_module(...)` ③ 前端 `App.vue` 的 `TABS[].modules`。
   移动端不自建权限表；补 `quantFinance/tests/unit/test_mobile_module_gate.py` 风格 403 测试。
5. **性能预算**：首屏 JS gzip < 150KB（当前 ~38KB）。不要 import 桌面 Vuetify / ECharts
   组件；图表优先轻量 SVG，必须用库时按需动态 import；长列表分页或虚拟滚动。
6. **每页三态齐全**：loading skeleton / error（可重试）/ empty；弱网保留上次数据并标注
   更新时间；请求可取消，切 tab 防竞态。
7. **API 不照搬桌面**：首屏聚合、裁剪字段、分页（默认 20–50 条）；注意已知口径坑：
   多账户必须显式 `securities_account_id`；`daily_pnl_ratio` 在 account/positions 是
   百分数、equity 是小数；naive 时间字符串是 CST（不是 UTC）。
8. **深链统一**：`?tab=&view=&symbol=&id=`，push payload 与页面 URL 用同一套 schema；
   加二级页前先上最小路由（vue-router hash 或自写页面栈），不要继续堆 `v-if` 切页。
9. **写操作分级**：低风险幂等写可做（乐观更新 + 失败回滚）；影响资金/策略的写不在手机做。
10. **会话**：JWT access 8h + 可轮换 refresh token（30 天，存 `localStorage['refresh_token']`）。
    401 先静默 `POST /api/auth/refresh` 并重试一次（只自动重试幂等请求），失败才在**不卸载当前页**
    的前提下弹出登录浮层（保留 tab/路由，重登后回到原页重载数据）。并发 401 共享一次刷新；
    刷新网络/5xx 失败时保留 refresh token 供后续重试；登出调 `POST /api/auth/logout` 撤销。
11. **缓存更新**：改静态资源结构或图标时 bump `mobile/public/sw.js` 的 `CACHE_VERSION`；
    iOS 主屏图标要换文件名（`-v2`）。不要把数据缓存押在 SW 上（iOS 会回收）。
12. **代码按 feature 拆**：新增功能放 `src/features/<name>/{api.js, View.vue, components/}`，
    避免 `api.js` / `App.vue` / 单页 vue 继续膨胀。

## 每加一个页面的检查清单

- [ ] 场景适合手机（3 秒决策 / 一屏 / 一次交互）？
- [ ] tab 数 ≤ 5，入口位置明确？
- [ ] 权限三件套齐了？403 单测？
- [ ] loading / error / empty 三态 + 数据时间戳？
- [ ] 列表分页/上限；请求可取消；不阻塞页面？
- [ ] bundle 增量在预算内？没引入桌面组件？
- [ ] 深链 schema 统一？推送 type→tab 映射加了？
- [ ] mock API + Playwright iPhone 13 视口验证无 console error、无横向溢出？
- [ ] 线上真机验证（iOS standalone + Android Chrome）？
- [ ] 改了静态资源结构 → bump `CACHE_VERSION`？
