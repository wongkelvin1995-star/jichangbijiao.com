# Bing Webmaster Tools 验证与 IndexNow 接入说明

## 1. 添加站点并验证所有权

1. 登录 https://www.bing.com/webmasters ，选择“手动添加站点”，输入 `https://jichangbijiao.com`（已在 Google Search Console 验证过本站的话，也可以直接用方式 D 导入）。
2. 选择验证方式（任选其一）。验证码或验证文件只能由站长在 Bing 后台获取，仓库和构建里目前都没有配置；不要填示例值或别处抄来的值。

### 方式 A：HTML Meta 标签（推荐，代码已支持）

Bing 会给出形如 `<meta name="msvalidate.01" content="…" />` 的标签。把 `content` 的值设为**构建环境**的环境变量：

```
NEXT_PUBLIC_BING_SITE_VERIFICATION=<Bing 后台给出的 content 值>
```

- `NEXT_PUBLIC_` 开头的变量在 `next build` 时写进页面，只在运行时设置不起作用；设置或修改后要重新构建再部署。
- 在服务器或本机构建：写进 `.env.production.local`，或在构建前的 shell 里设置（读取规则见 `docs/DEPLOYMENT.md` 第 1 节）。
- Docker：按 `docs/DEPLOYMENT.md` 方案 B，用 `--build-arg NEXT_PUBLIC_BING_SITE_VERIFICATION=…` 传入。
- Vercel 等托管平台：设在生产环境的变量里，然后重新部署。

部署后先确认首页源码的 `<head>` 里有 `<meta name="msvalidate.01" content="…">`（由 `app/layout.tsx` 的 `metadata.verification` 生成，每个页面都有），再回到 Bing 点击“验证”。验证通过后保留这个变量，不要删掉。

### 方式 B：XML 文件

在 Bing 后台下载 `BingSiteAuth.xml`，原样放进项目 `public/` 目录（不改名、不改内容），重新构建部署后确认 `https://jichangbijiao.com/BingSiteAuth.xml` 返回 200，再点击“验证”。验证通过后不要删除这个文件。

### 方式 C：DNS CNAME

按 Bing 给出的记录在域名 DNS 添加 CNAME，等待生效后验证。无需改动代码，也不用重新构建。

### 方式 D：从 Google Search Console 导入

如果本站已经在 Google Search Console（GSC）验证过，可以在 Bing Webmaster Tools 选择从 GSC 导入：用管理该站点的 Google 账号授权后，Bing 会导入站点并视为已验证，GSC 里提交过的 sitemap 一般也会一起导入（以导入页面的说明为准）。前提是 GSC 那边已经验证：本站代码不输出 `google-site-verification` 标签，GSC 需要用 DNS 等其他方式验证。无需改动代码。

## 2. 提交 Sitemap

验证通过后，在“Sitemaps”中提交：

```
https://jichangbijiao.com/sitemap.xml
```

sitemap 由 `app/sitemap.ts` 自动生成，只包含已发布、可索引的正式页面；草稿、演示数据、筛选参数与即时比较组合不会出现。用方式 D 从 GSC 导入时 sitemap 可能已经一起导入，在“Sitemaps”里确认状态即可，不必重复提交。

`lastmod` 取页面内容的更新日期，不是构建时间。规则写在 `lib/page-dates.ts` 与 `lib/data.ts` 的 `getBrandPageLastModified`，页面结构化数据的 `dateModified` 用同一个函数，所以两者相同。各类页面的取法：

- 品牌页：档案文章、品牌资料与更新记录（`data/changelog.json`）里点名这一页的日期，取最新的。
- 首页、各列表页与说明页（对比工具、价格、排行、品牌百科、节点测速、选购指南列表、资料统计、方法、关于、联系、推广声明、隐私）：更新记录里最近点名这一页的日期与页面所显示数据的日期，取较晚的；从没被点名的页面用最近一条更新记录的日期。更新记录页 `/updates/` 总是最新一条更新记录的日期。
- 指南与对比文章：正文 `updatedAt` 与更新记录里最近点名这一页的日期取较晚；页面上的「页面更新」、Article `dateModified`、`article:modified_time` 与 lastmod 相同；正文自己的修改日期另外显示为「正文最近修改」（对比文章显示为「资料整理」）；对比文章列表 `/articles/` 取列表里文章的最新 `updatedAt` 与点名日期较晚者。
- 测速与检测记录页（`/speedtests/<记录>/`）：本站收录日期（`data/field-tests.json` 的 `publishedAt`）与点名日期取较晚；WebPage `datePublished` 是收录日期；「测试时间」是测试本身的时间（品牌方提供的记录就是品牌方测试的时间），不当作页面日期。

改了页面就要在更新记录的 `affectedPaths` 里写上它；只有正文改了才改 `updatedAt`。更新记录要在构建前写好：lastmod、页面上的「页面更新」与 `/updates/` 都在构建时从更新记录算出。

Open Graph 里只有 article 类型的页面（品牌页、指南、对比文章）输出 `article:published_time` 与 `article:modified_time`，后者与 lastmod 相同。首页、列表页与记录页是 website 类型，协议里没有修改时间字段，日期由 WebPage 结构化数据与 lastmod 表达。

