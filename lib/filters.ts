import type { BillingCycle, ClientPlatform, RegionCode } from "./types";
import type { BrandSummary, PlanView } from "./view-models";

/**
 * 首页智能筛选的纯函数逻辑（可单元测试；UI 在 components/home/FilterSystem.tsx）。
 *
 * 套餐层面的条件——月均预算、每月流量、每 GB 成本、购买周期——要由同一个套餐同时满足才算匹配
 * （2026-11-18 站长决定）。原来各条件分别对照品牌的全部套餐，会把便宜的小套餐、别的周期的大流量套餐
 * 和年付才有的单价拼成一个「又便宜又大又划算」的结果：例如选「月付」加「每 GB ≤ ¥0.10」，
 * 会匹配到只有年付才拿得到这个单价的品牌。品牌浏览页的高级筛选（lib/explorer.ts）一直是同一个原则。
 */

/**
 * 筛选与排序实际读到的套餐字段（审计 PF-01）：首页按需从 /api/filter-plans.json 载入的就是这 11 个字段。
 * PlanView 是它的超集，单元测试与其他调用方传 PlanView 也照常可用。
 */
export type FilterPlan = Pick<
  PlanView,
  "id" | "name" | "billingCycle" | "billingLabel" | "price" | "currency" | "months" | "monthlyEquivalent" | "monthlyTrafficGB" | "totalTrafficGB" | "costPerGB"
>;

/** 筛选与排序实际读到的品牌字段；BrandSummary 是它的超集 */
export interface FilterableBrand<P extends FilterPlan = FilterPlan> {
  id: string;
  name: string;
  displayOrder: number | null;
  regions: RegionCode[] | null;
  clientPlatforms: ClientPlatform[] | null;
  deviceLimit: number | "unlimited" | null;
  speed: { count: number };
  lowestMonthly: { value: number } | null;
  maxMonthlyTrafficGB: number | null;
  lowestCostPerGB: { value: number } | null;
  plans: P[];
}

/**
 * 首页筛选卡片传给浏览器的品牌字段（由 lib/home-compare-views.ts 的 toFilterBrandCard 在服务端生成）。
 * 不含套餐：套餐层面的条件生效时才去载入（components/home/useFilterPlans.ts）。
 * lowestCostPerGBNote 在服务端用全部套餐现算好，卡片照样写出「年付，一次付 ¥…（N 个月）」，不把长周期单价读成按月付款。
 */
export interface FilterBrandCard extends Omit<FilterableBrand, "plans" | "speed" | "lowestMonthly"> {
  slug: string;
  nameEn: string | null;
  icon: BrandSummary["icon"];
  isExample: boolean;
  sponsored: boolean;
  dataStatus: BrandSummary["dataStatus"];
  updatedAt: string;
  card: BrandSummary["card"];
  lowestMonthly: { value: number; billingLabel: string; price: number } | null;
  lowestCostPerGBNote: string | null;
  speed: { count: number; avgLatencyMs: number | null; regionCount: number };
}

export type SortKey = "default" | "price-asc" | "price-desc" | "traffic-desc" | "traffic-asc" | "gb-asc";

export interface Filters {
  budget: number | null; // 月均预算上限
  minTraffic: number | null; // 每月流量下限 GB
  maxCostPerGB: number | null;
  cycle: BillingCycle | "";
  regions: RegionCode[];
  platforms: ClientPlatform[];
  minDevices: number | "unlimited" | null;
  requireTests: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  budget: null,
  minTraffic: null,
  maxCostPerGB: null,
  cycle: "",
  regions: [],
  platforms: [],
  minDevices: null,
  requireTests: false,
};

export function countActiveFilters(f: Filters): number {
  return (
    (f.budget !== null ? 1 : 0) +
    (f.minTraffic !== null ? 1 : 0) +
    (f.maxCostPerGB !== null ? 1 : 0) +
    (f.cycle ? 1 : 0) +
    f.regions.length +
    f.platforms.length +
    (f.minDevices !== null ? 1 : 0) +
    (f.requireTests ? 1 : 0)
  );
}

/** 单个条件对一个品牌的判定：符合 / 明确不符合 / 资料缺失、无法判断 */
type Verdict = "pass" | "fail" | "missing";

function deviceVerdict(limit: FilterableBrand["deviceLimit"], min: Filters["minDevices"]): Verdict {
  if (min === null) return "pass";
  if (limit === null) return "missing";
  if (min === "unlimited") return limit === "unlimited" ? "pass" : "fail";
  if (limit === "unlimited") return "pass";
  return limit >= min ? "pass" : "fail";
}

/** 所选项必须全部包含；品牌这一项资料为 null 时无法判断 */
function includesAll<T>(selected: T[], available: T[] | null): Verdict {
  if (selected.length === 0) return "pass";
  if (!Array.isArray(available)) return "missing";
  return selected.every((v) => available.includes(v)) ? "pass" : "fail";
}

/** 是否有套餐层面的条件（月均预算、每月流量、每 GB 成本、购买周期） */
export function isPlanLevelActive(f: Filters): boolean {
  return f.budget !== null || f.minTraffic !== null || f.maxCostPerGB !== null || f.cycle !== "";
}

