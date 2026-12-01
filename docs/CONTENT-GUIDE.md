# 内容编辑与数据录入规范

按 2026-11-26 的代码整理。规则后面写明由哪个脚本或测试检查；没有写检查方式的，靠人工核对。`npm run validate` 在每次 `npm run build` 之前自动运行，报错就中止构建；`npm test` 不随构建运行，发布前要单独跑。

## 1. 文章（content/guides/、content/comparisons/）

### 1.1 文件与 URL

- 文件名即 slug：`content/guides/<slug>.mdx` → `/guides/<slug>/`；`content/comparisons/<slug>.mdx` → `/articles/<slug>/`（编辑对比文章不再用 `/compare/<slug>/`，`/compare/` 留给比较工具）。frontmatter 的 `slug` 必须与文件名一致（校验报错）。
- slug 只能用小写字母、数字、连字符，发布后不改。年份只写在标题里、按年更新，slug 不放年份；已公开的 `complete-guide-2026`、`node-speedtest-guide-2026` 保持原地址。
- 对比文章 slug 写成 `<品牌A 的 slug>-vs-<品牌B 的 slug>`（先后不限，如 `dalaoyun-vs-wavenet`），用 `data/brands.json` 里的 slug，不用别名。保持原地址的例外：已发布的 `v2yun-vs-lingmao`、`flashleap-vs-guangsu`、`muguang-vs-breezenet`，以及两篇草稿 `lingdongyun-vs-muguang`、`breezenet-vs-flycat`。这一条和上一条由 `tests/url-naming.test.ts` 检查；要破例，把 slug 加进测试里的白名单并写明原因。
- 指南、对比文章、品牌页和记录页只生成现有页面的地址（`lib/static-params.ts`，各页 `dynamicParams = false`）：正式站点上，新页面要重新构建后才能打开；不存在、未发布或大小写不同的地址返回完整的 404 页面。
- 旧地址（早期的 `/review/`、`/compare/<slug>/` 等）的 301 跳转由 `lib/legacy-redirects.ts` 按现有数据生成，`next.config.ts` 读取，终点只会是能打开的页面，不在页面里手写跳转。已发布的品牌或对比文章换了 slug 时，把旧 slug 登记到 `BRAND_SLUG_ALIASES` 或 `LEGACY_COMPARISON_SLUGS`。

### 1.2 Frontmatter 模板

```yaml
---
title: "文章标题（全站唯一；页面 H1 与面包屑用它）"
seoTitle: "可选：单独指定页面 <title>"
slug: article-slug
description: "Meta Description，直接概括结论"
status: draft            # draft | in_review | published | archived
category: guide          # guide | scenario | knowledge | comparison
intent: "这篇文章回答的搜索意图（编辑字段，页面不显示）"
publishedAt: 2026-11-12  # 首次公开日期，之后不改
updatedAt: 2026-11-12    # 只在正文实质修改时更新；页面的 lastmod 与「页面更新」取它与更新记录点名日期中较晚的那个（只改了卡片、数据表、相关文章时不改它，在更新记录里点名这一页即可）
reviewedAt: 2026-11-12   # 资料核验日期：逐项复核过才改；已发布文章必填
author: 机场比较编辑部
tags: [标签1, 标签2, "2026"]   # 纯数字标签要加引号
relatedBrands: []        # 品牌 id 列表（data/brands.json 的 id）；指南会出现在这些品牌页的相关指南里
related: [other-slug]    # 相关的指南或对比文章 slug，必须存在；怎样显示见 1.8
sources:
  - title: 来源名称
    url: https://...      # 可省略；站内来源写 /pricing/ 这样的路径
    accessedAt: 2026-11-12
    note: 用途说明
faq:
  - q: "问题"
    a: "原创回答（纯文本，用于 FAQPage 结构化数据）"
featured: false          # true 时排在首页「精选原创文章」前面
noindex: false
scenario: low-budget     # 仅 category=scenario 时填写，对应 lib/scenarios.ts 的 id
---
```

- 页面 `<title>` 用 `seoTitle`，没写就用 `title`。`lib/seo.ts` 的 `documentTitle` 只在加上「｜机场比较」后显示宽度（汉字与中文标点计 2，其余计 1）不超过 64 时才加后缀；`npm run seo:check -- --base <站点地址>` 对显示宽度超过 64 的 Title 报错。标题较长时另写一个 `seoTitle`（schema 限 4–70 字）。
- `description`：schema 限 20–200 字；`seo:check` 要求显示宽度在 100–320 之间（约 50–160 个汉字），超过 240 只提示。
- 已发布文章的 `title` 与 `seoTitle` 不能与 `/guides/` 的分组标题（`lib/guide-topics.ts` 的 `heading`），或 `/compare/`、`/ranking/` 的两个区块标题（`lib/hub-headings.ts`）相同，`tests/site-structure.test.ts` 检查。
- 指南在 `/guides/` 的分组由 `lib/guide-topics.ts` 按 `category` 与 `tags` 现算：`scenario` 归「使用场景」，`knowledge` 归「入门与知识库」；`category` 为 `guide` 的按标签归组，新指南至少写一个分组标签（例如 价格、套餐、流量、每GB成本 / 测速、晚高峰、稳定性 / 线路、IEPL、Clash、客户端，完整列表见 `GUIDE_TOPICS`），否则归入「入门与知识库」。标签按原样比对（写「每GB成本」，不带空格），一篇只能命中一组，`tests/site-structure.test.ts` 检查。
- 对比文章的 `seoTitle` 写成「X和Y机场哪个好？…」或「X和Y机场哪个便宜？…」，第一段写出两家的别名或英文名，例如「唯兔云（V2云、OnlyRabbit）」。这一条没有自动检查。
- `faq` 的答案在页面上原样输出为纯文本，不能放链接或 Markdown；同一篇里问题不要重复。指南的 FAQ 全部写进 FAQPage 结构化数据；对比文章与品牌档案里的优惠码问答不写进去（见 1.7）。
- `sources`：站内来源（以单个 `/` 开头）在页面上是普通站内链接（同一窗口、不加 nofollow）；站外来源在新窗口打开，带 `rel="noopener noreferrer nofollow"`；没有 `url` 的只显示标题。指南没有 `sources` 时，页尾写「本文为平台独立整理的通用方法说明，未引用特定品牌资料。」，所以引用了品牌资料、套餐数据或测速记录的文章都要列出来源（站内的品牌百科、价格表、记录页也算）。`tests/source-links.test.ts` 检查站内来源不带 nofollow。

### 1.3 正文结构（正式发布的文章必须具备）

1. `<KeyTakeaway>`：开头直接回答搜索问题。
2. `## ` 二级标题分节（目录自动生成；正文不要出现 `#` 一级标题）。
3. 有依据的比较表格（GFM 表格）。示例里的价格写明「价格与流量的组合为说明用，不对应任何品牌的具体套餐」（单看金额可能与某个真实套餐相同）；不涉及价格的用量估算写「数字为说明用」即可。
4. 实用案例或 `<Formula>` 计算说明。
5. 优点、限制与适用场景（可用 `<ProsCons pros={[...]} cons={[...]} />`）。
6. 相关内部链接（站内链接写成 `/guides/xxx/`，以 `/` 结尾；锚文本规则见 1.9）。
7. 原创 FAQ（frontmatter 的 `faq`）。
8. `## 结论` 明确结论。
9. 资料来源与核验日期（frontmatter 的 `sources`、`reviewedAt`）。

可用组件：`<KeyTakeaway>`、`<Callout type="info|warning|tip" title="...">`、`<ProsCons pros cons />`、`<Formula>`。

数据组件（服务端渲染，数字直接读已核实的数据，资料更新后自动变化，正文里不要再手写这些数字）：

