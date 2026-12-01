import "server-only";

import {
  toDualCompareView,
  type CompareBrand,
  type CompareIndexBrand,
  type ComparePlan,
  type DualCompareIndexBrand,
  type DualCompareView,
} from "./compare-brand";
import { derivePair } from "./compare-store";
import { getBrands } from "./data";
import type { FilterBrandCard, FilterPlan } from "./filters";
import { lowestCostPerGBNote } from "./pricing";
import { decodePricingTable, DEFAULT_PRICING_FILTERS, encodePricingTable, filterAndSortPricingRows, PRICING_TABLE_ROWS, type PricingRow } from "./pricing-table";
import { buildBrandSummary, getBrandSummaries, type BrandSummary, type PlanView } from "./view-models";

/**
 * 首页筛选、首页双品牌比较、首页价格预览与 /compare/ 传给浏览器的精简数据（审计 PF-01）。只在服务端运行。
 *
 * 原来这几处都把全部品牌的完整 BrandSummary（含全部套餐）写进页面：首页约 690 KB、/compare/ 约 350 KB 的 RSC 数据。现在：
 *  - 首页筛选：每个品牌一张卡片要显示的字段（FilterBrandCard）；套餐只在套餐层面的条件生效时，
 *    才从构建时生成的 /api/filter-plans.json 载入（getFilterPlansPayload）。
 *  - /compare/ 与首页双品牌比较：一份品牌索引，加上默认组合两家的资料；其他品牌从 /api/compare/<slug>/data.json 按需载入。
 *  - 首页价格表：服务端直接排好前 8 行，不再把 323 个套餐传给浏览器。
 * 每个字段都逐项照抄，数值不重新计算；与原来用完整数据算出的结果逐项相同，见 tests/home-compare-views.test.ts。
 */

/** 选择器与筛选的默认顺序：平台收录顺序（displayOrder），未设置的排最后，再按名称 */
export function byDisplayOrder(x: { displayOrder: number | null; name: string }, y: { displayOrder: number | null; name: string }): number {
  return (x.displayOrder ?? Infinity) - (y.displayOrder ?? Infinity) || x.name.localeCompare(y.name, "zh-CN");
}

/* ---------- 首页筛选 ---------- */

export function toFilterBrandCard(b: BrandSummary): FilterBrandCard {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    nameEn: b.nameEn,
    icon: b.icon,
    isExample: b.isExample,
    sponsored: b.sponsored,
    dataStatus: b.dataStatus,
    displayOrder: b.displayOrder,
    updatedAt: b.updatedAt,
    card: b.card,
    regions: b.regions,
    clientPlatforms: b.clientPlatforms,
    deviceLimit: b.deviceLimit,
    maxMonthlyTrafficGB: b.maxMonthlyTrafficGB,
    lowestMonthly: b.lowestMonthly ? { value: b.lowestMonthly.value, billingLabel: b.lowestMonthly.billingLabel, price: b.lowestMonthly.price } : null,
    lowestCostPerGB: b.lowestCostPerGB ? { value: b.lowestCostPerGB.value } : null,
    // 用全部套餐现算：最低单价多半来自年付或多年付，卡片要写出付款方式和一次要付的钱
    lowestCostPerGBNote: lowestCostPerGBNote(b),
    speed: { count: b.speed.count, avgLatencyMs: b.speed.avgLatencyMs, regionCount: b.speed.regions.length },
  };
}

export function getFilterBrandCards(summaries: BrandSummary[]): FilterBrandCard[] {
  return summaries.map(toFilterBrandCard);
}

export function toFilterPlan(p: PlanView): FilterPlan {
  return {
    id: p.id,
    name: p.name,
    billingCycle: p.billingCycle,
    billingLabel: p.billingLabel,
    price: p.price,
    currency: p.currency,
    months: p.months,
    monthlyEquivalent: p.monthlyEquivalent,
    monthlyTrafficGB: p.monthlyTrafficGB,
    totalTrafficGB: p.totalTrafficGB,
    costPerGB: p.costPerGB,
  };
}

/** /api/filter-plans.json 的内容：键为品牌 id，值为该品牌全部套餐（数据顺序不变）；没有套餐的品牌是空数组 */
export function getFilterPlansPayload(summaries: BrandSummary[] = getBrandSummaries()): { plans: Record<string, FilterPlan[]> } {
  return { plans: Object.fromEntries(summaries.map((b) => [b.id, b.plans.map(toFilterPlan)])) };
}

/* ---------- 比较工具 ---------- */

export function toCompareIndex(summaries: BrandSummary[]): CompareIndexBrand[] {
  return summaries
    .map((b) => ({
      id: b.id,
      slug: b.slug,
      name: b.name,
      nameEn: b.nameEn,
      aliases: b.aliases,
      icon: b.icon,
      isExample: b.isExample,
      displayOrder: b.displayOrder,
    }))
    .sort(byDisplayOrder);
}

function toComparePlan(p: PlanView): ComparePlan {
  return {
    id: p.id,
    name: p.name,
    kind: p.kind,
    billingCycle: p.billingCycle,
    billingLabel: p.billingLabel,
    price: p.price,
    currency: p.currency,
    months: p.months,
    monthlyEquivalent: p.monthlyEquivalent,
    trafficGB: p.trafficGB,
    trafficPeriod: p.trafficPeriod,
    monthlyTrafficGB: p.monthlyTrafficGB,
    totalTrafficGB: p.totalTrafficGB,
    costPerGB: p.costPerGB,
    validityDays: p.validityDays,
    deviceLimit: p.deviceLimit,
    speedLimitMbps: p.speedLimitMbps,
    dataStatus: p.dataStatus,
    notes: p.notes,
  };
}