/**
 * 该品牌里同时满足全部套餐条件的套餐（同一个套餐要满足所有生效的条件）。
 *
 * 口径：
 *  - 月均预算看套餐的月均价（年付等长周期按月折算），每月流量看套餐的每月流量；
 *    一次性流量包没有这两个数，按这两项筛选时不参与比较；
 *  - 每 GB 成本看套餐自己的每 GB 成本，一次性流量包也有；
 *  - 购买周期看套餐自己的付款周期。
 *
 * missing 为 true 表示没有数据可比、无法判断，而不是不符合。只在有数值条件时出现：
 *  - 该品牌一条套餐资料都没有；
 *  - 没选购买周期、按月均预算或每月流量筛选，而该品牌只有一次性流量包（没有可比的月度数字）；
 *  - 某个生效的数值条件，在候选套餐里没有任何一条有对应的数据（例如流量都未核实）。
 * 选了购买周期而品牌没有这个周期的套餐，或者选了「一次性」又按月均预算、每月流量筛选，属于正常的不符合。
 * 没有任何套餐条件时返回全部套餐。
 */
export function matchingPlans<P extends FilterPlan>(b: FilterableBrand<P>, f: Filters): { plans: P[]; missing: boolean } {
  const budgetOn = f.budget !== null;
  const trafficOn = f.minTraffic !== null;
  const costOn = f.maxCostPerGB !== null;
  const numericOn = budgetOn || trafficOn || costOn;
  if (!numericOn && f.cycle === "") return { plans: [...b.plans], missing: false };
  if (b.plans.length === 0) return { plans: [], missing: numericOn };

  const byCycle = f.cycle === "" ? b.plans : b.plans.filter((p) => p.billingCycle === f.cycle);
  // 月均价与每月流量只有周期套餐才有
  const candidates = budgetOn || trafficOn ? byCycle.filter((p) => p.months !== null) : byCycle;
  if (candidates.length === 0) return { plans: [], missing: f.cycle === "" };

  const missing =
    (budgetOn && candidates.every((p) => p.monthlyEquivalent === null)) ||
    (trafficOn && candidates.every((p) => p.monthlyTrafficGB === null)) ||
    (costOn && candidates.every((p) => p.costPerGB === null));
  if (missing) return { plans: [], missing: true };

  const plans = candidates.filter(
    (p) =>
      (!budgetOn || (p.monthlyEquivalent !== null && p.monthlyEquivalent <= (f.budget as number))) &&
      (!trafficOn || (p.monthlyTrafficGB !== null && p.monthlyTrafficGB >= (f.minTraffic as number))) &&
      (!costOn || (p.costPerGB !== null && p.costPerGB <= (f.maxCostPerGB as number))),
  );
  return { plans, missing: false };
}

/**
 * 卡片上代表「符合条件」的那个套餐：付款最少的一个（实际付款金额最低；同价时每 GB 成本低的在前，再按 id）。
 * 它回答的是「满足这些条件，最少要付多少钱」。
 */
export function cheapestMatch<P extends FilterPlan>(plans: P[]): P | null {
  if (!plans.length) return null;
  return [...plans].sort(
    (a, b) => a.price - b.price || (a.costPerGB ?? Infinity) - (b.costPerGB ?? Infinity) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )[0];
}

export interface FilterResult<B extends FilterableBrand = FilterableBrand> {
  results: B[];
  /** 没有任何条件明确不符合、只因所需资料缺失而无法判断的品牌数；每个品牌最多计一次 */
  excludedForMissing: number;
  /** 有套餐条件时，结果里每个品牌符合条件的套餐（键为品牌 id）；没有套餐条件时为空对象 */
  matched: Record<string, FilterPlan[]>;
}

/**
 * 判定顺序与条件先后无关：
 *  - 只要有一个条件明确不符合，就是普通的不匹配，不计入 excludedForMissing；
 *  - 没有明确不符合、但有条件因资料缺失无法判断的（字段为「暂无可核实数据」），排除并计入 excludedForMissing，
 *    避免用猜测值误导用户；
 *  - 其余进入结果。
 */
export function applyFilters<B extends FilterableBrand>(brands: B[], f: Filters): FilterResult<B> {
  const planLevel = isPlanLevelActive(f);
  const matched: Record<string, FilterPlan[]> = {};
  let excludedForMissing = 0;
  const results = brands.filter((b) => {
    const plan = planLevel ? matchingPlans(b, f) : null;
    const verdicts: Verdict[] = [
      plan === null ? "pass" : plan.missing ? "missing" : plan.plans.length ? "pass" : "fail",
      includesAll(f.regions, b.regions),
      includesAll(f.platforms, b.clientPlatforms),
      deviceVerdict(b.deviceLimit, f.minDevices),
      !f.requireTests || b.speed.count > 0 ? "pass" : "fail",
    ];
    if (verdicts.includes("fail")) return false;
    if (verdicts.includes("missing")) {
      excludedForMissing++;
      return false;
    }
    if (plan) matched[b.id] = plan.plans;
    return true;
  });
  return { results, excludedForMissing, matched };
}