- `<PlanPriceStats />`：按计费类别统计已核实套餐（套餐数，实际付款金额的最低、中位数与最高，折算月价与每 GB 成本的中位数），独享 / 定制单列在最后。嵌入它的是 cost-per-gb-analysis、plan-price-comparison-method、scenario-low-budget、traffic-and-device-limits 这 4 篇，表格前一段要写明「独享 / 定制套餐」单列；`tests/data-blocks.test.ts` 检查这份名单和这段说明，在别的文章里加这张表要同步改测试。
- `<BrandSubscriptionTable />`：各品牌的订阅链接政策、可导入的第三方客户端与协议。
- `<MonthlyPlanPicks minMonthlyGB={500} />`：每个品牌在流量范围内最便宜的一档常规月付（也可写 `maxMonthlyGB`，或两个都写），不含标注限时开放的活动档与独享 / 定制，表下列出没有这类月付档的品牌；流量换算待确认的套餐，流量与每 GB 后面自动带「（换算待确认）」。
- `<LowBudgetTiers />`：常规月付最低一档（价格不超过常规月付最低价加 ¥1，见 `MONTHLY_FLOOR_BAND_YUAN`）、年付小包、不限时流量包三类低价档位。
- `<UsageCostExample usageGB={50} />`：按每月实际用量，算每月额度够用的年付小包（最便宜的两档）、常规月付（最便宜的一档），以及每 GB 单价最低的流量包各花多少钱，不含限时开放的活动档；「折合每月」一栏是换算值。
- `<CycleDiscountStats />`：季付、半年付、年付、两年付、三年付比连续月付省下的比例（同一品牌、同名、每月流量相同的常规周期套餐配对）。
- `<DeviceRouterFacts />`：周期套餐的设备台数、写了台数上限的套餐，以及品牌资料写明支持路由器的品牌。
- `<BrandProfileTable columns="…" />`：每个品牌一行的资料对照表，列名见 `lib/article-data.ts` 的 `BRAND_PROFILE_COLUMNS`：`lineTypes` 线路类型、`regions` 节点地区、`nodes` 节点数、`protocols` 协议、`subscription` 订阅链接政策、`speedPolicy` 倍率、限速与流量规则（品牌自述）、`support` 客服渠道与响应说明、`claimedAi` AI 工具（品牌自述）、`aiRecords` 品牌方提供的 AI 检测（链接到记录页，本站未复测）。
- `<DataFigure name="…" />`：句子里的单个全站性数字，名称见 `ARTICLE_FIGURE_NAMES`：`publishedBrandCount` 收录品牌数；`clashFormatBrandCount` 资料列出 Clash 或 Mihomo 格式的品牌数；`subscriptionNotProvidedCount` 官方不提供订阅链接的品牌数；`monthlyFloorRange`、`monthlyFloorTraffic` 常规月付最低一档的价格区间与每月流量；`annualLiteRange`、`annualLiteMonthlyRange`、`annualLiteTraffic` 年付小包的一次付款区间、折算月价区间与每月流量；`packMinPrice` 流量包最低价；`annualDiscountMedian` 年付比连续月付省下比例的中位数；`annualPairsBelow20` 年付省下不到 20% 的组数（写成「N 组（共 M 组）」）。

数据组件只统计已发布、非演示品牌的已核实套餐（`<PlanPriceStats />` 把其他币种分行列出，其余组件只算人民币标价）；算不出来的显示「暂无可核实数据」，不显示 0。写法固定，`tests/article-data.test.ts` 逐篇检查 content/ 下的全部 MDX：`<DataFigure name="…" />`、`<BrandProfileTable columns="regions,nodes" />`（列名之间只用逗号），数字属性写成 `usageGB={50}`、`minMonthlyGB={500}` 这样的花括号整数。名称或列名写错时，页面渲染直接报错，构建失败。

frontmatter（标题、摘要、FAQ）里放不了组件。scenario-low-budget 的 frontmatter 与 lib/scenarios.ts 低预算摘要里的金额与流量、“周期套餐资料都写明不限设备”“流量包限 1–3 台”这类全站性说法，以及对比文章与品牌档案里长周期价占连续月付的百分比，都由 scripts/guards/article-numbers.ts 在 npm run validate 时按数据核对，对不上就报错。完整的检查清单见 1.10。

视频与会议的流量按「码率（Mbps）× 0.45 = 每小时 GB」换算（1 Mbps 持续一小时约 0.45 GB）。码率取常见参考范围：1080p 5–8 Mbps，4K 15–25 Mbps，4K HDR 25–40 Mbps，会议每一路 720p 1.5–3 Mbps、1080p 3–5 Mbps（上传与接收各算一路）；选档按「估算用量 × 1.3 × 倍率」。`tests/usage-arithmetic.test.ts` 用同一组码率核对 scenario-4k-streaming、traffic-and-device-limits、scenario-multi-device、scenario-remote-work、cost-per-gb-analysis 与 lingdongyun-vs-feimaoyun 里的区间，并且不许任何 MDX 再出现旧估算 7–10 GB、1.5–3 GB、0.8–2 GB、420–600、400–600 GB。改这些数字时同步改测试。

### 1.4 MDX 写作注意

- 正文中不要直接写 `<`、`{`、`}`（MDX 会当作 JSX），用“小于”“≤”代替。
- 中文加粗：闭合的 `**` 前面不要紧跟中文标点、后面不要紧跟汉字。写成 `**要点**。` 而不是 `**要点。**然后`。
- 组件内容与标签之间保持换行，组件属性可以多行书写。
- 链接用 Markdown 写法 `[文字](/guides/xxx/)`。站内链接（以 `/` 或 `#` 开头）渲染成只在悬停、聚焦或触摸时预取的站内链接；站外链接自动在新窗口打开并带 `rel="noopener noreferrer nofollow"`，不用自己写 `rel`。

### 1.5 发布规则

- 文章状态有四种：`draft` 草稿 / `in_review` 已导入、正在核对数据 / `published` 已发布 / `archived` 已下线。只有 `published` 进入正式列表与 sitemap。`noindex: true` 的指南照常能打开，但不进 sitemap 与 /feed.xml；`noindex: true` 的对比文章在正式环境返回 404。
- `draft` 与 `in_review` 的文章只在开发环境或 `CONTENT_PREVIEW=true` 时可访问（带草稿横幅与 noindex），生产环境返回 404，不进入 sitemap。
- 已发布文章不得包含“【待核实后填写】”占位（校验会阻止构建）。
- 品牌对比文章（`content/comparisons/`）发布前必须：两家品牌 `dataStatus: verified` 且 `status: published`、`data/comparisons.json` 中对应记录 `status: published`、文中每个价格与流量数字都回套餐数据逐项核对过。校验脚本会检查前两项，第三项靠人工核对（脚本只会把对不上的金额与流量列成警告）。
- **文章要给出速度或晚高峰稳定性结论，还必须先完成至少一轮同环境晚高峰实测。** 本站目前没有可发布的测速记录，所以 2026-11-17 发布的六篇对比文章一律不下速度结论，只比资料面能核对的部分（价格、流量、线路类别、地区、客户端、条款），并在正文里写明本站未自测。这条原本写成「所有对比文章发布前都要做一轮实测」，与实际做法不符，已按此改写。
- 实测口径暂停期间（`FIELD_TEST_POLICY.paused` 为 `true`，见 4.0），页面上的文字不能把本站自己的测速写成正在进行或已有结果（例如「本站的每条测速记录都注明…」「本站定期测速」）；以后的做法写成「恢复公开实测后，每条记录将…」。引用品牌方或第三方的记录时，同一句写明「品牌方提供、本站未复测」（第三方的写「第三方提供」）。校验按 `scripts/validate-content.ts` 的 `PAUSED_SITE_TEST_CLAIMS` 检查已发布的指南、对比文章与品牌档案；口径恢复以后，反过来检查还写着「本站暂不提供实测截图」「资料面排名」的地方。
- 全站性比较（「全站最低」「本站已发布品牌中最高」这类）要在同一句写明截至日期（「截至 2026-11-26」「截至 2026 年 11 月」或「按 2026-11-26 核实」），或者登记到 `scripts/checks/brand-data.ts` 的 `SUPERLATIVE_CLAIMS` 由数据复核；两样都没有，`npm run validate` 报错。能只比两家的就只比两家。
- 价格的说法：长周期写「一次付 ¥X」，折算月价写明是换算值（「折合每月」），不写成按月扣款；一次性流量包写总流量，不写成每月流量；IEPL、IPLC、BGP 是线路类型，不是协议。
- 已发布文章（指南、对比文章、品牌档案）的正文不放推广链接，推广链接只出现在品牌页的购买入口；校验会按品牌的推广链接域名检查。
- 篇幅参考：长篇文章 1000–1800 汉字，不强制凑字数；场景专题 600–1000 汉字。

