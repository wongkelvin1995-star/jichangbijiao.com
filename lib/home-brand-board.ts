import type { BrandSummary, PlanView } from "./view-models";

/**
 * 首页「智能筛选」模块里七个品牌的价格对照数据。
 *
 * 全部从已录入的套餐记录现算，页面上不写死任何价格：
 *  - 月付：取该品牌月付套餐里实际支付价格最低的一档；每 GB 成本 = 月付价 ÷ 每月流量。
 *  - 年付：取年付套餐里实际支付价格最低的一档。年付是一次付清 12 个月，
 *    所以这里只给「实付金额」和流量口径，不提供折合月价，避免被读成月付价。
 *  - 一次性流量包：取价格最低的一档，每 GB 成本 = 包价 ÷ 总流量。
 *  - 任何一项缺数据都返回 null，页面显示「资料待核实」，不猜也不补。
 */

/** 对照表里的品牌与顺序。顺序只用于这张表，不影响 data/brands.json 里的 displayOrder */
export const BOARD_BRAND_SLUGS = [
  "lingdongyun",
  "muguang-jiasu",
  "breezenet",
  "feimaoyun",
  "flyv",
  "wavenet",
  "yinxingren",
] as const;

/** 流量口径：每月重置 / 周期内总量 / 一次性总量 */
export type TrafficBasis = "monthly_reset" | "per_cycle_total" | "one_time_total" | "unknown";

export interface BoardPlanCell {
  planName: string;
  /** 实际支付金额（不是折合月价） */
  price: number;
  trafficGB: number | null;
  basis: TrafficBasis;
  /** 每 GB 成本；无法计算为 null */
  costPerGB: number | null;
}

export interface BrandBoardRow {
  slug: string;
  name: string;
  nameEn: string | null;
  icon: BrandSummary["icon"];
  /** 月付里实付价格最低的一档 */
  monthly: BoardPlanCell | null;
  /** 年付里实付价格最低的一档 */
  annual: BoardPlanCell | null;
  /** 一次性流量包里价格最低的一档 */
  pack: BoardPlanCell | null;
  lineTypes: string[] | null;
  regionCount: number | null;
  deviceLimit: BrandSummary["deviceLimit"];
  subscriptionLabel: string | null;
  /** 该品牌套餐数据的最新核实日期 */
  verifiedAt: string | null;
  planCount: number;
}

function basisOf(plan: PlanView): TrafficBasis {
  if (plan.trafficGB === null) return "unknown";
  if (plan.trafficPeriod === "monthly") return "monthly_reset";
  if (plan.trafficPeriod === "per_cycle") return "per_cycle_total";
  return "one_time_total";
}

function toCell(plan: PlanView | null): BoardPlanCell | null {
  if (!plan) return null;
  return {
    planName: plan.name,
    price: plan.price,
    trafficGB: plan.trafficGB,
    basis: basisOf(plan),
    costPerGB: plan.costPerGB,
  };
}

/** 同一组里实付价格最低的一档；组为空返回 null */
function cheapest(plans: PlanView[]): PlanView | null {
  return plans.length ? plans.reduce((best, p) => (p.price < best.price ? p : best)) : null;
}

export function buildBrandBoard(summaries: BrandSummary[]): BrandBoardRow[] {
  const bySlug = new Map(summaries.map((b) => [b.slug, b]));
  const rows: BrandBoardRow[] = [];

  for (const slug of BOARD_BRAND_SLUGS) {
    const b = bySlug.get(slug);
    // 品牌被下线或转为草稿时就跳过，不留空行，也不去别处找替补
    if (!b) continue;

    const plans = b.plans;
    const monthly = cheapest(plans.filter((p) => p.billingCycle === "monthly"));
    const annual = cheapest(plans.filter((p) => p.billingCycle === "annual"));
    const pack = cheapest(plans.filter((p) => p.billingCycle === "one_time"));
    const verifiedDates = plans.map((p) => p.verifiedAt).filter((d): d is string => !!d).sort();

    rows.push({
      slug: b.slug,
      name: b.name,
      nameEn: b.nameEn,
      icon: b.icon,
      monthly: toCell(monthly),
      annual: toCell(annual),
      pack: toCell(pack),
      lineTypes: b.lineTypes,
      regionCount: b.regions?.length ?? null,
      deviceLimit: b.deviceLimit,
      subscriptionLabel: b.subscriptionLabel,
      verifiedAt: verifiedDates.at(-1) ?? b.verifiedAt,
      planCount: b.planCount,
    });
  }

  return rows;
}

/** 对照表的口径说明里用到的汇总数字，同样现算 */
export function summarizeBoard(rows: BrandBoardRow[]) {
  const monthlyPrices = rows.map((r) => r.monthly?.price).filter((v): v is number => v !== undefined && v !== null);
  const monthlyCosts = rows.map((r) => r.monthly?.costPerGB).filter((v): v is number => v !== undefined && v !== null);
  const dates = rows.map((r) => r.verifiedAt).filter((d): d is string => !!d).sort();
  return {
    brands: rows.length,
    minMonthlyPrice: monthlyPrices.length ? Math.min(...monthlyPrices) : null,
    maxMonthlyPrice: monthlyPrices.length ? Math.max(...monthlyPrices) : null,
    minCostPerGB: monthlyCosts.length ? Math.min(...monthlyCosts) : null,
    maxCostPerGB: monthlyCosts.length ? Math.max(...monthlyCosts) : null,
    latestVerifiedAt: dates.at(-1) ?? null,
    totalPlans: rows.reduce((n, r) => n + r.planCount, 0),
  };
}
