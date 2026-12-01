# SEO 检查报告（摘要）

> **2026-11-26 补注**：本文件是 2026-11-12 的检查快照，表格与数字按当时保留；最新审计见项目根目录的 `WEBSITE_FULL_AUDIT.md`（2026-11-18 至 11-19）。之后的变化：
>
> - lastmod 的取法改了，见 `docs/BING-WEBMASTER.md` 第 2 节（下文第 3 节最后一条已过时）；页面结构化数据的 `dateModified`、文章页的「页面更新」与 lastmod 用同一个函数（`lib/page-dates.ts`）。测速与检测记录页的日期从测试日期改为本站收录日期。
> - 分享图改为 `/opengraph-image/`（带斜杠，不经跳转），每页声明宽 1200、高 630、类型与中文 alt；图里的文字仍是英文（站长 2026-11-26 决定暂不下载中文字体、不做逐页中文分享图）。
> - 新增 `/feed.xml`（Atom 1.0，每页 `<head>` 有 alternate 链接）、`/favicon.ico`、`/apple-icon.png`；Organization 的 logo 改为 PNG（`/logo.png`），增加邮箱与编辑部联系点，不写 sameAs；品牌页整页只有一个 `datePublished`；资料统计的 Dataset 去掉 license（本站没有数据使用条款页）。
> - 文章页不再显示搜索意图（`intent` 只留给编辑，下文第 6 节的说法已过时），作者署名链接到 `/about/`，日期包在 `<time>` 里。
> - Title 与 Description 改按显示宽度检查（全角计 2，`scripts/seo-check.ts`）：Title ≤ 64，Description 100–320，超过 240 的单独列出；标题里没有「机场比较」、加上「｜机场比较」后不超过 64 时才加后缀（`lib/seo.ts` 的 `documentTitle`）。下文第 1 节的「≤ 70 字符」「50–200 字符」是旧口径。
> - `/brands/`、`/guides/`、`/articles/`、`/speedtests/` 下不存在的地址（含下线品牌、草稿文章、大小写不同的地址）返回带页头、H1 与页脚的完整 404 页面；旧地址只跳到能打开的页面，不带斜杠的旧地址仍是 308 → 301 两跳（可选的 Nginx 片段可以一次到位，见 `docs/DEPLOYMENT.md` 第 2 节）。
> - 新增 `scripts/seo-signals-check.ts`：检查日期、分享图、订阅源、404 与旧地址跳转，用法见 `docs/DEPLOYMENT.md` 第 5 节。

- 检查日期：2026-11-12
- 检查对象：本地生产构建（`npm run build` + `npm run start`，`NEXT_PUBLIC_SITE_ENV=production`，演示数据关闭）
- 工具：`scripts/seo-check.ts`（抓取 sitemap 中全部 URL 的 HTML 做规则检查）、Lighthouse 13.6.0（SEO 类别）
- 完整逐页结果：`reports/seo-report.md`（重新生成：`npm run seo:check -- --base <url>`）

## 1. 结果总览

| 项目 | 结果 |
| --- | --- |
| sitemap 中的页面数 | 37（首页、13 个栏目/静态页、8 个品牌页、16 篇指南/专题/知识库） |
| 逐页检查项 | 16 项 × 37 页 = 592 项，全部通过 |
| 站点级检查 | 9 项，全部通过 |
| Lighthouse SEO 分数 | 首页 100、指南文章 100、价格页 100（移动端） |

逐页检查项：HTTP 200、`<html lang="zh-CN">`、Title 存在且 ≤ 70 字符、Meta Description 50–200 字符、Canonical 为绝对 URL 且以 `/` 结尾、robots meta、OG title / url / image、恰好一个 H1、存在 H2、JSON-LD 可解析、BreadcrumbList（非首页）、图片均有 alt、内部链接为标准 `a href`、viewport meta。

站点级检查：robots.txt 可访问；sitemap.xml 可访问且含 `lastmod`；不存在路径返回 404；`/airports/` 与 `/blog/foo/` 一次 301 到新路径；无斜杠旧路径经一次 308 规范化后 301；`/pricing` → `/pricing/`；草稿对比文章在生产环境返回 404；sitemap 不含草稿、演示数据或带查询参数的 URL。

