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

export default function nextConfig(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) assertIndexNowKeyForBuild();
  return {
    // 纯静态导出（2026-12-01，站长决定部署到 Cloudflare Pages）：构建产物是 out/ 目录里的静态文件，没有常驻的服务器程序。
    // 旧路径的 301 与响应头不再由 Next 处理，改由 scripts/write-static-hosting-files.ts 在构建前写成
    // public/_redirects 与 public/_headers（Cloudflare Pages 读取这两个文件），规则与原来相同。
    output: "export",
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
