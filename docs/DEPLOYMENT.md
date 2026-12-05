# 部署与维护文档

## 0. 当前方案：Cloudflare Pages（纯静态，2026-12-01 起）

网站现在是纯静态导出（`next.config.ts` 的 `output: "export"`），构建产物在 `out/` 目录，没有常驻的服务器程序。
**下面第 1 节之后的 Node 服务器与 Docker 方案是改造之前的写法，已经不适用，留作参考。**

Cloudflare Pages 的构建设置：

| 项目 | 值 |
|---|---|
| 框架预设 | Next.js (Static HTML Export)，或选「无」 |
| 构建命令 | `npm run build` |
| 构建输出目录 | `out` |

环境变量（生产环境）：

| 名称 | 值 |
|---|---|
| `NODE_VERSION` | `22` |
| `NEXT_PUBLIC_SITE_ENV` | `production` |
| `NEXT_PUBLIC_SITE_URL` | `https://jichangbijiao.com` |
| `INDEXNOW_KEY` | 本机 `.env.production.local` 里的那个值（生产构建缺少它会中止） |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | 可选，Bing 站长工具给的验证码 |

构建时自动做的事（`package.json` 的 prebuild / postbuild）：

- 校验内容，写出 IndexNow 密钥文件；
- `next.config.ts` 在构建的配置阶段写出 `public/_redirects`（旧地址的 301）、`public/_headers`（安全头、CSP 仅报告、品牌图标缓存；`*.pages.dev` 预览域名一律 noindex）与 IndexNow 密钥文件。不依赖 npm 的 prebuild，所以构建命令写 `npx next build`（Cloudflare 预设）也一样；
- 分享图由 `app/og.png/route.tsx` 直接导出为 `out/og.png`。

站点环境（2026-12-05 起，P0 抓取故障之后）：没有设 `NEXT_PUBLIC_SITE_ENV` 时，在 Cloudflare Pages 上按分支判断——生产分支 `main` 视为 `production`（允许收录），其他分支视为 `preview`（全站 noindex、robots 禁止抓取）。显式设置的值优先。在 Cloudflare 上推断为生产环境却缺少 `INDEXNOW_KEY` 时只警告、不中止构建（中止会让线上停在上一次的部署），但密钥文件不会生成，IndexNow 提交会校验失败，仍然要在 Cloudflare 补上这个变量。

与改造前的差别：

- 读者反馈改用邮件（`components/feedback/FeedbackForm.tsx` 只生成邮件草稿），`/api/feedback/` 已删除；
- `/api/indexnow/` 管理接口已删除，提交改在本机运行 `npm run indexnow`；
- 比较工具与筛选器按需载入的数据改为静态文件 `/api/compare/<slug>/data.json` 与 `/api/filter-plans.json`。

本地查看构建结果：`npm run build` 之后运行 `npm run preview`（`scripts/serve-out.mjs`，默认 3001 端口）。

## 1. 部署前准备

1. 复制 `.env.example` 为 `.env.production.local`（含密钥，不要提交到版本库），或者在托管平台 / 构建环境设置同名环境变量：

```
NEXT_PUBLIC_SITE_ENV=production
NEXT_PUBLIC_SITE_URL=https://jichangbijiao.com
INCLUDE_EXAMPLE_DATA=false
INDEXNOW_KEY=<8–128 位字母数字密钥，自行生成；生产构建必须设置，缺少时构建中止>
INDEXNOW_ADMIN_TOKEN=<可选：开启 /api/indexnow/ 的管理令牌，至少 32 个字符，不能与 INDEXNOW_KEY 相同；不设置时端点关闭>
FEEDBACK_IP_SALT=<读者反馈 IP 哈希用的保密密钥，至少 32 个字符；不设置时每次启动随机生成>
NEXT_PUBLIC_BING_SITE_VERIFICATION=<Bing 后台的 meta 验证码，可选，见 docs/BING-WEBMASTER.md>
FEEDBACK_DATA_DIR=/var/lib/jichangbijiao/submissions
```

环境变量的读取规则：