## 2. 关键页面的 SEO 元素

| 页面 | Title | H1 | 结构化数据 |
| --- | --- | --- | --- |
| `/` | 2026 机场比较｜机场推荐、套餐价格与节点速度对比 | 2026 机场比较与推荐指南 | Organization、WebSite、WebPage、FAQPage |
| `/compare/` | 机场对比：双品牌并排比较与编辑对比文章｜机场比较 | 机场对比工具 | WebPage、BreadcrumbList |
| `/pricing/` | 机场价格比较：套餐价格总表与每 GB 成本｜机场比较 | 机场套餐价格总表 | WebPage、FAQPage、BreadcrumbList |
| `/ranking/` | 机场排行榜：基于实测与核实数据的综合评分｜机场比较 | 机场排行榜 | WebPage、BreadcrumbList（有评分品牌时追加 ItemList） |
| `/brands/` | 机场品牌资料库：套餐、节点、客户端与核实状态｜机场比较 | 机场品牌资料库 | WebPage、ItemList、BreadcrumbList |
| `/brands/[slug]/` | 《品牌名》机场资料：套餐价格、节点与测速记录｜机场比较 | 品牌名 | WebPage、BreadcrumbList |
| `/speedtests/` | 机场节点测速：香港、日本、新加坡、美国等地区实测记录｜机场比较 | 机场节点测速专区 | WebPage、Dataset、BreadcrumbList |
| `/guides/[slug]/` | 文章标题｜机场比较 | 文章标题 | Article、FAQPage、BreadcrumbList |
| `/methodology/` | 评分方法与数据来源：测试环境、采集规则、评分模型与局限性｜机场比较 | 评分方法与数据来源 | WebPage、BreadcrumbList |

## 3. 索引策略

- **允许索引**：首页、栏目页、品牌页、已发布指南/专题/知识库、已发布对比文章、真实测速详情、方法/更新/关于/联系/披露/隐私页。
- **不索引、不入 sitemap**：草稿文章（生产 404）、演示数据页面（`noindex`）、API 路径、筛选状态（仅内存）、即时比较组合（URL hash）。
- **环境保护**：`NEXT_PUBLIC_SITE_ENV !== production` 时 robots.txt `Disallow: /`，全页 `noindex, nofollow` 与 `X-Robots-Tag`。
- **规范化**：所有 URL 以 `/` 结尾；canonical 使用 `NEXT_PUBLIC_SITE_URL`；旧路径 301；建议在反向代理层把 `www` 301 到主域名（见 DEPLOYMENT）。
- **lastmod**：文章用 `updatedAt`，品牌用 `updatedAt`，测速用测试日期，栏目页用 `changelog.json` 中最近影响该路径的记录日期。

## 4. IndexNow

- 密钥文件由构建生成：`public/<INDEXNOW_KEY>.txt`；`npm run indexnow -- --verify` 校验可访问性。
- 提交只在更新记录对应的真实事件后执行：`npm run indexnow -- --changelog <id>`。
- 脚本与 `/updates/` 页面均明确：HTTP 200/202 = 已通知，不等于已收录。

## 5. 上线后需要在真实域名复核的事项

1. `npm run seo:check -- --base https://jichangbijiao.com` 重新跑一遍（本报告基于本地生产构建）。
2. 确认响应头无 `X-Robots-Tag: noindex`，robots.txt 为允许状态。
3. 在 Bing Webmaster Tools 提交 sitemap，并用 URL 检查工具抽查首页与一篇文章。
4. Open Graph 图片目前为英文版 `/opengraph-image`，建议替换为含中文站名的设计图（1200×630 PNG）。
5. 随着品牌资料核实，品牌页 Description 会自动从“待核实”文案切换为含价格/节点信息的文案（`app/brands/[slug]/page.tsx` 的 `generateMetadata`）。

## 6. 关键词策略说明

关键词只在相关正文中自然出现（例如“机场比较”“机场推荐”“机场价格对比”“每 GB 成本”“IEPL/IPLC”“晚高峰”），没有隐藏文字、密集重复或批量近似页面。每个 URL 对应一个明确的搜索意图（文章 frontmatter 的 `intent` 字段并在页面显示）。
