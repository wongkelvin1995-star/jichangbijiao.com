import "server-only";

import { getPublishedBrandArticle } from "./brand-articles";
import { brandRecordNotes, type BrandRecordNote } from "./brand-record-notes";
import { deriveBrandTags } from "./brand-tags";
import { buildCompatRow, type CompatRow } from "./compat";
import {
  getBrandCardNotes,
  getBrandIcon,
  getBrandScore,
  getBrands,
  getFieldTestsByBrand,
  getPlansByBrand,
  getProfileRanking,
  getSpeedTestsByBrand,
  getSourcesByIds,
} from "./data";
import { BILLING_CYCLE_LABEL, subscriptionLabel } from "./format";
import { PLAN_KIND_ORDER, planKindOf } from "./price-board";
import type { ProfileBand } from "./profile-ranking";
import { computePlanEconomics, lowestCostPerGB, lowestMonthlyEquivalent, round2 } from "./pricing";
import { buildExternalBatchSummaries, type ExternalBatchSummary } from "./speed-center";
import { computeBrandStatuses } from "./statuses";
import type {
  BillingCycle,
  Brand,
  BrandStatuses,
  BrandTagId,
  ClientPlatform,
  Currency,
  Plan,
  PlanKind,
  RegionCode,
  SpeedTest,
  VerificationStatus,
} from "./types";

/**
 * 可序列化的视图模型：服务端计算一次，传给客户端交互组件（筛选、比较、价格表）。
 * 不包含函数与 Date，可直接作为 props。
 */

export interface PlanView {
  id: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  /** 品牌展示顺序，用于价格表的品牌下拉排序 */
  brandOrder: number | null;
  name: string;
  billingCycle: BillingCycle;
  billingLabel: string;
  price: number;
  currency: Currency;
  trafficGB: number | null;
  trafficPeriod: Plan["trafficPeriod"];
  deviceLimit: number | "unlimited" | null;
  speedLimitMbps: number | "unlimited" | null;
  validityDays: number | "never" | null;
  tier: Plan["tier"];
  notes: string | null;
  dataStatus: VerificationStatus;
  verifiedAt: string | null;
  months: number | null;
  monthlyEquivalent: number | null;
  monthlyTrafficGB: number | null;
  totalTrafficGB: number | null;
  costPerGB: number | null;
  /** 套餐类别（lib/price-board.ts 的 planKindOf） */
  kind: PlanKind;
  isExample: boolean;
}

export interface SpeedSummary {
  count: number;
  regions: RegionCode[];
  avgLatencyMs: number | null;
  avgDownloadMbps: number | null;
  avgUploadMbps: number | null;
  avgJitterMs: number | null;
  avgPacketLossPct: number | null;
  peakCount: number;
  peakAvgDownloadMbps: number | null;
  offPeakAvgDownloadMbps: number | null;
  /** 晚高峰下载速度 / 非高峰下载速度（%） */
  peakRetentionPct: number | null;
  lastTestedAt: string | null;
}

export interface ScoreView {
  overall: number | null;
  modelVersion: string;
  /** paused：因站点口径（暂不提供实测）而不计分，不是这个品牌的资料不足 */
  dimensions: { key: string; label: string; weight: number; score: number | null; sufficient: boolean; paused: boolean; completeness: string }[];
}