/* ---------- 排序口径与卡片上的「代表套餐」 ---------- */

/** 套餐在价格排序里的数：周期套餐用月均价；一次性流量包没有月均价，用实际付款金额 */
export function planSortPrice(p: FilterPlan): number | null {
  return p.months === null ? p.price : p.monthlyEquivalent;
}

/** 套餐在流量排序里的数：周期套餐用每月流量；一次性流量包没有每月流量，用总流量 */
export function planSortTraffic(p: FilterPlan): number | null {
  return p.months === null ? p.totalTrafficGB : p.monthlyTrafficGB;
}

/**
 * 价格、流量排序只在同一种口径里比：品牌符合条件的套餐里有周期套餐，就只看周期套餐（月均价、每月流量）；
 * 全是一次性流量包时（选了「一次性」）才看流量包（实际付款金额、总流量）。不把月均价和一次性付款混在一起比。
 */
function samePool<P extends FilterPlan>(plans: P[]): P[] {
  const periodic = plans.filter((p) => p.months !== null);
  return periodic.length ? periodic : plans;
}

/** 按 key 取最小（或最大）的那个套餐；key 为 null 的不参与。都没有数据时退回付款最少的那个 */
function pickBy<P extends FilterPlan>(plans: P[], key: (p: P) => number | null, want: "min" | "max"): P | null {
  const withKey = plans.filter((p) => key(p) !== null);
  if (!withKey.length) return cheapestMatch(plans);
  const sign = want === "min" ? 1 : -1;
  return [...withKey].sort(
    (a, b) => sign * ((key(a) as number) - (key(b) as number)) || a.price - b.price || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )[0];
}

/**
 * 卡片上代表这个品牌的那个符合条件的套餐。按当前排序选，所以排序依据就是卡片上写出来的这个套餐：
 *  - 月均价格排序：月均价最低的（一次性流量包按实际付款金额）；
 *  - 流量排序：每月流量最大的（一次性流量包按总流量）；
 *  - 每 GB 成本排序：每 GB 成本最低的；
 *  - 默认顺序：付款最少的（cheapestMatch）。
 */
export function representativePlan<P extends FilterPlan>(plans: P[], sort: SortKey): P | null {
  if (!plans.length) return null;
  switch (sort) {
    case "price-asc":
    case "price-desc":
      return pickBy(samePool(plans), planSortPrice, "min");
    case "traffic-desc":
    case "traffic-asc":
      return pickBy(samePool(plans), planSortTraffic, "max");
    case "gb-asc":
      return pickBy(plans, (p) => p.costPerGB, "min");
    default:
      return cheapestMatch(plans);
  }
}

/** 这个排序在代表套餐上读哪个数 */
function sortMetric(p: FilterPlan | null, sort: SortKey): number | null {
  if (!p) return null;
  if (sort === "price-asc" || sort === "price-desc") return planSortPrice(p);
  if (sort === "traffic-desc" || sort === "traffic-asc") return planSortTraffic(p);
  if (sort === "gb-asc") return p.costPerGB;
  return null;
}

/**
 * 排序。有套餐条件时（传入 matched），每个品牌按它的代表套餐（representativePlan）排，
 * 也就是卡片上写出来的那个套餐；没有套餐条件时按品牌全部套餐里的最低月均、最大月流量、最低每 GB 成本。
 * 缺数据的品牌排在最后。
 */
export function sortBrands<B extends FilterableBrand>(list: B[], sort: SortKey, matched: Record<string, FilterPlan[]> = {}): B[] {
  const arr = [...list];
  const num = (v: number | null | undefined, fallback: number) => (v === null || v === undefined ? fallback : v);
  const plansOf = (b: B) => matched[b.id];
  const metric = (b: B) => sortMetric(representativePlan(plansOf(b), sort), sort);
  const monthly = (b: B) => (plansOf(b) ? metric(b) : (b.lowestMonthly?.value ?? null));
  const traffic = (b: B) => (plansOf(b) ? metric(b) : b.maxMonthlyTrafficGB);
  const perGB = (b: B) => (plansOf(b) ? metric(b) : (b.lowestCostPerGB?.value ?? null));
  switch (sort) {
    case "price-asc":
      return arr.sort((a, b) => num(monthly(a), Infinity) - num(monthly(b), Infinity));
    case "price-desc":
      return arr.sort((a, b) => num(monthly(b), -Infinity) - num(monthly(a), -Infinity));
    case "traffic-desc":
      return arr.sort((a, b) => num(traffic(b), -Infinity) - num(traffic(a), -Infinity));
    case "traffic-asc":
      return arr.sort((a, b) => num(traffic(a), Infinity) - num(traffic(b), Infinity));
    case "gb-asc":
      return arr.sort((a, b) => num(perGB(a), Infinity) - num(perGB(b), Infinity));
    default:
      // 默认按平台收录顺序（displayOrder），未设置的排最后，再按名称
      return arr.sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity) || a.name.localeCompare(b.name, "zh-CN"));
  }
}
