/**
 * 比较工具用的品牌数据（审计 PF-01）。
 *
 * /compare/ 与首页「双品牌比较」原来把全部品牌的完整 BrandSummary 写进页面（约 290 KB）。现在：
 *  - 页面只带一份品牌索引（选择器用）和默认组合两家的资料，服务端照常渲染默认组合的完整比较；
 *  - 换成别的品牌时，按需请求构建时生成的静态 JSON /api/compare/<slug>/data.json（由 lib/home-compare-views.ts 生成，
 *    app/api/compare/[slug]/data.json/route.ts 输出），请求地址带数据版本号 ?v=，页面与 JSON 不会混用两次构建的数据。
 * 这里的类型都是 BrandSummary / PlanView 的子集，只保留比较工具真正读到的字段；
 * lib/compare-insights.ts 与 components/compare/* 按这些类型取数，传入完整的 BrandSummary 也照常可用。
 * 纯模块：客户端组件与测试都可以直接使用（view-models 只引入类型，编译后不会加载）。
 */
import { lowestCostPerGBNote } from "./pricing";
import { createJsonResource, type JsonResource } from "./static-json";
import type { BrandSummary, PlanView, SpeedSummary } from "./view-models";

/** 选择器与候选清单用的品牌索引：每个已发布品牌一条 */
export type CompareIndexBrand = Pick<BrandSummary, "id" | "slug" | "name" | "nameEn" | "aliases" | "icon" | "isExample" | "displayOrder">;

/** 比较工具读到的套餐字段 */
export type ComparePlan = Pick<
  PlanView,
  | "id"
  | "name"
  | "kind"
  | "billingCycle"
  | "billingLabel"
  | "price"
  | "currency"
  | "months"
  | "monthlyEquivalent"
  | "trafficGB"
  | "trafficPeriod"
  | "monthlyTrafficGB"
  | "totalTrafficGB"
  | "costPerGB"
  | "validityDays"
  | "deviceLimit"
  | "speedLimitMbps"
  | "dataStatus"
  | "notes"
>;

/** 一个品牌的比较资料：/compare/ 的六个比较区块与首页双品牌比较都从它取数 */
export interface CompareBrand
  extends Pick<
    BrandSummary,
    | "id"
    | "slug"
    | "name"
    | "nameEn"
    | "icon"
    | "isExample"
    | "sponsored"
    | "summary"
    | "positioning"
    | "dataStatus"
    | "verifiedAt"
    | "updatedAt"
    | "founded"
    | "tags"
    | "statuses"
    | "sourceCount"
    | "planCount"
    | "verifiedPlanCount"
    | "planKinds"
    | "lowestMonthly"
    | "lowestMonthlyPlan"
    | "lowestCostPerGB"
    | "monthlyTrafficRange"
    | "regions"
    | "nodeCount"
    | "nodeCountPlus"
    | "nodesByRegion"
    | "lineTypes"
    | "protocols"
    | "deviceLimit"
    | "clientPlatforms"
    | "subscriptionLabel"
    | "claimedStreaming"
    | "claimedAi"
    | "supportChannels"
    | "supportNote"
    | "refundNote"
    | "paymentMethods"
    | "promoCode"
    | "brandRecords"
  > {
  plans: ComparePlan[];
  speed: Pick<SpeedSummary, "count" | "regions" | "avgLatencyMs" | "avgDownloadMbps" | "avgPacketLossPct" | "peakCount" | "peakAvgDownloadMbps" | "peakRetentionPct">;
  fieldTests: Pick<BrandSummary["fieldTests"], "site" | "external">;
  review: Pick<NonNullable<BrandSummary["review"]>, "title" | "fit" | "notFit"> | null;
  card: Pick<NonNullable<BrandSummary["card"]>, "caution"> | null;
}

/* ---------- 首页双品牌比较 ---------- */

/** 首页双品牌比较的选择器只要这几个字段 */
export type DualCompareIndexBrand = Pick<CompareIndexBrand, "id" | "slug" | "name" | "isExample" | "displayOrder">;

/** 首页比较表「主要套餐及流量」「套餐有效期」两行用到的套餐字段 */
export type DualComparePlan = Pick<
  ComparePlan,
  "id" | "name" | "billingCycle" | "billingLabel" | "price" | "currency" | "trafficGB" | "trafficPeriod" | "validityDays" | "months"
>;

/** 首页比较表一个品牌的全部内容：比完整的 CompareBrand 小得多，默认组合直接写进页面 */
export interface DualCompareView
  extends Pick<
    CompareBrand,
    | "id"
    | "slug"
    | "name"
    | "nameEn"
    | "isExample"
    | "sponsored"
    | "summary"
    | "dataStatus"
    | "sourceCount"
    | "founded"
    | "deviceLimit"
    | "clientPlatforms"
    | "subscriptionLabel"
    | "regions"
    | "nodeCount"
    | "nodeCountPlus"
    | "nodesByRegion"
    | "lineTypes"
    | "claimedStreaming"
    | "claimedAi"
    | "brandRecords"
    | "supportChannels"
    | "supportNote"
    | "refundNote"
    | "verifiedAt"
    | "updatedAt"
  > {
  lowestMonthlyPlan: { price: number; planName: string; trafficGB: number | null } | null;
  lowestMonthly: { value: number; planName: string; billingLabel: string; price: number; months: number } | null;
  /** 按数据顺序的前 4 个套餐（表里只列这么多） */
  topPlans: DualComparePlan[];
  /** 套餐总数，用来写「另有 N 个套餐，见品牌页」 */
  planTotal: number;
  lowestCostPerGB: number | null;
  /** 最低每 GB 成本那一档的付款说明（lib/pricing.ts 的 lowestCostPerGBNote，用全部套餐现算） */
  lowestCostPerGBNote: string | null;
  speed: {
    count: number;
    regionCount: number;
    avgLatencyMs: number | null;
    avgDownloadMbps: number | null;
    avgPacketLossPct: number | null;
    peakCount: number;
    peakAvgDownloadMbps: number | null;
    peakRetentionPct: number | null;
  };
}