export interface BrandSummary {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  aliases: string[];
  summary: string;
  dataStatus: VerificationStatus;
  verifiedAt: string | null;
  updatedAt: string;
  isExample: boolean;
  sponsored: boolean;
  /** 展示顺序（平台收录顺序）；不参与评分 */
  displayOrder: number | null;
  officialUrl: string | null;
  purchaseUrl: string | null;
  purchaseLinkType: "affiliate" | "direct" | null;
  founded: string | null;
  protocols: string[] | null;
  lineTypes: string[] | null;
  regions: RegionCode[] | null;
  nodeCount: number | null;
  /** 官方口径为“N+” */
  nodeCountPlus: boolean;
  nodesByRegion: Partial<Record<RegionCode, number>> | null;
  deviceLimit: number | "unlimited" | null;
  /** 明确支持的平台列表；null 表示暂无可核实数据 */
  clientPlatforms: ClientPlatform[] | null;
  subscriptionFormats: string[] | null;
  /** 订阅链接政策的展示文案；null 表示暂无可核实数据 */
  subscriptionLabel: string | null;
  supportChannels: string[] | null;
  supportNote: string | null;
  refundNote: string | null;
  paymentMethods: string[] | null;
  /** 品牌宣称（未经核实） */
  claimedStreaming: string[] | null;
  claimedAi: string[] | null;
  promoCode: string | null;
  /** 品牌卡四行说明（线路 / 优势 / 使用 / 注意）；未录入为 null */
  card: { line: string; advantage: string; usage: string; caution: string } | null;
  plans: PlanView[];
  lowestMonthly: { value: number; planId: string; planName: string; billingLabel: string; price: number; months: number } | null;
  /** 全部套餐里每 GB 成本最低的一档；展示时用 lib/pricing.ts 的 lowestCostPerGBNote 写出付款周期与一次付款金额（最低单价往往要年付或多年付才拿得到） */
  lowestCostPerGB: { value: number; planId: string; planName: string } | null;
  maxMonthlyTrafficGB: number | null;
  billingCycles: BillingCycle[];
  speed: SpeedSummary;
  score: ScoreView;
  /**
   * 资料面排名（不含实测）里的位置；不参与排名的品牌（演示品牌、缺计分资料）为 null。
   * 它只比月付价格与订阅链接政策，不是综合分，也不代表速度与稳定性；规则见 lib/profile-ranking.ts。
   */
  profileRank: { rank: number; tied: boolean; total: number; band: ProfileBand; rankBest: number; rankWorst: number; of: number } | null;
  sourceCount: number;
  verifiedPlanCount: number;
  /** 套餐总数（含未核实的） */
  planCount: number;
  /** 品牌图标；没有素材时为 null，页面显示名称首字 */
  icon: { src: string; width: number; height: number; kind: "site_icon" | "official_logo" } | null;
  /** 品牌自述的一句话定位（officialClaims.positioning）；显示时标注“品牌自述” */
  positioning: string | null;
  /** 主要特点（品牌档案文章 frontmatter.highlights）；没有文章时为空数组 */
  highlights: string[];
  /** 月付周期里价格最低的套餐（实际按月付款的金额，不是换算的月均价）；没有月付套餐为 null */
  lowestMonthlyPlan: { price: number; planId: string; planName: string; trafficGB: number | null } | null;
  /** 周期套餐的每月流量范围（GB）；没有可换算的套餐为 null */
  monthlyTrafficRange: { min: number; max: number } | null;
  /** 该品牌有哪些类别的套餐，按 PLAN_KIND_ORDER 排列 */
  planKinds: PlanKind[];
  /** 速度测试以外的已公开实测记录数：site 本站实测，external 品牌方或第三方提供 */
  fieldTests: { site: number; external: number; latestExternalAt: string | null };
  /** 品牌方提供的检测记录的一句话摘要（每类最新一条，本站未复测）；没有为空数组 */
  brandRecords: BrandRecordNote[];
  /** 四种互不替代的数据状态 */
  statuses: BrandStatuses;
  /** 品牌分类标签（由数据推导） */
  tags: BrandTagId[];
  /** 已发布的品牌档案文章（深度评测）摘要；没有为 null。fit / notFit 是依据资料推导的适用情况，不是实测结论 */
  review: { title: string; verdict: string | null; updatedAt: string; charCount: number; fit: string[]; notFit: string[] } | null;
}

