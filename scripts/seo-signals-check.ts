/**
 * 日期、分享图、订阅源、404 与旧地址跳转的抓取检查（审计 TS-03、TS-04、TS-05、TS-09、TS-10、BG-07、BG-10、BG-13）。
 * 只请求 --base 指向的站点（默认 http://localhost:3001），不访问任何外部网站；data/changelog.json 与旧地址规则从本地读取。
 *
 * 逐个检查 sitemap 里的页面：
 *  - lastmod 不早于更新记录里最近点名这一页的日期；
 *  - JSON-LD 的 dateModified（有 Article 看 Article，没有就看 WebPage；页面上其他节点的 dateModified 也要一致）等于 lastmod，缺少算未通过；
 *  - 整页 JSON-LD 最多一个 datePublished（品牌页正好一个），每个 datePublished 不早于最早一条更新记录（首版上线日）；
 *  - article:modified_time 有的话等于 lastmod；
 *  - og:image 指向 /opengraph-image/，带 og:image:width、og:image:height、og:image:alt 与 twitter:image:alt；
 *  - <head> 里有指向 /feed.xml 的 application/atom+xml 链接；
 *  - 指南与对比文章页有 <time dateTime="首发日期"> 与 <time dateTime="lastmod">，并链接到 /about/；
 *  - 记录页有 <time dateTime="WebPage 的 datePublished">（本站收录日期）。
 * 站点级：分享图、favicon、apple-icon、logo.png 可访问；/feed.xml 的条目正好是 sitemap 里的指南与对比文章，updated 等于各自的 lastmod；
 * 不存在的地址（含下线品牌、草稿文章、大小写不同的地址）返回 404，HTML 去掉脚本后仍有 <h1>，Cache-Control 不是一年的 s-maxage；
 * lib/legacy-redirects.ts 的每条规则都是 301 到规则写的终点，终点能打开；不带斜杠的旧地址最多两跳；未知 slug 与草稿的旧地址直接 404。
 *
 * 更新记录要在构建前写好：lastmod、「页面更新」与 /updates/ 在构建时从更新记录算出，所以只对写好更新记录后的那次构建运行。
 * 用法：npx tsx scripts/seo-signals-check.ts [--base http://localhost:3001] [--out reports/seo-signals.md]
 * 有任何一项未通过时退出码为 1。
 */
import fs from "node:fs";
import path from "node:path";

import { buildLegacyRedirects, LEGACY_COMPARISON_SLUGS, readLiveSlugs } from "../lib/legacy-redirects";

const args = process.argv.slice(2);
const get = (flag: string): string | null => {
  const i = args.indexOf(flag);
  return i === -1 ? null : (args[i + 1] ?? null);
};
const base = (get("--base") ?? "http://localhost:3001").replace(/\/+$/, "");
const out = get("--out");

interface Check {
  /** 页面路径；站点级检查为 null */
  page: string | null;
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
const record = (page: string | null, name: string, ok: boolean, detail = "") => checks.push({ page, name, ok, detail });

// ---------- 本地数据 ----------

const changelog = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "changelog.json"), "utf8").replace(/^﻿/, "")) as {
  date: string;
  affectedPaths: string[];
}[];
/** 更新记录里最近一次点名这一路径的日期 */
const namedDate = (p: string): string | null =>
  changelog
    .filter((e) => e.affectedPaths.includes(p))
    .map((e) => e.date)
    .sort()
    .at(-1) ?? null;
/** 最早一条更新记录的日期：首版上线日，任何发布日期都不应早于它 */
const launchDate = changelog.map((e) => e.date).sort()[0] ?? null;

// ---------- 抓取与解析 ----------

interface Fetched {
  status: number;
  headers: Headers;
  body: string;
}

