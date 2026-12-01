/**
 * SEO 检查脚本：对运行中的站点逐页抓取 HTML，检查
 *  - HTTP 状态、<html lang>、Title、Meta Description、Canonical、robots、Open Graph
 *  - 恰好一个 H1、H2 存在、JSON-LD 可解析、面包屑、图片 alt
 *  - 404 页面返回 404；301 重定向生效；robots.txt / sitemap.xml 可访问
 * Title 与 Description 按显示宽度计（全角字符计 2、半角计 1，审计 TS-06）：
 *  - Title 显示宽度超过 TITLE_MAX_WIDTH（64）算未通过；
 *  - Description 显示宽度不在 100–320 之间算未通过，超过 240 的页面单独列出供参考（不算未通过）。
 * 旧地址的期望按 lib/legacy-redirects.ts 的规则（审计 TS-03）：已发布的页面 301 到位，未知 slug 与草稿文章的旧地址直接 404。
 * 用法：npm run seo:check -- --base http://localhost:3000 [--out reports/seo-report.md]
 */
import fs from "node:fs";
import path from "node:path";

import { LEGACY_COMPARISON_SLUGS } from "../lib/legacy-redirects";
import { displayWidth, TITLE_MAX_WIDTH } from "../lib/seo";

/** Description 显示宽度的合格范围与「偏长」提示线（审计 TS-06） */
const DESCRIPTION_MIN_WIDTH = 100;
const DESCRIPTION_MAX_WIDTH = 320;
const DESCRIPTION_INFO_WIDTH = 240;

const args = process.argv.slice(2);
const get = (flag: string, def: string) => {
  const i = args.indexOf(flag);
  return i === -1 ? def : args[i + 1];
};
const base = get("--base", "http://localhost:3000").replace(/\/+$/, "");
const out = get("--out", "reports/seo-report.md");

interface PageResult {
  path: string;
  status: number;
  checks: { name: string; ok: boolean; detail?: string }[];
  /** Description 显示宽度超过提示线时记下来（只提示，不算未通过） */
  longDescription?: number;
}

function attr(html: string, re: RegExp): string | null {
  const m = re.exec(html);
  return m ? m[1] : null;
}

/** 把 HTML 里转义过的字符还原，再按显示宽度计算（React 会把 & < > " ' 写成实体） */
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function count(html: string, re: RegExp): number {
  return (html.match(re) ?? []).length;
}

