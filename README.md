# 机场比较 · Airport Compare Lab

> jichangbijiao.com — 简体中文机场/VPN 套餐比较、品牌评测、节点测速、性价比分析与使用指南平台。
> 设计主题：Compare Lab｜数据比较实验室 MAX。主要目标搜索引擎：Microsoft Bing。

## 原则

1. **没有证据就留空**：未核实的价格、官网、速度、服务承诺一律显示“暂无可核实数据”，不用估算值填充。
2. **先草稿，后发布**：缺少可靠事实的品牌比较只保存为草稿；生产环境不展示草稿，也不进入 sitemap。
3. **评分与商业分离**：评分代码只读取测速、套餐与编辑评估字段，不读取赞助/推广字段；赞助位明确标识。
4. **不虚构用户**：读者反馈全部来自真实提交并经人工审核。
5. **可追溯**：所有实质更新写入 `data/changelog.json`，页面显示发布与更新时间，sitemap 使用真实 lastmod。

## 技术栈

- Next.js 16（App Router，Turbopack）+ React 19 + TypeScript 5.9
- Tailwind CSS 4（设计令牌见 `app/globals.css` 的 `@theme`）
- 内容：MDX（`next-mdx-remote`）+ 规范化 JSON 数据集合，Zod 校验
- 无数据库首期方案：品牌/套餐/测速/来源/对比/更新记录为 JSON；读者反馈为服务器 JSONL 文件 + CLI 审核

## 快速开始

```bash
npm install
```

```bash
npm run dev
```

开发环境（`.env.development`）会加载 `data/examples/` 下的演示数据（品牌名“示例机场（演示数据）”），用于检查筛选、比较、价格表、测速图表与评分流程。生产环境必须保持 `INCLUDE_EXAMPLE_DATA=false`。

生产构建（会先执行内容校验并生成 IndexNow 密钥文件）：

```bash
npm run build
```

```bash
npm run start
```

## 脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器（带演示数据、全站 noindex） |
| `npm run build` | `validate` + 生成 `public/<INDEXNOW_KEY>.txt` + `next build` |
| `npm run start` | 生产服务器 |
| `npm run validate` | 校验所有 JSON 数据与 MDX frontmatter、引用完整性、发布规则 |
| `npm run test` | 单元测试（价格换算、评分模型、筛选逻辑、IndexNow、SEO 元数据） |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run seo:check -- --base http://localhost:3000` | 抓取 sitemap 中的全部页面做 SEO 检查（Title 显示宽度 ≤ 64、Description 100–320 等），输出 `reports/seo-report.md` |
| `npx tsx scripts/seo-signals-check.ts --base http://localhost:3001` | 抓取检查日期（lastmod 与结构化数据）、分享图、订阅源、404 与旧地址跳转；有未通过的项时退出码为 1 |
| `npm run indexnow -- --verify` | 检查 IndexNow 密钥文件是否可公开访问 |
| `npm run indexnow -- --changelog <id>` | 提交某条更新记录的受影响 URL，并写回提交状态（正式提交前先确认密钥文件可以访问） |
| `npm run indexnow -- --since <日期>` | 提交该日期起全部更新记录的受影响 URL；`--dry-run --sitemap` 用于首次全量提交前核对（见 `docs/BING-WEBMASTER.md` 3.3） |
| `npm run changelog -- --type content --summary "..." --paths /a/ /b/ [--id 英文短名]` | 新增更新记录（日期按北京时间） |
| `npm run moderate -- list \| show \| approve \| reject \| purge` | 审核读者反馈；`purge` 删除提交满 180 天的待审核与已拒绝记录（生产环境每天定时运行，见 `docs/DEPLOYMENT.md` 第 6 节） |
| `npx tsx scripts/print-nginx-redirects.ts` | 打印可选的 Nginx 旧地址片段（不带斜杠的旧地址一次 301 到位，见 `docs/DEPLOYMENT.md` 第 2 节） |
| `node scripts/generate-site-icons.mjs` | 由 `app/icon.svg` 重新生成 `favicon.ico`、`apple-icon.png`、`public/logo.png` 与 `public/apple-touch-icon.png` |

## 目录结构

