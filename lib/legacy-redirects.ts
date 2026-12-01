import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

/**
 * 旧路径与别名路径的永久重定向（next.config.ts 的 redirects()、scripts/print-nginx-redirects.ts、scripts/seo-check.ts 共用；审计 TS-03、BG-12）。
 * 1. 只写带斜杠的 source：trailingSlash: true 会先把不带斜杠的地址 308 到带斜杠的地址，所以不带斜杠的 source 永远不会命中（以前写了两份，其中一份是死规则）。
 *    不带斜杠的旧地址在 Next 里是 308 → 301 两跳；要一跳到位，用 scripts/print-nginx-redirects.ts 生成 Nginx 片段（docs/DEPLOYMENT.md 第 2 节）。
 * 2. 终点必须是能打开的页面：带 slug 的旧地址按当前数据逐条生成（已发布的真实品牌、已发布的指南、已发布且有正文的对比文章）。
 *    未知 slug、下线品牌、草稿文章的旧地址不再「301 到 404」，直接返回 404。
 * 3. 两篇草稿对比文章换过 slug：草稿发布前旧地址返回 404，发布后自动生成 301（两篇保持草稿是站长决定）。
 * 本文件在 next.config.ts 里加载，不能导入 lib/data.ts 等只能在服务端组件里用的模块，也不能用 @/ 路径别名，所以直接读数据文件；
 * 读出的结果与站内数据入口一致，由 tests/legacy-redirects.test.ts 核对。
 */

export interface LegacyRedirect {
  source: string;
  destination: string;
  statusCode: 301;
}

/** 当前能打开的、带 slug 的页面：品牌页、指南页、对比文章页的 slug，各自按字面排序 */
export interface LiveSlugs {
  brands: string[];
  guides: string[];
  comparisons: string[];
}

/** 整个栏目改过名的旧地址 */
export const LEGACY_SECTIONS = [
  { from: "/airports/", to: "/brands/" },
  { from: "/blog/", to: "/guides/" },
  { from: "/speedtest/", to: "/speedtests/" },
  { from: "/speed/", to: "/speedtests/" },
  { from: "/price/", to: "/pricing/" },
  { from: "/prices/", to: "/pricing/" },
  { from: "/rank/", to: "/ranking/" },
  { from: "/rankings/", to: "/ranking/" },
  { from: "/method/", to: "/methodology/" },
  { from: "/changelog/", to: "/updates/" },
] as const;

/** 品牌档案的旧前缀：/review/<slug>/ 等一律指向 /brands/<slug>/ */
export const LEGACY_BRAND_PREFIXES = ["/review/", "/reviews/", "/airports/", "/airport/"] as const;

/** 品牌 slug 的旧别名（暮光加速的 slug 是 muguang-jiasu） */
export const BRAND_SLUG_ALIASES: Record<string, string> = { muguang: "muguang-jiasu" };

/** 草稿阶段换过 slug 的对比文章：旧 slug → 新 slug */
export const LEGACY_COMPARISON_SLUGS: Record<string, string> = {
  "lingdongyun-vs-muguang-jiasu": "lingdongyun-vs-muguang",
  "breezenet-vs-feimaoyun": "breezenet-vs-flycat",
};