- `next build`、`next start` 和 `scripts/` 下的脚本（构建前生成密钥文件的 `write-indexnow-key.mjs`、`npm run indexnow`、`npm run moderate`）用的是同一套规则（Next 自带的 `@next/env`）：依次读取 `.env.production.local` → `.env.local` → `.env.production` → `.env`，同名变量以先读到的为准；shell、托管平台或 Docker `ENV` 里已经设置的变量优先于所有文件。
- 脚本默认按生产模式读取，不用先设置 `NODE_ENV`。只有设置了 `NODE_ENV=development` 才改读 `.env.development.local` → `.env.local` → `.env.development` → `.env`。
- `NEXT_PUBLIC_` 开头的变量（站点环境、规范域名、Bing 验证码）在构建时写进页面，必须在**构建环境**里设置，改了要重新构建；只在运行时设置不起作用。
- `INDEXNOW_ADMIN_TOKEN`、`FEEDBACK_IP_SALT` 只在运行时由服务器读取：设在运行 `next start` 的环境里即可，不要作为构建参数传入。用 `/api/indexnow/` 时，运行环境里还要有合法的 `INDEXNOW_KEY`，否则端点同样关闭。

2. 生成 IndexNow 密钥（任选）：

```bash
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

管理令牌与 IP 哈希密钥各生成一个（64 个字符），不要复用，也不要与 INDEXNOW_KEY 相同：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

生成的值直接写进 `.env.production.local` 或平台的密钥设置，不要贴到聊天、工单或日志里。

3. 本地验证：

```bash
npm ci
```

```bash
npm run validate
```

```bash
npm run test
```

```bash
npm run build
```

`npm run build` 会先执行内容校验，再生成 `public/<INDEXNOW_KEY>.txt`，最后 `next build`。校验失败则构建中止。

构建日志里会有两行 `[indexnow]`：一行写明按什么模式读取了哪些 .env 文件，一行写明是否生成了密钥文件（日志不显示密钥本身）。生产构建（`NEXT_PUBLIC_SITE_ENV=production`）读不到 `INDEXNOW_KEY` 或格式不对时，构建前步骤报错并中止构建（2026-11-26 起；直接运行 `next build` 时 `next.config.ts` 也做同样的检查）；预览与开发构建只提示跳过。两点补充：`next.config.ts` 只检查、不生成密钥文件，部署用的构建一律用 `npm run build`；设置了密钥但格式不对时，`npm run build` 在预览与开发构建里也会中止。构建完成后确认 `public/` 下有密钥文件（只核对是否存在，不要把文件名或内容贴到别处）。

## 2. 方案 A：Node 服务器（推荐，支持反馈表单写入）

```bash
npm ci && npm run build
```

```bash
npm run start -- -p 3000 -H 127.0.0.1
```

用 PM2 常驻：

```bash
pm2 start npm --name jichangbijiao -- run start -- -p 3000 -H 127.0.0.1
```

`-H 127.0.0.1` 让 Node 只监听本机，外部请求只能经过 Nginx。反馈接口的限流按代理传来的客户端 IP 计数，如果 3000 端口直接对公网开放，请求头可以随意伪造，限流就失效了。

Nginx 反向代理示例（含 www → 主域名 301、HTTPS、HSTS、压缩、客户端 IP 请求头与反馈接口限流）：

```nginx
# 放在 http {} 里（conf.d/*.conf 文件的顶层就在 http {} 里）：
# 反馈接口按客户端 IP 限流，每个 IP 每分钟 5 次，允许 5 次突发
limit_req_zone $binary_remote_addr zone=feedback:10m rate=5r/m;