### 订阅源

`https://jichangbijiao.com/feed.xml` 是 Atom 1.0，列出全部已发布、可索引的指南与对比文章（与 sitemap 里的文章页一致），每条带首发日期与页面更新日期（与 lastmod 相同）。站点验证通过后，在“Sitemaps”里把它也提交一次：

```
https://jichangbijiao.com/feed.xml
```

sitemap 里每个页面的 `<head>` 都有 `rel="alternate" type="application/atom+xml"` 指向它，RSS 阅读器都能订阅。订阅源在构建时生成，内容随每次构建更新。

## 3. IndexNow

### 3.1 密钥与密钥文件

- 设置环境变量 `INDEXNOW_KEY`（8–128 位，仅字母、数字、连字符）：写进 `.env.production.local`，或设在构建环境里（shell、托管平台、Docker 构建参数）。
- `npm run build` 的构建前步骤 `scripts/write-indexnow-key.mjs` 会生成 `public/<key>.txt`，部署后可通过 `https://jichangbijiao.com/<key>.txt` 访问，内容等于密钥；之前生成的旧密钥文件会先删掉（只删内容与文件名一致的 `.txt`，`security.txt` 这类手放的文件不受影响）。这个脚本和 `npm run indexnow` 读取环境变量的规则与 `next build` 相同：按生产模式依次读 `.env.production.local` → `.env.local` → `.env.production` → `.env`，shell 与平台里已设置的变量优先，不用另外设置 `NODE_ENV`（规则详见 `docs/DEPLOYMENT.md` 第 1 节）。
- 构建日志会写明读取了哪些 .env 文件、有没有生成密钥文件，但不显示密钥本身。生产构建（`NEXT_PUBLIC_SITE_ENV=production`）读不到密钥或格式不对时构建中止（2026-11-26 起），补上密钥后重新构建。直接运行 `next build` 只检查密钥、不生成密钥文件，所以部署用的构建一律用 `npm run build`。
- 部署后验证（输出里密钥显示为 `<INDEXNOW_KEY>`）：

```bash
npm run indexnow -- --verify
```

### 3.2 什么时候提交

只在以下真实事件后提交对应 URL：正式发布新页面、对已发布页面做实质修改、删除页面（返回 404/410）。不要定时批量重复提交，不要提交草稿或演示数据。唯一的例外是上线后的首次全量提交（见 3.3），让 sitemap 里的每个页面都通知到一次；之后只提交有变化的页面。

### 3.3 如何提交

`npm run indexnow` 要提交的 URL 从下面几种来源里选一种：

| 参数 | 提交哪些 URL |
| --- | --- |
| `--paths / /pricing/` | 命令行给出的路径 |
| `--changelog <记录 id>` | 这条更新记录的 `affectedPaths`；成功后写回这条记录的提交状态 |
| `--since 2026-11-18` | 该日期（含当天）及之后全部更新记录的 `affectedPaths`，去重；成功后逐条写回提交状态 |
| `--sitemap` | sitemap 里的全部 URL；不给参数时读本机构建产物 `.next/server/app/sitemap.xml.body`，也可以跟一个本地文件路径或 `https://jichangbijiao.com/sitemap.xml` |
| `--sitemap --since 2026-11-18` | sitemap 里 `lastmod` 不早于该日期的 URL（没有 `lastmod` 的不提交，只计数；lastmod 的取法见第 2 节） |

任何来源都可以加 `--dry-run`：只打印将要提交的 URL 和来源，不发送，也不改写更新记录；来源是本地文件或构建产物时完全不联网。正式提交前建议先 dry-run 核对一遍。

正式提交（不带 `--dry-run`）会先确认密钥文件可以公开访问，校验不通过就不提交；只在刚手动核对过时用 `--skip-verify`。

**上线后的首次全量提交**（时间由站长决定）。只按更新记录提交，覆盖不到从没写进 `affectedPaths` 的页面（2026-11-18 审计时，sitemap 的 76 个 URL 里有 31 个从未被任何更新记录点名），所以首次按 sitemap 提交。在部署所用的那份构建目录里运行（读本机构建产物）：

```bash
npm run indexnow -- --dry-run --sitemap
```

或者直接读线上的 sitemap：

```bash
npm run indexnow -- --dry-run --sitemap https://jichangbijiao.com/sitemap.xml
```

列出的 URL 数与线上 sitemap 一致后，去掉 `--dry-run`、用同样的参数再运行一次。

**日常提交**。每次数据或内容变更先写更新记录，再构建（新页面的路径一定要写进 `npm run changelog` 的 `--paths`，否则后面按记录提交时不会带上它）：

```bash
npm run changelog -- --type content --summary "发布《xxx》" --paths /guides/xxx/ /guides/ --id publish-xxx
```

日期按北京时间取；`--id` 可省略，给了就是「日期-<--id>」，只能用小写字母、数字和连字符，已被占用时报错。省略时 id 由日期、类型和摘要里的英文单词组成，重复时自动加 `-2`、`-3`；命令最后会打印这条记录的 id。

