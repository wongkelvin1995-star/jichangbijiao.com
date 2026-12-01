# 验收清单（逐项对照建站指令）

状态说明：✅ 已实现并验证 · ⚠️ 已实现但有限制/需上线后操作 · ❌ 未实现（附原因）

> **2026-11-26 补注**
>
> 本清单是 2026-11-12 首版上线时的验收记录，表格结论按当时保留；之后的改动见 `/updates/`（`data/changelog.json`）与 `docs/ACCEPTANCE-2026-11-16.md`。表格里只有三处按现状改写：第 5 节推广链接的 rel、第 6 节与第 11 节的 IndexNow 状态；第 2 节模块 12（Footer）补了一条注。以下几处与现状不同：
>
> - 第 3 节「路径不含年份」：`complete-guide-2026`、`node-speedtest-guide-2026` 含年份，地址保持不变，新地址不放年份（审计 TS-14，`tests/url-naming.test.ts` 检查）。编辑对比文章已从 `/compare/<slug>/` 改到 `/articles/<slug>/`（2026-11-15）。
> - 第 5 节 affiliate rel：推广链接统一用 `rel="sponsored nofollow noopener"`（`lib/affiliate.ts` 的 `AFFILIATE_REL`），不带 noreferrer，以便推广归因（站长 2026-11-26 决定）。
> - 第 6 节 301：带斜杠的旧地址一次 301；不带斜杠的在 Next 内是 308 → 301 两跳；跳转只指向能打开的页面（审计 TS-03，规则在 `lib/legacy-redirects.ts`），未知 slug、下线品牌与草稿文章的旧地址直接 404。`/brands/`、`/guides/`、`/articles/`、`/speedtests/` 下不存在的地址返回带页头、H1 与页脚的完整 404 页面（审计 TS-04）。
> - 第 6 节与第 11 节 IndexNow：代码就绪，端到端待线上验证；生产构建缺少 `INDEXNOW_KEY` 时中止，`/api/indexnow/` 只在设置了 `INDEXNOW_ADMIN_TOKEN` 时开启（2026-11-26 起，见 `docs/BING-WEBMASTER.md` 第 3 节）。
> - 第 7 节文章名称：清单里的文章多数改过标题，地址不变。现在的标题取自各文章 frontmatter 的 `title`（2026-11-26）：
>
> | 清单编号 | 地址 | 现在的标题 |
> | --- | --- | --- |
> | 01 | `/guides/complete-guide-2026/` | 2026 机场怎么选：七个比较维度与购买前核对清单 |
> | 02 | `/guides/monthly-vs-annual-plans/` | 机场月付还是年付？盈亏平衡月数与月均价怎么算 |
> | 03 | `/guides/cost-per-gb-analysis/` | 机场每 GB 成本怎么算：便宜机场真的划算吗？ |
> | 04 | `/guides/iepl-iplc-bgp-direct-lines/` | IEPL、IPLC、BGP 和直连线路区别（未改） |
> | 05 | `/guides/measuring-peak-hour-stability/` | 机场晚高峰稳定性怎么测：多日对比与晚高峰保留率 |
> | 06 | `/articles/lingdongyun-vs-muguang/` | 灵动云与暮光加速的套餐及使用差异（仍是草稿，正式环境返回 404） |
> | 07 | `/articles/breezenet-vs-flycat/` | 微风网络与飞猫云的功能比较（仍是草稿，正式环境返回 404） |
> | 08 | `/guides/traffic-and-device-limits/` | 机场流量多少够用：月用量估算、流量规则与设备数 |
> | 09 | `/guides/clash-subscription-and-rules/` | Clash 机场订阅与智能分流教程（未改） |
> | 10 | `/guides/how-to-read-speedtest-reports/` | 机场测速报告怎么看：先核对测试条件，再判断可信度 |
>
> - 数量（2026-11-26）：21 篇已发布指南、6 篇已发布对比文章（另有上表两篇草稿）、18 个公开品牌页。文章页的发布与更新日期包在 `<time>` 里，页头不再显示「搜索意图」。
> - 上线后站长要做的配置（反馈 IP 哈希密钥、每天清理反馈、HSTS 与压缩、CDN 清缓存、可选的 Nginx 旧地址片段、在 Bing 提交 sitemap 与订阅源、IndexNow 全量提交、CSP 改成强制执行）见 `docs/DEPLOYMENT.md` 第 5 节。