/** 只用 GET（路由处理器与预渲染页面对 HEAD 的处理不完全一致），不跟随跳转 */
async function fetchPage(p: string): Promise<Fetched | null> {
  try {
    const res = await fetch(`${base}${p}`, { redirect: "manual" });
    return { status: res.status, headers: res.headers, body: await res.text() };
  } catch (err) {
    record(null, `请求 ${p}`, false, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/** 跳转目标的路径（Location 可能是相对地址，也可能带站点域名） */
function locationPath(res: Fetched): string | null {
  const loc = res.headers.get("location");
  if (!loc) return null;
  const u = new URL(loc, `${base}/`);
  return `${u.pathname}${u.search}`;
}

type JsonLdNode = Record<string, unknown>;

function jsonLdNodes(html: string): JsonLdNode[] {
  const nodes: JsonLdNode[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const v = JSON.parse(m[1]) as JsonLdNode | JsonLdNode[];
      for (const n of Array.isArray(v) ? v : [v]) {
        nodes.push(n);
        if (Array.isArray(n["@graph"])) nodes.push(...(n["@graph"] as JsonLdNode[]));
      }
    } catch {
      nodes.push({ "@type": "（无法解析）" });
    }
  }
  return nodes;
}

const typeOf = (n: JsonLdNode) => (Array.isArray(n["@type"]) ? (n["@type"] as string[]) : [String(n["@type"])]);
const isType = (n: JsonLdNode, t: string) => typeOf(n).includes(t);

/** <head> 里的 meta：property 或 name → content（同名的取第一个） */
function metaMap(html: string): Map<string, string> {
  const head = html.slice(0, html.indexOf("</head>") === -1 ? html.length : html.indexOf("</head>"));
  const map = new Map<string, string>();
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map([...m[0].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1].toLowerCase(), a[2]]));
    const key = attrs.get("property") ?? attrs.get("name");
    const content = attrs.get("content");
    if (key && content !== undefined && !map.has(key)) map.set(key, decodeEntities(content));
  }
  return map;
}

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

