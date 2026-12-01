import "server-only";

import brandsJson from "@/data/brands.json";
import plansJson from "@/data/plans.json";
import speedTestsJson from "@/data/speedtests.json";
import sourcesJson from "@/data/sources.json";
import comparisonsJson from "@/data/comparisons.json";
import changelogJson from "@/data/changelog.json";
import reviewsJson from "@/data/reviews.json";
import brandCardsJson from "@/data/brand-cards.json";
import brandHistoryJson from "@/data/brand-history.json";
import brandIconsJson from "@/data/brand-icons.json";
import fieldTestsJson from "@/data/field-tests.json";
import exampleBrandsJson from "@/data/examples/brands.json";
import exampleFieldTestsJson from "@/data/examples/field-tests.json";
import examplePlansJson from "@/data/examples/plans.json";
import exampleSpeedTestsJson from "@/data/examples/speedtests.json";
import exampleSourcesJson from "@/data/examples/sources.json";

import { fieldTestSlug } from "./field-tests";
import { canShowDrafts, INCLUDE_EXAMPLE_DATA } from "./site";
import { PROFILE_FIELDS } from "./statuses";
import {
  brandCardSchema,
  brandHistorySchema,
  brandIconSchema,
  brandSchema,
  changeLogSchema,
  comparisonSchema,
  fieldTestSchema,
  planSchema,
  reviewSchema,
  sourceSchema,
  speedTestSchema,
} from "./schemas";
import type {
  Brand,
  BrandCardNotes,
  BrandHistory,
  BrandIcon,
  ChangeLogEntry,
  Comparison,
  FieldTest,
  Plan,
  Review,
  Source,
  SpeedTest,
} from "./types";
import { computeProfileRanking, type ProfileRanking } from "./profile-ranking";
import { computeBrandScore, type BrandScore } from "./scoring";

/**
 * 统一数据入口（仅服务端）。
 * - 构建时由 scripts/validate-content.ts 做完整校验；这里再做一次轻量解析，保证类型安全。
 * - 演示数据只在 INCLUDE_EXAMPLE_DATA=true 时合并进来，且永不进入 sitemap / 统计。
 */

function parseAll<T>(schema: { parse: (v: unknown) => T }, rows: unknown[], label: string): T[] {
  return rows.map((row, i) => {
    try {
      return schema.parse(row);
    } catch (err) {
      throw new Error(`${label}[${i}] 数据不合法：${(err as Error).message}`);
    }
  });
}

const baseBrands = parseAll(brandSchema, brandsJson, "brands") as Brand[];
const basePlans = parseAll(planSchema, plansJson, "plans") as Plan[];
const baseTests = parseAll(speedTestSchema, speedTestsJson, "speedtests") as SpeedTest[];
const baseSources = parseAll(sourceSchema, sourcesJson, "sources") as Source[];

const exampleBrands = INCLUDE_EXAMPLE_DATA ? (parseAll(brandSchema, exampleBrandsJson, "examples/brands") as Brand[]) : [];
const examplePlans = INCLUDE_EXAMPLE_DATA ? (parseAll(planSchema, examplePlansJson, "examples/plans") as Plan[]) : [];
const exampleTests = INCLUDE_EXAMPLE_DATA
  ? (parseAll(speedTestSchema, exampleSpeedTestsJson, "examples/speedtests") as SpeedTest[])
  : [];
const exampleSources = INCLUDE_EXAMPLE_DATA ? (parseAll(sourceSchema, exampleSourcesJson, "examples/sources") as Source[]) : [];

/** 默认排列：按 displayOrder（平台收录顺序）升序，未设置的排最后，再按名称 */
function compareBrandOrder(a: Brand, b: Brand): number {
  return (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity) || a.name.localeCompare(b.name, "zh-CN");
}