## 0. 项目基本信息

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 域名 https://jichangbijiao.com、zh-CN、中文名“机场比较”、英文名 Airport Compare Lab | ✅ | `lib/site.ts`；canonical / sitemap / OG 均使用规范域名 |
| 作为数据比较平台而非文章堆砌博客 | ✅ | 首页以筛选、双品牌比较、价格表、测速专区为核心，文章为辅 |
| 分析现有项目并保留可复用代码 | ✅ | 工作区原为空目录，无需迁移 |

## 1. UI 视觉与设计系统

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 指定配色变量 | ✅ | `app/globals.css` `@theme`：#080F1E / #111D30 / #192A43 / #38BDF8 / #8B5CF6 / #F8FAFC / #94A3B8 / #24354D |
| 系统中文无衬线字体栈、等宽数字 | ✅ | `--font-sans`，`.tnum` / `font-variant-numeric: tabular-nums` |
| 统一卡片、标签、按钮、搜索框、下拉框、表格、图表、文章排版组件 | ✅ | `.card` `.badge-*` `.btn-*` `.input` `.select` `.data-table` `BarChart` `.prose-article` |
| 8 项动效 | ✅ | 淡入（滚动驱动 `.reveal`）、统计数字渐显（`StatCounter`）、按钮悬浮、玻璃卡片光晕、比较表格切换过渡（`fade-up` 行）、导航滚动状态、图表柱体生长、背景蓝紫光效流动 |
| 不用阻挡加载的开场动画；H1 与正文不依赖 JS | ✅ | 首屏无 JS 动画依赖；Lighthouse LCP = FCP（见 MOBILE-CHECK） |
| prefers-reduced-motion 与低性能设备 | ✅ | 全局 `@media (prefers-reduced-motion: reduce)` 关闭动画；小屏降低模糊半径 |

## 2. 首页 12 个模块

| 模块 | 状态 | 说明 |
| --- | --- | --- |
| 01 Header（Logo + 8 个菜单） | ✅ | `components/layout/Header.tsx`，移动端菜单可键盘操作 |
| 02 Hero（指定 H1、主副文案、两个 CTA、品牌搜索框） | ✅ | `components/home/Hero.tsx` + `BrandSearch` |
| 03 智能筛选（8 个维度、即时更新、排序、重置、空结果提醒） | ✅ | `FilterSystem` + `lib/filters.ts`（含单元测试）；缺失字段不参与匹配并提示数量 |
| 04 双品牌比较（不能选相同品牌、12 项并排、缺失显示“暂无可核实数据”、进入对比文章） | ✅ | `DualCompare`；组合状态存于 URL hash，不产生可索引 URL；已发布对比文章时显示入口 |
| 05 套餐价格总表（表格/卡片切换、区分周期、月均同时显示实际周期） | ✅ | `PricingTable` |
| 06 节点测速专区（7 地区、全部字段、详情与历史入口） | ✅ | `SpeedtestSection` + `/speedtests/[slug]/` + `SpeedHistoryChart` |
| 07 使用场景导航（7 个专题，均有内容页） | ✅ | `lib/scenarios.ts` + 7 篇 `scenario-*.mdx` |
| 08 热门机场比较文章（独立 URL/H1/Meta/正文/对比表/FAQ/更新时间/内链） | ✅ | `ArticleLayout`；首页展示 6 篇 |
| 09 机场知识库（IEPL、IPLC、BGP、Clash、分流、全局、TUN、DNS、线路、套餐） | ✅ | `lib/glossary.ts` + `/guides/glossary/` 锚点 |
| 10 评分方法与数据来源 | ✅ | `MethodologySummary` + `/methodology/` |
| 11 FAQ（8 条，`<details>` 可抓取）与读者反馈（真实提交、审核、举报、纠错） | ✅ | `FaqList` + FAQPage JSON-LD；`/api/feedback/` + `scripts/moderate.ts`；无虚构评论 |
| 12 Footer（关于、联系、推广声明、测试方法、隐私、更新记录、文章导航） | ✅ | `components/layout/Footer.tsx`。2026-11-26（审计 KW-09、KW-10）：底栏不再重复商业推广声明、评分方法、隐私政策与更新记录，「测试方法」这个锚文本已删除；「最新文章」改为固定的「精选指南」（各指南主题的代表文章）；主导航加入「对比文章」。 |