server {
    listen 80;
    server_name jichangbijiao.com www.jichangbijiao.com;
    return 301 https://jichangbijiao.com$request_uri;
}
server {
    listen 443 ssl http2;
    server_name www.jichangbijiao.com;
    # ssl_certificate ...; ssl_certificate_key ...;
    # HSTS（审计 SC-01）：只在 HTTPS 的 server 里发。先确认所有子域都能用 https 访问，再考虑 preload
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    return 301 https://jichangbijiao.com$request_uri;
}
server {
    listen 443 ssl http2;
    server_name jichangbijiao.com;
    # ssl_certificate ...; ssl_certificate_key ...;
    # HSTS（审计 SC-01）：只在 HTTPS 的 server 里发。先确认所有子域都能用 https 访问，再考虑 preload
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # 客户端 IP 只认 Nginx 自己看到的 $remote_addr：覆盖客户端自带的 X-Forwarded-For / X-Real-IP，
    # 不要写成追加（$proxy_add_x_forwarded_for），否则伪造的值排在最前面，可以绕过反馈接口的限流。
    # 这几行写在 server 层，下面两个 location 都会继承；location 里一旦单独写了 proxy_set_header，
    # 就不再继承这里的任何一行，要整组重写。
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    # 压缩（审计 PF-07）：由 Nginx 压缩时让 Next 返回未压缩的内容，免得上游已经 gzip 过、Brotli 用不上
    proxy_set_header Accept-Encoding "";
    gzip on;
    # Next 不再自己压缩，所以 gzip_types 要列全：text/x-component 是站内跳转时取的页面数据（RSC），
    # application/atom+xml 是 /feed.xml；HTML 总会压缩，不用列。gzip_vary 让前面的缓存按 Accept-Encoding 区分
    gzip_types text/css application/javascript application/json image/svg+xml text/plain application/xml text/x-component application/atom+xml;
    gzip_vary on;
    # 装了 ngx_brotli 模块时再打开下面三行（发行版自带的 Nginx 通常没有；用 CDN 时在 CDN 开 Brotli 即可）
    # brotli on;
    # brotli_comp_level 5;
    # brotli_types text/css application/javascript application/json image/svg+xml text/plain application/xml text/x-component application/atom+xml;

    location / {
        proxy_pass http://127.0.0.1:3000;
    }

    # 反馈表单提交到 /api/feedback/：Nginx 层先限流，超出返回 429；正常提交远小于 16 KB
    location /api/feedback/ {
        limit_req zone=feedback burst=5 nodelay;
        limit_req_status 429;
        client_max_body_size 16k;
        proxy_pass http://127.0.0.1:3000;
    }
}
```

location 里一旦单独写了 add_header，就不再继承 server 层的 HSTS，要在那个 location 里再写一遍（与 proxy_set_header 的继承规则相同）。前面有 CDN 终止 HTTPS 时，在 CDN 上开 HSTS。

如果 Nginx 前面还有 CDN 或负载均衡，`$remote_addr` 是它们节点的地址，所有访客会共用一个限流额度。这时先用 `ngx_http_realip_module` 把它换回真实客户端地址（`set_real_ip_from <CDN 回源网段>;` 加 `real_ip_header <CDN 传客户端 IP 的请求头>;`，网段和请求头以 CDN 的文档为准），上面的写法不用改。

反馈目录需要运行用户可写：

```bash
mkdir -p /var/lib/jichangbijiao/submissions && chown <运行用户> /var/lib/jichangbijiao/submissions
```

### 可选：旧地址一次 301 到位

旧地址（`/blog/`、`/review/<品牌>/`、`/compare/<已发布的对比文章>/` 等）的 301 规则在 `lib/legacy-redirects.ts`，按当前数据生成，只指向能打开的页面；未知 slug、下线品牌与草稿文章的旧地址直接 404。Next 的 trailingSlash 先把不带斜杠的地址 308 到带斜杠的地址，旧地址规则再 301，所以 `/blog`、`/review/lingdongyun` 这类地址是两跳；带斜杠的旧地址本来就是一跳。

要一跳到位，在服务器上生成 Nginx 片段（每条规则一行 `location = /blog { return 301 /guides/$is_args$args; }` 这样的精确匹配）：

```bash
npx tsx scripts/print-nginx-redirects.ts > /etc/nginx/snippets/jichangbijiao-legacy.conf
```

在 `server_name jichangbijiao.com` 的 server 块里、`location /` 之前加一行：

```nginx
include /etc/nginx/snippets/jichangbijiao-legacy.conf;
```

`nginx -t` 通过后 `nginx -s reload`。品牌或文章上线、下线后，部署新构建时重新生成片段并 reload，否则会把读者送到已经 404 的页面，或漏掉新页面的旧地址。不做也可以：两跳都是永久重定向，站内没有链接指向这些旧地址。

## 3. 方案 B：Docker

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# NEXT_PUBLIC_ 开头的变量在构建时写进页面，必须在这一阶段传入，运行时再设置无效
ARG NEXT_PUBLIC_SITE_ENV=production
ARG NEXT_PUBLIC_SITE_URL=https://jichangbijiao.com
# Bing 站点验证码（方式 A，见 docs/BING-WEBMASTER.md）；不传则不输出 msvalidate.01 标签
ARG NEXT_PUBLIC_BING_SITE_VERIFICATION
ARG INDEXNOW_KEY
ENV NEXT_PUBLIC_SITE_ENV=$NEXT_PUBLIC_SITE_ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_BING_SITE_VERIFICATION=$NEXT_PUBLIC_BING_SITE_VERIFICATION INDEXNOW_KEY=$INDEXNOW_KEY INCLUDE_EXAMPLE_DATA=false
RUN npm run build

FROM node:22-alpine
WORKDIR /app
# 反馈目录放在 /app 之外（审计 SC-05），运行时挂载卷
ENV NODE_ENV=production FEEDBACK_DATA_DIR=/data/submissions
COPY --from=build /app ./
VOLUME ["/data/submissions"]
EXPOSE 3000
CMD ["npm", "run", "start"]
```

