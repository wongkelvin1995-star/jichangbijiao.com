import { computePlanEconomics } from "./pricing";
import type { Brand, Plan, SpeedTest } from "./types";

/**
 * 评分模型 v1（公开于 /methodology/）。
 *
 * 权重：实测稳定性 25%、实测速度和延迟 25%、套餐性价比 20%、客户端兼容与易用性 15%、服务与支持 15%。
 *
 * 门槛：五个维度全部满足数据完整度要求，才输出综合分；否则只展示各维度的数据完整度，不输出分数。
 * 评分只依赖数据文件，不读取 sponsored / purchaseUrl 等商业字段，确保商业合作不影响评分。
 */

export const SCORE_WEIGHTS = {
  stability: 0.25,
  speed: 0.25,
  value: 0.2,
  clients: 0.15,
  support: 0.15,
} as const;

export type ScoreDimension = keyof typeof SCORE_WEIGHTS;

export const DIMENSION_LABEL: Record<ScoreDimension, string> = {
  stability: "实测稳定性",
  speed: "实测速度和延迟",
  value: "套餐性价比",
  clients: "客户端兼容与易用性",
  support: "服务与支持",
};

/** 数据完整度门槛（可在 methodology 页面公开） */
export const SCORE_REQUIREMENTS = {
  /** 稳定性：至少 N 条晚高峰测速、覆盖至少 M 个地区、且在最近 D 天内 */
  stability: { minPeakTests: 6, minRegions: 2, windowDays: 90 },
  /** 速度：至少 N 条测速（任意时段）、覆盖至少 M 个地区 */
  speed: { minTests: 6, minRegions: 2, windowDays: 90 },
  /** 性价比：至少 1 个已核实且可换算每 GB 成本的套餐 */
  value: { minVerifiedPlans: 1 },
  clients: { requiresAssessment: true },
  support: { requiresAssessment: true },
} as const;

/**
 * 实测维度的计分口径。这是站点层面的决定，不是某个品牌的资料状态。
 *
 * 站长 2026-11-17 说明：全部品牌资料已核实，但本站暂不提供实测截图。
 * 所以「实测稳定性」「实测速度和延迟」两个维度暂不计分——页面上要写成这条口径，
 * 而不是写成「晚高峰测速 0/6 条」那样的进度，免得读成是品牌的资料没补齐。
 *
 * 这里只改「数据不足时页面怎么说」，计分公式、权重和门槛一个都没动：
 *  - 没有实测就没有这两项的分数，综合分照旧不输出，不会用别的数据顶替；
 *  - 某个品牌一旦有了本站公开的测速记录，说明文字自动回到门槛进度；
 *  - 以后恢复公开实测，把 paused 改成 false 即可。
 */
export interface FieldTestPolicy {
  paused: boolean;
  since: string;
  /** 页面上统一使用的一句话 */
  statement: string;
  /** 维度说明里用的短句 */
  completeness: string;
}

export const FIELD_TEST_POLICY: FieldTestPolicy = {
  paused: true,
  since: "2026-11-17",
  statement: "本站暂不提供实测截图",
  completeness: "本站暂不提供实测截图，这一项暂不计分",
};

/** 依赖本站实测的两个维度 */
export const FIELD_TEST_DIMENSIONS: readonly ScoreDimension[] = ["stability", "speed"];

export interface DimensionResult {
  dimension: ScoreDimension;
  label: string;
  weight: number;
  /** 0–100；数据不足为 null */
  score: number | null;
  /** 数据完整度说明 */
  completeness: string;
  sufficient: boolean;
  /** 因站点口径（暂不提供实测）而不计分，不是这个品牌的资料不足；见 FIELD_TEST_POLICY */
  paused: boolean;
  evidence: string[];
}

export interface BrandScore {
  brandId: string;
  /** 0–100；任一维度不足则 null */
  overall: number | null;
  dimensions: DimensionResult[];
  computedAt: string;
  modelVersion: string;
}

export const SCORE_MODEL_VERSION = "v1.0 (2026-11)";

function daysBetween(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / 86_400_000;
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, n));
}

function withinWindow(tests: SpeedTest[], windowDays: number, now: Date): SpeedTest[] {
  return tests.filter((t) => daysBetween(new Date(t.testedAt), now) <= windowDays);
}