## 3. 网站路由

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 18 条路由全部实现 | ✅ | 见 `npm run build` 输出；`/compare/[slug]/` 目前仅草稿（生产 404，待核实后发布） |
| 直接访问/刷新不 404 | ✅ | SSG/SSR 输出 HTML；SEO 检查 37 页全部 HTTP 200 |
| 对比、品牌、测速、指南、排行榜独立 SEO 模板 | ✅ | 各路由 `generateMetadata` / `metadata` |
| 路径长期稳定、不含年份 | ✅ | slug 不含年份；旧路径 301 |

## 4. 初始品牌数据

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 8 个品牌数据结构 | ✅ | `data/brands.json`；全部字段 `null` / `pending` |
| 新增品牌无需改组件 | ✅ | 数据驱动；`npm run validate` 校验 |
| 优先解析用户提供资料并导入 | ⚠️ | 录入规范与流程见 `docs/CONTENT-GUIDE.md` 第 7 节；尚未收到任何资料，无导入脚本（JSON 直接编辑即可） |
| 未核实数据保持空值/待核实 | ✅ | 全站显示“暂无可核实数据”；校验阻止 verified 无来源 |
| 每个品牌独立详情页，数据与文章通过统一 ID 关联 | ✅ | `/brands/[slug]/`；文章 `relatedBrands`、对比 `brandIds` |

## 5. 评分和数据规则

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 权重 25/25/20/15/15 | ✅ | `lib/scoring.ts`，单元测试验证权重和为 1 |
| 只有满足完整度要求才显示综合分 | ✅ | 五维门槛；不足时显示各维度缺口；当前真实品牌均不评分 |
| 每项指标保留证据来源、日期、计算依据 | ✅ | `DimensionResult.evidence` / `completeness` / `computedAt` / `modelVersion` |
| 商业合作不影响评分 | ✅ | 评分函数不读取商业字段；单元测试验证 sponsored 不改变分数 |
| 赞助位明确标识 | ✅ | `SponsoredBadge`，并自动列入 `/disclosure/` |
| 外部购买链接与品牌对应；无链接不展示入口 | ✅ | `purchaseUrl` 为空不渲染按钮；affiliate 链接 `rel="sponsored nofollow noopener"`（2026-11-26 起全站统一，不带 noreferrer，见 `lib/affiliate.ts`） |