构建（验证码与密钥换成自己的值）：

```bash
docker build --build-arg NEXT_PUBLIC_BING_SITE_VERIFICATION=<Bing 后台的 content 值> --build-arg INDEXNOW_KEY=<密钥> -t jichangbijiao .
```

运行（反馈目录挂到宿主机，IP 哈希密钥在运行时传入）：

```bash
docker run -p 127.0.0.1:3000:3000 -v /var/lib/jichangbijiao/submissions:/data/submissions -e FEEDBACK_IP_SALT=<密钥> jichangbijiao
```

只有要用 `/api/indexnow/` 时才再加 `-e INDEXNOW_KEY=… -e INDEXNOW_ADMIN_TOKEN=…`。密钥也可以写进只有 root 可读的文件，用 `--env-file` 传入，免得留在 shell 历史里。

- 构建日志里看到 `[indexnow] 已生成密钥文件` 才说明密钥传进去了；生产构建没传密钥会直接失败。
- 构建参数会留在镜像的构建历史里。`INDEXNOW_KEY` 本来就公开在 `/<key>.txt`，问题不大；`INDEXNOW_ADMIN_TOKEN`、`FEEDBACK_IP_SALT` 这类真正的密钥不要用构建参数，运行时用 `docker run -e` 传入。上面最后一阶段不会继承构建阶段的 `ENV`，要用 `/api/indexnow/` 时，运行时也要传 `-e INDEXNOW_KEY=… -e INDEXNOW_ADMIN_TOKEN=…`。
- 仓库根目录已有 `.dockerignore`（审计 SC-05）：排除 `.env*`（保留 `.env.example`）、`data/submissions`、`.next`、`node_modules`、`.claude`、`reports` 与日志，免得本机的密钥文件和读者反馈（含联系方式与 IP 哈希）被 `COPY . .` 打进镜像。
- 容器端口只映射到本机（`docker run -p 127.0.0.1:3000:3000 …`），由宿主机 Nginx 按方案 A 的示例转发，原因同方案 A。

## 4. 方案 C：Vercel / 其他 Serverless

- 在平台设置上述环境变量；`INCLUDE_EXAMPLE_DATA=false`。`NEXT_PUBLIC_` 开头的变量要设在生产环境的构建变量里，改了要重新部署。`INDEXNOW_KEY` 也要设在生产环境的构建变量里，缺少时构建失败（第 1 节）；构建命令保持 `npm run build`，它会先做内容校验并生成密钥文件。
- 限制：`/api/feedback/` 需要可写文件系统。Serverless 环境下写入会失败并返回 HTTP 503（表单会提示改用邮箱）。如需在 Serverless 使用反馈功能，把 `lib/feedback-store.ts` 的 `appendPending` 改为写入数据库或对象存储即可，其余代码不变。
- IndexNow 提交脚本在本地或 CI 中运行即可，不依赖服务器。本地运行时脚本会自己读取 `.env.production.local`（规则见第 1 节），不用另外导出变量。
- HSTS 在平台或 CDN 的设置里确认（响应要带 `Strict-Transport-Security`）；COOP 与 Report-Only 的 CSP 由 next.config.ts 发送。

## 5. 上线后检查清单

