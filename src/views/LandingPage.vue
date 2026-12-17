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
            <span class="landing-title__line">人不该整天</span>
            <span class="landing-title__line landing-title__line--accent">盯着 K 线</span>
          </h1>

          <p class="landing-lead">
            悟空量化替你盯数据、盯规则、盯纪律。你上班、开会、陪家人，收盘后看一份说人话的复盘；
            规则触发的时候，系统会提醒你。从数据、因子、回测到实盘，一条完整、可复现、能被证伪的链路，
            已经替你搭好。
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
          <p class="landing-login-card__note">不荐股 · 不承诺收益</p>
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
          AI 把写代码的门槛打下来了，但端到端仍然不容易：数据口径、回测可信度、实盘执行，
          每一段都能让结论失真。更麻烦的是，大多数工具默认你随时有空——而你要上班、开会、陪家人。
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

    <!-- ============ 为什么做这个 ============ -->
    <section id="story" class="landing-section landing-section--alt">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>为什么做这个</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          这套系统，最初是写给我自己的
        </h2>
        <div class="landing-story" data-reveal style="--lp-reveal-delay: 120ms">
          <p>
            我在大学时就接触了股市，2007 年那轮牛市赚过一些，后来又都亏了回去。那时候我才明白，
            看懂几根 K 线不难，难的是在波动里保持判断——
            尤其是在你没有时间、又被情绪推着走的时候。
          </p>
          <p>
            后来我也交过学费。交过不菲的会员费，跟着别人买过股票；一开始确实赚到过钱，
            但拉长时间看，最后大多又亏了回去。原因并不复杂：那不是我的认知，只是借来的判断。
            跟着人操作，久了会养成依赖，自己的能力反而得不到提高；行情一变，
            别人的一句话也替不了你自己的决定。
          </p>
          <p>
            在市场里真正赚到钱的人，大概只有两类：要么学巴菲特，有足够的耐心，
            真正理解行业、企业和经济背后的运行规律，知道一家企业的钱究竟是怎么赚来的；
            要么学西蒙斯，把模型和纪律做扎实——但这条路的前提，是极强的数学理解力和系统构造能力，
            不是普通人能轻易复制的。整天听着市场消息追涨杀跌，也许能赢几次，
            最终一定会把赚到的还回去。投资这件事带有很深的个人色彩——哪怕是你的好朋友，
            也未必能在关键时候帮上你。能依靠的，只有自己对市场、对公司、对风险的理解。
          </p>
          <p>
            再后来，我做了研发工作，需要非常专注的思考，其实也不适合盯盘。上班已经要动很多脑子、学很多东西，
            很难再留出精力关注股市。这也让我意识到：适合别人的炒股方式，也许并不适合我。
            我要么找到一种和自己生活节奏相容的办法，要么就远离股市。有很长一段时间，我选择了后者——
            精力和时间都不允许，我就没有碰股市。
          </p>
          <p>
            但问题不只是「没时间」。偶尔有时间盯盘，心情会跟着 K 线起起伏伏，一天下来头昏脑涨；
            行情不好时，整个人都是灰的。而行情不等你开完会——一个机会在会议里错过，一次犹豫在忙碌里变成亏损；
            等你回到屏幕前，价格已经不是那个价格。
          </p>
          <p>
            我不觉得这是投资该有的样子。人也该有意识地离市场远一点——我和一些专业做股票投资的朋友聊过，
            他们也有类似的感受：保持一点疏离，心里才静得下来，静能生慧，静下来才看得清。
            人不应该整天盯着 K 线。
          </p>
          <p>
            这些年我越来越确定：关键不是找到谁替你判断，而是打磨自己的认知。
            这也是我开发这套系统的初衷——不是为了替我下单，而是为了逼自己把问题想明白。
            我是真的有兴趣搞懂金融现象背后的原因：为什么涨、为什么跌，钱从哪里来、又去了哪里。
          </p>
          <p>
            所以我做了这套系统：它替我盯数据、盯规则、盯纪律，把该看的整理好，把该提醒的提醒到；
            但它不替我决定买什么、卖什么、什么时候动手——决定仍然由我做。
            它不是荐股平台，不承诺收益。它是一套帮我打磨认知的工具，
            也帮我把时间和情绪从盘面里拿回来。
          </p>
          <p>
            我先用它帮自己。如果它也能帮到和我有类似问题的人，欢迎来交流群聊聊：
            <a class="landing-story__link" :href="QQ_GROUP_URL" target="_blank" rel="noopener">QQ 群 {{ QQ_GROUP_NUMBER }}</a>。
            那里只聊工具、数据和研究方法，不荐股。
          </p>
          <p class="landing-story__sign">—— 悟空量化作者</p>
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

    <!-- ============ 研究档案 ============ -->
    <section id="research" class="landing-section landing-section--alt">
      <div class="landing-section__inner">
        <span class="landing-kicker" data-reveal>研究档案</span>
        <h2 class="landing-heading" data-reveal style="--lp-reveal-delay: 60ms">
          我们怎么想，也怎么写下来
        </h2>
        <p class="landing-subheading" data-reveal style="--lp-reveal-delay: 120ms">
          不是荐股，是把数据、口径和边界摊开给你看。
        </p>

        <div class="landing-research">
          <a
            v-for="article in researchArticles"
            :key="article.slug"
            class="landing-research-card"
            :href="article.href"
            data-reveal
            style="--lp-reveal-delay: 180ms"
          >
            <div class="landing-research-card__media">
              <img
                :src="article.cover"
                :alt="article.coverAlt"
                width="1720"
                height="1250"
                loading="lazy"
              >
            </div>
            <div class="landing-research-card__body">
              <span class="landing-research-card__meta">{{ article.meta }}</span>
              <h3>{{ article.title }}</h3>
              <p>{{ article.summary }}</p>
              <span class="landing-research-card__more">阅读全文 <span aria-hidden="true">→</span></span>
            </div>
          </a>
          <a
            v-for="library in researchLibraries"
            :key="library.key"
            class="landing-library-band"
            :href="library.href"
            data-reveal
          >
            <span class="landing-library-band__kicker">{{ library.kicker }}</span>
            <span class="landing-library-band__title">{{ library.title }}</span>
            <span class="landing-library-band__desc">{{ library.desc }}</span>
            <span class="landing-library-band__arrow">{{ library.arrow }}</span>
          </a>
        </div>

        <a class="landing-research__all" href="/articles/">全部文章 →</a>
      </div>
    </section>

    <!-- ============ CTA ============ -->
    <section class="landing-cta">
      <div class="landing-cta__inner" data-reveal>
        <h2>投资不该以「有没有时间盯盘」为门槛</h2>
        <p>
          你的问题值得被认真回答——哪怕你每天只有十分钟。
          先注册，看看我们是怎么把一条研究链路走通的；至于要不要每天盯盘，你可以自己决定。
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
          <p>面向 A 股的 AI 量化投研平台：替没有时间盯盘的人，把数据、因子、回测、组合与实盘用同一套口径串成一条链。</p>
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
        <div>
          <h5>研究</h5>
          <ul>
            <li><a href="/articles/">全部文章</a></li>
            <li><a href="/articles/national-team/">国家队动向</a></li>
            <li><a href="/articles/buffett/">巴菲特致股东信</a></li>
          </ul>
        </div>
        <div>
          <h5>交流</h5>
          <ul>
            <li><a :href="QQ_GROUP_URL" target="_blank" rel="noopener">QQ 群：{{ QQ_GROUP_NUMBER }}</a></li>
            <li>只聊工具、数据和研究方法，不荐股</li>
          </ul>
          <a
            class="landing-footer__qr"
            :href="QQ_GROUP_URL"
            target="_blank"
            rel="noopener"
            aria-label="加入悟空量化用户交流 QQ 群"
          >
            <img src="/qq-group-1094178091.jpg" alt="悟空量化用户交流 QQ 群二维码" />
          </a>
        </div>
      </div>
      <div class="landing-footer__bottom">
        <span>© 2026 悟空量化 · 保留所有权利</span>
        <span>本页数据实时来自平台自身数据管道</span>
        <p class="landing-footer__disclaimer">
          本平台为量化研究工具，不提供证券投资咨询或荐股服务；所有数据、评分与分析仅供研究参考，不构成投资建议。投资有风险，决策需谨慎。
        </p>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import LoginForm from '../components/LoginForm.vue'