## 6. Bing SEO 技术要求

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| Next.js App Router + TypeScript + Tailwind | ✅ | Next 16 / React 19 / TS 5.9 / Tailwind 4 |
| SSR/SSG 输出正文、标题、导航、文章链接、数据表 | ✅ | 43 页静态预渲染；交互组件服务端先输出 HTML |
| 独立 Title/Description、每页一个 H1、语义化 H2/H3 | ✅ | SEO 检查 37 页全部通过 |
| Canonical、Open Graph、JSON-LD、Breadcrumb | ✅ | `lib/seo.ts`；WebSite/Organization/WebPage/Article/FAQPage/BreadcrumbList/ItemList/Dataset |
| robots.txt、sitemap.xml（真实 lastmod） | ✅ | `app/robots.ts` / `app/sitemap.ts` |
| IndexNow（密钥校验、真实事件后提交、不把 200 当收录） | ⚠️ | 代码就绪，端到端待线上验证（只有模拟测试，尚未向线上提交）。`lib/indexnow.ts`、`scripts/indexnow.ts`、`/api/indexnow/`；脚本输出明确提示 |
| 301 永久重定向 | ✅ | `next.config.ts` 旧路径（带/不带斜杠）→ 新路径；www→主域名在 Nginx 配置示例中 |
| 正确 404 状态 | ✅ | `not-found.tsx`；SEO 检查验证不存在路径返回 404 |
| 图片 Alt、移动端响应式、a href 内链、文章目录、相关推荐、来源链接、发布/更新时间 | ✅ | 见 `ArticleLayout`、各页面 |
| 指定首页 Title / H1 / Meta Description | ✅ | 与指令完全一致 |
| 不堆砌关键词；筛选参数与即时比较不入 sitemap | ✅ | 筛选状态仅内存；比较组合用 hash；sitemap 仅正式页面 |
| 只有人工审核的正式对比文章开放索引 | ✅ | 草稿 404 + noindex，不入 sitemap；校验要求品牌已核实 |
| 开发/预览环境不被索引，正式环境无误设 noindex | ✅ | `NEXT_PUBLIC_SITE_ENV` 控制 robots / meta / X-Robots-Tag；上线清单见 DEPLOYMENT |

## 7. 首批内容任务

| 文章 | 状态 | 说明 |
| --- | --- | --- |
| 01 2026 机场比较与推荐完整指南 | ✅ 已发布 | `complete-guide-2026`，不含具体品牌推荐结论（资料未核实） |
| 02 月付和年付套餐怎么选 | ✅ 已发布 | `monthly-vs-annual-plans` |
| 03 每 GB 成本分析 | ✅ 已发布 | `cost-per-gb-analysis` |
| 04 IEPL、IPLC、BGP 和直连线路区别 | ✅ 已发布 | `iepl-iplc-bgp-direct-lines` |
| 05 晚高峰稳定性应该如何测量 | ✅ 已发布 | `measuring-peak-hour-stability` |
| 06 灵动云与暮光加速的套餐及使用差异 | ⚠️ 草稿 | 两家资料待核实，按指令只建立草稿模板，不发布虚构结论 |
| 07 微风网络与飞猫云的功能比较 | ⚠️ 草稿 | 同上 |
| 08 套餐流量与设备数量如何选择 | ✅ 已发布 | `traffic-and-device-limits` |
| 09 Clash 机场订阅与智能分流教程 | ✅ 已发布 | `clash-subscription-and-rules` |
| 10 如何阅读机场节点测速报告 | ✅ 已发布 | `how-to-read-speedtest-reports` |
| 每篇具备：搜索意图、直接回答、比较表、案例/计算、来源与核验日期、优缺点与场景、内链、原创 FAQ、结论、更新日期 | ✅ | frontmatter + 正文结构；`npm run validate` 检查已发布文章的 `reviewedAt` 与占位符 |
| 额外：7 个场景专题 + 知识库 | ✅ | `scenario-*`、`glossary` |

## 8. 内容管理能力

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| Brand、Plan、SpeedTest、Article、Comparison、Source、Review、ChangeLog | ✅ | `lib/types.ts` + `lib/schemas.ts` |
| 结构化数据与文章编辑流程 | ✅ | JSON + MDX，`docs/CONTENT-GUIDE.md` |
| 数据校验、来源管理、审核状态、修改记录 | ✅ | `validate-content.ts`、`sources.json`、`dataStatus`、`changelog.json` |
| 数据备份 | ⚠️ | Git + 反馈目录备份说明（DEPLOYMENT 第 6 节）；无自动备份脚本 |
| 数据库 | ❌ 未接入 | 首期为规范化 JSON/MDX + 文件型反馈存储；接入数据库时替换 `lib/data.ts` 与 `lib/feedback-store.ts` 即可。**本项目不是已连接数据库的系统** |
| 后台管理 UI | ❌ 未实现 | 审核通过 CLI（`npm run moderate`），数据通过编辑 JSON；无网页后台 |
| 公开页面不暴露密钥 | ✅ | 密钥仅服务器环境变量；`/api/indexnow/` 需 Bearer 令牌 |

