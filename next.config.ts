import fs from "node:fs";
import path from "node:path";

import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

import { buildLegacyRedirects, readLiveSlugs } from "./lib/legacy-redirects";

/**
 * NEXT_PUBLIC_SITE_ENV 决定索引策略：
 *  - production：允许索引（robots.txt 允许，页面不输出 noindex）
 *  - 其他（development / preview / staging）：全站 noindex + X-Robots-Tag，避免预览环境被收录
 * 配置写成函数：Next 传入当前阶段。构建阶段多做一项密钥检查，开发服务器的 CSP 要放行 eval。
 */

/** IndexNow 密钥格式，与 lib/indexnow.ts 的 isValidIndexNowKey 相同（配置文件不导入项目模块，免得依赖路径别名） */
const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;

/**
 * 生产构建缺少 IndexNow 密钥时中止（站长 2026-11-26 决定）。npm run build 的构建前步骤 scripts/write-indexnow-key.mjs
 * 已经检查过一次，这里兜住直接运行 next build 的情况。只看 NEXT_PUBLIC_SITE_ENV=production；报错里不出现密钥。
 * Next 在调用本配置函数之前已经按构建模式加载了 .env* 文件，写在 .env.production.local 里的密钥这里能读到。
 */
export function assertIndexNowKeyForBuild(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NEXT_PUBLIC_SITE_ENV !== "production") return;
  if (INDEXNOW_KEY_PATTERN.test(env.INDEXNOW_KEY ?? "")) return;
  throw new Error(
    "[indexnow] 这是生产构建（NEXT_PUBLIC_SITE_ENV=production），但 INDEXNOW_KEY 缺失或格式不对（需要 8–128 位字母、数字或连字符），构建中止。设置方法见 docs/DEPLOYMENT.md 第 1 节。",
  );
}

/** 每个响应都带的安全头（审计 SC-01）。HSTS 只能由终止 HTTPS 的 Nginx 或 CDN 发送，不在这里，见 docs/DEPLOYMENT.md 第 2 节 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // 跨源窗口隔离：本站打开的外站页面拿不到本站窗口的引用，反过来也一样
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * 内容安全策略，先用 Report-Only 观察（审计 SC-01）：浏览器只在控制台报告违规，不拦截任何内容。
 *  - 页面是构建时生成的静态 HTML，用不了每次请求不同的 nonce，script-src 与 style-src 暂时保留 'unsafe-inline'
 *    （Next 的内联数据脚本、React 的 style 属性都要用到）；
 *  - img-src 带 data:：下拉箭头、兼容矩阵的状态图标是 CSS 里的 data: 图片；
 *  - 开发服务器的 React 调试要用 eval，只在开发阶段加 'unsafe-eval'；
 *  - 不写 upgrade-insecure-requests：它在 Report-Only 里不起作用，只会多一条控制台提示。
 * 观察方法与改成强制执行的步骤见 docs/DEPLOYMENT.md 第 7 节。
 */
