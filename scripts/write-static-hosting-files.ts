/**
 * 静态托管用的两个配置文件（2026-12-01，部署到 Cloudflare Pages）：
 *  - public/_redirects：旧路径与别名路径的 301，每行「来源 终点 301」；
 *  - public/_headers：全站安全头、CSP（仅报告）、品牌图标缓存；非生产环境全站 noindex。
 * 规则来自 next.config.ts 的 staticRedirects() 与 staticHeaderRules()，与改成静态导出之前由 Next 处理的规则相同。
 * 另外固定加一条：*.pages.dev 的预览域名一律 noindex，正式域名不受影响。
 *
 * 构建前自动运行（package.json 的 prebuild）。两个文件是生成物，不进版本库。
 * 用法：tsx scripts/write-static-hosting-files.ts
 */
import fs from "node:fs";
import path from "node:path";

import { staticHeaderRules, staticRedirects } from "../next.config";

const publicDir = path.join(process.cwd(), "public");
const isProductionSite = process.env.NEXT_PUBLIC_SITE_ENV === "production";

const redirects = staticRedirects();
const redirectLines = redirects.map((r) => `${r.source} ${r.destination} ${"statusCode" in r && r.statusCode ? r.statusCode : 301}`);
fs.writeFileSync(path.join(publicDir, "_redirects"), `${redirectLines.join("\n")}\n`, "utf8");

const headerBlocks = staticHeaderRules(isProductionSite).map((rule) => [rule.source, ...rule.headers.map((h) => `  ${h.key}: ${h.value}`)].join("\n"));
headerBlocks.push(["https://:project.pages.dev/*", "  X-Robots-Tag: noindex"].join("\n"));
fs.writeFileSync(path.join(publicDir, "_headers"), `${headerBlocks.join("\n\n")}\n`, "utf8");

console.log(`[static] 写入 public/_redirects（${redirects.length} 条）与 public/_headers（${headerBlocks.length} 组）`);