## 9. 性能和用户体验

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 移动端 LCP ≤ 2.5s、CLS ≤ 0.1 | ✅ | Lighthouse 13.6 移动端模拟：首页 LCP 1.4s / CLS 0（性能 98），文章 1.3s / 0（98），价格页 0.8s / 0（97）；本地生产服务器，详见 MOBILE-CHECK |
| INP ≤ 200ms | ⚠️ | 实验室无法测 INP；TBT 150 / 170 / 200 ms 作为代理指标。需上线后用真实用户数据（Bing Clarity 或 web-vitals）验证 |
| 主要操作支持键盘 | ✅ | 原生 select/button/details；图表柱体可聚焦；菜单 Esc 关闭 |
| 主要按钮对比度 | ✅ | Lighthouse 无障碍 100（首页） |
| 表格手机端横向滚动 | ✅ | `.table-wrap overflow-x-auto`；手机截图验证 |
| 图片懒加载 | ✅ | 站内目前无内容图片（仅内联 SVG）；文章图片走 `.prose-article img`，建议使用 `loading="lazy"` |
| 合理拆分 JS、无重型 3D 动画 | ✅ | 客户端组件仅交互模块；纯 CSS 背景光效 |
| 桌面/平板/手机三种尺寸检查 | ✅ | 见 `docs/MOBILE-CHECK.md` |

## 10. 网站透明度

| 要求 | 状态 | 说明 |
| --- | --- | --- |
| 区分五类数据 | ✅ | `/methodology/` 第一节表格；页面标注来源类型 |
| 合作链接盈利需披露 | ✅ | `/disclosure/` 自动列出赞助与推广品牌 |
| 无证据不写成实测结论 | ✅ | 文章示例数字均标注“数字为说明用”；品牌对比为草稿 |

## 11. 交付项目

| 交付项 | 状态 | 位置 |
| --- | --- | --- |
| 1 可运行的完整源代码 | ✅ | 项目根目录；`npm run build` 通过 |
| 2 首页与所有关键路由 | ✅ | 43 个静态页面 + 2 个 API |
| 3 真实可交互的筛选和比较功能 | ✅ | 浏览器实测（筛选预算 ≤10 → 1 个匹配；比较工具 hash 同步） |
| 4 可维护的品牌与套餐数据模型 | ✅ | `data/` + `lib/schemas.ts` + 校验脚本 |
| 5 文章全文页面及编辑模板 | ✅ | 16 篇指南 + 2 篇对比草稿模板 + `docs/CONTENT-GUIDE.md` |
| 6 robots.txt、sitemap.xml、IndexNow | ⚠️ | robots.txt 与 sitemap.xml 已就绪；IndexNow 代码就绪，端到端待线上验证。`app/robots.ts`、`app/sitemap.ts`、`scripts/indexnow.ts` |
| 7 SEO 检查报告 | ✅ | `docs/SEO-REPORT.md`、`reports/seo-report.md` |
| 8 移动端检查结果 | ✅ | `docs/MOBILE-CHECK.md` |
| 9 Bing Webmaster Tools 验证说明 | ✅ | `docs/BING-WEBMASTER.md` |
| 10 可复现的部署与维护文档 | ✅ | `docs/DEPLOYMENT.md`、`README.md` |

## 未实现 / 需上线后完成的事项汇总

1. 数据库与网页后台未接入：首期为 JSON/MDX + CLI 审核；页面不是“已连接数据库的实际系统”。
2. 8 个品牌的价格、官网、节点、测速均未核实，排行榜与价格表在生产环境为空状态（按指令要求不填充）。
3. 两篇品牌对比文章为草稿，待资料核实与实测后发布。
4. INP 需上线后用真实用户数据验证。
5. Bing Webmaster Tools 验证、sitemap 提交、IndexNow 密钥文件验证需在正式域名上执行。
6. Open Graph 默认图为英文文案（ImageResponse 默认字体不含中文），建议替换为设计稿 PNG。
7. 测速凭证文件目录 `public/evidence/` 尚无文件（无真实测速）。