```
app/                 路由（App Router）。所有公开路径以 / 结尾
  page.tsx           首页（12 个模块）
  compare/           机场对比工具
  articles/          品牌深度对比列表 + 对比文章 /articles/[slug]/
  brands/            品牌资料库 + 品牌详情 /brands/[slug]/
  pricing/ ranking/ speedtests/ guides/ statistics/ methodology/ updates/ about/ contact/ disclosure/ privacy/
  api/feedback/      读者反馈提交（POST）
  api/indexnow/      受保护的 IndexNow 提交端点（Bearer 令牌；没有设置令牌时关闭）
  api/compare/ api/filter-plans/  比较工具与首页筛选按需载入的静态 JSON（构建时生成，不进 sitemap）
  sitemap.ts robots.ts opengraph-image.tsx icon.svg not-found.tsx error.tsx global-error.tsx
  feed.xml/route.ts  Atom 订阅源 /feed.xml
  favicon.ico apple-icon.png  站点图标（由 scripts/generate-site-icons.mjs 从 icon.svg 生成）
components/          布局、首页模块、品牌、文章、图表、反馈表单
content/guides/      指南 / 场景专题 / 知识库（MDX）
content/comparisons/ 品牌对比文章（MDX）
content/brands/      品牌档案文章（MDX）
data/                brands / plans / speedtests / field-tests / sources / comparisons / reviews / changelog 等（JSON）。品牌、套餐、记录等数据只通过 scripts/imports/ 的导入脚本修改；changelog 由 npm run changelog 写入，reviews 由 npm run moderate 写入
data/examples/       演示数据（仅 INCLUDE_EXAMPLE_DATA=true 时加载）
data/submissions/    读者反馈待审核 / 已拒绝（JSONL，已 gitignore）
lib/                 类型、Zod 模式、数据加载、价格换算、评分模型、筛选逻辑、SEO、IndexNow、页面日期规则（page-dates）、旧地址规则（legacy-redirects）、订阅源（feed）
public/              品牌图标（brand-icons/）、logo.png 与 apple-touch-icon.png
scripts/             校验、IndexNow、审核、更新记录、SEO 检查、带日期的数据导入脚本（imports/）、图标生成
tests/               node:test 单元测试
docs/                部署、Bing 验证、内容编辑、SEO 报告、移动端检查、验收清单
reports/             脚本生成的报告（SEO、Lighthouse）
```

## 环境变量

见 `.env.example`。关键项：

- `NEXT_PUBLIC_SITE_ENV=production` 才允许索引；其他值全站 `noindex` + `X-Robots-Tag`。
- `NEXT_PUBLIC_SITE_URL`：规范域名，用于 canonical、sitemap、Open Graph 与 IndexNow。
- `INCLUDE_EXAMPLE_DATA`：生产必须为 `false`。
- `INDEXNOW_KEY`：8–128 位字母数字；构建时生成 `public/<key>.txt`；生产构建（`NEXT_PUBLIC_SITE_ENV=production`）缺少时构建中止。
- `INDEXNOW_ADMIN_TOKEN`：可选，至少 32 个字符、不能与 `INDEXNOW_KEY` 相同；设置后才开启 `/api/indexnow/` 端点。
- `NEXT_PUBLIC_BING_SITE_VERIFICATION`：Bing Webmaster Tools 的 meta 验证码。
- `FEEDBACK_DATA_DIR`：反馈文件目录（需可写，生产环境放在项目目录之外）。
- `FEEDBACK_IP_SALT`：读者反馈 IP 哈希的保密密钥（至少 32 个字符）。

部署步骤、上线后检查清单与站长要做的服务器配置（反馈 IP 哈希密钥、每天清理反馈、HSTS 与压缩、CDN 缓存、CSP）见 `docs/DEPLOYMENT.md`。

## 数据模型

`lib/types.ts` 定义 Brand、Plan、SpeedTest、Source、Comparison、Review、ChangeLog 与 Article（frontmatter）。每条可比较的数据都带 `dataStatus`（verified / pending / unverified / outdated）、`sourceIds` 与 `verifiedAt`。`npm run validate` 会阻止以下情况进入构建：`verified` 却无来源、引用不存在的品牌/来源、已发布的对比文章其品牌资料未核实、已发布文章仍含“待核实后填写”占位等。

## 内容与数据维护流程

1. 数据用 `scripts/imports/` 下带日期的导入脚本修改，不手改 JSON；文章编辑 `content/**/*.mdx`（字段说明见 `docs/CONTENT-GUIDE.md`）。
2. `npm run validate` → `npm run test`。
3. `npm run changelog -- --type data --summary "..." --paths /brands/x/ [--id 英文短名]`（日期按北京时间）。更新记录要在构建前写好：sitemap 的 lastmod、页面上的「页面更新」与 `/updates/` 都在构建时从更新记录算出。
4. `npm run build` → 部署。
5. `npm run indexnow -- --changelog <id>`（只在真实发布/实质修改/删除后执行；HTTP 200/202 只表示已通知，不代表已收录）。

## 文档

- `docs/DEPLOYMENT.md` — 部署与维护
- `docs/BING-WEBMASTER.md` — Bing Webmaster Tools 验证与 IndexNow
- `docs/CONTENT-GUIDE.md` — 文章编辑模板与数据录入规范
- `docs/SEO-REPORT.md` — SEO 检查报告摘要（完整报告在 `reports/seo-report.md`）
- `docs/MOBILE-CHECK.md` — 桌面 / 平板 / 手机检查结果与 Lighthouse 数据
- `docs/ACCEPTANCE.md` — 逐项验收清单（含未实现项说明；开头有 2026-11-26 补注）
- `docs/ACCEPTANCE-2026-11-16.md` — 2026-11-14 至 11-16 改版的验收报告
- `WEBSITE_FULL_AUDIT.md` — 2026-11-18 至 11-19 的全站审计报告（问题编号如 TS-03、BG-10 出自这里）