### 1.6 日期：首发、正文修改、资料核验与「页面更新」

- `publishedAt`：首次公开那天（北京时间），与点名发布它的那条更新记录同一天，之后不改。
- `updatedAt`：只有这篇自己的文字（标题、摘要、正文、FAQ、来源说明）实质修改时，才改成修改当天。只是数据组件读到的数据变了、卡片或相关文章变了、页面模板改了，都不改它，在更新记录里点名这一页。
- `reviewedAt`：对照品牌与套餐资料，把文中的数字和说法逐项重新核对过以后才改；只改了文字不算复核。已发布文章必填。
- `npm run validate` 检查：`updatedAt` 不早于 `publishedAt`；已发布文章有 `reviewedAt`。
- 「页面更新」= `updatedAt` 与更新记录里最近点名这一页的日期取较晚（`lib/page-dates.ts` 的 `getArticlePageLastModified`）。sitemap 的 lastmod、Article 结构化数据的 dateModified、Open Graph 的修改时间与 /feed.xml 的更新时间都是这同一个值。
- 指南页头写「首发」「页面更新」「资料核验」；页尾写「首次发布 · 正文最近修改（`updatedAt`）· 页面更新 · 资料核验」，「页面更新」与正文最近修改相同时不重复写。对比文章页头写「首发」「页面更新」，另有「资料整理日期」（`updatedAt`）与「数据核验」（`reviewedAt`）。品牌档案的日期见 2.3。
- 更新记录用 `npm run changelog -- --type content --summary "…" --paths /guides/x/ /guides/ [--id 英文短名]` 写入：日期按北京时间，路径以 `/` 开头、以 `/` 结尾，id 不重复（`npm run validate` 也会查重）。`--paths` 点名每个可见文字变了的页面，包括只有卡片、列表或数据表变了的页面；改了 `updatedAt` 时，显示这篇卡片的页面（首页「精选原创文章」、/guides/ 的「最近更新」等）也要点名。部署后用 `npm run indexnow -- --changelog <id>` 提交这条记录点名的页面。

### 1.7 优惠码与推广信息

商业推广声明（/disclosure/）写的是：品牌页与品牌对比文章里出现的优惠码属于推广信息，放在带“推广信息”标注的位置。文章照下面写，`tests/brand-promo-labels.test.ts` 检查已发布的品牌档案与对比文章，连同页面实际输出的结构化数据：

- 优惠码只写在品牌档案和对比文章里，指南不写（指南的 FAQ 会全部写进结构化数据）。
- 标题、seoTitle、摘要、标签，以及品牌档案的一句话结论、主要特点、适合与不适合，都不提优惠码，结论不以优惠码为条件。
- 正文里的优惠码只放在 `<Callout type="warning" title="推广信息：优惠码">` 框里，框内写「优惠码属于商业推广内容，不影响本站的数据与评分，详见[商业推广声明](/disclosure/)。」。写在表格、`<KeyTakeaway>` 或普通的“注意”框里都算框外。
- 提到优惠码的 FAQ：问题以「推广信息：」开头，答案以「优惠码属于商业推广内容，不影响本站的数据与评分，规则写在商业推广声明页（页脚可进入）。」收尾，不写「详见」（答案是纯文本，点不了）。这类问答在页面上照常显示，但不写进 FAQPage（`lib/brand-articles.ts` 的 `editorialFaqForJsonLd`）。
- 怎样算提到优惠码：出现优惠码、折扣码、“八折码”这类“×折码”、优惠券、推广码、促销码、coupon、promo code，或者写出这篇涉及品牌的码本身（不分大小写）。码与品牌名相同的（例如 firefly、U1S1），只有紧跟折扣（「Firefly 为 8 折」）或写明填写（「填 u1s1」）时才算。
- 文中写出的码必须与 `data/brands.json` 的 `promo.code` 一致；对比文章只写这两家的码。
- 品牌卡四行（2.1）、套餐名称与说明（第 3 节）都不写码本身；套餐说明可以写「不适用优惠码」这样的条款。
- 优惠码、推广链接与赞助都不参与评分与排序。

### 1.8 相关内容

挑选规则在 `lib/related-scoring.ts`，页面通过 `lib/related-content.ts` 调用，只从已发布的文章里挑。标签比较前去掉空白、转小写（「每 GB 成本」与「每GB成本」算同一个；1.2 的指南分组则按原样比对）。

- 指南页底部「相关内容」：
  1. `related` 写明的指南与对比文章，按书写顺序全部显示、不截断（找不到或未发布的跳过）；
  2. 写明的对比文章不到两篇时，补上在 `related` 里点名了这篇指南的对比文章（共有标签多的在前，再按 slug），补到两篇为止；
  3. 总数还不到 4 篇时，按共有至少一个标签补指南。
- 场景专题（`category: scenario`）底部另有「其他使用场景」，列出 `lib/scenarios.ts` 里其余有已发布指南的场景。
- 对比文章侧栏「相关对比」最多 3 篇：`related` 里写明的对比文章排最前（按书写顺序）；其余按相关度排，涉及同一品牌 +100，`related` 里同时写了同一篇已发布指南每篇 +2，共有一个少见标签（不超过一半对比文章带的标签）每个 +1；同分时按 slug 排序后、从这一篇往后数的循环距离先后。
- 对比文章「相关指南」：`related` 里写明的已发布指南，按书写顺序全部列出、不截断。
- 品牌页：涉及这个品牌的已发布对比文章自动列出；相关指南先列品牌档案 `related` 写明的指南，再列 `relatedBrands` 含这个品牌的指南，最多 6 篇。
- 检查：`npm run validate` 要求 `related` 里的 slug 都存在；`tests/related-content.test.ts` 要求每篇已发布对比文章至少出现在另外两篇的「相关对比」里、complete-guide-2026 写明的条目按顺序全部出现、cost-per-gb-analysis 至少带一篇对比文章。新增或下线对比文章、改动 `related` 之后跑一遍这个测试。

### 1.9 站内链接、锚点与锚文本

- 正文二、三级标题的 id 由 rehype-slug 生成，算法是 github-slugger：英文转小写、空格变连字符、去掉大部分标点，汉字保留；页面目录用同一套算法（`lib/articles.ts` 的 `extractToc`）。同一篇里标题文字重复时，后一个 id 带 `-1`。
- 链接到另一篇的某一节写成 `/guides/<slug>/#<id>`，例如「原版 Clash 内核与 mihomo 内核」→ `/guides/clash-compatibility-guide/#原版-clash-内核与-mihomo-内核`。改标题会让这类链接失效，改之前在 `content/` 里搜索旧 id；除了术语页，没有自动检查。
- 链接到固定页面的区块，只用页面上已有的 id：`/methodology/#timing`、`/methodology/#compat`、`/methodology/#external`、`/ranking/#compat`，首页的 `/#filter`、`/#scenarios`。
- 术语页 `/guides/glossary/`：分组是二级标题，每个词条一个三级标题。`lib/glossary.ts` 的 `GLOSSARY` 是首页「机场知识库」模块的词条：`term` 必须与 glossary.mdx 的三级标题一字不差，`id` 由 github-slugger 按 `term` 算出（「BGP 中转」→ `bgp-中转`），第一个词条是「机场」，摘要不提 VPN 与「科学上网」。新增或改名词条时两处一起改；词条页可以有 `GLOSSARY` 以外的三级标题（例如「订阅链接政策」「年付小包」），首页不显示它们。`tests/glossary-anchors.test.ts` 检查。
- 锚文本写清楚目标是什么：用目标页的标题或准确的短名（「IPLC 与 IEPL 的区别」「晚高峰稳定性测量方法」「评分方法」），不用「区别」「测量方法」「点这里」「查看」或路径；`/methodology/` 不叫「测试方法」。
- 同一段锚文本只指向一个地址。链接测速与检测记录页时，锚文本带品牌名、记录名称与日期，与记录页的 Title 相同，例如「[灵猫节点批量测速（2026-07-19，品牌方提供）](/speedtests/lingmao-node-batch-2026-07-19/)」（也可以省掉「，品牌方提供」）；不写「测速记录」「7 月 19 日的记录」这类不带品牌名的文字，否则两个品牌同一天的同名记录会得到同样的锚文本。页面代码生成的记录链接同样带品牌名（`lib/field-tests.ts` 的 `fieldTestName`、`lib/record-links.ts`）。
- 正文链接的目标要能打开。正文里的站内链接没有自动检查（只有 frontmatter 的 `related` 由校验检查）；下线页面或改 slug 之前，先在 `content/` 里搜索它的路径。