/** 按当前能打开的页面生成全部旧地址规则；同一个 source 只保留第一条 */
export function buildLegacyRedirects(live: LiveSlugs): LegacyRedirect[] {
  const out: LegacyRedirect[] = [];
  const seen = new Set<string>();
  const add = (source: string, destination: string) => {
    if (seen.has(source)) return;
    seen.add(source);
    out.push({ source, destination, statusCode: 301 });
  };

  for (const r of LEGACY_SECTIONS) add(r.from, r.to);

  const brands = new Set(live.brands);
  for (const slug of live.brands) for (const p of LEGACY_BRAND_PREFIXES) add(`${p}${slug}/`, `/brands/${slug}/`);
  for (const [alias, slug] of Object.entries(BRAND_SLUG_ALIASES)) {
    // 别名指向的品牌下线时，别名地址也跟着 404
    if (!brands.has(slug)) continue;
    add(`/brands/${alias}/`, `/brands/${slug}/`);
    for (const p of LEGACY_BRAND_PREFIXES) add(`${p}${alias}/`, `/brands/${slug}/`);
  }

  for (const slug of live.guides) add(`/blog/${slug}/`, `/guides/${slug}/`);

  // 编辑对比文章 2026-11-15 从 /compare/<slug>/ 迁到 /articles/<slug>/
  const comparisons = new Set(live.comparisons);
  for (const slug of live.comparisons) add(`/compare/${slug}/`, `/articles/${slug}/`);
  for (const [oldSlug, slug] of Object.entries(LEGACY_COMPARISON_SLUGS)) if (comparisons.has(slug)) add(`/compare/${oldSlug}/`, `/articles/${slug}/`);

  add("/index.html", "/");
  return out;
}

interface ArticleFile {
  /** 文件名去掉扩展名，站内与 frontmatter.slug 一致（lib/articles.ts 加载时强制检查） */
  slug: string;
  status: unknown;
  noindex: unknown;
}

function readJson<T>(root: string, rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, "")) as T;
}

function readArticleDir(dir: string): ArticleFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mdx") || f.endsWith(".md"))
    .map((f) => {
      const { data } = matter(fs.readFileSync(path.join(dir, f), "utf8"));
      return { slug: f.replace(/\.mdx?$/, ""), status: data.status, noindex: data.noindex };
    });
}

const sorted = (list: string[]) => [...new Set(list)].sort();

/**
 * 正式环境下能打开的页面，与站内数据入口的规则相同：
 *  - 品牌：data/brands.json 里 status 为 published、不是演示数据（与 getRealBrands 相同）；
 *  - 指南：content/guides 里 frontmatter status 为 published（与 getPublishedGuides 相同；noindex 的指南仍能打开）；
 *  - 对比文章：data/comparisons.json 登记为 published、content/comparisons 里有同名正文且正文也是 published、两个品牌都登记过，
 *    并且正文没有设 noindex——与正式环境的 getComparisonEntryBySlug（getPublishedComparisonEntries）相同，noindex 的对比文章在正式环境是 404。
 * 草稿只在开发或预览环境可见，旧地址规则不为草稿生成，所以这里不看 canShowDrafts。
 */
export function readLiveSlugs(root = process.cwd()): LiveSlugs {
  const brandRows = readJson<{ id: string; slug: string; status: string; isExample?: boolean }[]>(root, "data/brands.json");
  const brands = brandRows.filter((b) => b.status === "published" && !b.isExample).map((b) => b.slug);

  const guides = readArticleDir(path.join(root, "content", "guides"))
    .filter((a) => a.status === "published")
    .map((a) => a.slug);

  // lib/data.ts 的 getBrandById 只在 INCLUDE_EXAMPLE_DATA=true 时认得演示品牌；对比的两个品牌有一个找不到，这篇就不在列表里
  const exampleBrands =
    process.env.INCLUDE_EXAMPLE_DATA === "true" ? readJson<{ id: string }[]>(root, "data/examples/brands.json") : [];
  const knownBrandIds = new Set([...brandRows, ...exampleBrands].map((b) => b.id));
  const comparisonFiles = new Map(readArticleDir(path.join(root, "content", "comparisons")).map((a) => [a.slug, a]));
  const comparisons = readJson<{ slug: string; status: string; brandIds: string[] }[]>(root, "data/comparisons.json")
    .filter((c) => {
      const article = comparisonFiles.get(c.slug);
      return c.status === "published" && article?.status === "published" && !article.noindex && c.brandIds.every((id) => knownBrandIds.has(id));
    })
    .map((c) => c.slug);

  return { brands: sorted(brands), guides: sorted(guides), comparisons: sorted(comparisons) };
}
