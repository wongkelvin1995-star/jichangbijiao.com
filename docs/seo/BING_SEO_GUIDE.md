# BING_SEO_GUIDE — Bing 技术 SEO 配置与运营检查

- 日期：2026-12-11
- 本文分两部分：网站这边已经配置好的（代码里有，自动生效），以及需要站长在 Bing Webmaster Tools 里人工查看的。**本站没有 Bing 的 API 或后台权限，下面所有后台数据都需要人工查看，本文不记录任何收录或排名数字。**

## 1. 已配置（自动生效）

| 项目 | 做法 | 代码位置 |
|---|---|---|
| robots.txt | 允许抓取全站，只挡 `/api/`（比较工具的数据文件）；写明 Sitemap。预览分支自动禁止抓取 | `app/robots.ts`、`next.config.ts` 的 `resolveSiteEnv` |
| 防回归 | 2026-12-05 曾因 Cloudflare 未设环境变量整站输出 `Disallow: /`；现在 `main` 分支在 Cloudflare 上一律按正式环境构建，并有测试守着 | `tests/next-config.test.ts` |
| Sitemap | 构建时生成，只含可收录页面；lastmod 来自更新记录，不是构建时间 | `app/sitemap.ts`、`lib/page-dates.ts` |
| Canonical | 每页指向自己的 https、带斜杠地址 | `lib/seo.ts` |
| 页面 robots | 正式环境 `index, follow`；404 与演示内容 `noindex` | `app/layout.tsx`、`lib/seo.ts` |
| 预览域名 | `*.pages.dev` 带 `X-Robots-Tag: noindex` | `next.config.ts` 的 `writeStaticHostingFiles` |
| 旧地址 | 119 条 301 | `lib/legacy-redirects.ts` → `_redirects` |
| 结构化数据 | Organization、WebSite、WebPage、BreadcrumbList、ItemList、FAQPage、Article、Dataset；不使用评分、评论或报价类型 | `lib/seo.ts` |
| IndexNow | 密钥文件随仓库部署（Cloudflare 构建读不到变量，2026-12-05 站长决定）；本机用命令提交 | `scripts/indexnow.ts` |
| 自动验收 | `node scripts/seo-validate.mjs` 检查 21 项 | `scripts/seo-validate.mjs` |

## 2. 发布后的标准步骤

1. 推送 `main`，等 Cloudflare 部署完成（通常 2–3 分钟）。
2. 检查线上：`https://jichangbijiao.com/robots.txt` 第二行是 `Allow: /`；首页源码里 robots 是 `index, follow`。
3. 提交改动的网址：
   - 只提交实际改动的页面：`npm run indexnow -- --paths / /guides/xxx/`
   - 按更新记录提交：`npm run indexnow -- --changelog <更新记录 id>`（会写回提交状态）
   - 整站：`npm run indexnow -- --sitemap https://jichangbijiao.com/sitemap.xml`
4. IndexNow 返回 200 或 202 只表示 Bing 收到了通知，**不代表已收录**。

## 3. 需要站长在 Bing Webmaster Tools 人工查看

| 项目 | 位置 | 看什么 |
|---|---|---|
| 网站验证 | 设置 → 验证 | 状态是否「已验证」 |
| Sitemap | Sitemaps | `https://jichangbijiao.com/sitemap.xml` 状态是否「成功」，发现的网址数 |
| URL 检查 | URL 检查 | 重要页面的「必应索引」里「上次尝试爬网时间」是否在 2026-12-05 之后；「实时 URL」是否可以编入索引 |
| 抓取异常 | 网站资源管理器 / 抓取信息 | 有没有 4xx、5xx 或被 robots 阻止 |
| 已收录网址 | 网站资源管理器 | 收录数量的变化趋势 |
| 搜索表现 | 搜索性能 | 曝光、点击、点击率与平均排名 |
| IndexNow | IndexNow | 最近的提交记录 |

## 4. 关键词追踪表（人工填写）

| 关键词 | 对应页面 | 目标 | 2026-12 曝光 | 2026-12 平均排名 | 备注 |
|---|---|---|---|---|---|
| 机场推荐 | `/` | 争取前 10 | 待查看 | 待查看 | |
| 机场推荐 2026 | `/` | 争取前 10 | 待查看 | 待查看 | |
| 机场比较 | `/compare/`、`/` | 争取前 10 | 待查看 | 待查看 | |
| 机场排行榜 | `/ranking/` | 争取前 10 | 待查看 | 待查看 | |
| 机场排名 | `/ranking/` | 争取前 10 | 待查看 | 待查看 | 2026-12-11 起写入 Title |
| 机场哪个好 | `/guides/which-airport-is-better/` | 争取前 10 | 待查看 | 待查看 | |
| 好用的机场 | `/guides/good-airport-checklist/` | 争取前 10 | 待查看 | 待查看 | |
| 机场性价比 | `/guides/cost-per-gb-analysis/` | 争取前 10 | 待查看 | 待查看 | |

名次由 Bing 决定，表里的「目标」是努力方向，不是承诺。

## 5. 已知限制

- 2026-12-01 之前 Bing 抓到的是 `Disallow: /` 的旧版本，旧记录要等 Bing 重新抓取后才会更新。
- 首页与排行榜 HTML 体积偏大（约 600 KB 以上），这次没有重新测速。