import { useLiveSignals } from '../composables/useLiveSignals'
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
  { id: 'story', label: '为什么做这个' },
  { id: 'belief', label: '我们的主张' },
  { id: 'value', label: '能带来什么' },
  { id: 'capability', label: '能力一览' },
  { id: 'research', label: '研究' },
]

const HERO_FACTS = ['不用一直盯盘', '规则先于情绪', '研究到实盘同链']

const QQ_GROUP_NUMBER = '1094178091'
const QQ_GROUP_URL = 'https://qun.qq.com/universal-share/share?ac=1&authKey=jmkqEvG5P1aBa%2B4x15gD62hiBjFykSBdu99coyYxw3iAvDiem2FPiX6YeikyyPEg&busi_data=eyJncm91cENvZGUiOiIxMDk0MTc4MDkxIiwidG9rZW4iOiJ2a1BkUjFTSVI0ajMzb01KZGxuQlFrdmtlM3E3ZzlTaG1tQ0JwNTZrUFUvbWprcXZrOWhVcWxFV0dDOXk2OWFNIiwidWluIjoiMjQ2MDY4NiJ9&data=qyWHq2z--gnyK_iVS1uuhaGixfoIw9o7xDRDDUYFDb92vlhWzPSHVQwQL2uPSJs2mg4zTmZHFyYWLfO-6pfpWg&svctype=4&tempid=h5_group_info'