export function toPlanView(plan: Plan, brand: Pick<Brand, "name" | "slug" | "displayOrder">): PlanView {
  const eco = computePlanEconomics(plan);
  return {
    id: plan.id,
    brandId: plan.brandId,
    brandName: brand.name,
    brandSlug: brand.slug,
    brandOrder: brand.displayOrder ?? null,
    name: plan.name,
    billingCycle: plan.billingCycle,
    billingLabel: BILLING_CYCLE_LABEL[plan.billingCycle],
    price: plan.price,
    currency: plan.currency,
    trafficGB: plan.trafficGB,
    trafficPeriod: plan.trafficPeriod,
    deviceLimit: plan.deviceLimit ?? null,
    speedLimitMbps: plan.speedLimitMbps ?? null,
    validityDays: plan.validityDays ?? null,
    tier: plan.tier ?? null,
    notes: plan.notes ?? null,
    dataStatus: plan.dataStatus,
    verifiedAt: plan.verifiedAt ?? null,
    months: eco.months,
    monthlyEquivalent: eco.monthlyEquivalent,
    monthlyTrafficGB: eco.monthlyTrafficGB,
    totalTrafficGB: eco.totalTrafficGB,
    costPerGB: eco.costPerGB,
    kind: planKindOf(plan),
    isExample: !!plan.isExample,
  };
}

function avg(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number");
  if (!nums.length) return null;
  return round2(nums.reduce((a, b) => a + b, 0) / nums.length);
}

export function summarizeSpeed(tests: SpeedTest[]): SpeedSummary {
  const peak = tests.filter((t) => t.timeOfDay === "peak");
  const off = tests.filter((t) => t.timeOfDay === "off_peak");
  const peakAvg = avg(peak.map((t) => t.downloadMbps));
  const offAvg = avg(off.map((t) => t.downloadMbps));
  return {
    count: tests.length,
    regions: [...new Set(tests.map((t) => t.region))],
    avgLatencyMs: avg(tests.map((t) => t.latencyMs)),
    avgDownloadMbps: avg(tests.map((t) => t.downloadMbps)),
    avgUploadMbps: avg(tests.map((t) => t.uploadMbps)),
    avgJitterMs: avg(tests.map((t) => t.jitterMs)),
    avgPacketLossPct: avg(tests.map((t) => t.packetLossPct)),
    peakCount: peak.length,
    peakAvgDownloadMbps: peakAvg,
    offPeakAvgDownloadMbps: offAvg,
    peakRetentionPct: peakAvg !== null && offAvg !== null && offAvg > 0 ? Math.round((peakAvg / offAvg) * 100) : null,
    lastTestedAt: tests[0]?.testedAt ?? null,
  };
}