### 1.10 校验与测试一览

`npm run validate`（`scripts/validate-content.ts`）报错的检查，任何一项不过就不能构建：

| 检查 | 范围 | 代码 |
| --- | --- | --- |
| 数据文件的格式、引用与唯一性；线路类型与协议没有填错栏；一次性套餐的流量不是每月重置 | data/*.json | scripts/validate-content.ts |
| frontmatter 字段与格式；slug 与文件名一致；updatedAt 不早于 publishedAt；正文没有 H1；已发布的要有 reviewedAt、不含「【待核实后填写】」 | 指南、对比文章、品牌档案 | 同上 |
| related、relatedBrands、scenario 的引用都存在 | 指南、对比文章（品牌档案查 related、similarBrands） | 同上 |
| 只用八个固定二级标题、必写分节齐全；slug 与品牌一致、title 含品牌名；品牌资料已核实才能发布 | 品牌档案 | 同上 |
| 登记与正文同为 published；两家品牌已核实且公开 | 对比文章 | 同上 |
| 暂停期间不把本站测速写成正在进行；恢复后不再写「本站暂不提供实测截图」「资料面排名」 | 已发布的指南、对比文章、品牌档案 | 同上 |
| 「流量包都写明不过期」「一次性流量包在有效期内用完」与数据一致 | 已发布的指南、对比文章，app/compare/page.tsx | 同上 |
| 公开的实测记录有 publishedAt；更新记录 id 不重复 | data/field-tests.json、data/changelog.json | 同上 |
| 低预算的金额、流量，「没有 10 元左右的月付」等说法 | scenario-low-budget 的 frontmatter 与正文，lib/scenarios.ts 的低预算摘要 | scripts/guards/article-numbers.ts |
| 「周期套餐资料都写明不限设备」「流量包限 1–3 台」 | 已发布的指南、对比文章、品牌档案 | 同上 |
| 说到长周期的句子里的百分比，等于同名套餐算出的比例或省下的比例 | 已发布的对比文章（按 data/comparisons.json 的两个品牌）、品牌档案（本品牌） | 同上 |
| 全站性比较写明截至日期或已登记复核；正文不放推广链接 | 已发布的指南、对比文章、品牌档案 | scripts/checks/brand-data.ts |
| description 以「X机场」开头；正文速度读数与品牌方记录一致 | 已发布的品牌档案 | 同上 |
| 套餐说明只写条款；暂停期间品牌自述说明不写「以实测为准」 | data/plans.json、data/brands.json（已发布品牌） | 同上 |

只给警告、不阻断构建的：对比文章与品牌档案里在相关品牌套餐数据中找不到的金额与流量（要人工核对）；品牌档案正文少于 800 字（品牌页不进 sitemap）、Title 显示宽度超过 52、description 超过 120 字；文章没有 H2；场景没有对应的指南；已发布品牌缺档案文章、品牌卡或图标。

`npm test` 里与内容有关的测试：`tests/article-data.test.ts`（数据组件的写法与数值）、`tests/usage-arithmetic.test.ts`（码率换算）、`tests/data-blocks.test.ts`（价格分布表与嵌入它的指南）、`tests/brand-promo-labels.test.ts`（优惠码标注）、`tests/glossary-anchors.test.ts`（术语锚点）、`tests/related-content.test.ts`（相关内容）、`tests/url-naming.test.ts`（slug 规则）、`tests/site-structure.test.ts`（指南分组、标题不撞名）、`tests/source-links.test.ts`（站内来源不带 nofollow）、`tests/record-summary.test.ts`（记录摘要）。上面这些校验函数本身由 `tests/validate-guards.test.ts`、`tests/content-guards-phase3.test.ts`、`tests/brand-data-checks.test.ts` 测试。

## 2. 品牌（data/brands.json）

```json
{
  "id": "brand-id",
  "slug": "brand-id",
  "name": "品牌中文名",
  "nameEn": "English",
  "aliases": ["别名"],
  "status": "published",
  "dataStatus": "pending",
  "summary": "中性介绍，不含宣传语",
  "officialUrl": null,
  "purchaseUrl": null,
  "purchaseLinkType": null,
  "sponsored": false,
  "founded": null,
  "protocols": null,
  "lineTypes": null,
  "regions": null,
  "nodeCount": null,
  "deviceLimit": null,
  "clients": null,
  "support": null,
  "paymentMethods": null,
  "assessments": null,
  "sourceIds": [],
  "verifiedAt": null,
  "createdAt": "2026-11-12",
  "updatedAt": "2026-11-12"
}
```

规则：

- 未核实的字段保持 `null`，UI 会显示“暂无可核实数据”。禁止填写估算值或宣传数值。
- `dataStatus: verified` 必须同时有 `sourceIds` 与 `verifiedAt`；来源记录写入 `data/sources.json`（`official_site` / `official_doc` / `screenshot` / `editorial` 等，附 `capturedAt`）。
- `purchaseUrl` 必须与品牌实际对应；有值时必须填写 `purchaseLinkType`（`affiliate` 或 `direct`）。缺少有效链接时保持 `null`，页面不显示购买按钮。推广链接（`affiliate`）的按钮统一使用 `rel="sponsored nofollow noopener"`，不带 `noreferrer`，以便推广归因（站长 2026-11-26 决定，写在 `lib/affiliate.ts` 的 `AFFILIATE_REL`），商业推广声明页的说明与它一致。
- `sponsored: true` 会显示“赞助”标识并自动出现在商业推广声明页；评分不读取该字段。
- `displayOrder`：展示顺序（平台收录顺序），数字小的排前面，可以跳号，未设置的排最后。只影响品牌列表、筛选、比较工具与价格表品牌下拉的默认排列；排行榜按综合分或资料面排名的资料分排序（见下面「实测口径与资料面排名」），两套计分都不读取该字段，并列的品牌按品牌 ID 字母顺序显示。当前编号：第一批 1–9，第二批 10–20。第 5 位原本留空，2026-11-16 由梯子云（tiziyun）占用。第 6 位的大佬云曾于 2026-11-16 下线，2026-11-17 按站长要求恢复上线，编号不变；第 18 位（星岛梦）仍为已下线状态，编号保留不回收。
- `assessments.clients` / `assessments.support`：0–100 分的编辑评估，必须有 `summary`、`sourceIds`、`assessedAt`；缺失时对应维度不计分。
- `regions` 取值：HK、JP、SG、TW、US、KR、EU（主要测速地区），以及 MY、VN、PH、TH、IN、AR、TR、BR、RU（品牌覆盖的其他地区，见 `lib/regions.ts`）。`nodesByRegion` 可记录各地区节点数；只给出一部分地区的节点数时，页面写成「共 N 个地区，其中 M 个给出节点数」（`lib/brand-display.ts`），正文也照这个说法写，不把列出的地区说成都有节点数。
- `deviceLimit`：品牌写明不限设备时填 `"unlimited"`；只有部分套餐写了台数上限的，台数填在那几条套餐的 `deviceLimit` 上，页面会写成「不限时流量包限 1–3 台，其余套餐官方说明不限」这样按套餐类别分开的说法（`lib/brand-display.ts` 的 `deviceLimitSummary`）。
- `protocols` 填协议名称列表；`protocolNote` 用一句话注明来源或不同说法（例如“据公开资料；部分资料另列 Trojan”），页面显示在协议下方。IEPL、IPLC、BGP、专线、中转、直连这类线路词填在 `lineTypes`，填进 `protocols`（或者把协议填进 `lineTypes`）时校验报错。
- `nodeCountPlus: true`：官方口径为“N+”时使用，页面显示为“50+”这样的写法；`nodeCount` 填下限数字。
- `clients.platforms` 的值：`true` 支持、`false` 不支持、`null` 待核实；资料没有列出系统时写 `{}`（页面显示“暂无可核实数据”）。
- `clients.subscriptionPolicy`：`provided` 正常提供 / `on_request` 需向客服申请 / `not_recommended` 官方不推荐使用 / `not_provided` 不提供（仅官方客户端）；`subscriptionFormats` 列出可导入的客户端（如 Clash、Shadowrocket）。**只有确认品牌不发订阅链接时才写 `[]`**——空数组会让页面直接写「官方不提供订阅链接（仅官方客户端）」并打上「仅官方客户端」标签。资料没说清楚发不发订阅时必须保持 `null`，否则等于替品牌宣布了一个它没说过的结论。
- `support` 可包含 `channels`、`responseNote`、`refundNote`、`trialNote`。
- `officialClaims`（品牌自述）：`positioning`、`highlights`、`audiences`、`streaming`、`ai`、`speedPolicy`、`note`。页面会标注“品牌自述，未经本站核实”，不参与评分；禁止把其中的解锁/速度宣称写进编辑结论。实测口径暂停期间（`FIELD_TEST_POLICY.paused` 为 `true`），已发布品牌的 `note` 不写「以实测为准」，照实写成「以官方说明为准，本站暂未实测」这类说法，校验会检查。
- `promo`（优惠码）：`code`、`discount`、`appliesTo`、`excludes`、`limits`、`note`。品牌页放在侧栏标注「推广信息：优惠码」的区块并链接商业推广声明；正文、FAQ 与对比文章里的写法见 1.7。不参与评分与排序。

### 2.1 品牌卡说明（data/brand-cards.json）

首页筛选卡与品牌列表卡上的四行短说明，每个品牌一条：`brandId`、`line`（线路，最多 40 字）、`advantage`（优势）、`usage`（使用）、`caution`（注意），后三项各最多 60 字。

- 每一句都要能在品牌档案或套餐数据里找到依据；品牌资料更新后同步修改这里。
- “优势”只写客观条件：倍率、设备数、是否限速、价格、流量、套餐种类、地区数。不写未经实测的速度或稳定性表现。
- “注意”写限制与提醒：退款、试用、缺少的付费周期、支付方式等。
- 四行都不写优惠码（码本身、折扣、适用范围、新用户限制）：品牌卡没有推广标注，优惠码只放在品牌页标注“推广信息”的区块里（data/brands.json 的 promo）。tests/brand-promo-labels.test.ts 会检查这四行。
- 没有录入的品牌，卡片上不显示这一块；`npm run validate` 会给出警告。

### 2.2 品牌图标（data/brand-icons.json）

品牌图标是本站制作的概念图标，只用来区分品牌，不是品牌官方 LOGO；页面上不用它暗示任何授权或合作关系。

- 原图放在 `scripts/imports/raw/brand-icons-2026-11-14/`，文件名为“收录序号-品牌 ID.png”（例如 `13-lingmao.png`），序号与 `displayOrder` 一致。现有文件是 01–04、06–20：第 5 位当时留空所以跳号，梯子云占用该位后，它的原图应命名 `05-tiziyun.png`。
- 运行 `node scripts/imports/2026-11-14-brand-icons.mjs`：裁掉四周透明留白、缩到 192×192、输出 WebP 到 `public/brand-icons/`，并生成 `data/brand-icons.json`。脚本可重复运行，结果一致；新增品牌图标时把原图放进 raw 目录后重新运行，不改代码。
- `data/brand-icons.json` 每条记录：`brandId`、`src`（必须在 `/brand-icons/` 下）、`width`、`height`、`kind`、`providedAt`、`note`。
- `kind` 只有两种取值：`site_icon` 本站制作的概念图标（当前全部为此）；`official_logo` 品牌官方 LOGO，只有在拿到书面许可后才使用。两者在页面上的说明文字不同，不要混填。
- 图标按原比例显示，不改颜色、不裁剪。没有图标的品牌显示名称首字，`npm run validate` 会给出警告。
- 列表与卡片里显示的是 96×96 的小图（public/brand-icons/96/，每个不超过 3 KB），由 node scripts/imports/2026-11-26-brand-icons-96.mjs 从同一批原图生成；新增或替换图标时两个脚本都要运行，npx tsx --test tests/brand-icons-small.test.ts 会检查每个图标都有 96 版。

### 2.3 品牌档案文章（`content/brands/<slug>.mdx`）

一个品牌一篇，文件名用品牌 slug，内容显示在品牌页。

- frontmatter 字段：`brandId`、`slug`、`title`（≤ 60 字）、`description`（40–200 字符）、`status`、`publishedAt`、`updatedAt`、`reviewedAt`、`author`、`verdict`（一句话结论，≤ 90 字，可为 null）、`highlights`（2–4 条，每条 ≤ 32 字）、`fit`、`notFit`（每条 ≤ 60 字）、`faq`、`sources`、`related`、`similarBrands`。
- `title` 就是品牌页的 `<title>`（加不加「｜机场比较」的规则同 1.2），`description` 是 meta description；品牌页的 H1 由代码生成（「X机场档案：套餐、线路与评测」），不读 frontmatter。
- 正文只能用这八个固定二级标题，顺序照写（见 `lib/schemas.ts` 的 `BRAND_ARTICLE_SLOTS`）：品牌介绍与定位、核心特色与线路优势、套餐与价格解读、节点地区与协议、支持设备与客户端、实测速度与稳定性、AI 与流媒体兼容情况、适合人群和选择建议。其中品牌介绍与定位、核心特色与线路优势、套餐与价格解读、适合人群和选择建议为必写，其余在资料不足时可以整节不写。不在这个列表里的二级标题，`npm run validate` 报错，构建时加载档案也会直接报错；同一标题出现两次、缺少必写分节、第一个二级标题之前有正文，`npm run validate` 同样报错。
- 篇幅 1200–1800 汉字，不凑字数。
- 文中的事实只能来自事实清单：先运行 `node scripts/brand-factsheet.mjs [品牌 id]`（省略 id 则生成全部），输出到 `reports/brand-facts/<slug>.md`，再逐项对照着写。清单里没有的价格、流量、节点数、协议、速度一律不写。
- 没有本站公开测速记录的品牌，不写速度与稳定性结论；品牌自述的内容要写明是品牌自述。
- `npm run validate` 会把正文里出现、但在该品牌套餐数据里找不到对应值的金额与流量逐个列为警告（“以下金额在…的套餐数据里找不到对应值”）。出现警告就要人工核对：数字抄错的改文章，数据漏录的补数据，不要为了消警告改数据。
- sitemap 规则：只有 `status: published` 且正文不少于 800 字的档案文章会让对应品牌页进入 sitemap；少于 800 字只给警告，不阻断构建。
- 已发布档案文章的 `description` 以「X机场」开头，X 与品牌页 H1 用同一个写法（`lib/cjk-spacing.ts` 的 `brandAirportName`，例如「微风网络机场」「Firefly 机场」）。
- 正文里的速度读数（MB/s、KB/s）必须等于品牌方记录算出的值，与记录表同一套十进制四舍五入到两位（0.1 MB/s 以下写 KB/s）；「美国 10 个节点 26.99 MB/s」这类写法，节点数要等于这个中位数实际用到的、测出速度的节点数。
- 日期规则同 1.6。品牌页把「档案正文更新」（`updatedAt`）、「档案正文核验」（`reviewedAt`）与「品牌资料核实」「品牌资料更新」（data/brands.json 的 `verifiedAt`、`updatedAt`）分开写；页头的「页面更新」= 档案 `updatedAt`、品牌资料 `updatedAt` 与更新记录点名这一页的日期三者取最新（`lib/data.ts` 的 `getBrandPageLastModified`），发布日期用品牌的 `createdAt`。
- 正文可以链接相关的对比文章、指南与这个品牌的记录页，锚文本按 1.9；优惠码按 1.7。被链接的页面下线或改名前，先在 `content/brands/` 里搜索它的路径。
- 指南与对比文章用的护栏同样适用于档案文章：页面上的文字（标题、摘要、一句话结论、特点、适合与不适合、资料来源、正文、FAQ）不能把本站自己的测速写成正在进行（scripts/validate-content.ts）；「周期套餐资料都写明不限设备」这类全站性说法与长周期百分比按数据核对（scripts/guards/article-numbers.ts）；description 开头与速度读数见上面两条，全站性比较与正文不放推广链接见 1.5（这四条都在 scripts/checks/brand-data.ts）。Title 显示宽度超过 52、description 超过 120 字只给警告。完整清单见 1.10。

### 2.4 品牌发展记录（data/brand-history.json）

- 一个品牌一条记录：`brandId` 与 `events` 数组。每个事件写 `date`（`YYYY`、`YYYY-MM` 或 `YYYY-MM-DD`）、`title`（≤ 60 字）、`detail`（可为 null）、`sourceIds`。
- `sourceIds` 至少一条，必须能在 `data/sources.json` 里找到，否则校验失败。没有可靠来源的事件不录入，不靠推测补齐。
- 一个品牌没有任何可录入的事件时，不要建空记录；品牌页会显示“暂无可核实的完整发展记录”。
- 成立时间写在 `data/brands.json` 的 `founded`，不在发展记录里重复。

## 3. 套餐（data/plans.json）

```json
{
  "id": "brand-id-monthly-100",
  "brandId": "brand-id",
  "name": "套餐名",
  "billingCycle": "monthly",
  "price": 15,
  "currency": "CNY",
  "trafficGB": 100,
  "trafficPeriod": "monthly",
  "deviceLimit": 3,
  "speedLimitMbps": null,
  "validityDays": null,
  "notes": null,
  "dataStatus": "verified",
  "sourceIds": ["src-brand-pricing-2026-11"],
  "verifiedAt": "2026-11-12",
  "updatedAt": "2026-11-12"
}
```

- `price` 为一次付款金额；`billingCycle`：monthly / quarterly / semiannual / annual / biennial / triennial / one_time。月均价由页面换算，不单独存储。同一档位的不同周期各建一条记录（例如 `brand-tier-monthly`、`brand-tier-annual`）。
- `trafficPeriod`：`monthly`（每月重置）/ `per_cycle`（整个周期总量）/ `total`（一次性总量，不重置）；一次性套餐填写 `validityDays`（天数或 `"never"` 表示不过期），`trafficPeriod` 不能是 `monthly`（校验报错）。
- `tier`：`period` 周期套餐 / `annual_lite` 年付小包 / `one_time` 不限时流量包 / `custom` 独享定制，用于价格表的类别筛选与标识。
- `speedLimitMbps`：数值、`"unlimited"`（官方说明不限速）或 `null`（未说明）。
- 倍率说明写入 `notes`；若常用节点有倍率，建议在品牌页说明。
- `notes` 只写套餐条款（重置方式、结转、倍率、限速、缺少的周期等），不写品牌对速度、稳定性与使用场景的说法（「晚高峰不限速」「低延迟」「适合…」这类放进品牌的 `officialClaims`，页面标「品牌自述」）；`npm run validate` 用 scripts/checks/brand-data.ts 的 `PLAN_NOTE_CLAIM` 检查。
- 品牌按 TB 标注流量时，按 GB 录入，并在 `notes` 写明「官方标注 X TB，按 N GB 录入，…待确认」；页面凡是显示这一档的流量或由它算出的每 GB 成本，都会自动带「换算待确认」（`lib/traffic-pending.ts`）。站长确认换算后，导入脚本删掉「待确认」，标注随之消失。文章里手写这一档的流量或由它算出的每 GB 成本时，同一句要写明待确认（例如「商业 ¥200（官方标 2 TB，按 2000 GB 计，待确认）」），这一条没有自动检查。
- 批量录入可参考 `scripts/imports/2026-11-12-brand-materials.mjs`：把价格表写进脚本后生成 `data/plans.json`，脚本本身即为来源记录的一部分。只录入资料明确给出的价格，仅有折扣比例的周期不要换算录入。

## 4. 测速（data/speedtests.json）

```json
{
  "id": "st-brand-hk-2026-11-12-peak",
  "slug": "brand-id-hk-2026-11-12-peak",
  "brandId": "brand-id",
  "region": "HK",
  "nodeName": "香港 01",
  "testedAt": "2026-11-12T21:10:00+08:00",
  "timeOfDay": "peak",
  "latencyMs": 48,
  "jitterMs": 6,
  "downloadMbps": 212,
  "uploadMbps": 38,
  "packetLossPct": 0.4,
  "testNetwork": "上海电信 500M 家庭宽带（有线）",
  "testTool": "speedtest-cli 2.1.3 + ping 100 次",
  "clientApp": "Clash Verge Rev 2.x",
  "protocol": "Trojan",
  "evidence": [{ "type": "log", "path": "/evidence/st-brand-hk-2026-11-12-peak.txt", "note": null }],
  "methodologyVersion": "v1.0",
  "notes": null,
  "status": "published"
}
```

- 晚高峰 `peak` = 北京时间 20:00–23:00；非高峰 `off_peak` = 09:00–17:00；其余 `other`。
- `published` 的记录必须至少有一条 `evidence`；凭证文件放在 `public/evidence/`（含个人网络信息的可只写 `note` 不公开文件）。
- 稳定性评分需要最近 90 天内 ≥ 6 条晚高峰、≥ 2 个地区；速度评分需要 ≥ 6 条、≥ 2 个地区。

### 4.0 实测口径与资料面排名

站长 2026-11-17 说明：全部品牌资料已核实，但本站暂不提供实测截图。这是站点层面的决定，不是哪个品牌的资料没补齐，页面上要照这个口径写。

- **开关**：`lib/scoring.ts` 的 `FIELD_TEST_POLICY.paused`。为 `true` 时，「实测稳定性」「实测速度和延迟」两个维度写「本站暂不提供实测截图，这一项暂不计分」，品牌卡状态写「实测暂不提供」「综合分暂不计算」，各页面的相关说明跟着切换。恢复公开实测时把它改成 `false`，文字自动回到门槛进度。
- **它只改说法，不改计分**：权重、门槛、公式都没有动；口径暂停不会产生任何分数，综合分照旧不输出，也不会用品牌方提供的数据顶替。
- **校验**：`paused` 为 `true` 时如果发布了本站自己的测速或实测记录（`conductedBy: "site"`），`npm run validate` 会报错——要么先改开关，要么把记录留在草稿。品牌方提供的记录不受影响。文章与品牌档案里的说法怎么写见 1.5。
- **资料面排名**（`lib/profile-ranking.ts`）：综合分暂不计算期间，排行榜按已核实的资料排名次。规则全部写在 `PROFILE_RANK_CONFIG` 一张常量表里（三项计分与权重、取数范围、订阅政策对应的分数、稳健性检验的幅度），方法页与榜单上的说明由同一张表生成，改规则只改这张表。它叫「资料分」「资料面排名」，固定带「不含实测」标记，任何地方都不能把它写成综合分或速度排名。
- **核对**：`npx tsx scripts/profile-ranking-report.ts` 会把每个品牌的计分输入、三项分数、名次、分档写进 `reports/profile-ranking.md`。改了套餐价格或订阅链接政策之后跑一遍，看名次变化是否符合预期。
- **不计分的资料不要加进去**：节点数、地区数、线路类型、协议、成立时间、解锁名单是品牌方材料；退款、试用、客服渠道、支付方式、支持的系统只展示。赞助、推广链接、优惠码、`displayOrder` 不得进入计分，也不得用来决定并列品牌的先后（测试里有专门的用例守着这一条）。
- 备注含「限时开放」的套餐不计入资料分（目前靠备注文字识别）。录入限时套餐时备注里要保留这四个字。

### 4.1 其他实测记录与外部测速数据（data/field-tests.json）

速度测试以外的记录有五类：`node_batch` 节点批量测速、`node_unlock` 节点解锁检测、`node_latency` 节点延迟快照、`connectivity` 常用服务连通性、`exit_ip` 出口 IP 检测。测速图先在 `scripts/imports/raw/speedtests-<品牌 id>.json` 里按图中原样转录（写法见 `scripts/imports/raw/README.md`），再由导入脚本写进 `data/field-tests.json`，不要手改这个文件。

- 现有记录由 `scripts/imports/2026-11-13-field-tests.mjs` 从 raw 文件生成，本站收录日期由 `scripts/imports/2026-11-26-record-published-dates.mjs` 补写。2026-11-13 的脚本会整份重写 `data/field-tests.json`、不写 `publishedAt`，不要再运行它；万一运行了，立刻接着运行 2026-11-26 的脚本补回收录日期（它只认 2026-11-13 收录的那 16 条，遇到别的公开记录会报错停止）。
- 收录新记录或改正已有记录：转录进 raw 文件后，写一个新的带日期导入脚本，只追加或修改它负责的记录，新记录写明 `publishedAt`；脚本要能重复运行，第二次运行文件逐字节不变（第 7 节）。
- 每条记录必须写明测试方 `conductedBy`：`site` 本站实测，显示在品牌页“节点测速记录”；`brand` 品牌方提供、`third_party` 第三方测速机器人，显示在品牌页“外部测速数据”，标注“本站未复测”，不计入实测与评分。
- 测试时间、测试网络、凭证三项齐全才能公开；缺任何一项只能是草稿（公开的记录缺项时 `npm run validate` 报错）。
- 收录新的测速或检测记录时，导入脚本要写 `publishedAt`（在本站公开那天的北京时间日期，与点名它的更新记录同一天）；`testedAt` 是测试时间，不是页面日期。已公开的记录没有 `publishedAt` 时 `npm run validate` 报错；`publishedAt` 早于测试日期时同样报错，早于第一条更新记录的日期（首版上线日）时 `tests/sitemap-lastmod.test.ts` 报错。
- `testedAt` 按北京时间写成带 `+08:00` 的 ISO 时间，写到分钟：记录页按它判断测试时段（见 4.3）；只知道日期时只写日期，不要补一个猜的时刻。
- 测速图的数值按图中原样转录。小图先放大再读，每个读数都对照放大图核对；图片太小、看不清的不要硬读，向站长要原始大小的图片。
- 导入脚本会自检：最高速度低于平均速度、或两个节点的四项读数完全相同时直接报错。出现这两种情况，先对照原图；原图本身如此的，说明图片被改过或重新绘制过，不采用。
- 设计过的汇总卡片、重新绘制的图、同一张图发给多个品牌的，都不算原始凭证，记入 `scripts/imports/raw/not-used-*.json` 并写明原因。
- 截图里有完整 IP 地址或账号信息的，不公开。

### 4.2 测速记录的 CSV / JSON 导入

站长用表格或测速工具导出记录时，用导入适配器转成 `data/speedtests.json`，不手抄。

```
node scripts/imports/speedtests-import.mjs                  试跑 scripts/imports/raw/speedtests-*.csv
node scripts/imports/speedtests-import.mjs <文件路径>         试跑指定的 CSV 或 JSON 文件
node scripts/imports/speedtests-import.mjs <文件路径> --write  确认无误后写入
```

- 默认是试跑：只打印将要写入的每一条记录，不动任何文件。写入必须显式加 `--write`。
- 字段名固定（多余的列会被忽略并提示）：`brandId`、`region`、`nodeName`、`testDate`、`testLocation`、`isp`、`tool`、`latencyMs`、`jitterMs`、`packetLossPercent`、`downloadMbps`、`uploadMbps`、`sampleCount`、`evidenceUrl`、`verificationStatus`，可选 `timeOfDay`、`clientApp`、`protocol`、`notes`。
- 模板在 `scripts/imports/raw/speedtests-template.csv` 与 `speedtests-template.json`，各含一行示例。示例的 `brandId` 是 `example-brand`，直接导入模板会在未知品牌上报错，不会写入任何数据；准备自己的文件时把示例行删掉。CSV 里含逗号或换行的说明要用双引号包起来。
- 转换规则：`id` 为 `st-<品牌 id>-<小写地区>-<YYYY-MM-DD>-<HHmm>`，`slug` 去掉 `st-` 前缀；`testedAt` 由 `testDate` 补成 ISO 时间，没写时区按北京时间补 `+08:00`；没写 `timeOfDay` 时按北京时间整点推导，20、21、22 点为 `peak`，其余为 `off_peak`；`testNetwork` 由 `testLocation` 与 `isp` 拼成；`testTool` 取 `tool`；`packetLossPct` 取 `packetLossPercent`；`evidenceUrl` 转成一条 `evidence`（类型按扩展名判断）；`methodologyVersion` 写 `v1`。
- 只有 `verificationStatus` 为 `verified`、填了 `evidenceUrl`、且延迟与下载不是同时为空时才生成 `published`，其余一律 `draft`。
- 空单元格一律转成 `null`。下列情况整批不导入，报错信息里会指出是哪一行：品牌 id 不在 `data/brands.json`、地区代码不认识、`latencyMs` / `downloadMbps` / `uploadMbps` 写了 0（这三项的 0 只会是占位符）、出现负数、`packetLossPercent` 不在 0–100、测试时间无法解析、同一品牌同一地区同一分钟出现两条记录。
- 丢包 0% 与抖动 0 ms 是真实读数，照常导入；`sampleCount` 要写大于 0 的整数，不清楚就留空。
- 合并按 `id`：同 id 原位覆盖，新 id 追加在末尾，不会删除已有记录，手工录入的记录也会保留。
- 写入后运行 `npm run validate`，并用 `npm run changelog` 补一条更新记录（1.6）。纯转换与校验逻辑在 `scripts/imports/lib/speedtest-records.mjs`，单元测试 `npx tsx --test tests/speedtests-import.test.ts`。

### 4.3 记录页（/speedtests/<slug>/）上自动生成的文字

记录页的标题、摘要和背景说明都由代码按这条记录的数据生成，数据里不写摘要，也不手写标题：

- 名称：品牌名加记录名称（`lib/field-tests.ts` 的 `fieldTestName`，例如「灵猫节点批量测速」「Firefly 节点 AI 服务解锁检测」）。解锁检测按实际检测的服务起名：只测流媒体叫「节点流媒体解锁检测」，只测 AI 叫「节点 AI 服务解锁检测」，两类都测叫「节点流媒体与 AI 解锁检测」。Title 是「名称（日期，测试方）」（`fieldTestPageTitle`），例如「灵猫节点批量测速（2026-07-19，品牌方提供）」；同一品牌同一天另有同名记录时，日期后面加时刻；H1 只在同一品牌另有同名记录时才带时间。
- 「记录摘要」（`lib/record-summary.ts` 的 `buildRecordSummary`）只用这一条记录：节点数与地区分布，各地区平均速度中位数的最高与最低，TLS RTT 的地区中位数范围，速度为 0 或没有读数、低于 0.1 MB/s、没有 TLS 读数的节点；解锁检测写各服务显示「解锁」的节点数、没有解锁的结果（按工具输出原样引用），以及工具识别的地区与节点所在地区不同的结果；最后写测试时间与时段。摘要不引用别的记录，不解读、不下结论、不推荐。`tests/record-summary.test.ts` 核对每页的摘要互不相同、同一条记录每次得到同样的文字。
- meta description 是「名称（测试方）：」加摘要的短句，不超过 120 字，超长时从末尾按逗号整段去掉。
- 时段按 `testedAt` 的北京时间判断（`lib/record-context.ts`，与 /methodology/#timing 相同）：20:00–23:00 为晚高峰，09:00–17:00 为非高峰，其余为其他时段；只有日期没有时刻时写「记录里没有具体时刻」，不猜时段。
- 时效：测试日期加 90 天（与评分窗口相同）起算较旧数据。页面只拿这个日期和本页的「页面更新」比较，不读构建当天的日期，同一份数据每次构建得到同样的文字。
- 地区对照：记录里出现的节点地区与品牌资料 `regions` 不一致时列出差别；品牌资料没有列地区时不写。改了品牌的 `regions`，这句话会跟着变，这些记录页也要在更新记录里点名。
- 日期：「本站收录」是 `publishedAt`；「页面更新」= 收录日期与更新记录点名这一页的日期取较晚（`lib/page-dates.ts` 的 `getRecordPageDates`），WebPage 结构化数据的 datePublished、dateModified 与 sitemap 的 lastmod 用的就是这两个日期；页面上的「测试时间」仍是 `testedAt`。
- 品牌方或第三方提供的记录标「品牌方提供 · 本站未复测」或「第三方测速 · 本站未复测」，不计入实测与评分。记录页保持可索引（演示数据除外）。

## 5. 来源（data/sources.json）

每条来源：`id`、`type`、`title`、`url`、`capturedAt`、`note`、`evidencePath`。品牌、套餐、编辑评估的 `sourceIds` 必须能在这里找到，否则校验失败。

## 6. 对比（data/comparisons.json）

记录两个品牌 id、slug、标题、状态与对应 MDX 文件名。`status: published` 时校验会要求两家品牌均已核实且文章已发布。首页/对比页的双品牌工具会自动链接到已发布的对比文章；草稿显示“对比文章撰写中”。

对比文章页的「数据对照表」由 `components/brand/BrandCompareTable.tsx` 按两家的资料自动生成，正文不用重复：「本站测速记录」「晚高峰保留率（本站实测）」只算本站实测，实测口径暂停期间写「本站暂不提供实测截图」；品牌方或第三方提供的记录单列一行（「品牌方提供的测速与检测」），写明份数与「本站未复测」，链接文字带品牌名与日期；设备限制按套餐类别分开写；流量换算待确认的最大月流量带标注。「相关对比」与「相关指南」怎样挑见 1.8。

### 6.1 对比文章的导入与发布

- 正文由站长提供原稿，放进 `content-import/`，用 `node scripts/imports/comparison-articles-import.mjs`（默认试运行，`--write` 才写入）转成 `content/comparisons/<slug>.mdx`。原稿正文原样保留，只做 MDX 需要的转义。
- 导入后文章与 `data/comparisons.json` 的登记状态都是 `draft`，不会自动发布。生效状态由两边共同决定：都为 `published` 才算已发布，任一边为 `in_review` 算审核中，其余算草稿。
- 导入脚本会把文中与品牌套餐数据对不上的金额、流量写进核对记录 `docs/reviews/<slug>.md`，不改原文也不改数据；`npm run validate` 对这类文章同样会打印金额与流量警告。
- 草稿保持草稿，直到站长的文本已导入、文中每个数字都逐项核对过、两家品牌都已核实。没核对完就不要把状态改成 `published`。
- 已发布的对比文章出现在 `/articles/` 列表与 `/articles/<slug>/`，并由比较工具自动链接；未发布的只在开发或预览环境可见。

## 7. 用户提供的资料

收到品牌资料、套餐截图、CSV、JSON、测速报告时：

1. 把原件保存为来源（`data/sources.json`，`type: screenshot` 或 `user_submission`，注明 `capturedAt`）。
2. 按上述模板录入数据，`dataStatus` 先设为 `pending`。
3. 编辑核对官网后改为 `verified` 并填写 `verifiedAt`。
4. 用 `npm run changelog` 写更新记录（1.6），构建、部署，再用 `npm run indexnow -- --changelog <id>` 提交。

品牌、套餐、来源与测速记录（`data/*.json`）的改动都通过 `scripts/imports/` 里的导入脚本完成，不手改 JSON。新资料写一个带日期的新脚本（`scripts/imports/YYYY-MM-DD-*.mjs`），只改它负责的记录和字段；改已有的值时写明原值与新值，值已经是新的就跳过，原值对不上就整批不写。每个脚本运行两次，第二次运行文件应逐字节不变。重新运行旧脚本之前，先确认它不会把后来的脚本改过的值改回去：`2026-11-13-field-tests.mjs` 会整份重写 `data/field-tests.json` 并去掉收录日期，不要再运行（见 4.1）；图标脚本只从原图生成，可以重复运行（2.2）。更新记录（`data/changelog.json`）只用 `npm run changelog` 写。

## 8. 四种数据状态（lib/statuses.ts）

品牌页与品牌卡上有四种状态，各自回答一个问题，互不替代，任何一种都不能用来代替另一种：

| 状态 | 什么时候达成 | 什么会让它变化 |
| --- | --- | --- |
| 套餐已核验 | 该品牌录入的全部套餐都是 `dataStatus: verified` | 新录入一条未核实的套餐就会退回“套餐部分核验”；没有套餐资料时显示“暂无套餐资料” |
| 品牌资料完整 | `lib/statuses.ts` 的 `PROFILE_FIELDS` 全部有值 | 补齐或清空其中任何一项；缺哪几项会在品牌页逐项列出 |
| 测速已完成 | 最近 90 天内有不少于 6 条本站测速、覆盖不少于 2 个地区（取自 `SCORE_REQUIREMENTS.speed`） | 新增本站测速记录、旧记录超出 90 天窗口；品牌方提供的数据不计入 |
| 综合评分已达标 | 五个维度全部满足数据条件，已输出综合分 | 任一维度的数据条件不再满足，分数就会收回 |

- `PROFILE_FIELDS` 的 13 项：官网入口、成立时间、协议、线路类型、节点地区、节点数量、设备数量、支持的客户端、订阅链接政策、客服渠道、退款说明、试用说明、支付方式。改这组字段要同时改 `lib/statuses.ts` 与 `/methodology/` 的说明（页面从同一个常量渲染，改常量即可）。
- 门槛数字只写在 `lib/scoring.ts` 的 `SCORE_REQUIREMENTS` 里，页面与本文件都以它为准。

## 9. AI 与流媒体兼容性矩阵（lib/compat.ts）

每个品牌每个场景一格，状态只有三种：已验证可用、已验证不可用、未测试。

- 状态只由本站已公开的实测记录决定，而且只看 `kind` 为 `node_unlock`（节点解锁检测）或 `connectivity`（常用服务连通性）的记录。其他类型的记录、未公开的记录都不参与。
- 本站检测的有效期为 `COMPAT_MAX_AGE_DAYS`（90 天）。过期后回到“未测试”，并注明上次检测日期。
- 品牌方或第三方提供的检测结果（`conductedBy` 不是 `site`）只填同一格的“外部数据”一行，注明本站未复测，不改变状态；品牌自述里提到某项服务同样不改变状态。
- 带速度门槛的场景（目前只有 YouTube 4K，要求本站测速下载不低于 25 Mbps）在只测到能打开时仍是“未测试”，并说明缺的是速度数据。外部数据那一行写明检测的到底是什么：YouTube 4K 一格写成「品牌方数据 YouTube 可访问 N/M 节点 · 日期（4K 需本站测速）」（`COMPAT_SCENARIOS` 的 `externalLabel`），不写成 4K 可用。
- 服务名按记录原样写，匹配时只做全角转半角、转小写、去空白；`Disney+` 这类带符号的名称不要改写。

## 10. 新增一个品牌

全部通过数据与内容文件完成，不需要改代码（品牌数量、品牌名、slug 在代码里都没有写死）：

1. 在 `data/brands.json` 追加品牌记录（用带日期的导入脚本写入，见第 7 节），未核实的字段保持 `null`，设好 `displayOrder`（接着最大编号往后排；第 5 位已于 2026-11-16 由梯子云占用）。资料不足以公开时先设 `status: "draft"`：草稿品牌在正式环境返回 404、不进 sitemap，可以先把已有资料录进去，等证据补齐再改成 `published`。
2. 在 `data/sources.json` 登记来源，核对官网后把 `dataStatus` 改成 `verified` 并填 `verifiedAt`。
3. 在 `data/plans.json` 追加套餐；批量录入参考 `scripts/imports/2026-11-12-brand-materials.mjs`。
4. 在 `data/brand-cards.json` 补品牌卡说明四行（线路、优势、使用、注意）。
5. 把图标原图放进 `scripts/imports/raw/brand-icons-2026-11-14/`，命名为“收录序号-品牌 ID.png”，重新运行两个图标导入脚本（2.2）。
6. 先生成事实清单（`node scripts/brand-factsheet.mjs <品牌 id>`），再写 `content/brands/<slug>.mdx`。
7. 有测速记录时按 4.2 导入；有其他实测图时按 4.1 转录，导入脚本写明 `publishedAt`。
8. 运行 `npm run validate` 清掉警告、`npm test` 全部通过，用 `npm run changelog` 写更新记录（点名所有可见文字变了的页面），构建、部署、IndexNow 提交。

## 11. 禁止事项

- 生成或填充任何未核实的价格、速度、解锁、节点数量。
- 虚构用户评论或测速结果。
- 在正文中堆砌关键词、隐藏文字，或批量生成近似页面。
- 为推广合作修改评分、排序或测速数据。