/** 一个品牌的比较资料：逐项照抄比较工具用到的字段，不带评分、购买链接这类比较工具不显示的内容 */
export function toCompareBrand(b: BrandSummary): CompareBrand {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    nameEn: b.nameEn,
    icon: b.icon,
    isExample: b.isExample,
    sponsored: b.sponsored,
    summary: b.summary,
    positioning: b.positioning,
    dataStatus: b.dataStatus,
    verifiedAt: b.verifiedAt,
    updatedAt: b.updatedAt,
    founded: b.founded,
    tags: b.tags,
    statuses: b.statuses,
    sourceCount: b.sourceCount,
    planCount: b.planCount,
    verifiedPlanCount: b.verifiedPlanCount,
    planKinds: b.planKinds,
    lowestMonthly: b.lowestMonthly,
    lowestMonthlyPlan: b.lowestMonthlyPlan,
    lowestCostPerGB: b.lowestCostPerGB,
    monthlyTrafficRange: b.monthlyTrafficRange,
    regions: b.regions,
    nodeCount: b.nodeCount,
    nodeCountPlus: b.nodeCountPlus,
    nodesByRegion: b.nodesByRegion,
    lineTypes: b.lineTypes,
    protocols: b.protocols,
    deviceLimit: b.deviceLimit,
    clientPlatforms: b.clientPlatforms,
    subscriptionLabel: b.subscriptionLabel,
    claimedStreaming: b.claimedStreaming,
    claimedAi: b.claimedAi,
    supportChannels: b.supportChannels,
    supportNote: b.supportNote,
    refundNote: b.refundNote,
    paymentMethods: b.paymentMethods,
    promoCode: b.promoCode,
    brandRecords: b.brandRecords,
    plans: b.plans.map(toComparePlan),
    speed: {
      count: b.speed.count,
      regions: b.speed.regions,
      avgLatencyMs: b.speed.avgLatencyMs,
      avgDownloadMbps: b.speed.avgDownloadMbps,
      avgPacketLossPct: b.speed.avgPacketLossPct,
      peakCount: b.speed.peakCount,
      peakAvgDownloadMbps: b.speed.peakAvgDownloadMbps,
      peakRetentionPct: b.speed.peakRetentionPct,
    },
    fieldTests: { site: b.fieldTests.site, external: b.fieldTests.external },
    review: b.review ? { title: b.review.title, fit: b.review.fit, notFit: b.review.notFit } : null,
    card: b.card ? { caution: b.card.caution } : null,
  };
}

/** /api/compare/<slug>/data.json 生成哪些地址：每个已发布品牌一个（与比较工具的品牌索引同一批） */
export function getCompareBrandSlugs(): string[] {
  return getBrands().map((b) => b.slug);
}

/** 一个已发布品牌的比较资料；没有这个品牌时返回 null */
export function getCompareBrandBySlug(slug: string): CompareBrand | null {
  const brand = getBrands().find((b) => b.slug === slug);
  return brand ? toCompareBrand(buildBrandSummary(brand)) : null;
}

/**
 * /compare/ 的 CompareLab 数据：品牌索引，加上默认组合两家的完整比较资料。
 * 默认组合与组件里的推导完全相同（derivePair 用空清单、按选择器顺序），服务端渲染出的就是这一组的完整比较。
 */
export function getCompareLabProps(summaries: BrandSummary[] = getBrandSummaries()): {
  index: CompareIndexBrand[];
  initialBrands: Record<string, CompareBrand>;
} {
  const index = toCompareIndex(summaries);
  const { a, b } = derivePair([], index.map((x) => x.slug));
  const initialBrands: Record<string, CompareBrand> = {};
  for (const slug of [a, b]) {
    const summary = summaries.find((x) => x.slug === slug);
    if (summary) initialBrands[slug] = toCompareBrand(summary);
  }
  return { index, initialBrands };
}

/**
 * 首页双品牌比较的数据：精简的品牌索引，加上默认组合两家的表格内容。
 * 默认组合是选择器顺序里的第一个品牌和下一个不同的品牌，与 DualCompare 自己推导的相同。
 */
export function getDualCompareProps(summaries: BrandSummary[] = getBrandSummaries()): {
  index: DualCompareIndexBrand[];
  initial: Record<string, DualCompareView>;
} {
  const { index, initialBrands } = getCompareLabProps(summaries);
  return {
    index: index.map((x) => ({ id: x.id, slug: x.slug, name: x.name, isExample: x.isExample, displayOrder: x.displayOrder })),
    initial: Object.fromEntries(Object.entries(initialBrands).map(([slug, brand]) => [slug, toDualCompareView(brand)])),
  };
}

/* ---------- 首页价格预览 ---------- */

/**
 * 首页价格预览的行：与 /pricing/ 价格表默认排序（月均价格从低到高，同价按计费周期）的前 limit 行完全相同，
 * 直接调用价格表自己的编码、解码与排序函数（lib/pricing-table.ts），不另写一份排序。不改动传入的数组。
 */
export function selectHomePricePreview(plans: readonly PlanView[], limit: number = PRICING_TABLE_ROWS.compact): PricingRow[] {
  return filterAndSortPricingRows(decodePricingTable(encodePricingTable(plans)), DEFAULT_PRICING_FILTERS).slice(0, limit);
}