/** <head> 里是否有指向 /feed.xml 的 Atom 订阅链接 */
function hasFeedLink(html: string): boolean {
  const head = html.slice(0, html.indexOf("</head>") === -1 ? html.length : html.indexOf("</head>"));
  return [...head.matchAll(/<link\b[^>]*>/gi)].some((m) => {
    const tag = m[0];
    return /rel="alternate"/i.test(tag) && /type="application\/atom\+xml"/i.test(tag) && /href="[^"]*\/feed\.xml"/i.test(tag);
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasTime = (html: string, date: string) => new RegExp(`<time\\b[^>]*datetime="${escapeRe(date)}"`, "i").test(html);

/** 同时最多 limit 个请求，按原顺序返回 */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

// ---------- 页面检查 ----------

async function checkPage(p: string, lastmod: string) {
  const res = await fetchPage(p);
  if (!res) return;
  if (res.status !== 200) {
    record(p, "HTTP 200", false, `HTTP ${res.status}`);
    return;
  }
  const html = res.body;
  const nodes = jsonLdNodes(html);

  // 1. lastmod 不早于点名它的更新记录
  const named = namedDate(p);
  if (named) record(p, "lastmod 不早于点名它的更新记录", lastmod >= named, `lastmod ${lastmod}，点名 ${named}`);

  // 2. dateModified 与 lastmod 一致
  const article = nodes.find((n) => isType(n, "Article"));
  const webPage = nodes.find((n) => isType(n, "WebPage"));
  const primary = article ?? webPage;
  const primaryModified = primary?.dateModified as string | undefined;
  record(
    p,
    `${article ? "Article" : "WebPage"} 的 dateModified 等于 lastmod`,
    !!primaryModified && primaryModified === lastmod,
    primary ? `dateModified ${primaryModified ?? "缺失"}，lastmod ${lastmod}` : "没有 Article 或 WebPage",
  );
  const otherModified = nodes
    .filter((n) => n !== primary && typeof n.dateModified === "string")
    .filter((n) => n.dateModified !== lastmod)
    .map((n) => `${typeOf(n).join("/")} ${String(n.dateModified)}`);
  if (otherModified.length) record(p, "其他结构化数据的 dateModified 也等于 lastmod", false, otherModified.join("；"));

  // 3. 整页只有一个发布日期，且不早于首版上线日
  const published = nodes.filter((n) => typeof n.datePublished === "string").map((n) => n.datePublished as string);
  const isBrand = /^\/brands\/[^/]+\/$/.test(p);
  record(
    p,
    isBrand ? "品牌页正好一个 datePublished" : "datePublished 最多一个",
    isBrand ? published.length === 1 : published.length <= 1,
    published.join("、") || "无",
  );
  const early = published.filter((d) => launchDate && d.slice(0, 10) < launchDate);
  if (early.length) record(p, "datePublished 不早于首版上线日", false, `${early.join("、")} 早于 ${launchDate}`);

  // 4. Open Graph
  const meta = metaMap(html);
  const ogModified = meta.get("article:modified_time");
  if (ogModified !== undefined) record(p, "article:modified_time 等于 lastmod", ogModified.slice(0, 10) === lastmod, `${ogModified}，lastmod ${lastmod}`);
  const ogImage = meta.get("og:image") ?? "";
  const missingOg = ["og:image:width", "og:image:height", "og:image:alt", "twitter:image:alt"].filter((k) => !meta.get(k));
  record(p, "og:image 指向 /opengraph-image/ 并带宽高与 alt", ogImage.endsWith("/opengraph-image/") && missingOg.length === 0, `${ogImage || "缺失"}${missingOg.length ? `；缺少 ${missingOg.join("、")}` : ""}`);

  // 5. 订阅源链接
  record(p, "<head> 有 Atom 订阅源链接", hasFeedLink(html), hasFeedLink(html) ? "" : "没有 type=application/atom+xml 指向 /feed.xml 的 link");

  // 6. 文章页的可见日期与署名
  if (/^\/(guides|articles)\/[^/]+\/$/.test(p)) {
    const datePublished = article?.datePublished as string | undefined;
    record(p, "首发日期写在 <time> 里", !!datePublished && hasTime(html, datePublished), datePublished ?? "Article 没有 datePublished");
    record(p, "页面更新日期（lastmod）写在 <time> 里", hasTime(html, lastmod), lastmod);
    // 只认「作者：」后面紧跟的链接，页脚里的「关于我们」不算
    record(p, "署名「作者：」链接到 /about/", /作者：(?:\s|<!-- -->)*<a\b[^>]*href="\/about\/"/.test(html), "");
  }

  // 7. 记录页的本站收录日期
  if (/^\/speedtests\/[^/]+\/$/.test(p)) {
    const datePublished = webPage?.datePublished as string | undefined;
    record(p, "本站收录日期（WebPage datePublished）写在 <time> 里", !!datePublished && hasTime(html, datePublished), datePublished ?? "WebPage 没有 datePublished");
  }
}

// ---------- 主流程 ----------

async function main() {
  const sitemapRes = await fetchPage("/sitemap.xml");
  if (!sitemapRes || sitemapRes.status !== 200) {
    console.error(`读不到 ${base}/sitemap.xml（HTTP ${sitemapRes?.status ?? "请求失败"}），停止`);
    process.exit(1);
  }
  const urls = [...sitemapRes.body.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    path: new URL(/<loc>([^<]+)<\/loc>/.exec(m[1])?.[1] ?? "/").pathname,
    lastmod: (/<lastmod>([^<]+)<\/lastmod>/.exec(m[1])?.[1] ?? "").slice(0, 10),
  }));
  const lastmodByPath = new Map(urls.map((u) => [u.path, u.lastmod]));
  for (const u of urls) if (!u.lastmod) record(u.path, "sitemap 写了 lastmod", false, "缺失");

  await mapLimit(
    urls.filter((u) => u.lastmod),
    4,
    (u) => checkPage(u.path, u.lastmod),
  );

  // ---------- 图标、分享图与订阅源 ----------
  const assets: { path: string; type: RegExp }[] = [
    { path: "/opengraph-image/", type: /^image\/png/ },
    { path: "/favicon.ico", type: /icon/ },
    { path: "/apple-icon.png", type: /^image\/png/ },
    { path: "/logo.png", type: /^image\/png/ },
  ];
  for (const a of assets) {
    const res = await fetchPage(a.path);
    if (!res) continue;
    const type = res.headers.get("content-type") ?? "";
    record(null, `${a.path} 返回 200（${a.type.source}）`, res.status === 200 && a.type.test(type), `HTTP ${res.status}，${type || "无 Content-Type"}`);
  }

  const feed = await fetchPage("/feed.xml");
  if (feed) {
    const type = feed.headers.get("content-type") ?? "";
    record(null, "/feed.xml 返回 200，类型为 Atom", feed.status === 200 && /application\/atom\+xml/.test(type), `HTTP ${feed.status}，${type}`);
    const entries = [...feed.body.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => ({
      path: new URL(/<id>([^<]+)<\/id>/.exec(m[1])?.[1] ?? "/", "https://x").pathname,
      updated: (/<updated>([^<]+)<\/updated>/.exec(m[1])?.[1] ?? "").slice(0, 10),
    }));
    const articlePaths = urls.map((u) => u.path).filter((p) => /^\/(guides|articles)\/[^/]+\/$/.test(p));
    record(null, "订阅源条目数等于 sitemap 里的指南与对比文章数", entries.length === articlePaths.length, `订阅源 ${entries.length} 条，sitemap ${articlePaths.length} 篇`);
    const wrong = entries.filter((e) => lastmodByPath.get(e.path) !== e.updated).map((e) => `${e.path}（updated ${e.updated}，lastmod ${lastmodByPath.get(e.path) ?? "不在 sitemap"}）`);
    record(null, "订阅源每条的 updated 等于该页的 lastmod", wrong.length === 0, wrong.join("；"));
  }

  // ---------- 404 ----------
  const notFoundPaths = ["/brands/not-a-brand/", "/guides/not-a-guide/", "/articles/lingdongyun-vs-muguang/", "/speedtests/not-a-record/", "/brands/xingdaomeng/", "/brands/LingDongYun/"];
  for (const p of notFoundPaths) {
    // 连续请求两次：第二次也必须是 404（不能被缓存成别的响应）
    const first = await fetchPage(p);
    const second = await fetchPage(p);
    if (!first || !second) continue;
    const cache = first.headers.get("cache-control") ?? "";
    const withoutScripts = first.body.replace(/<script\b[\s\S]*?<\/script>/gi, "");
    record(
      null,
      `${p} 返回完整的 404 页面`,
      first.status === 404 && second.status === 404 && /<h1[\s>]/i.test(withoutScripts) && !cache.includes("s-maxage=31536000"),
      `HTTP ${first.status} / ${second.status}，${/<h1[\s>]/i.test(withoutScripts) ? "有 <h1>" : "没有 <h1>"}，Cache-Control: ${cache || "无"}`,
    );
  }

  // ---------- 旧地址 ----------
  const live = readLiveSlugs();
  const rules = buildLegacyRedirects(live);
  const sitemapPaths = new Set(urls.map((u) => u.path));
  const livePaths = new Set([...sitemapPaths, "/", ...live.brands.map((s) => `/brands/${s}/`), ...live.guides.map((s) => `/guides/${s}/`)]);
  const ruleFailures: string[] = [];
  await mapLimit(rules, 4, async (r) => {
    const res = await fetchPage(r.source);
    if (!res) return;
    const to = locationPath(res);
    if (res.status !== 301 || to !== r.destination) ruleFailures.push(`${r.source}：HTTP ${res.status} → ${to ?? "（无跳转）"}，应为 301 → ${r.destination}`);
    if (!livePaths.has(r.destination)) ruleFailures.push(`${r.source} 的终点 ${r.destination} 不在 sitemap，也不是已发布的品牌或指南`);
  });
  record(null, `旧地址规则全部 301 到规则写的终点（共 ${rules.length} 条）`, ruleFailures.length === 0, ruleFailures.sort().join("；"));

  const destinations = [...new Set(rules.map((r) => r.destination))];
  const deadEnds: string[] = [];
  await mapLimit(destinations, 4, async (d) => {
    const res = await fetchPage(d);
    if (res && res.status !== 200) deadEnds.push(`${d}：HTTP ${res.status}`);
  });
  record(null, `旧地址规则的终点都能打开（共 ${destinations.length} 个）`, deadEnds.length === 0, deadEnds.sort().join("；"));

  // 不带斜杠的旧地址：Next 先 308 补斜杠，再 301；最多两跳，全部是永久重定向，最后是 200
  for (const start of ["/blog", "/review/lingdongyun"]) {
    const hops: string[] = [];
    let current = start;
    let ok = false;
    for (let i = 0; i < 4; i += 1) {
      const res = await fetchPage(current);
      if (!res) break;
      hops.push(`${current} ${res.status}`);
      if (res.status === 200) {
        ok = i <= 2;
        break;
      }
      const to = locationPath(res);
      if (![301, 308].includes(res.status) || !to) break;
      current = to;
    }
    record(null, `${start} 最多两跳、全部永久重定向、最后 200`, ok, hops.join(" → "));
  }

  const unknownBlog = await fetchPage("/blog/not-a-guide/");
  if (unknownBlog) record(null, "未知 slug 的旧地址 /blog/not-a-guide/ 直接 404", unknownBlog.status === 404, `HTTP ${unknownBlog.status}`);

  for (const [oldSlug, slug] of Object.entries(LEGACY_COMPARISON_SLUGS)) {
    const from = `/compare/${oldSlug}/`;
    const to = `/articles/${slug}/`;
    const res = await fetchPage(from);
    if (!res) continue;
    const detail = `HTTP ${res.status} → ${locationPath(res) ?? "（无跳转）"}`;
    if (sitemapPaths.has(to)) record(null, `${from} 在 ${to} 发布后 301 过去`, res.status === 301 && locationPath(res) === to, detail);
    else record(null, `${from} 在 ${to} 发布前返回 404`, res.status === 404, detail);
  }

  // ---------- 输出 ----------
  const failed = checks.filter((c) => !c.ok);
  const pageFailures = failed.filter((c) => c.page !== null);
  const site = checks.filter((c) => c.page === null);
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const lines = [
    "# 日期、分享图、订阅源与跳转检查",
    "",
    `- 目标：${base}`,
    `- sitemap 页面：${urls.length}`,
    `- 检查项：${checks.length}，未通过：${failed.length}`,
    "",
    "## 站点级检查",
    "",
    "| 检查 | 结果 | 说明 |",
    "| --- | --- | --- |",
    ...site.map((c) => `| ${cell(c.name)} | ${c.ok ? "✅" : "❌"} | ${cell(c.detail)} |`),
    "",
    "## 页面检查（只列未通过的项）",
    "",
    ...(pageFailures.length
      ? ["| 页面 | 检查 | 说明 |", "| --- | --- | --- |", ...pageFailures.map((c) => `| ${c.page} | ${cell(c.name)} | ${cell(c.detail)} |`)]
      : [`${urls.length} 个页面的检查全部通过。`]),
    "",
  ];
  const report = lines.join("\n");
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, report, "utf8");
  }
  console.log(`检查完成：sitemap ${urls.length} 页，${checks.length} 项，未通过 ${failed.length} 项${out ? `。报告：${out}` : ""}`);
  for (const c of failed) console.log(`  ✘ ${c.page ?? "站点"} — ${c.name}${c.detail ? `（${c.detail}）` : ""}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