const ALL_BRANDS: Brand[] = [...baseBrands, ...exampleBrands].sort(compareBrandOrder);
const ALL_PLANS: Plan[] = [...basePlans, ...examplePlans];
const ALL_TESTS: SpeedTest[] = [...baseTests, ...exampleTests];
const ALL_SOURCES: Source[] = [...baseSources, ...exampleSources];
const ALL_COMPARISONS = parseAll(comparisonSchema, comparisonsJson, "comparisons") as Comparison[];
const ALL_CHANGELOG = (parseAll(changeLogSchema, changelogJson, "changelog") as ChangeLogEntry[]).sort((a, b) =>
  b.date.localeCompare(a.date),
);
const ALL_REVIEWS = parseAll(reviewSchema, reviewsJson, "reviews") as Review[];
const ALL_BRAND_CARDS = parseAll(brandCardSchema, brandCardsJson, "brand-cards") as BrandCardNotes[];
const ALL_BRAND_ICONS = parseAll(brandIconSchema, brandIconsJson, "brand-icons") as BrandIcon[];
const ALL_BRAND_HISTORY = parseAll(brandHistorySchema, brandHistoryJson as unknown[], "brand-history") as BrandHistory[];
const ALL_FIELD_TESTS: FieldTest[] = [
  ...(parseAll(fieldTestSchema, fieldTestsJson, "field-tests") as FieldTest[]),
  ...(INCLUDE_EXAMPLE_DATA ? (parseAll(fieldTestSchema, exampleFieldTestsJson, "examples/field-tests") as FieldTest[]) : []),
];

// ---------- Brands ----------

export function getBrands(options: { includeExamples?: boolean } = {}): Brand[] {
  const includeExamples = options.includeExamples ?? true;
  return ALL_BRANDS.filter((b) => b.status === "published" && (includeExamples || !b.isExample));
}

/** 真实（非演示）且已发布的品牌 — 用于 sitemap 与统计 */
export function getRealBrands(): Brand[] {
  return getBrands({ includeExamples: false });
}

/**
 * 按 slug 找品牌。下线（archived）的品牌一律找不到，页面返回 404。
 * 草稿（draft）品牌走和草稿文章同一套规则：开发或预览环境能打开，正式环境返回 404。
 */
export function getBrandBySlug(slug: string): Brand | undefined {
  const brand = ALL_BRANDS.find((b) => b.slug === slug);
  if (!brand || brand.status === "archived") return undefined;
  if (brand.status !== "published" && !canShowDrafts()) return undefined;
  return brand;
}

export function getBrandById(id: string): Brand | undefined {
  return ALL_BRANDS.find((b) => b.id === id);
}

/** 品牌卡四行说明（线路 / 优势 / 使用 / 注意）；未录入时返回 undefined，卡片上不显示这一块 */
export function getBrandCardNotes(brandId: string): BrandCardNotes | undefined {
  return ALL_BRAND_CARDS.find((c) => c.brandId === brandId);
}

/** 品牌图标；没有素材时返回 undefined，页面显示名称首字 */
export function getBrandIcon(brandId: string): BrandIcon | undefined {
  return ALL_BRAND_ICONS.find((i) => i.brandId === brandId);
}

/** 品牌发展记录（只含有来源的事件）；没有录入时返回空数组 */
export function getBrandHistory(brandId: string): BrandHistory["events"] {
  const events = ALL_BRAND_HISTORY.find((h) => h.brandId === brandId)?.events ?? [];
  return [...events].sort((a, b) => a.date.localeCompare(b.date));
}