1. `https://jichangbijiao.com/robots.txt` 显示 `Allow: /` 且含 `Sitemap:`（非生产环境会是 `Disallow: /`）。
2. 任意页面源码中 `<meta name="robots" content="index, follow">`，响应头没有 `X-Robots-Tag: noindex`。
3. `https://jichangbijiao.com/sitemap.xml` 可访问，`lastmod` 为真实日期。
4. `https://jichangbijiao.com/<INDEXNOW_KEY>.txt` 内容等于密钥：`npm run indexnow -- --verify`（输出里密钥显示为 `<INDEXNOW_KEY>`）。
5. 不存在的路径返回 404，页面有页头、H1 与页脚（含 `/brands/<不存在>/` 这类地址），Cache-Control 不是一年；大小写不同的地址（如 `/brands/LingDongYun/`）也是 404；带斜杠的旧路径（如 `/airports/`）一次 301，不带斜杠的在 Next 内是 308 → 301 两跳，用了第 2 节的 Nginx 片段后一次 301。
6. `npm run seo:check -- --base https://jichangbijiao.com` 全部通过。
7. Bing 站点验证已就位：用方式 A 时首页源码含 `<meta name="msvalidate.01" …>`，用方式 B 时 `https://jichangbijiao.com/BingSiteAuth.xml` 返回 200；然后在 Bing Webmaster Tools 完成验证并提交 sitemap（见 `docs/BING-WEBMASTER.md`）。
8. IndexNow 首次全量提交（时间由站长决定）：`npm run indexnow -- --dry-run --sitemap` 列出的 URL 数应与 sitemap 一致，核对后去掉 `--dry-run` 再运行一次（见 `docs/BING-WEBMASTER.md` 3.3）。
9. `curl -sI https://jichangbijiao.com/` 有 `Strict-Transport-Security`、`Cross-Origin-Opener-Policy`、`Content-Security-Policy-Report-Only`。
10. `curl -sI -H "Accept-Encoding: br" https://jichangbijiao.com/` 返回 `content-encoding: br`（用了 CDN 或 ngx_brotli 时）。
11. 设置了 `FEEDBACK_IP_SALT`（只核对有没有设置，不要打印值），`crontab -l` 里有每天的 purge（第 6 节）。
12. 桌面浏览器打开首页、/compare/、/pricing/、一个品牌页和一篇指南，开发者工具控制台没有以「[Report Only]」开头的 CSP 报告。
13. `/feed.xml`（Atom 订阅源）、`/favicon.ico`、`/apple-icon.png`、`/apple-touch-icon.png`、`/logo.png`、`/opengraph-image/` 返回 200，页面源码 `og:image` 指向 `/opengraph-image/` 并带宽高与 alt。第 5 项与这一项（`/apple-touch-icon.png` 除外，用 curl 单独看）可以一次跑完：在部署所用的那份代码目录里运行 `npx tsx scripts/seo-signals-check.ts --base https://jichangbijiao.com`（脚本只请求 `--base` 指向的站点，拿本地的 `data/changelog.json` 与旧地址规则对照线上，还会核对每页的 lastmod 与结构化数据日期；有未通过的项时退出码为 1）。

第 12 项检查时，控制台里可能还有「…was preloaded using link preload but not used…」这类 CSS 提示：鼠标悬停在站内链接上时，站点会预取目标页面（审计 PF-02），连带预加载它的样式，几秒内没有点进去就会出现这条提示。它不影响页面，也不是 CSP 报告，不用处理。

### 站长上线后要做的事（服务器与后台操作，不改代码）

- 在运行 `next start` 的环境设置 `FEEDBACK_IP_SALT`（第 1 节）；只核对有没有设置，不要打印值。
- 要用 `/api/indexnow/` 时再设置 `INDEXNOW_ADMIN_TOKEN`（第 1 节、第 7 节）；不用就不设，端点保持关闭。
- 在服务器的 crontab 里加每天一次的 `npm run moderate -- purge`（第 6 节）。
- 在 Nginx 或 CDN 开 HSTS（第 2 节）与 Brotli（第 2 节、第 8 节）；用 CDN 时每次部署后清除 HTML 缓存（第 8 节）。
- 可选：Nginx 旧地址片段，让不带斜杠的旧地址一次 301 到位（第 2 节）。
- 在 Bing Webmaster Tools 提交 `/sitemap.xml` 与订阅源 `/feed.xml`（`docs/BING-WEBMASTER.md` 第 2 节）。
- IndexNow 首次全量提交（本节第 8 项，`docs/BING-WEBMASTER.md` 3.3）。
- CSP 先以 Report-Only 观察，连续两周左右没有违规报告后改成强制执行（第 7 节）。

