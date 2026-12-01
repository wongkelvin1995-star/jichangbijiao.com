/**
 * 打印 Nginx 的旧地址精确匹配片段（可选，见 docs/DEPLOYMENT.md 第 2 节；审计 TS-03、BG-12）。
 * Next 的 trailingSlash 会先把不带斜杠的地址 308 到带斜杠的地址，旧地址规则再 301，所以 /blog、/review/lingdongyun 这类地址是两跳。
 * 在 Nginx 里加上这份片段（location = /blog { return 301 /guides/$is_args$args; } 这样的精确匹配）后一次 301 到位；
 * 带斜杠的旧地址本来就是一跳，仍由 Next 处理。不加这份片段也可以：两跳都是永久重定向，站内没有链接指向这些旧地址。
 * 规则与 next.config.ts 的 redirects() 是同一份（lib/legacy-redirects.ts，按当前数据生成）：
 * 品牌或文章上线、下线后，重新生成片段并 nginx -s reload，否则会把读者送到已经 404 的页面，或漏掉新页面的旧地址。
 * 用法：npx tsx scripts/print-nginx-redirects.ts > /etc/nginx/snippets/jichangbijiao-legacy.conf
 */
import { buildLegacyRedirects, readLiveSlugs } from "../lib/legacy-redirects";

const lines = ["# 由 scripts/print-nginx-redirects.ts 生成（规则来自 lib/legacy-redirects.ts），不要手改；品牌或文章上线、下线后重新生成"];
for (const rule of buildLegacyRedirects(readLiveSlugs())) {
  // /index.html 这类不以斜杠结尾的规则 Next 本来就是一跳，不需要再写
  if (!rule.source.endsWith("/")) continue;
  lines.push(`location = ${rule.source.slice(0, -1)} { return 301 ${rule.destination}$is_args$args; }`);
}
console.log(lines.join("\n"));