async function checkPage(p: string): Promise<PageResult> {
  const res = await fetch(`${base}${p}`, { redirect: "manual" });
  const html = await res.text();
  const checks: PageResult["checks"] = [];
  const push = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });

  push("HTTP 200", res.status === 200, String(res.status));
  push("html lang=zh-CN", /<html[^>]*lang="zh-CN"/i.test(html));
  const rawTitle = attr(html, /<title[^>]*>([^<]*)<\/title>/i);
  const title = rawTitle === null ? null : decodeEntities(rawTitle);
  const titleWidth = title ? displayWidth(title) : 0;
  push(`Title 存在且显示宽度 ≤ ${TITLE_MAX_WIDTH}`, !!title && titleWidth > 0 && titleWidth <= TITLE_MAX_WIDTH, title ? `${title}（宽度 ${titleWidth}）` : "缺失");
  const rawDesc = attr(html, /<meta[^>]+name="description"[^>]+content="([^"]*)"/i) ?? attr(html, /<meta[^>]+content="([^"]*)"[^>]+name="description"/i);
  const desc = rawDesc === null ? null : decodeEntities(rawDesc);
  const descWidth = desc ? displayWidth(desc) : 0;
  push(
    `Meta Description 显示宽度 ${DESCRIPTION_MIN_WIDTH}–${DESCRIPTION_MAX_WIDTH}`,
    !!desc && descWidth >= DESCRIPTION_MIN_WIDTH && descWidth <= DESCRIPTION_MAX_WIDTH,
    desc ? `宽度 ${descWidth}（${desc.length} 字符）` : "缺失",
  );
  const canonical = attr(html, /<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i) ?? attr(html, /<link[^>]+href="([^"]*)"[^>]+rel="canonical"/i);
  push("Canonical 以 / 结尾且为绝对 URL", !!canonical && /^https?:\/\//.test(canonical) && canonical.endsWith("/"), canonical ?? "缺失");
  const robots = attr(html, /<meta[^>]+name="robots"[^>]+content="([^"]*)"/i) ?? attr(html, /<meta[^>]+content="([^"]*)"[^>]+name="robots"/i);
  push("robots meta 存在", !!robots, robots ?? "缺失");
  push("Open Graph title", /property="og:title"/i.test(html));
  push("Open Graph url", /property="og:url"/i.test(html));
  push("Open Graph image", /property="og:image"/i.test(html));
  const h1 = count(html, /<h1[\s>]/gi);
  push("恰好一个 H1", h1 === 1, `${h1} 个`);
  push("存在 H2", count(html, /<h2[\s>]/gi) > 0);
  const ldBlocks = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi) ?? [];
  let ldOk = ldBlocks.length > 0;
  const ldTypes: string[] = [];
  for (const block of ldBlocks) {
    try {
      const json = JSON.parse(block.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, ""));
      ldTypes.push(json["@type"]);
    } catch {
      ldOk = false;
    }
  }
  push("JSON-LD 可解析", ldOk, ldTypes.join(", ") || "无");
  push("BreadcrumbList", ldTypes.includes("BreadcrumbList") || p === "/", p === "/" ? "首页无需" : undefined);
  const imgs = html.match(/<img[^>]*>/gi) ?? [];
  const noAlt = imgs.filter((i) => !/alt=/.test(i)).length;
  push("图片均有 alt", noAlt === 0, `${imgs.length} 张图片，${noAlt} 张缺 alt`);
  push("内部链接使用 a href", count(html, /<a[^>]+href="\//gi) > 5);
  push("viewport meta", /name="viewport"/i.test(html));
  return { path: p, status: res.status, checks, ...(descWidth > DESCRIPTION_INFO_WIDTH ? { longDescription: descWidth } : {}) };
}

async function main() {
  const sitemapRes = await fetch(`${base}/sitemap.xml`);
  const sitemap = await sitemapRes.text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const pages = [...new Set(locs)];

  const results: PageResult[] = [];
  for (const p of pages) {
    results.push(await checkPage(p));
  }

  // 额外检查
  const extra: { name: string; ok: boolean; detail: string }[] = [];
  extra.push({ name: "robots.txt 可访问", ok: sitemapRes.ok && (await fetch(`${base}/robots.txt`)).ok, detail: `${base}/robots.txt` });
  extra.push({ name: "sitemap.xml 可访问且包含 lastmod", ok: sitemapRes.ok && /<lastmod>/.test(sitemap), detail: `${pages.length} 个 URL` });
  const nf = await fetch(`${base}/this-page-does-not-exist/`, { redirect: "manual" });
  extra.push({ name: "不存在的路径返回 404", ok: nf.status === 404, detail: `HTTP ${nf.status}` });
  const rd = await fetch(`${base}/airports/`, { redirect: "manual" });
  extra.push({ name: "/airports/ → /brands/ 301", ok: rd.status === 301 && (rd.headers.get("location") ?? "").endsWith("/brands/"), detail: `HTTP ${rd.status} → ${rd.headers.get("location")}` });
  // 旧博客地址：只为已发布的指南生成 301（lib/legacy-redirects.ts），拿 sitemap 里的第一篇指南检查
  const guidePath = locs.find((l) => /^\/guides\/[^/]+\/$/.test(l));
  if (guidePath) {
    const blogPath = guidePath.replace(/^\/guides\//, "/blog/");
    const rd2 = await fetch(`${base}${blogPath}`, { redirect: "manual" });
    extra.push({
      name: `${blogPath} → ${guidePath} 301`,
      ok: rd2.status === 301 && (rd2.headers.get("location") ?? "").endsWith(guidePath),
      detail: `HTTP ${rd2.status} → ${rd2.headers.get("location")}`,
    });
  } else {
    extra.push({ name: "/blog/<指南>/ → /guides/<指南>/ 301", ok: false, detail: "sitemap 里没有指南页" });
  }
  const unknownBlog = await fetch(`${base}/blog/not-a-guide/`, { redirect: "manual" });
  extra.push({ name: "未知 slug 的旧地址直接 404（不再 301 到 404）：/blog/not-a-guide/", ok: unknownBlog.status === 404, detail: `HTTP ${unknownBlog.status}` });
  // 无斜杠的旧路径：Next 先做 trailingSlash 规范化（308），再命中 301；链路最多两跳且均为永久重定向
  const rd3 = await fetch(`${base}/airports`, { redirect: "manual" });
  let chain = `HTTP ${rd3.status} → ${rd3.headers.get("location")}`;
  let finalOk = rd3.status === 301 && (rd3.headers.get("location") ?? "").endsWith("/brands/");
  if (!finalOk && (rd3.status === 308 || rd3.status === 301) && rd3.headers.get("location")) {
    const loc = rd3.headers.get("location")!;
    const hop = await fetch(loc.startsWith("http") ? loc : `${base}${loc}`, { redirect: "manual" });
    chain += ` → HTTP ${hop.status} → ${hop.headers.get("location")}`;
    finalOk = hop.status === 301 && (hop.headers.get("location") ?? "").endsWith("/brands/");
  }
  extra.push({ name: "/airports（无斜杠）最终 301 到 /brands/（允许一次 308 规范化）", ok: finalOk, detail: chain });
  const noTrail = await fetch(`${base}/pricing`, { redirect: "manual" });
  extra.push({ name: "/pricing → /pricing/（trailingSlash 规范化）", ok: noTrail.status === 308 || noTrail.status === 301, detail: `HTTP ${noTrail.status} → ${noTrail.headers.get("location")}` });
  // 编辑对比文章：未发布的（草稿、审核中）在正式环境必须是 404，也不能出现在 sitemap 里
  const comparisons = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/comparisons.json"), "utf8").replace(/^﻿/, "")) as { slug: string; status: string }[];
  const unpublished = comparisons.filter((c) => c.status !== "published").map((c) => c.slug);
  for (const slug of unpublished) {
    const draft = await fetch(`${base}/articles/${slug}/`, { redirect: "manual" });
    extra.push({ name: `未发布的对比文章 /articles/${slug}/ 返回 404`, ok: draft.status === 404, detail: `HTTP ${draft.status}` });
  }
  const badLocs = locs.filter((l) => /example-demo|\?/.test(l) || unpublished.some((slug) => l.includes(`/articles/${slug}/`)));
  extra.push({ name: "sitemap 不含草稿 / 演示 / 查询参数 URL", ok: badLocs.length === 0, detail: badLocs.join(", ") });
  const articlesIndex = await fetch(`${base}/articles/`, { redirect: "manual" });
  extra.push({ name: "/articles/ 对比文章中心可访问", ok: articlesIndex.status === 200, detail: `HTTP ${articlesIndex.status}` });
  // 指令里举例用过的路径：统一 301 到站内的规范地址，不产生重复页面
  const aliasChecks: [string, string][] = [
    ["/review/lingdongyun/", "/brands/lingdongyun/"],
    ["/brands/muguang/", "/brands/muguang-jiasu/"],
  ];
  for (const [from, to] of aliasChecks) {
    const r = await fetch(`${base}${from}`, { redirect: "manual" });
    extra.push({ name: `${from} → ${to} 301`, ok: r.status === 301 && (r.headers.get("location") ?? "").endsWith(to), detail: `HTTP ${r.status} → ${r.headers.get("location")}` });
  }
  // 草稿阶段换过 slug 的对比文章：新地址进了 sitemap（已发布）才 301 过去，发布前旧地址直接 404（审计 TS-03）
  const sitemapPaths = new Set(locs);
  for (const [oldSlug, slug] of Object.entries(LEGACY_COMPARISON_SLUGS)) {
    const from = `/compare/${oldSlug}/`;
    const to = `/articles/${slug}/`;
    const r = await fetch(`${base}${from}`, { redirect: "manual" });
    const detail = `HTTP ${r.status} → ${r.headers.get("location") ?? "（无跳转）"}`;
    if (sitemapPaths.has(to)) {
      extra.push({ name: `${from} → ${to} 301`, ok: r.status === 301 && (r.headers.get("location") ?? "").endsWith(to), detail });
    } else {
      extra.push({ name: `${from} 在草稿发布前返回 404`, ok: r.status === 404, detail });
    }
  }

  const totalChecks = results.reduce((n, r) => n + r.checks.length, 0) + extra.length;
  const failed = results.reduce((n, r) => n + r.checks.filter((c) => !c.ok).length, 0) + extra.filter((e) => !e.ok).length;
  const longDescriptions = results.filter((r) => r.longDescription !== undefined);

  const lines: string[] = [];
  lines.push(`# SEO 检查报告`);
  lines.push("");
  lines.push(`- 检查时间：${new Date().toISOString()}`);
  lines.push(`- 目标：${base}`);
  lines.push(`- 页面数（来自 sitemap）：${pages.length}`);
  lines.push(`- 检查项：${totalChecks}，未通过：${failed}`);
  lines.push("");
  lines.push("## 站点级检查");
  lines.push("");
  lines.push("| 检查 | 结果 | 说明 |");
  lines.push("| --- | --- | --- |");
  for (const e of extra) lines.push(`| ${e.name} | ${e.ok ? "✅" : "❌"} | ${e.detail} |`);
  lines.push("");
  lines.push(`## Description 显示宽度超过 ${DESCRIPTION_INFO_WIDTH} 的页面（仅供参考，不算未通过）`);
  lines.push("");
  if (longDescriptions.length) {
    lines.push("| 页面 | 显示宽度 |");
    lines.push("| --- | --- |");
    for (const r of longDescriptions) lines.push(`| ${r.path} | ${r.longDescription} |`);
  } else {
    lines.push("没有。");
  }
  lines.push("");
  lines.push("## 页面检查");
  lines.push("");
  for (const r of results) {
    const bad = r.checks.filter((c) => !c.ok);
    lines.push(`### ${r.path} — ${bad.length === 0 ? "✅ 全部通过" : `❌ ${bad.length} 项未通过`}`);
    lines.push("");
    lines.push("| 检查 | 结果 | 说明 |");
    lines.push("| --- | --- | --- |");
    for (const c of r.checks) lines.push(`| ${c.name} | ${c.ok ? "✅" : "❌"} | ${(c.detail ?? "").replace(/\|/g, "\\|")} |`);
    lines.push("");
  }

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join("\n"), "utf8");
  console.log(`SEO 检查完成：${pages.length} 页，${totalChecks} 项，未通过 ${failed} 项。报告：${out}`);
  for (const r of results) for (const c of r.checks) if (!c.ok) console.log(`  ✘ ${r.path} — ${c.name}（${c.detail ?? ""}）`);
  for (const e of extra) if (!e.ok) console.log(`  ✘ ${e.name}（${e.detail}）`);
  if (longDescriptions.length) {
    console.log(`  提示：Description 显示宽度超过 ${DESCRIPTION_INFO_WIDTH} 的页面 ${longDescriptions.length} 个（不算未通过）：`);
    for (const r of longDescriptions) console.log(`    · ${r.path}（${r.longDescription}）`);
  }
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
