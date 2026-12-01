/**
 * 旧路径与别名路径的 301（lib/legacy-redirects.ts，审计 TS-03、BG-12）。
 *  - readLiveSlugs 直接读数据文件（next.config.ts 里不能加载 lib/data.ts），结果必须与站内数据入口一致；
 *  - 只写带斜杠的 source（不带斜杠的会先被 trailingSlash 308，永远不会命中），source 不重复；
 *  - 每条规则的终点都是能打开的页面：未知 slug、下线品牌、草稿文章不生成规则，直接 404；
 *  - 两篇换过 slug 的草稿对比文章：发布前没有 /compare/<旧 slug>/ 规则，发布后自动生成；
 *  - next.config.ts 的 redirects() 就是这份规则（UI 区域把 redirects() 改成调用 buildLegacyRedirects 之后才会通过）。
 * 运行：npx tsx --test tests/legacy-redirects.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";

import type * as SitemapModule from "../app/sitemap";
import type * as ArticlesModule from "../lib/articles";
import type * as ComparisonsModule from "../lib/comparisons";
import type * as DataModule from "../lib/data";
import {
  BRAND_SLUG_ALIASES,
  buildLegacyRedirects,
  LEGACY_BRAND_PREFIXES,
  LEGACY_COMPARISON_SLUGS,
  LEGACY_SECTIONS,
  readLiveSlugs,
  type LegacyRedirect,
  type LiveSlugs,
} from "../lib/legacy-redirects";

// lib/data.ts 等第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，在 Node 里直接加载会抛错。
// 先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { getRealBrands } = localRequire("../lib/data") as typeof DataModule;
const { getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getAllComparisonEntries, getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const sitemap = (localRequire("../app/sitemap") as typeof SitemapModule).default;

const live = readLiveSlugs();
const rules = buildLegacyRedirects(live);
const sorted = (list: string[]) => [...list].sort();

describe("readLiveSlugs：与站内数据入口一致", () => {
  it("品牌＝已发布的真实品牌（getRealBrands）", () => {
    assert.deepEqual(live.brands, sorted(getRealBrands().map((b) => b.slug)));
  });

  it("指南＝已发布的指南（getPublishedGuides，noindex 的指南也能打开）", () => {
    assert.deepEqual(live.guides, sorted(getPublishedGuides().map((a) => a.frontmatter.slug)));
  });

  it("对比文章＝正式环境能打开的（getPublishedComparisonEntries：登记与正文都已发布、有正文、没有 noindex）", () => {
    assert.deepEqual(live.comparisons, sorted(getPublishedComparisonEntries().map((e) => e.slug)));
    const all = new Map(getAllComparisonEntries().map((e) => [e.slug, e]));
    for (const slug of live.comparisons) {
      const e = all.get(slug);
      assert.ok(e && e.status === "published" && e.article !== null, slug);
    }
  });

  it("三个列表都按字面排序、没有重复", () => {
    for (const list of [live.brands, live.guides, live.comparisons]) {
      assert.deepEqual(list, sorted([...new Set(list)]));
      assert.ok(list.length > 0);
    }
  });
});

describe("buildLegacyRedirects：规则本身", () => {
  it("source 不重复；除 /index.html 外都以 / 结尾；全部是 301", () => {
    const sources = rules.map((r) => r.source);
    assert.equal(new Set(sources).size, sources.length);
    for (const r of rules) {
      if (r.source !== "/index.html") assert.ok(r.source.endsWith("/"), r.source);
      assert.equal(r.statusCode, 301);
      assert.ok(r.destination.startsWith("/") && r.destination.endsWith("/"), r.destination);
    }
    assert.ok(rules.some((r) => r.source === "/index.html" && r.destination === "/"));
  });

  it("每条规则的终点都是能打开的页面（sitemap 里的页面、已发布的品牌页与指南页、首页）", () => {
    const livePaths = new Set<string>([
      "/",
      ...sitemap().map((e) => new URL(e.url).pathname),
      ...getRealBrands().map((b) => `/brands/${b.slug}/`),
      ...getPublishedGuides().map((a) => `/guides/${a.frontmatter.slug}/`),
    ]);
    for (const r of rules) assert.ok(livePaths.has(r.destination), `${r.source} → ${r.destination} 不是能打开的页面`);
  });

  it("每个已发布品牌、指南、对比文章都有对应的旧地址规则", () => {
    const bySource = new Map(rules.map((r) => [r.source, r.destination]));
    for (const slug of live.brands) for (const p of LEGACY_BRAND_PREFIXES) assert.equal(bySource.get(`${p}${slug}/`), `/brands/${slug}/`);
    for (const slug of live.guides) assert.equal(bySource.get(`/blog/${slug}/`), `/guides/${slug}/`);
    for (const slug of live.comparisons) assert.equal(bySource.get(`/compare/${slug}/`), `/articles/${slug}/`);
    for (const s of LEGACY_SECTIONS) assert.equal(bySource.get(s.from), s.to);
  });

  it("未发布的品牌与文章没有规则（下线的星岛梦、草稿对比文章直接 404）", () => {
    const sources = new Set(rules.map((r) => r.source));
    for (const p of LEGACY_BRAND_PREFIXES) assert.equal(sources.has(`${p}xingdaomeng/`), false);
    for (const [oldSlug, slug] of Object.entries(LEGACY_COMPARISON_SLUGS)) {
      if (live.comparisons.includes(slug)) continue;
      assert.equal(sources.has(`/compare/${oldSlug}/`), false, `${slug} 还没发布，不应有 /compare/${oldSlug}/`);
      assert.equal(sources.has(`/compare/${slug}/`), false);
    }
  });

  it("换过 slug 的对比文章发布后，旧 slug 自动 301 到新地址；品牌别名随目标品牌上下线", () => {
    const synthetic: LiveSlugs = { brands: ["muguang-jiasu"], guides: [], comparisons: Object.values(LEGACY_COMPARISON_SLUGS) };
    const bySource = new Map(buildLegacyRedirects(synthetic).map((r) => [r.source, r.destination]));
    for (const [oldSlug, slug] of Object.entries(LEGACY_COMPARISON_SLUGS)) assert.equal(bySource.get(`/compare/${oldSlug}/`), `/articles/${slug}/`);
    for (const [alias, slug] of Object.entries(BRAND_SLUG_ALIASES)) {
      assert.equal(bySource.get(`/brands/${alias}/`), `/brands/${slug}/`);
      for (const p of LEGACY_BRAND_PREFIXES) assert.equal(bySource.get(`${p}${alias}/`), `/brands/${slug}/`);
    }
    const withoutBrand = buildLegacyRedirects({ brands: [], guides: [], comparisons: [] });
    for (const alias of Object.keys(BRAND_SLUG_ALIASES)) assert.equal(withoutBrand.some((r) => r.source === `/brands/${alias}/`), false);
  });
});

describe("next.config.ts", () => {
  it("规则的类型能直接作为 next.config 的 redirects() 返回值（类型检查在 tsc 里完成）", async () => {
    const redirects: NonNullable<NextConfig["redirects"]> = async () => buildLegacyRedirects(readLiveSlugs());
    assert.equal((await redirects()).length, rules.length);
  });

  it("redirects() 返回的就是 buildLegacyRedirects(readLiveSlugs())（用运行阶段的配置，构建阶段在没有 IndexNow 密钥时会中止）", async () => {
    const mod = (await import("../next.config")) as { default: unknown };
    const exported = mod.default as
      | { redirects?: () => Promise<LegacyRedirect[]> }
      | ((phase: string, ctx: { defaultConfig: object }) => Promise<{ redirects?: () => Promise<LegacyRedirect[]> }> | { redirects?: () => Promise<LegacyRedirect[]> });
    const config = typeof exported === "function" ? await exported(PHASE_PRODUCTION_SERVER, { defaultConfig: {} }) : exported;
    assert.ok(config.redirects, "next.config.ts 没有 redirects()");
    assert.deepEqual(await config.redirects(), buildLegacyRedirects(readLiveSlugs()));
  });
});