export function buildBrandSummary(brand: Brand): BrandSummary {
  const plans = getPlansByBrand(brand.id);
  const tests = getSpeedTestsByBrand(brand.id);
  const planViews = plans.map((p) => toPlanView(p, brand));
  const lowest = lowestMonthlyEquivalent(plans);
  const cheapestGB = lowestCostPerGB(plans);
  const score = getBrandScore(brand);
  const profileRanking = getProfileRanking();
  const profileRow = profileRanking.rows.find((r) => r.brandId === brand.id) ?? null;

  const platforms = brand.clients?.platforms ?? null;
  // 平台列表为空对象表示资料未列明支持的系统 → 视为暂无可核实数据（筛选时不参与匹配）
  const clientPlatforms =
    platforms && Object.keys(platforms).length
      ? (Object.entries(platforms).filter(([, v]) => v === true).map(([k]) => k) as ClientPlatform[])
      : null;

  const monthlyTraffics = planViews.map((p) => p.monthlyTrafficGB).filter((v): v is number => v !== null);
  const cardNotes = getBrandCardNotes(brand.id);

  // 月付周期里实际价格最低的套餐（不是换算的月均价）
  const monthlyPlans = planViews.filter((p) => p.kind === "monthly");
  const cheapestMonthly = monthlyPlans.length ? monthlyPlans.reduce((best, p) => (p.price < best.price ? p : best)) : null;
  const planKinds = PLAN_KIND_ORDER.filter((k) => planViews.some((p) => p.kind === k));
  const fieldTests = getFieldTestsByBrand(brand.id);
  const externalTests = fieldTests.filter((t) => t.conductedBy !== "site");
  const icon = getBrandIcon(brand.id);
  const article = getPublishedBrandArticle(brand.slug);

  return {
    id: brand.id,
    slug: brand.slug,
    name: brand.name,
    nameEn: brand.nameEn ?? null,
    aliases: brand.aliases ?? [],
    summary: brand.summary,
    dataStatus: brand.dataStatus,
    verifiedAt: brand.verifiedAt ?? null,
    updatedAt: brand.updatedAt,
    isExample: !!brand.isExample,
    sponsored: !!brand.sponsored,
    displayOrder: brand.displayOrder ?? null,
    officialUrl: brand.officialUrl ?? null,
    purchaseUrl: brand.purchaseUrl ?? null,
    purchaseLinkType: brand.purchaseLinkType ?? null,
    founded: brand.founded ?? null,
    protocols: brand.protocols ?? null,
    lineTypes: brand.lineTypes ?? null,
    regions: brand.regions ?? null,
    nodeCount: brand.nodeCount ?? null,
    nodeCountPlus: !!brand.nodeCountPlus,
    nodesByRegion: brand.nodesByRegion ?? null,
    deviceLimit: brand.deviceLimit ?? null,
    clientPlatforms,
    subscriptionFormats: brand.clients?.subscriptionFormats ?? null,
    subscriptionLabel: subscriptionLabel(brand.clients),
    supportChannels: brand.support?.channels ?? null,
    supportNote: brand.support?.responseNote ?? null,
    refundNote: brand.support?.refundNote ?? null,
    paymentMethods: brand.paymentMethods ?? null,
    claimedStreaming: brand.officialClaims?.streaming ?? null,
    claimedAi: brand.officialClaims?.ai ?? null,
    promoCode: brand.promo?.code ?? null,
    card: cardNotes
      ? { line: cardNotes.line, advantage: cardNotes.advantage, usage: cardNotes.usage, caution: cardNotes.caution }
      : null,
    plans: planViews,
    lowestMonthly: lowest
      ? {
          value: lowest.value,
          planId: lowest.plan.id,
          planName: lowest.plan.name,
          billingLabel: BILLING_CYCLE_LABEL[lowest.plan.billingCycle],
          price: lowest.plan.price,
          months: computePlanEconomics(lowest.plan).months ?? 1,
        }
      : null,
    lowestCostPerGB: cheapestGB ? { value: cheapestGB.value, planId: cheapestGB.plan.id, planName: cheapestGB.plan.name } : null,
    maxMonthlyTrafficGB: monthlyTraffics.length ? Math.max(...monthlyTraffics) : null,
    billingCycles: [...new Set(plans.map((p) => p.billingCycle))],
    speed: summarizeSpeed(tests),
    score: {
      overall: score.overall,
      modelVersion: score.modelVersion,
      dimensions: score.dimensions.map((d) => ({
        key: d.dimension,
        label: d.label,
        weight: d.weight,
        score: d.score,
        sufficient: d.sufficient,
        paused: d.paused,
        completeness: d.completeness,
      })),
    },
    profileRank: profileRow
      ? {
          rank: profileRow.rank,
          tied: profileRow.tied,
          total: profileRow.total,
          band: profileRow.band,
          rankBest: profileRow.rankBest,
          rankWorst: profileRow.rankWorst,
          of: profileRanking.rows.length,
        }
      : null,
    sourceCount: getSourcesByIds(brand.sourceIds).length,
    verifiedPlanCount: plans.filter((p) => p.dataStatus === "verified").length,
    planCount: plans.length,
    icon: icon ? { src: icon.src, width: icon.width, height: icon.height, kind: icon.kind } : null,
    positioning: brand.officialClaims?.positioning ?? null,
    highlights: article?.frontmatter.highlights ?? [],
    lowestMonthlyPlan: cheapestMonthly
      ? { price: cheapestMonthly.price, planId: cheapestMonthly.id, planName: cheapestMonthly.name, trafficGB: cheapestMonthly.trafficGB }
      : null,
    monthlyTrafficRange: monthlyTraffics.length ? { min: Math.min(...monthlyTraffics), max: Math.max(...monthlyTraffics) } : null,
    planKinds,
    fieldTests: {
      site: fieldTests.length - externalTests.length,
      external: externalTests.length,
      // getFieldTestsByBrand 已按测试时间从新到旧排列
      latestExternalAt: externalTests[0]?.testedAt ?? null,
    },
    brandRecords: brandRecordNotes(fieldTests),
    statuses: computeBrandStatuses(brand, plans, tests, fieldTests, score),
    tags: deriveBrandTags({
      lineTypes: brand.lineTypes ?? null,
      protocols: brand.protocols ?? null,
      regions: brand.regions ?? null,
      clientPlatforms,
      subscriptionFormats: brand.clients?.subscriptionFormats ?? null,
      subscriptionPolicy: brand.clients?.subscriptionPolicy ?? null,
      planKinds,
    }),
    review: article
      ? {
          title: article.frontmatter.title,
          verdict: article.frontmatter.verdict ?? null,
          updatedAt: article.frontmatter.updatedAt,
          charCount: article.charCount,
          fit: article.frontmatter.fit,
          notFit: article.frontmatter.notFit,
        }
      : null,
  };
}

