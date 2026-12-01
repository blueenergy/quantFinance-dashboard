<template>
  <div ref="root" class="landing" data-testid="landing-page">
    <!-- ============ 顶部导航 ============ -->
    <header class="landing-nav" :class="{ 'landing-nav--solid': navSolid }">
      <div class="landing-nav__inner">
        <a class="landing-brand" href="#top" @click.prevent="scrollTo('top')">
          <span class="landing-brand__mark">🔥</span>
          <span class="landing-brand__text">
            <strong>悟空量化</strong>
            <em>AI 量化投研平台</em>
          </span>
        </a>

        <nav class="landing-nav__links" aria-label="页面导航">
          <a
            v-for="link in NAV_LINKS"
            :key="link.id"
            :href="`#${link.id}`"
            @click.prevent="scrollTo(link.id)"
          >{{ link.label }}</a>
        </nav>

        <div class="landing-nav__actions">
          <a class="landing-btn landing-btn--ghost landing-btn--sm" href="#login" @click.prevent="scrollTo('login')">登录</a>
          <a class="landing-btn landing-btn--primary landing-btn--sm" href="#login" @click.prevent="scrollTo('login')">免费注册</a>
        </div>
      </div>
    </header>

    <!-- ============ Hero ============ -->
    <section id="top" class="landing-hero">
      <div class="landing-hero__grid" aria-hidden="true"></div>
      <div class="landing-hero__orb landing-hero__orb--a" aria-hidden="true"></div>
      <div class="landing-hero__orb landing-hero__orb--b" aria-hidden="true"></div>
      <div class="landing-hero__orb landing-hero__orb--c" aria-hidden="true"></div>

      <div class="landing-hero__inner">
        <div class="landing-hero__copy">
          <span class="landing-eyebrow">A 股 AI 量化投研平台</span>

          <h1 class="landing-title">
            <span class="landing-title__line">量化不该是</span>
            <span class="landing-title__line landing-title__line--accent">少数人的专利</span>
          </h1>

          <p class="landing-lead">
            从数据到因子，从回测到实盘——我们把一条完整、可复现、能被证伪的策略生产线，
            交给每一个认真做投资的人。你不必先成为工程师，才配开始研究。
          </p>

          <div class="landing-hero__actions">
            <a class="landing-btn landing-btn--primary" href="#login" @click.prevent="scrollTo('login')">免费注册</a>
            <a class="landing-btn landing-btn--ghost" href="#belief" @click.prevent="scrollTo('belief')">看看我们的主张</a>
          </div>

          <ul class="landing-hero__facts">
            <li v-for="fact in HERO_FACTS" :key="fact">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON.check" /></svg>
              <span>{{ fact }}</span>
            </li>
          </ul>
        </div>

        <aside id="login" class="landing-login-card">
          <span class="landing-login-card__badge">注册即用</span>
          <h2 class="landing-login-card__title">登录悟空量化</h2>
          <p class="landing-login-card__hint">
            注册后需通过邮箱开通。登录即进入完整工作台：选股、因子回测、组合计划、AI 投研助手。
          </p>
          <LoginForm @login-success="onLoginSuccess" />
        </aside>
      </div>
    </section>

    <!-- ============ 我们看到的问题 ============ -->
    <section id="problem" class="landing-section">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>我们看到的问题</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          不是工具不够强，是没人能把它用起来
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          量化门槛这几年一直在涨。研究者被挡在数据清洗和框架调试里，真正有洞察的人，
          却拿不到一个能跑通的系统。
        </p>

        <div class="landing-card-grid landing-card-grid--4">
          <article
            v-for="(item, idx) in PROBLEMS"
            :key="item.title"
            class="landing-card"
            data-reveal
            :style="{ '--lp-reveal-delay': `${160 + idx * 70}ms` }"
          >
            <span class="landing-card__icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="item.icon" /></svg>
            </span>
            <h3>{{ item.title }}</h3>
            <p>{{ item.body }}</p>
          </article>
        </div>
      </div>
    </section>

    <!-- ============ 我们的主张 ============ -->
    <section id="belief" class="landing-section landing-section--dark">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>我们的主张</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          三条我们不肯让步的原则
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          我们做的是工具，但工具背后有立场。这三条决定了系统怎么设计，也决定了我们为什么拒绝某些功能。
        </p>

        <div class="landing-belief">
          <article
            v-for="(item, idx) in BELIEFS"
            :key="item.title"
            class="landing-belief__item"
            data-reveal
            :style="{ '--lp-reveal-delay': `${160 + idx * 90}ms` }"
          >
            <div class="landing-belief__num">{{ item.num }}</div>
            <div>
              <h3 class="landing-belief__title">{{ item.title }}</h3>
              <p class="landing-belief__body">{{ item.body }}</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- ============ 能带来什么帮助 ============ -->
    <section id="value" class="landing-section landing-section--alt">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>能带来什么帮助</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          同一个系统，三种人各取所需
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          底层是同一套数据和同一套口径，差别只在于你从哪个入口进来。
        </p>

        <div class="landing-card-grid landing-card-grid--3">
          <article
            v-for="(role, idx) in ROLES"
            :key="role.who"
            class="landing-role"
            data-reveal
            :style="{ '--lp-reveal-delay': `${160 + idx * 90}ms` }"
          >
            <span class="landing-role__who">{{ role.who }}</span>
            <h3>{{ role.title }}</h3>
            <p>{{ role.body }}</p>
            <ul class="landing-role__list">
              <li v-for="point in role.points" :key="point">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICON.check" /></svg>
                <span>{{ point }}</span>
              </li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <!-- ============ 能力一览 ============ -->
    <section id="capability" class="landing-section">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>能力一览</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          这些是手段，不是目的
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          我们更在意的是：上面那三条主张，能不能被系统真正撑住。
        </p>

        <div class="landing-cap">
          <article
            v-for="(cap, idx) in CAPABILITIES"
            :key="cap.title"
            class="landing-cap__item"
            data-reveal
            :style="{ '--lp-reveal-delay': `${160 + idx * 60}ms` }"
          >
            <h4>{{ cap.title }}</h4>
            <p>{{ cap.body }}</p>
          </article>
        </div>
      </div>
    </section>

    <!-- ============ 平台此刻在做什么 ============ -->
    <section id="live" class="landing-section landing-section--dark">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>平台此刻在做什么</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          一个还在呼吸的系统
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          下面是实时拉取的数据，不是效果图。数据管道每天都自己检查自己。
        </p>

        <div class="landing-live">
          <div class="landing-live__panel" data-reveal style="--lp-reveal-delay: 160ms">
            <p class="landing-live__label">运行状态</p>
            <dl class="landing-live__stats">
              <div class="landing-live__stat">
                <dt>今天</dt>
                <dd>{{ live.todayText || '读取中' }}</dd>
              </div>
              <div class="landing-live__stat">
                <dt>评分基准日</dt>
                <dd>
                  {{ live.baselineText || '读取中' }}
                  <small>日终评分按 T-1 计算，非数据延迟</small>
                </dd>
              </div>
              <div class="landing-live__stat">
                <dt>数据管道</dt>
                <dd>
                  {{ live.pipelineText || '读取中' }}
                  <small v-if="live.pipelinePct !== null">健康度 {{ live.pipelinePct }}%</small>
                </dd>
              </div>
            </dl>
            <div v-if="live.pipelinePct !== null" class="landing-live__bar">
              <i :style="{ width: `${live.pipelinePct}%` }"></i>
            </div>
          </div>

          <div class="landing-live__panel" data-reveal style="--lp-reveal-delay: 230ms">
            <p class="landing-live__label">
              {{ live.newsFresh ? '外部要闻 · 数据管道实时抓取' : '外部要闻 · 数据管道最近一次更新' }}
              <span v-if="live.newsMeta" style="font-weight: 400; letter-spacing: 0; text-transform: none">
                · {{ live.newsMeta }}
              </span>
            </p>
            <ul v-if="live.news.length" class="landing-live__news">
              <li v-for="item in live.news" :key="item.category">
                <span>{{ item.category }}</span>
                <em style="font-style: normal">{{ item.title }}</em>
              </li>
            </ul>
            <p v-else class="landing-live__empty">
              {{ live.loadFailed ? '实时信号暂时读取失败，稍后会自动恢复。' : '正在拉取实时要闻…' }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ CTA ============ -->
    <section class="landing-cta">
      <div class="landing-cta__inner" data-reveal>
        <h2>研究不该以「能不能写代码」为门槛</h2>
        <p>
          你的问题值得被认真回答——哪怕你现在还不会写一行策略代码。
          先注册，看看我们是怎么把一条研究链路走通的。
        </p>
        <div class="landing-cta__actions">
          <a class="landing-btn landing-btn--primary" href="#login" @click.prevent="scrollTo('login')">免费注册</a>
          <a class="landing-btn landing-btn--ghost" href="#belief" @click.prevent="scrollTo('belief')">回看我们的主张</a>
        </div>
      </div>
    </section>

    <!-- ============ 页脚 ============ -->
    <footer class="landing-footer">
      <div class="landing-footer__inner">
        <div class="landing-footer__brand">
          <strong>🔥 悟空量化金融智能助手</strong>
          <p>面向 A 股的 AI 量化投研平台：从数据、因子、回测到组合与实盘，用同一套口径走完一条链。</p>
        </div>
        <div>
          <h5>产品</h5>
          <ul>
            <li><a href="#capability" @click.prevent="scrollTo('capability')">能力一览</a></li>
            <li><a href="#live" @click.prevent="scrollTo('live')">运行状态</a></li>
            <li><a href="#login" @click.prevent="scrollTo('login')">登录 / 注册</a></li>
          </ul>
        </div>
        <div>
          <h5>理念</h5>
          <ul>
            <li><a href="#belief" @click.prevent="scrollTo('belief')">可证伪优先</a></li>
            <li><a href="#belief" @click.prevent="scrollTo('belief')">口径先于模型</a></li>
            <li><a href="#belief" @click.prevent="scrollTo('belief')">研究到实盘同链</a></li>
          </ul>
        </div>
      </div>
      <div class="landing-footer__bottom">
        <span>© 2026 悟空量化 · 保留所有权利</span>
        <span>本页数据实时来自平台自身数据管道</span>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import LoginForm from '../components/LoginForm.vue'
import '../assets/styles/landing.css'

defineOptions({ name: 'LandingPage' })

const emit = defineEmits(['login-success'])

/** Feather 风格描边图标（24x24, stroke） */
const ICON = {
  check: 'M20 6L9 17l-5-5',
  stairs: 'M3 20h4v-4h4v-4h4V8h4V4',
  fault: 'M3 17l6-6 4 3 3-5 5 6',
  mismatch: 'M4 4h7v7H4zM13 13h7v7h-7z',
  blackbox: 'M12 2l9 4v10l-9 4-9-4V6zM12 11v5M12 19h.01',
}

const NAV_LINKS = [
  { id: 'problem', label: '我们解决什么' },
  { id: 'belief', label: '我们的主张' },
  { id: 'value', label: '能带来什么' },
  { id: 'capability', label: '能力一览' },
]

const HERO_FACTS = ['口径统一', '先证伪再相信', '回测与实盘同链']

const PROBLEMS = [
  {
    icon: ICON.stairs,
    title: '门槛越堆越高',
    body: '研究平台越来越重，会用的人越来越少。复杂度和洞察力从来不是一回事。',
  },
  {
    icon: ICON.fault,
    title: '纸上赚钱，实盘亏钱',
    body: '从「回测曲线漂亮」到「真金白银不亏」，中间隔着一整条没人愿意补的断层。',
  },
  {
    icon: ICON.mismatch,
    title: '口径对不上，结论无法复现',
    body: '同一只股票在两个数据源里长成两个样子。你复现不出昨天的结论，就没法相信今天的结果。',
  },
  {
    icon: ICON.blackbox,
    title: '赚不知道为什么赚',
    body: '决策过程是黑箱。不可审计的收益，本质上就不可重复——下一次凭什么还是你？',
  },
]

const BELIEFS = [
  {
    num: '01',
    title: '可证伪，优先于可解释',
    body: '一个策略如果没法被证伪，那它的漂亮曲线只是运气。我们先设计「怎么推翻它」，再谈「怎么用它」。所以系统里必须有 IC、IR、分层收益和衰减检验——不是因为好看，是因为不测就等于没做。',
  },
  {
    num: '02',
    title: '口径，先于模型',
    body: '数据口径不统一，再精巧的因子也是在噪声上雕花。复权方式、成分股范围、交易日历、评分基准日——这些没有捷径，只有反复对账。我们宁愿在数据层多花三倍时间，也不想在结论上打一次折扣。',
  },
  {
    num: '03',
    title: '从研究到实盘，是同一条链',
    body: '回测用的口径、实盘用的口径、账本记的口径，必须是同一个。不换口径，不换逻辑，不换账本。这条原则很费劲，但它决定了一个策略能不能被相信、能不能被长期执行。',
  },
]

const ROLES = [
  {
    who: '个人投资者',
    title: '不用再拼装十几套工具',
    body: '选股、回测、组合、盯盘、复盘，在一套系统里跑完。最费时间的不是写策略，而是把数据接上、把口径对齐。',
    points: ['打开就是选股榜，不用自己攒数据源', '回测和实盘共用一份数据，一份口径', '持仓有评分、有风险标记、有每日复盘'],
  },
  {
    who: '策略开发者',
    title: '你写策略逻辑，不用写数据清洗',
    body: '因子库、有效性检验、参数扫描、组合构建共用同一套数据引擎。想法可以当天落地，而不是排在一周的数据清洗之后。',
    points: ['因子注册与有效性检验在同一处闭环', '参数扫描直接读线上同一份数据', '组合与交易计划从回测结果直接生成'],
  },
  {
    who: '研究团队',
    title: '结论可以被追溯到那一天',
    body: '评分、归因、审计链路天生留在系统里。任何一个结论都能追到具体因子、具体数据、具体基准日。',
    points: ['每次评分留痕：因子、权重、基准日', '组合收益与指数超额同口径对照', '结果可复现，不依赖某个人笔记本'],
  },
]

const CAPABILITIES = [
  { title: '多因子评分体系', body: '价值、成长、周期、技术、资金流、行业强度合成可解释的复合分。' },
  { title: '因子回测与证伪', body: 'IC / IR、分层收益、衰减检验——先证伪，再相信。' },
  { title: '组合优化与交易计划', body: '从目标权重到逐笔可执行的交易计划，规则先于冲动。' },
  { title: '模拟与实盘执行', body: '同一套策略代码，从模拟盘走到券商柜台，中间不换逻辑。' },
  { title: '行情与资金流数据管道', body: '日线、分钟线、ETF 实时行情、筹码分布，每日自动校验新鲜度。' },
  { title: 'AI 投研助手', body: '用自然语言问市场、问持仓、问策略，回答同样落在数据上。' },
]

const root = ref(null)
const navSolid = ref(false)

const live = reactive({
  todayText: '',
  baselineText: '',
  pipelineText: '',
  pipelinePct: null,
  news: [],
  newsMeta: '',
  newsFresh: true,
  loadFailed: false,
})

/* ---------------- 交互：平滑滚动 / 导航吸顶 / 滚动入场 ---------------- */

function scrollTo(id) {
  const target = document.getElementById(id)
  if (!target) return
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onScroll() {
  navSolid.value = window.scrollY > 24
  if (scrollTicking) return
  scrollTicking = true
  window.requestAnimationFrame(() => {
    scrollTicking = false
    revealInView()
  })
}

let observer = null
let scrollTicking = false
const revealed = new WeakSet()

function revealNode(el) {
  if (!el || revealed.has(el)) return
  revealed.add(el)
  el.classList.add('is-visible')
  observer?.unobserve(el)
}

/**
 * 兜底揭示：不依赖 IntersectionObserver。
 * IO 在无头/虚拟时钟等环境下可能不回调，若只依赖它，页面会留下大片空白。
 * 这里直接用 getBoundingClientRect 判定，滚动时再跑一遍。
 */
function revealInView() {
  const nodes = root.value?.querySelectorAll('[data-reveal]')
  if (!nodes) return
  const limit = window.innerHeight * 1.02
  nodes.forEach((el) => {
    if (revealed.has(el)) return
    const rect = el.getBoundingClientRect()
    if (rect.top < limit && rect.bottom > 0) revealNode(el)
  })
}

function setupReveal() {
  const nodes = root.value?.querySelectorAll('[data-reveal]')
  if (!nodes?.length) return

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) {
    nodes.forEach(revealNode)
    return
  }

  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) revealNode(entry.target)
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    )
    nodes.forEach((el) => observer.observe(el))
  }

  revealInView()
}

