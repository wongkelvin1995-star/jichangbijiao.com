/**
 * 价格榜的纯计算：套餐类别归类、每个类别可用的排序方式、分类别排名。
 * 不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 *
 * 两条规则：
 *  1. 不同计费类别的套餐不放进同一个排名（月付不和年付比，周期套餐不和一次性流量包比）。
 *  2. 排序要用的值缺失（null）时，该套餐不参与排名，单独列出；缺失值不当成 0。
 */
import type { BillingCycle, PlanKind } from "./types";
import type { PlanView } from "./view-models";

/** 排名与并列先后读到的套餐字段（PlanView 的结构子集）：PlanView 与价格榜的 PriceBoardPlan 都能传入 */
export type RankablePlan = Pick<
  PlanView,
  "kind" | "price" | "monthlyEquivalent" | "costPerGB" | "totalTrafficGB" | "monthlyTrafficGB" | "brandOrder" | "brandName" | "name"
>;

/** 套餐类别的固定展示顺序 */
export const PLAN_KIND_ORDER: PlanKind[] = ["monthly", "quarterly", "semiannual", "annual", "multi_year", "one_time", "non_expiring"];

export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  monthly: "月付",
  quarterly: "季付",
  semiannual: "半年付",
  annual: "年付",
  multi_year: "两年付 / 三年付",
  one_time: "一次性（有有效期）",
  non_expiring: "不限时流量包",
};

/** 每个类别一句中性说明 */
export const PLAN_KIND_HINT: Record<PlanKind, string> = {
  monthly: "每月付款一次，流量按月重置。",
  quarterly: "一次付清三个月的费用，折算月价只是换算值。",
  semiannual: "一次付清半年的费用，折算月价只是换算值。",
  annual: "一次付清一年的费用，折算月价只是换算值。",
  multi_year: "一次付清两年或三年的费用，折算月价只是换算值。",
  one_time: "一次付款买一份流量，在有效期内用完。",
  non_expiring: "一次付款买一份流量，官方说明流量不过期，没有月均价。",
};

/**
 * 按计费周期与有效期归类：
 * 一次性套餐里，官方说明流量不过期（validityDays 为 "never"）的归为不限时流量包，其余归为一次性（有有效期）；
 * 两年付与三年付合并为一类；其他周期各自成类。
 */
export function planKindOf(p: { billingCycle: BillingCycle; validityDays?: number | "never" | null }): PlanKind {
  const cycle = p.billingCycle;
  switch (cycle) {
    case "one_time":
      return p.validityDays === "never" ? "non_expiring" : "one_time";
    case "biennial":
    case "triennial":
      return "multi_year";
    default:
      return cycle;
  }
}

/** 一次性类别（有有效期的一次性套餐、不限时流量包）：没有月均价，流量按总量算 */
export function isOneOffKind(kind: PlanKind): boolean {
  return kind === "one_time" || kind === "non_expiring";
}

export type PriceSort = "price-asc" | "monthly-asc" | "gb-asc" | "traffic-desc";

export const PRICE_SORT_LABEL: Record<PriceSort, string> = {
  "price-asc": "实际付款 从低到高",
  "monthly-asc": "折算月价 从低到高",
  "gb-asc": "每 GB 成本 从低到高",
  "traffic-desc": "流量 从多到少",
};

const PRICE_SORT_ORDER: PriceSort[] = ["price-asc", "monthly-asc", "gb-asc", "traffic-desc"];

/** 某个类别可用的排序方式；一次性类别没有折算月价。每次返回新数组 */
export function availablePriceSorts(kind: PlanKind): PriceSort[] {
  return isOneOffKind(kind) ? PRICE_SORT_ORDER.filter((s) => s !== "monthly-asc") : [...PRICE_SORT_ORDER];
}

/** 各类别的套餐数量；每个类别都有对应的键，没有套餐时为 0（这里的 0 是计数，不是缺失值） */
export function countPlansByKind(plans: Pick<PlanView, "kind">[]): Record<PlanKind, number> {
  const counts: Record<PlanKind, number> = {
    monthly: 0,
    quarterly: 0,
    semiannual: 0,
    annual: 0,
    multi_year: 0,
    one_time: 0,
    non_expiring: 0,
  };
  for (const p of plans) {
    if (Object.hasOwn(counts, p.kind)) counts[p.kind] += 1;
  }
  return counts;
}

/** 只有有限数字才算有读数；null、undefined、NaN 都按“暂无数据”处理 */
function known(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * 某种排序方式下用来比较的值；缺失时返回 null。
 * 流量：一次性类别看总流量，周期套餐看每月流量。
 */
export function planSortMetric(p: Omit<RankablePlan, "brandOrder" | "brandName" | "name">, sort: PriceSort): number | null {
  switch (sort) {
    case "price-asc":
      return known(p.price);
    case "monthly-asc":
      return known(p.monthlyEquivalent);
    case "gb-asc":
      return known(p.costPerGB);
    case "traffic-desc":
      return known(isOneOffKind(p.kind) ? p.totalTrafficGB : p.monthlyTrafficGB);
  }
}

export interface RankedPlan<P extends RankablePlan = PlanView> {
  plan: P;
  rank: number;
}

/** 可为空的数字升序比较，null 排最后 */
function compareNullsLast(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

/** 排序值相同时的先后：实际付款低的在前，再按品牌收录顺序（未设置的排最后）、品牌名、套餐名 */
function compareTies(a: RankablePlan, b: RankablePlan): number {
  return (
    a.price - b.price ||
    compareNullsLast(a.brandOrder, b.brandOrder) ||
    a.brandName.localeCompare(b.brandName, "zh-CN") ||
    a.name.localeCompare(b.name, "zh-CN")
  );
}

/**
 * 对某一个类别的套餐排名。
 *  - 只取 kind 相同的套餐，其他类别一律不参与。
 *  - 排序值为 null 的套餐放进 unranked，保持传入顺序，不参与排名。
 *    （对一次性类别使用“折算月价”排序时，所有套餐都没有这个值，会全部落在 unranked。）
 *  - 名次用标准竞争排名：排序值相同的并列同一名次，下一个名次跳过并列占掉的位置（1、1、3）。
 *  - 不改动传入的数组与套餐对象。
 */
export function rankPlans<P extends RankablePlan>(plans: P[], kind: PlanKind, sort: PriceSort): { ranked: RankedPlan<P>[]; unranked: P[] } {
  const measured: { plan: P; metric: number }[] = [];
  const unranked: P[] = [];
  for (const plan of plans) {
    if (plan.kind !== kind) continue;
    const metric = planSortMetric(plan, sort);
    if (metric === null) unranked.push(plan);
    else measured.push({ plan, metric });
  }

  const direction = sort === "traffic-desc" ? -1 : 1;
  measured.sort((a, b) => direction * (a.metric - b.metric) || compareTies(a.plan, b.plan));

  const ranked: RankedPlan<P>[] = [];
  measured.forEach((row, i) => {
    const tiedWithPrevious = i > 0 && measured[i - 1].metric === row.metric;
    ranked.push({ plan: row.plan, rank: tiedWithPrevious ? ranked[i - 1].rank : i + 1 });
  });

  return { ranked, unranked };
}