export function getBrandSummaries(): BrandSummary[] {
  return getBrands().map(buildBrandSummary);
}

export function getAllPlanViews(): PlanView[] {
  return getBrands().flatMap((b) => getPlansByBrand(b.id).map((p) => toPlanView(p, b)));
}

export interface SpeedTestView {
  id: string;
  slug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  region: RegionCode;
  nodeName: string | null;
  testedAt: string;
  timeOfDay: SpeedTest["timeOfDay"];
  latencyMs: number | null;
  jitterMs: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  packetLossPct: number | null;
  testNetwork: string;
  testTool: string;
  clientApp: string | null;
  protocol: string | null;
  /** 测试地点（城市）；旧记录没有时为 null */
  testLocation: string | null;
  /** 测试用的宽带运营商；旧记录没有时为 null */
  isp: string | null;
  /** 采样次数；不清楚时为 null */
  sampleCount: number | null;
  evidenceCount: number;
  isExample: boolean;
}

export function toSpeedTestView(t: SpeedTest, brand: Pick<Brand, "name" | "slug">): SpeedTestView {
  return {
    id: t.id,
    slug: t.slug,
    brandId: t.brandId,
    brandName: brand.name,
    brandSlug: brand.slug,
    region: t.region,
    nodeName: t.nodeName ?? null,
    testedAt: t.testedAt,
    timeOfDay: t.timeOfDay,
    latencyMs: t.latencyMs,
    jitterMs: t.jitterMs,
    downloadMbps: t.downloadMbps,
    uploadMbps: t.uploadMbps,
    packetLossPct: t.packetLossPct,
    testNetwork: t.testNetwork,
    testTool: t.testTool,
    clientApp: t.clientApp ?? null,
    protocol: t.protocol ?? null,
    testLocation: t.testLocation ?? null,
    isp: t.isp ?? null,
    sampleCount: t.sampleCount ?? null,
    evidenceCount: t.evidence.length,
    isExample: !!t.isExample,
  };
}

export function getAllSpeedTestViews(): SpeedTestView[] {
  return getBrands().flatMap((b) => getSpeedTestsByBrand(b.id).map((t) => toSpeedTestView(t, b)));
}

/**
 * AI 与流媒体兼容性矩阵：每个已发布品牌一行。状态只由本站实测决定；
 * 品牌方提供的检测数据与品牌自述各自单独带出，不改变状态。
 */
export function getCompatRows(options: { includeExamples?: boolean } = {}): CompatRow[] {
  return getBrands({ includeExamples: options.includeExamples ?? false }).map((b) =>
    buildCompatRow(
      {
        id: b.id,
        name: b.name,
        slug: b.slug,
        claimedStreaming: b.officialClaims?.streaming ?? null,
        claimedAi: b.officialClaims?.ai ?? null,
      },
      getFieldTestsByBrand(b.id),
      getSpeedTestsByBrand(b.id),
    ),
  );
}

/** 品牌方或第三方提供的节点批量测速记录摘要（本站未复测），按品牌收录顺序排列 */
export function getExternalBatchSummaries(): ExternalBatchSummary[] {
  const brands = getBrands({ includeExamples: false });
  return buildExternalBatchSummaries(
    brands.flatMap((b) => getFieldTestsByBrand(b.id)),
    brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug })),
  );
}