部署后提交该记录涉及的 URL：

```bash
npm run indexnow -- --changelog <记录 id>
```

一次部署包含多条更新记录时，按日期一起提交：

```bash
npm run indexnow -- --since <这批记录里最早的日期>
```

`--since` 比较的是更新记录的 `date` 字段（`YYYY-MM-DD`，含当天）。拿不准某条记录记在哪一天时，日期宁可取早一天，或者先加 `--dry-run` 看会带上哪些记录。

按 sitemap 的 lastmod 提交（`--sitemap --since <日期>`）只能找出 lastmod 变了的页面：按第 2 节的取法，改动没写进更新记录、页面数据或正文的日期也没变时，它找不出来。日常提交以更新记录为准（`--changelog`、`--since`）；`--sitemap --since` 适合加 `--dry-run` 拿来对照，看看有没有更新记录漏写的页面。改了测速或检测记录页（例如给记录改名）时，把这些记录页的路径写进更新记录：两种 `--since` 才都会带上它们，页面的 `dateModified` 也才会跟着变。

脚本会向 `https://api.indexnow.org/indexnow` 发送官方协议格式的请求（`host`、`key`、`keyLocation`、`urlList`），成功后把 `indexNowSubmitted` 与时间写回 `data/changelog.json`，并在 `/updates/` 页面显示。按 `--paths` 或 `--sitemap` 提交时不改写更新记录。

也可以直接提交指定路径：

```bash
npm run indexnow -- --paths / /pricing/
```

或在发布流程中调用受保护的端点 `/api/indexnow/`。需要服务器设置 `INDEXNOW_ADMIN_TOKEN`（至少 32 个字符，不能与 `INDEXNOW_KEY` 相同），请求头带同一个令牌；令牌只从环境变量读取，日志不输出。服务器运行环境里还要有合法的 `INDEXNOW_KEY`，否则端点同样关闭。端点只在生产环境可用，只提交 sitemap 里的页面（路径以 `/` 结尾，其他放进响应的 `skipped`），提交前先确认密钥文件可以访问；端点关闭与令牌不对都返回 404，每个 IP 10 分钟最多 10 次请求。

```bash
curl -X POST https://jichangbijiao.com/api/indexnow/ -H "Authorization: Bearer <INDEXNOW_ADMIN_TOKEN>" -H "Content-Type: application/json" -d "{\"paths\":[\"/\",\"/pricing/\"]}"
```

端点自己的响应：404（端点未开启或令牌不对）、429（同一 IP 10 分钟内超过 10 次）、403（不是生产环境）、400（请求格式错误，或没有一个路径在 sitemap 里）、502（密钥文件校验没有通过，本次没有提交）、500（其他错误，详情去掉密钥与令牌后写进服务器日志）。提交后返回 IndexNow 的状态码与解释、`submitted`、`skipped` 与请求次数 `attempts`。按端点提交不改写更新记录。删除页面后的通知不在 sitemap 里，用 `npm run indexnow -- --paths` 提交。

### 3.4 如何理解响应

| HTTP | 含义 |
| --- | --- |
| 200 | 已提交，搜索引擎已收到通知 |
| 202 | 已接收，搜索引擎稍后校验密钥（提交前已确认密钥文件可以访问；用了 `--skip-verify` 时除外） |
| 400 | 请求格式错误 |
| 403 | 密钥无效（密钥文件不可访问或内容不匹配） |
| 422 | URL 不属于该站点或与密钥不匹配 |
| 429 | 提交过于频繁；脚本与端点按 Retry-After（没有时 2 秒、4 秒）等待后重试两次 |

**200/202 只表示“已通知”，不代表已被 Bing 收录或排名。** 收录情况请在 Bing Webmaster Tools 的“索引浏览器 / URL 检查”查看；IndexNow 的接收记录在“IndexNow”面板中。

## 4. 上线后在 Bing 后台要做的事

1. “URL 检查”抽查首页、价格页、一篇指南，确认“可被 Bing 索引”且无 noindex，并确认 `/favicon.ico` 返回 200。
2. “站点扫描”检查 Title / Description 重复与 H1 缺失，发现重复就改到每页唯一。
3. “搜索性能”监控目标关键词（机场比较、机场推荐、机场价格对比、机场测速 等）的展示与点击。
4. “robots.txt 测试工具”确认允许抓取页面，以及 `/_next/static/` 下的 CSS 与 JS（robots.txt 只屏蔽 `/api/`）；“URL 检查 → 实时测试”的渲染截图应当带样式。
5. 发布新内容后保持“写更新记录 → 部署 → IndexNow 提交”的节奏；不要用 IndexNow 重复提交未变更的 URL。

## 5. 预览环境保护

`NEXT_PUBLIC_SITE_ENV` 不是 `production` 时：robots.txt 为 `Disallow: /`，所有页面输出 `noindex, nofollow` 并带 `X-Robots-Tag` 响应头。预览域名不会被收录；正式环境部署后务必确认该变量为 `production`。