const PROBLEMS = [
  {
    icon: ICON.stairs,
    title: '你缺的不是工具，是时间',
    body: '行情不等你开完会。一个机会在会议里错过，一次犹豫在忙碌里变成亏损；等你回到屏幕前，价格已经不是那个价格。',
  },
  {
    icon: ICON.fault,
    title: '拿得住回测，拿不住实盘',
    body: '不是策略不行，是人扛不住。回测里能拿住的仓位，实盘里一个波动就卖了；一天下来，头昏脑涨，行情不好时心情跟着灰暗。',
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
    body: '回测用的口径、实盘用的口径、账本记的口径，必须是同一个。不换口径，不换逻辑，不换账本。这条原则很费劲，但它决定了一个策略能不能被相信、能不能被长期执行——也决定了你不用把同一条研究重做一遍。',
  },
]

const ROLES = [
  {
    who: '个人投资者',
    title: '不用再被行情绑在屏幕前',
    body: '选股、回测、组合、复盘，在一套系统里跑完。你上班、开会、陪家人，每天收盘后十分钟，足够你看清今天发生了什么、明天要不要动手。',
    points: ['打开就是选股榜，不用自己攒数据源', '持仓有评分、有风险标记、有每日复盘', '规则触发才提醒，不用全天候在线'],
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
  { title: 'AI 投研助手', body: '用自然语言问市场、问持仓、问策略，回答同样落在数据上；它不替你下注，只帮你看清。' },
]

const FALLBACK_RESEARCH_ARTICLES = [
  {
    slug: 'national-team',
    href: '/articles/national-team/',
    title: 'A 股最神秘的买家，今天出手了吗？',
    summary: '我们把国家队留在 ETF 里的脚印，拆成了四层证据。它不预测明天，但它能回答今天。',
    meta: '为什么做 · 国家队动向 · 2026-12-13 · 12 分钟',
    cover: '/articles/assets/national-team-cover.png',
    coverAlt: '六个干净 ETF 池的份额撤退与回补曲线',
  },
]

const researchArticles = ref(FALLBACK_RESEARCH_ARTICLES)

const FALLBACK_RESEARCH_LIBRARIES = [
  {
    key: 'buffett',
    href: '/articles/buffett/',
    kicker: '资料库 · 免费阅读',
    title: '巴菲特致股东信',
    desc: '1957—2022 · 85 封中文译本 · 75 封英文原文 · 支持中英对照',
    arrow: '进入书信库 →',
  },
]

const researchLibraries = ref(FALLBACK_RESEARCH_LIBRARIES)

function normalizeResearchArticle(article) {
  const meta = [
    article.kind_label,
    article.module_title,
    article.published_at,
    article.reading_time ? `${article.reading_time} 分钟` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    slug: article.slug,
    href: article.url || `/articles/${article.slug}/`,
    title: article.title,
    summary: article.summary,
    meta,
    cover: article.cover,
    coverAlt: article.coverAlt || article.title,
  }
}

function normalizeResearchLibrary(library) {
  const parts = []
  if (library.year_start && library.year_end) parts.push(`${library.year_start}—${library.year_end}`)
  if (library.count) parts.push(`${library.count} 封中文译本`)
  if (library.count_en) parts.push(`${library.count_en} 封英文原文`)
  if (library.count && library.count_en) parts.push('支持中英对照')
  return {
    key: library.key || library.url,
    href: library.url || `/articles/${library.key}/`,
    kicker: '资料库 · 免费阅读',
    title: library.title || library.title_en || '资料库',
    desc: parts.join(' · '),
    arrow: '进入资料库 →',
  }
}

async function loadResearchArticles() {
  try {
    const response = await fetch('/articles/content.json', { cache: 'no-store' })
    if (!response.ok) return
    const manifest = await response.json()
    const articles = Array.isArray(manifest?.articles)
      ? manifest.articles.filter((article) => article?.status === 'active' && article?.slug && article?.title)
      : []
    if (articles.length) {
      articles.sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')))
      researchArticles.value = articles.slice(0, 3).map(normalizeResearchArticle)
    }
    const libraries = Array.isArray(manifest?.libraries)
      ? manifest.libraries.filter((library) => library && (library.title || library.title_en) && (library.url || library.key))
      : []
    if (libraries.length) {
      researchLibraries.value = libraries.map(normalizeResearchLibrary)
    }
  } catch {
    // Keep the bundled fallback until the content archive is mounted.
  }
}

const root = ref(null)
const navSolid = ref(false)

/* 运行信号：与登录后主控室共用同一份取数与口径 */
const { live, load: loadLiveSignals } = useLiveSignals()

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

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  setupReveal()
  void loadLiveSignals()
  void loadResearchArticles()

  const hash = window.location.hash.replace(/^#/, '')
  if (hash) {
    window.requestAnimationFrame(() => scrollTo(hash))
  }
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  observer?.disconnect()
})

function onLoginSuccess(payload) {
  emit('login-success', payload)
}
</script>