/* ---------------- 实时信号（只调公开接口） ---------------- */

/**
 * 访客页只允许访问免鉴权接口：401 会触发 request.js 的 handleUnauthorized，
 * 把访客直接踢到 /login。原始 fetch 走同一条相对路径，绕开 axios 拦截器。
 */
async function fetchPublicJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** '20261130' -> '2026-11-30（周一）' */
function formatDate(raw) {
  const text = String(raw || '').trim()
  if (!/^\d{8}$/.test(text)) return text
  const iso = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  const weekday = WEEKDAYS[new Date(`${iso}T00:00:00`).getDay()]
  return `${iso}（${weekday}）`
}

/** '20261130' -> '20261201'（跨月/跨年都要走日期算术，不能拼字符串） */
function addDays(raw, days) {
  const text = String(raw || '').trim()
  if (!/^\d{8}$/.test(text)) return ''
  const d = new Date(
    Number(text.slice(0, 4)),
    Number(text.slice(4, 6)) - 1,
    Number(text.slice(6, 8)),
  )
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 把分钟数说成人话。后端 age_minutes 在数据源长期没更新时会到几十万
 * （VOLC 侧要闻一度是 224370 分钟 ≈ 5 个月），原样印出来等于把运维问题
 * 摆在首页上；这里折算成 分钟/小时/天/月，并让调用方据此判断是否还谈得上「实时」。
 */
function humanizeAge(minutes) {
  if (!Number.isFinite(minutes)) return ''
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${Math.floor(minutes)} 分钟前`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} 小时前`
  const days = Math.floor(minutes / (60 * 24))
  if (days < 30) return `${days} 天前`
  return `${Math.floor(days / 30)} 个月前`
}

async function loadLiveSignals() {
  // 只调免鉴权接口；不拉个股排名——首页不出现任何具体标的。
  const [dateRes, pulseRes] = await Promise.allSettled([
    fetchPublicJson('/api/current-date'),
    fetchPublicJson('/api/data-pulse/overview'),
  ])

  if (dateRes.status === 'fulfilled') {
    const data = dateRes.value?.data
    if (data && typeof data === 'object') {
      // /api/current-date 返回的是「评分基准日」= 服务端今天减一天（T-1），
      // 不是数据延迟。所以今天 = 基准日 + 1 天，两个日期一起展示才说得通。
      const baseline = data.default_date
      live.baselineText = formatDate(baseline) || data.formatted_date || ''
      live.todayText = formatDate(addDays(baseline, 1))
    }
  }

  if (pulseRes.status === 'fulfilled') {
    const overview = pulseRes.value?.overview
    if (overview && typeof overview === 'object') {
      const health = overview.sync_health
      if (health && typeof health === 'object') {
        const healthy = Number(health.healthy)
        const total = Number(health.total_pipelines)
        if (Number.isFinite(total) && total > 0) {
          live.pipelineText = `${healthy} / ${total} 条正常`
          live.pipelinePct = Math.max(0, Math.min(100, Math.round(Number(health.health_pct ?? (healthy / total) * 100))))
        }
      }
      const news = overview.news
      if (news && typeof news === 'object') {
        const headlines = news.headlines
        if (headlines && typeof headlines === 'object') {
          live.news = Object.entries(headlines)
            .filter(([, title]) => typeof title === 'string' && title.trim())
            .slice(0, 4)
            .map(([category, title]) => ({ category, title }))
        }
        const total = Number(news.total)
        const age = Number(news.age_minutes)
        live.newsFresh = news.is_fresh !== false
        if (Number.isFinite(total)) {
          const ageText = humanizeAge(age)
          live.newsMeta = ageText ? `${total} 条 · ${ageText}` : `${total} 条`
        }
      }
    }
  }

  live.loadFailed = [dateRes, pulseRes].every((r) => r.status === 'rejected')
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  setupReveal()
  void loadLiveSignals()
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  observer?.disconnect()
})

function onLoginSuccess(payload) {
  emit('login-success', payload)
}
</script>