export function searchBrands(query: string): Brand[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return getBrands().filter(
    (b) =>
      b.name.toLowerCase().includes(q) ||
      (b.nameEn ?? "").toLowerCase().includes(q) ||
      (b.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
  );
}

// ---------- Plans ----------

export function getPlans(): Plan[] {
  return ALL_PLANS;
}

export function getPlansByBrand(brandId: string): Plan[] {
  return ALL_PLANS.filter((p) => p.brandId === brandId);
}

/**
 * 已核验的套餐，用作价格基准。只取公开品牌的套餐：
 * 下线（archived）或草稿品牌不出现在网站上，它们的价格也不应该影响基准线。
 */
export function getVerifiedPlans(): Plan[] {
  const live = new Set(getBrands().map((b) => b.id));
  return ALL_PLANS.filter((p) => p.dataStatus === "verified" && live.has(p.brandId));
}

// ---------- Speed tests ----------

export function getSpeedTests(): SpeedTest[] {
  return ALL_TESTS.filter((t) => t.status === "published").sort((a, b) => b.testedAt.localeCompare(a.testedAt));
}

export function getSpeedTestsByBrand(brandId: string): SpeedTest[] {
  return getSpeedTests().filter((t) => t.brandId === brandId);
}

export function getSpeedTestBySlug(slug: string): SpeedTest | undefined {
  return ALL_TESTS.find((t) => t.slug === slug && t.status === "published");
}

export function getRealSpeedTests(): SpeedTest[] {
  return getSpeedTests().filter((t) => !t.isExample);
}

// ---------- Field tests（速度测试以外的实测记录） ----------

/** 已公开的实测记录，按测试时间从新到旧。含品牌方提供的记录，使用时按 conductedBy 区分 */
export function getFieldTests(): FieldTest[] {
  return ALL_FIELD_TESTS.filter((t) => t.status === "published").sort((a, b) => (b.testedAt ?? "").localeCompare(a.testedAt ?? ""));
}

export function getFieldTestsByBrand(brandId: string): FieldTest[] {
  return getFieldTests().filter((t) => t.brandId === brandId);
}

/** 真实（非演示）的已公开实测记录 */
export function getRealFieldTests(): FieldTest[] {
  return getFieldTests().filter((t) => !t.isExample);
}

/** 按 URL 片段找已公开的实测记录：/speedtests/[slug]/，slug 为记录 ID 去掉 ft- 前缀 */
export function getFieldTestBySlug(slug: string): FieldTest | undefined {
  return getFieldTests().find((t) => fieldTestSlug(t.id) === slug);
}

// ---------- Sources ----------

export function getSources(): Source[] {
  return ALL_SOURCES;
}

export function getSourcesByIds(ids: string[]): Source[] {
  return ids.map((id) => ALL_SOURCES.find((s) => s.id === id)).filter((s): s is Source => !!s);
}

// ---------- Comparisons ----------

export function getComparisons(): Comparison[] {
  return ALL_COMPARISONS;
}

export function getPublishedComparisons(): Comparison[] {
  return ALL_COMPARISONS.filter((c) => c.status === "published");
}

export function getComparisonBySlug(slug: string): Comparison | undefined {
  return ALL_COMPARISONS.find((c) => c.slug === slug);
}

export function findComparisonForBrands(a: string, b: string): Comparison | undefined {
  return ALL_COMPARISONS.find(
    (c) => (c.brandIds[0] === a && c.brandIds[1] === b) || (c.brandIds[0] === b && c.brandIds[1] === a),
  );
}

// ---------- Change log ----------

export function getChangeLog(): ChangeLogEntry[] {
  return ALL_CHANGELOG;
}

/** 某路径的最近实质更新日期（用于 sitemap lastmod 与页面“更新时间”） */
export function getLastModifiedForPath(path: string, fallback: string): string {
  // 更新记录页显示的就是这份记录：每加一条，它的内容就变了，不必等哪条记录点名它
  if (path === "/updates/") return ALL_CHANGELOG[0]?.date ?? fallback;
  const entry = ALL_CHANGELOG.find((e) => e.affectedPaths.includes(path));
  return entry ? entry.date : fallback;
}

/**
 * 列表页的更新日期：更新记录里最近点名这一页的日期（没有条目点名时用最近一条更新记录的日期），
 * 与页面里实际显示的数据的最新日期，取较晚的那个。页面的 WebPage 结构化数据与 sitemap 都用它，两边不会对不上。
 */
export function getPageLastModified(path: string, dataUpdatedAt?: string | null): string {
  const fromLog = getLastModifiedForPath(path, ALL_CHANGELOG[0]?.date ?? dataUpdatedAt ?? "");
  return [fromLog, dataUpdatedAt ?? ""].sort().at(-1) as string;
}

/** 价格总表（套餐）与品牌百科（品牌）显示的数据的最新日期；不含演示数据与下线品牌 */
export function getRealDataUpdatedAt(kind: "plans" | "brands"): string | undefined {
  const brands = getRealBrands();
  if (kind === "brands") return brands.map((b) => b.updatedAt).sort().at(-1);
  const ids = new Set(brands.map((b) => b.id));
  return ALL_PLANS.filter((p) => ids.has(p.brandId))
    .map((p) => p.updatedAt)
    .sort()
    .at(-1);
}

/**
 * 品牌页的更新日期：档案文章、品牌资料、更新记录里点名这一页的条目，三者取最新。
 * 页面上的「更新日期」、WebPage 结构化数据和 sitemap 的 lastmod 都用这一个函数，三处不会对不上。
 * 日期都是 YYYY-MM-DD 字符串，按字面排序就是按时间排序。
 */
export function getBrandPageLastModified(brand: { slug: string; updatedAt: string }, articleUpdatedAt: string | null | undefined): string {
  const candidates = [articleUpdatedAt ?? brand.updatedAt, brand.updatedAt, getLastModifiedForPath(`/brands/${brand.slug}/`, brand.updatedAt)];
  return candidates.sort().at(-1) as string;
}

// ---------- Reviews ----------

/** 审核通过的读者反馈（公开展示） */
export function getApprovedReviews(targetType?: Review["targetType"], targetId?: string): Review[] {
  return ALL_REVIEWS.filter(
    (r) => r.status === "approved" && (!targetType || r.targetType === targetType) && (!targetId || r.targetId === targetId),
  );
}

// ---------- Scores ----------

export function getBrandScore(brand: Brand, now?: Date): BrandScore {
  // 本站自己做过的其他实测只影响「数据不足」时的说法，不进入分数（见 computeBrandScore 的说明）
  const otherSiteTests = getFieldTestsByBrand(brand.id).filter((t) => t.conductedBy === "site").length;
  return computeBrandScore(brand, getPlansByBrand(brand.id), getSpeedTestsByBrand(brand.id), getVerifiedPlans(), now, undefined, otherSiteTests);
}

// ---------- 资料面排名（不含实测） ----------

let profileRankingCache: ProfileRanking | null = null;

/**
 * 资料面排名：只对真实（非演示）且已发布的品牌计算。数据文件在一次构建里不会变，算一次就够。
 * 规则与限制见 lib/profile-ranking.ts；它和综合分是两套东西，不能互相顶替。
 */
export function getProfileRanking(): ProfileRanking {
  if (!profileRankingCache) {
    const brands = getRealBrands();
    const ids = new Set(brands.map((b) => b.id));
    profileRankingCache = computeProfileRanking(
      brands,
      ALL_PLANS.filter((p) => !p.isExample && ids.has(p.brandId)),
    );
  }
  return profileRankingCache;
}

// ---------- Stats ----------

export function getSiteStats() {
  const brands = getRealBrands();
  // 只统计公开品牌的套餐：下线或草稿品牌的套餐还留在 data/ 里，但网站上看不到，不能计进数字
  const brandIds = new Set(brands.map((b) => b.id));
  const plans = ALL_PLANS.filter((p) => !p.isExample && brandIds.has(p.brandId));
  const tests = getRealSpeedTests();
  const fieldTests = getRealFieldTests();
  // 延迟读数：只取本站实测、已公开、并且确实记下了延迟的记录。
  // 测过但没有记下延迟的记录不算，避免把“测过”说成“测到了延迟”。
  const latencyReadings = tests.map((t) => t.latencyMs).filter((v): v is number => v !== null);
  // 品牌资料完整度：13 项基础资料里每个品牌填了几项，按公开品牌取平均。
  // 只看字段有没有可核实的值，和核验状态、测速、评分都无关。
  const filledCounts = brands.map((b) => PROFILE_FIELDS.filter((f) => f.filled(b)).length);
  const filledTotal = filledCounts.reduce((a, b) => a + b, 0);
  return {
    brands: brands.length,
    /** 五个评分维度全部达标、已有综合分的品牌数 */
    scoredBrands: brands.filter((b) => getBrandScore(b).overall !== null).length,
    /** 进入资料面排名（不含实测）的品牌数；它不是综合分，见 lib/profile-ranking.ts */
    profileRankedBrands: getProfileRanking().rows.length,
    totalPlans: plans.length,
    verifiedPlans: plans.filter((p) => p.dataStatus === "verified").length,
    /** 本站实测的测速记录数（品牌方或第三方提供的数据不计入） */
    speedTests: tests.length,
    /** 已核实的延迟样本数：本站实测、已公开且有延迟读数的记录 */
    latencySamples: latencyReadings.length,
    /** 上面这些样本的平均延迟（毫秒）；一条都没有时为 null，不写 0 */
    avgLatencyMs: latencyReadings.length ? Math.round(latencyReadings.reduce((a, b) => a + b, 0) / latencyReadings.length) : null,
    /** 基础资料的项数（13 项） */
    profileFieldCount: PROFILE_FIELDS.length,
    /** 品牌资料完整度：公开品牌在 13 项基础资料上的平均完成比例，0–100 的整数；没有品牌时为 0 */
    profileCompletionPct: brands.length ? Math.round((filledTotal / (brands.length * PROFILE_FIELDS.length)) * 100) : 0,
    /** 13 项基础资料全部有值的品牌数 */
    profileCompleteBrands: filledCounts.filter((n) => n === PROFILE_FIELDS.length).length,
    regions: new Set(tests.map((t) => t.region)).size,
    /** 本站实测的其他记录（节点延迟、连通性、出口 IP 等） */
    siteFieldTests: fieldTests.filter((t) => t.conductedBy === "site").length,
    /** 品牌方或第三方提供、本站未复测的记录数 */
    externalFieldTests: fieldTests.filter((t) => t.conductedBy !== "site").length,
    lastDataUpdate: ALL_CHANGELOG[0]?.date ?? null,
  };
}