## 6. 日常维护流程

### 更新品牌 / 套餐 / 测速数据

1. 在 `scripts/imports/` 新建带日期的导入脚本（例如 `2026-12-01-xx-prices.mjs`）修改 `data/*.json` 并运行，不手改 JSON；脚本要能重复运行，第二次运行不再改动文件。来源写入 `data/sources.json`（字段说明见 `docs/CONTENT-GUIDE.md`）。新收录的测速或检测记录要在脚本里写 `publishedAt`（在本站公开那天的北京时间日期，与点名它的更新记录同一天）。
2. `npm run validate`。
3. `npm run changelog -- --type data --summary "核实 XX 套餐价格" --paths /brands/xx/ /pricing/ --id verify-xx-prices`（`--id <英文短名>` 可省略；日期按北京时间）。更新记录要在构建前写好：sitemap 的 lastmod、页面上的「页面更新」与 `/updates/` 都在构建时从更新记录算出。
4. 构建并部署。
5. `npm run indexnow -- --changelog <记录 id>`；一次部署包含多条更新记录时，用 `npm run indexnow -- --since <这批记录里最早的日期>` 一起提交。

### 发布 / 修改文章

1. 在 `content/guides/` 新建或修改 MDX，`status: published`（对比文章在 `content/comparisons/`，发布条件见 `docs/CONTENT-GUIDE.md` 第 6 节；`data/comparisons.json` 的登记状态同样用导入脚本改）。改了正文才更新 `updatedAt`；按数据重新核对过才更新 `reviewedAt`；只改了数据表、卡片或相关文章时不改 `updatedAt`，在更新记录里点名这一页即可（lastmod 与「页面更新」跟着更新记录走）。新文章的 slug 不放年份；对比文章的 slug 用两个品牌的 slug（`<品牌A>-vs-<品牌B>`，`tests/url-naming.test.ts` 检查）。
2. `npm run validate` → 新增更新记录（新页面的路径写进 `--paths`）→ 构建部署 → IndexNow 提交。

### 审核读者反馈

```bash
npm run moderate -- list
```

```bash
npm run moderate -- approve <id> --note "已核实并更新套餐价格"
```

通过的反馈写入 `data/reviews.json`（需重新构建部署才会公开）。只有在品牌页提交、审核通过的反馈会在该品牌页的「读者反馈」区展示；其他页面的反馈即使通过也不在页面上展示（`lib/feedback-display.ts`），采纳的纠错要改数据或正文并写进更新记录。拒绝的进入 `rejected.jsonl`。隐私政策承诺待审核与已拒绝的反馈自提交之日起最多保存 180 天，所以在服务器上用定时任务每天运行一次清理（每月一次会让最旧的记录多留将近一个月）。`crontab -e` 加一行（路径换成部署目录；用 systemd timer 也可以）：

```
15 3 * * * cd /srv/jichangbijiao && npm run moderate -- purge >> /var/log/jichangbijiao-purge.log 2>&1
```

没有到期的记录时脚本不改写文件。

- 定时任务不继承 PM2 或登录 shell 的环境变量。脚本会自己读取部署目录里的 `.env.production.local`（第 1 节），所以把 `FEEDBACK_DATA_DIR` 写在那里；否则它清理的是默认的 `data/submissions`，不是真正的反馈目录。cron 的 PATH 里找不到 `npm` 时写完整路径（`which npm` 查看）。
- Docker 部署时在宿主机的 crontab 里改用 `docker exec <容器名> npm run moderate -- purge`：容器里已经设好 `FEEDBACK_DATA_DIR=/data/submissions`。

### 备份

- 代码与数据（`data/*.json`、`content/`）纳入 Git。
- `FEEDBACK_DATA_DIR` 需单独备份（含待审核反馈与联系方式，属个人数据，勿公开）。