/** 首页表格显示几个套餐 */
const DUAL_TOP_PLANS = 4;

/** 从完整的比较资料整理出首页表格要的内容；数值原样照抄，不重新计算 */
export function toDualCompareView(x: CompareBrand): DualCompareView {
  return {
    id: x.id,
    slug: x.slug,
    name: x.name,
    nameEn: x.nameEn,
    isExample: x.isExample,
    sponsored: x.sponsored,
    summary: x.summary,
    dataStatus: x.dataStatus,
    sourceCount: x.sourceCount,
    founded: x.founded,
    deviceLimit: x.deviceLimit,
    clientPlatforms: x.clientPlatforms,
    subscriptionLabel: x.subscriptionLabel,
    regions: x.regions,
    nodeCount: x.nodeCount,
    nodeCountPlus: x.nodeCountPlus,
    nodesByRegion: x.nodesByRegion,
    lineTypes: x.lineTypes,
    claimedStreaming: x.claimedStreaming,
    claimedAi: x.claimedAi,
    brandRecords: x.brandRecords,
    supportChannels: x.supportChannels,
    supportNote: x.supportNote,
    refundNote: x.refundNote,
    verifiedAt: x.verifiedAt,
    updatedAt: x.updatedAt,
    lowestMonthlyPlan: x.lowestMonthlyPlan
      ? { price: x.lowestMonthlyPlan.price, planName: x.lowestMonthlyPlan.planName, trafficGB: x.lowestMonthlyPlan.trafficGB }
      : null,
    lowestMonthly: x.lowestMonthly
      ? {
          value: x.lowestMonthly.value,
          planName: x.lowestMonthly.planName,
          billingLabel: x.lowestMonthly.billingLabel,
          price: x.lowestMonthly.price,
          months: x.lowestMonthly.months,
        }
      : null,
    topPlans: x.plans.slice(0, DUAL_TOP_PLANS).map((p) => ({
      id: p.id,
      name: p.name,
      billingCycle: p.billingCycle,
      billingLabel: p.billingLabel,
      price: p.price,
      currency: p.currency,
      trafficGB: p.trafficGB,
      trafficPeriod: p.trafficPeriod,
      validityDays: p.validityDays,
      months: p.months,
    })),
    planTotal: x.plans.length,
    lowestCostPerGB: x.lowestCostPerGB?.value ?? null,
    lowestCostPerGBNote: lowestCostPerGBNote(x),
    speed: {
      count: x.speed.count,
      regionCount: x.speed.regions.length,
      avgLatencyMs: x.speed.avgLatencyMs,
      avgDownloadMbps: x.speed.avgDownloadMbps,
      avgPacketLossPct: x.speed.avgPacketLossPct,
      peakCount: x.speed.peakCount,
      peakAvgDownloadMbps: x.speed.peakAvgDownloadMbps,
      peakRetentionPct: x.speed.peakRetentionPct,
    },
  };
}

/* ---------- 按需载入 ---------- */

/**
 * 一个品牌的比较资料地址。带结尾斜杠（next.config 的 trailingSlash 对 API 路由同样生效，不带会多一次重定向）；
 * ?v= 是服务端传来的数据版本号，只用来区分两次构建的数据，路由本身不读它。
 */
export function compareBrandUrl(slug: string, version: string): string {
  return `/api/compare/${encodeURIComponent(slug)}/data.json?v=${encodeURIComponent(version)}`;
}

/** 校验返回的 JSON：slug 要对得上，主要字段的类型要对，否则按载入失败处理 */
export function isCompareBrand(value: unknown, slug: string): value is CompareBrand {
  if (typeof value !== "object" || value === null) return false;
  const o = value as Record<string, unknown>;
  return (
    o.slug === slug &&
    typeof o.name === "string" &&
    Array.isArray(o.plans) &&
    Array.isArray(o.planKinds) &&
    typeof o.statuses === "object" &&
    o.statuses !== null &&
    typeof o.speed === "object" &&
    o.speed !== null
  );
}

const resources = new Map<string, JsonResource<CompareBrand>>();

/** 每个数据版本一份缓存（实际上一个页面只有一个版本）；同一版本里每个品牌只请求一次 */
export function compareBrandResource(version: string): JsonResource<CompareBrand> {
  let resource = resources.get(version);
  if (!resource) {
    resource = createJsonResource<CompareBrand>((slug) => compareBrandUrl(slug, version), isCompareBrand);
    resources.set(version, resource);
  }
  return resource;
}