/**
 * 实测维度数据不足时的说明文字。
 * 口径暂停、而且这个品牌确实一条本站公开测速都没有 → 写站点口径；
 * 只要有过公开记录（不够门槛，或者已经超出统计窗口）→ 照旧写门槛进度，不拿口径盖住已有的数据。
 * @param publishedCount 该品牌全部已公开的本站测速条数，不按时间窗口筛
 */
function insufficientFieldTest(progress: string, publishedCount: number, policy: FieldTestPolicy): { paused: boolean; completeness: string } {
  const paused = policy.paused && publishedCount === 0;
  return { paused, completeness: paused ? policy.completeness : progress };
}

/** 稳定性：丢包率、抖动与晚高峰下载速度的保留率 */
function scoreStability(tests: SpeedTest[], now: Date, policy: FieldTestPolicy, otherSiteTests: number): DimensionResult {
  const req = SCORE_REQUIREMENTS.stability;
  const published = tests.filter((t) => t.status === "published");
  const recent = withinWindow(published, req.windowDays, now);
  const peak = recent.filter((t) => t.timeOfDay === "peak");
  const regions = new Set(peak.map((t) => t.region));
  const sufficient = peak.length >= req.minPeakTests && regions.size >= req.minRegions;
  const base: Omit<DimensionResult, "score" | "completeness"> = {
    dimension: "stability",
    label: DIMENSION_LABEL.stability,
    weight: SCORE_WEIGHTS.stability,
    sufficient,
    paused: false,
    evidence: peak.map((t) => t.id),
  };
  const completeness = `最近 ${req.windowDays} 天晚高峰测速 ${peak.length}/${req.minPeakTests} 条，地区 ${regions.size}/${req.minRegions} 个`;
  if (!sufficient) return { ...base, score: null, ...insufficientFieldTest(completeness, published.length + otherSiteTests, policy) };

  const loss = avg(peak.map((t) => t.packetLossPct));
  const jitter = avg(peak.map((t) => t.jitterMs));
  const offPeak = recent.filter((t) => t.timeOfDay === "off_peak");
  const peakDown = avg(peak.map((t) => t.downloadMbps));
  const offDown = avg(offPeak.map((t) => t.downloadMbps));
  // 丢包：0% → 100 分，5% → 0 分
  const lossScore = loss === null ? null : clamp(100 - loss * 20);
  // 抖动：0ms → 100 分，50ms → 0 分
  const jitterScore = jitter === null ? null : clamp(100 - jitter * 2);
  // 晚高峰保留率：晚高峰/非高峰下载速度比值，≥90% 满分
  const retention = peakDown !== null && offDown !== null && offDown > 0 ? clamp((peakDown / offDown) * 100 / 0.9) : null;
  const parts = [lossScore, jitterScore, retention].filter((x): x is number => x !== null);
  const score = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
  return { ...base, score, completeness, sufficient: score !== null };
}

/** 速度：下载速度与延迟 */
function scoreSpeed(tests: SpeedTest[], now: Date, policy: FieldTestPolicy, otherSiteTests: number): DimensionResult {
  const req = SCORE_REQUIREMENTS.speed;
  const published = tests.filter((t) => t.status === "published");
  const recent = withinWindow(published, req.windowDays, now);
  const regions = new Set(recent.map((t) => t.region));
  const sufficient = recent.length >= req.minTests && regions.size >= req.minRegions;
  const base: Omit<DimensionResult, "score" | "completeness"> = {
    dimension: "speed",
    label: DIMENSION_LABEL.speed,
    weight: SCORE_WEIGHTS.speed,
    sufficient,
    paused: false,
    evidence: recent.map((t) => t.id),
  };
  const completeness = `最近 ${req.windowDays} 天测速 ${recent.length}/${req.minTests} 条，地区 ${regions.size}/${req.minRegions} 个`;
  if (!sufficient) return { ...base, score: null, ...insufficientFieldTest(completeness, published.length + otherSiteTests, policy) };
  const down = avg(recent.map((t) => t.downloadMbps));
  const latency = avg(recent.map((t) => t.latencyMs));
  // 下载：≥300 Mbps 满分（线性）
  const downScore = down === null ? null : clamp((down / 300) * 100);
  // 延迟：≤40ms 满分，≥300ms 0 分
  const latencyScore = latency === null ? null : clamp(100 - ((latency - 40) / 260) * 100);
  const parts = [downScore, latencyScore].filter((x): x is number => x !== null);
  const score = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
  return { ...base, score, completeness, sufficient: score !== null };
}