export function contentSecurityPolicy(dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

/** 品牌图标的缓存（审计 PF-06）：文件名不带版本号，缓存 7 天；过期后 1 天内先用旧图、后台再取新图 */
export const BRAND_ICON_CACHE_CONTROL = "public, max-age=604800, stale-while-revalidate=86400";

/**
 * 站点环境（决定能不能被收录）：
 *  - 写了 NEXT_PUBLIC_SITE_ENV 就用它；
 *  - 没写、但在 Cloudflare Pages 上构建（CF_PAGES=1）：生产分支 main 记为 production，其他分支记为 preview；
 *  - 都没有：undefined（lib/site.ts 按 development 处理，全站 noindex）。
 * 2026-12-05 起：线上曾经因为 Cloudflare 没设这个变量，整站输出了 Disallow: / 与 noindex（P0 抓取故障）。
 * inferred 为 true 表示这个值是推出来的，不是显式写的。
 */
export function resolveSiteEnv(env: NodeJS.ProcessEnv = process.env): { value: string | undefined; inferred: boolean } {
  // Next 会多次加载配置：第一次推断出的值写回了环境变量，并用 SITE_ENV_INFERRED 标记，后面几次照样算作推断
  if (env.NEXT_PUBLIC_SITE_ENV) return { value: env.NEXT_PUBLIC_SITE_ENV, inferred: env.SITE_ENV_INFERRED === "1" };
  if (env.CF_PAGES === "1") return { value: env.CF_PAGES_BRANCH === "main" ? "production" : "preview", inferred: true };
  return { value: undefined, inferred: false };
}

/**
 * 写出静态托管用的 public/_redirects 与 public/_headers（Cloudflare Pages 读取），以及 IndexNow 密钥文件。
 * 在 next build 的配置阶段做，而不是靠 npm 的 prebuild：托管平台的构建命令如果是 npx next build，prebuild 不会运行
 * （2026-12-05 线上就是这样，_redirects、_headers、密钥文件都没有生成）。Next 在导出的最后把 public/ 复制进 out/。
 * 日志不输出密钥本身。
 */
/**
 * public/ 里已有的 IndexNow 密钥文件（文件名去掉 .txt 与内容完全相同）。
 * 2026-12-05 起密钥文件提交进了仓库：Cloudflare 的构建读不到 INDEXNOW_KEY（站长决定）。密钥按 IndexNow 的规则本来就公开在网站上。
 */
export function committedKeyFiles(publicDir: string): string[] {
  if (!fs.existsSync(publicDir)) return [];
  return fs.readdirSync(publicDir).filter((file) => {
    const match = /^([a-zA-Z0-9-]{8,128})\.txt$/.exec(file);
    if (!match) return false;
    try {
      return fs.readFileSync(path.join(publicDir, file), "utf8").trim() === match[1];
    } catch {
      return false;
    }
  });
}

export function writeStaticHostingFiles(publicDir: string, isProductionSite: boolean, env: NodeJS.ProcessEnv = process.env): void {
  fs.mkdirSync(publicDir, { recursive: true });
  const redirects = staticRedirects();
  const redirectLines = redirects.map((r) => `${r.source} ${r.destination} ${"statusCode" in r && r.statusCode ? r.statusCode : 301}`);
  fs.writeFileSync(path.join(publicDir, "_redirects"), `${redirectLines.join("\n")}\n`, "utf8");

  const headerBlocks = staticHeaderRules(isProductionSite).map((rule) => [rule.source, ...rule.headers.map((h) => `  ${h.key}: ${h.value}`)].join("\n"));
  // *.pages.dev 的预览域名一律 noindex，正式域名不受影响
  headerBlocks.push(["https://:project.pages.dev/*", "  X-Robots-Tag: noindex"].join("\n"));
  fs.writeFileSync(path.join(publicDir, "_headers"), `${headerBlocks.join("\n\n")}\n`, "utf8");

  const key = env.INDEXNOW_KEY ?? "";
  const committed = committedKeyFiles(publicDir).length > 0;
  const keyNote = INDEXNOW_KEY_PATTERN.test(key)
    ? "已写出 IndexNow 密钥文件"
    : committed
      ? "没有 INDEXNOW_KEY，使用仓库里的 IndexNow 密钥文件"
      : "没有 INDEXNOW_KEY，未写密钥文件";
  if (INDEXNOW_KEY_PATTERN.test(key)) fs.writeFileSync(path.join(publicDir, `${key}.txt`), key, "utf8");
  console.log(`[static] ${isProductionSite ? "生产环境（允许收录）" : "非生产环境（全站 noindex）"}：_redirects ${redirects.length} 条，_headers ${headerBlocks.length} 组；${keyNote}`);
}

export default function nextConfig(phase: string): NextConfig {
  const siteEnv = resolveSiteEnv();
  // 推出来的值写回环境变量：lib/site.ts 与构建期间的其他代码读到的都是同一个值
  if (siteEnv.value) process.env.NEXT_PUBLIC_SITE_ENV = siteEnv.value;
  if (siteEnv.inferred) process.env.SITE_ENV_INFERRED = "1";
  if (phase === PHASE_PRODUCTION_BUILD) {
    if (siteEnv.inferred) {
      // 在 Cloudflare 上推断为生产环境时，缺少密钥只警告不中止：中止会让线上停留在上一次（可能有问题的）部署
      if (
        siteEnv.value === "production" &&
        !INDEXNOW_KEY_PATTERN.test(process.env.INDEXNOW_KEY ?? "") &&
        committedKeyFiles(path.join(process.cwd(), "public")).length === 0
      ) {
        console.warn("[indexnow] 警告：Cloudflare 构建环境没有 INDEXNOW_KEY，本次不生成密钥文件，IndexNow 提交会校验失败。请在 Cloudflare Pages 的环境变量里补上。");
      }
    } else {
      assertIndexNowKeyForBuild();
    }
    writeStaticHostingFiles(path.join(process.cwd(), "public"), siteEnv.value === "production");
  }
  return {
    // 纯静态导出（2026-12-01，站长决定部署到 Cloudflare Pages）：构建产物是 out/ 目录里的静态文件，没有常驻的服务器程序。
    // 旧路径的 301 与响应头不再由 Next 处理，改由上面的 writeStaticHostingFiles 在构建时写成
    // public/_redirects 与 public/_headers（Cloudflare Pages 读取这两个文件），规则与原来相同。
    output: "export",
    // 把站点环境编进代码：构建用的子进程与客户端代码读到的都是这个值
    env: siteEnv.value ? { NEXT_PUBLIC_SITE_ENV: siteEnv.value } : {},
    // 所有公开路径统一以 / 结尾，与 sitemap / canonical 保持一致
    trailingSlash: true,
    reactStrictMode: true,
    poweredByHeader: false,
    // 静态导出没有图片优化服务；品牌图标本来就是按尺寸预先生成的 WebP
    images: { unoptimized: true },
  };
}

/** 旧路径与别名路径的 301（规则与原因见 lib/legacy-redirects.ts，审计 TS-03） */
export function staticRedirects(): ReturnType<typeof buildLegacyRedirects> {
  return buildLegacyRedirects(readLiveSlugs());
}

/**
 * 静态托管的响应头规则，与原来 headers() 的内容相同：全站安全头与 CSP（仅报告），非生产环境加 noindex，品牌图标带缓存。
 * @param isProductionSite NEXT_PUBLIC_SITE_ENV 是否为 production
 */
export function staticHeaderRules(isProductionSite: boolean): { source: string; headers: { key: string; value: string }[] }[] {
  const headers: { key: string; value: string }[] = [
    ...SECURITY_HEADERS,
    { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy(false) },
  ];
  if (!isProductionSite) headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" });
  return [
    { source: "/*", headers },
    { source: "/brand-icons/*", headers: [{ key: "Cache-Control", value: BRAND_ICON_CACHE_CONTROL }] },
    // 构建时生成的 JSON 数据不该被收录（原来由路由自己带这个头）
    { source: "/api/*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
  ];
}