### 评分模型变更

修改 `lib/scoring.ts` 时同步更新 `SCORE_MODEL_VERSION`、`/methodology/` 页面说明与 `tests/scoring.test.ts`，并写入更新记录。

## 7. 安全

- 管理密钥只存在于服务器环境变量；前端不包含任何密钥。
- 响应头（next.config.ts）：X-Content-Type-Options、Referrer-Policy、X-Frame-Options、Permissions-Policy、`Cross-Origin-Opener-Policy: same-origin`，以及观察用的 `Content-Security-Policy-Report-Only`（审计 SC-01）；HSTS 由 Nginx 或 CDN 发送（第 2 节）。
- CSP 目前是 Report-Only：浏览器只在控制台报告违规（以「[Report Only]」开头），不拦截。上线后按第 5 节第 12 项检查；连续两周没有违规后，把 next.config.ts 里的 `Content-Security-Policy-Report-Only` 改成 `Content-Security-Policy` 并重新构建，就会强制执行。页面是构建时生成的静态 HTML，用不了 nonce，所以 script-src 与 style-src 暂时保留 `'unsafe-inline'`。
- `/api/indexnow/`：只在服务器设置了 `INDEXNOW_ADMIN_TOKEN`（至少 32 个字符、不能与 `INDEXNOW_KEY` 相同）时开启，请求要带 `Authorization: Bearer <INDEXNOW_ADMIN_TOKEN>`；令牌用恒定时间比较，日志不记录令牌。端点关闭与令牌不对都返回 404；每个 IP 10 分钟最多 10 次请求；只在生产环境提交，只提交 sitemap 里的页面，提交前先确认密钥文件可以访问。不用这个端点就不要设置令牌。运行环境里缺少合法的 `INDEXNOW_KEY` 时端点同样关闭。
- `/api/feedback/` 做了字段校验、蜜罐与进程内限流（每 IP 10 分钟 5 次）；反馈文件目录不在 `public/` 下。进程内限流按反向代理传来的客户端 IP 计数，所以代理必须覆盖 `X-Forwarded-For` 与 `X-Real-IP`，Node 端口不对公网开放（见方案 A 的 Nginx 示例）；Nginx 层另有 `limit_req`。请求体上限 16 KB；待审核文件达到 5 MB 时暂停接收新反馈（返回 503），用 `npm run moderate` 处理积压后恢复。
- 读者反馈的 IP 只保存 HMAC 哈希，密钥来自 `FEEDBACK_IP_SALT`；没有设置时每次启动随机生成、只放在内存里，重启后同一 IP 的哈希会变（日志提示一次，不输出密钥）。设置了但少于 32 个字符时同样不采用。
- 反馈文件不进部署产物：构建追踪排除了 `data/submissions`（Turbopack 构建靠 `lib/feedback-store.ts` 里的 `turbopackIgnore` 注释），Docker 构建上下文由 `.dockerignore` 排除；生产环境把 `FEEDBACK_DATA_DIR` 设到项目目录之外。

## 8. CDN 缓存与压缩（审计 PF-07）

- 压缩：用 CDN 时在 CDN 开 Brotli；只用 Nginx 时见第 2 节（要有 ngx_brotli 模块才有 br）。
- HTML 缓存：Next 给构建时生成的页面返回 `Cache-Control: s-maxage=31536000`（只对 CDN 等共享缓存生效）。CDN 照此缓存时，每次部署后必须清除 CDN 的 HTML 缓存（整站，或至少首页、/pricing/、/ranking/、/brands/ 与改动过的页面），否则新价格不会出现；也可以在 CDN 上把 HTML 的边缘缓存时间改短（例如 10 分钟）。`/sitemap.xml` 与 `/feed.xml` 也是构建时生成的，CDN 缓存了它们时一并清除。
- 缓存键要包含查询串（客户端导航用 `?_rsc=` 取数据）并遵守 `Vary` 头，否则 CDN 可能把 RSC 数据当成 HTML 返回。
- `/_next/static/` 文件名带哈希，一年缓存；`/brand-icons/` 由 next.config.ts 设为 7 天缓存，文件名不带版本号，换图后最多 8 天内仍可能看到旧图，急用时在 CDN 上清除这一目录。