/** 性价比：品牌最低每 GB 成本相对于全站已核实套餐中位数 */
function scoreValue(plans: Plan[], allVerifiedPlans: Plan[]): DimensionResult {
  const verified = plans.filter((p) => p.dataStatus === "verified");
  const withCost = verified
    .map((p) => computePlanEconomics(p).costPerGB)
    .filter((c): c is number => c !== null && c > 0);
  const sufficient = withCost.length >= SCORE_REQUIREMENTS.value.minVerifiedPlans;
  const base: Omit<DimensionResult, "score" | "completeness"> = {
    dimension: "value",
    label: DIMENSION_LABEL.value,
    weight: SCORE_WEIGHTS.value,
    sufficient,
    paused: false,
    evidence: verified.map((p) => p.id),
  };
  const min = SCORE_REQUIREMENTS.value.minVerifiedPlans;
  // 达标后写成「N 个（门槛 M 个）」；原来的「29/1 个」读起来像 29 个里只有 1 个
  const completeness = sufficient ? `已核实且可计算每 GB 成本的套餐 ${withCost.length} 个（门槛 ${min} 个）` : `已核实且可计算每 GB 成本的套餐 ${withCost.length}/${min} 个`;
  if (!sufficient) return { ...base, score: null, completeness };
  const best = Math.min(...withCost);
  const marketCosts = allVerifiedPlans
    .map((p) => computePlanEconomics(p).costPerGB)
    .filter((c): c is number => c !== null && c > 0)
    .sort((a, b) => a - b);
  const median = marketCosts.length ? marketCosts[Math.floor(marketCosts.length / 2)] : best;
  // 等于中位数 → 60 分；为中位数一半 → 100 分；为中位数两倍 → 20 分（对数刻度）
  const ratio = best / median;
  const score = Math.round(clamp(60 - Math.log2(ratio) * 40));
  return { ...base, score, completeness };
}

function scoreAssessment(dimension: "clients" | "support", brand: Brand): DimensionResult {
  const assessment = brand.assessments?.[dimension] ?? null;
  const sufficient = !!assessment;
  return {
    dimension,
    label: DIMENSION_LABEL[dimension],
    weight: SCORE_WEIGHTS[dimension],
    score: assessment ? Math.round(clamp(assessment.score)) : null,
    completeness: assessment ? `编辑评估于 ${assessment.assessedAt}` : "尚无编辑评估",
    sufficient,
    paused: false,
    evidence: assessment?.sourceIds ?? [],
  };
}

export function computeBrandScore(
  brand: Brand,
  plans: Plan[],
  tests: SpeedTest[],
  allVerifiedPlans: Plan[],
  now: Date = new Date(),
  /** 实测维度的计分口径；测试里可以传入别的值来覆盖两种状态 */
  policy: FieldTestPolicy = FIELD_TEST_POLICY,
  /**
   * 该品牌已公开的、本站自己做的其他实测记录数（节点延迟、连通性等，不含测速）。
   * 只用来决定「数据不足」时的说法：本站只要为这个品牌做过任何实测，就不写口径、照旧写门槛进度，
   * 与 lib/statuses.ts 里「本站测速」那一项用同一个条件。它不进入任何分数。
   */
  otherSiteTests = 0,
): BrandScore {
  const dimensions: DimensionResult[] = [
    scoreStability(tests, now, policy, otherSiteTests),
    scoreSpeed(tests, now, policy, otherSiteTests),
    scoreValue(plans, allVerifiedPlans),
    scoreAssessment("clients", brand),
    scoreAssessment("support", brand),
  ];
  const allSufficient = dimensions.every((d) => d.sufficient && d.score !== null);
  const overall = allSufficient
    ? Math.round(dimensions.reduce((sum, d) => sum + (d.score as number) * d.weight, 0))
    : null;
  return {
    brandId: brand.id,
    overall,
    dimensions,
    computedAt: now.toISOString(),
    modelVersion: SCORE_MODEL_VERSION,
  };
}

function avg(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}
