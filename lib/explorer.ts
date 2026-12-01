/**
 * 排行榜与品牌索引页的高级搜索、筛选与排序。
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用；首页的智能筛选仍用 lib/filters.ts。
 *
 * 三条规则：
 *  1. 缺失值是 null，不是 0：没有数据的套餐不算满足条件，没有数据的品牌不进入数值排序。
 *  2. 价格、流量、每 GB 成本、套餐类别要落在同一个套餐上才算匹配，
 *     不把便宜的小套餐和贵的大套餐拼成一个“又便宜又大”的结果。
 *  3. 一次性套餐（有有效期的一次性套餐、不限时流量包）没有月均价，不和周期套餐的月均价、每月流量混在一起比。
 */
import type { BrandStatuses, BrandTagId, ClientPlatform, PlanKind, RegionCode } from "./types";
import type { BrandSummary, PlanView } from "./view-models";

/** 筛选与排序读到的套餐字段（PlanView 的结构子集） */
export type ExplorerPlanInput = Pick<PlanView, "kind" | "price" | "monthlyEquivalent" | "monthlyTrafficGB" | "totalTrafficGB" | "costPerGB">;

/**
 * 搜索、筛选与排序读到的品牌字段（BrandSummary 的结构子集；完整的 BrandSummary 与品牌百科的 ExplorerBrand 都能传入）。
 * 下面的函数都是泛型：传进来什么类型的品牌，结果里就是同一个类型，不会把精简过的品牌说成完整的 BrandSummary。
 */
export interface ExplorerBrandInput {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  aliases: string[];
  displayOrder: number | null;
  updatedAt: string;
  regions: RegionCode[] | null;
  clientPlatforms: ClientPlatform[] | null;
  tags: BrandTagId[];
  plans: ExplorerPlanInput[];
  lowestMonthlyPlan: { price: number } | null;
  lowestCostPerGB: { value: number } | null;
  maxMonthlyTrafficGB: number | null;
  score: { overall: number | null };
  speed: { count: number };
  fieldTests: { site: number; external: number };
  statuses: BrandStatuses;
  /** 只看有没有已发布的深度评测 */
  review: { title: string } | null;
}

export type ExplorerSortKey = "default" | "score-desc" | "monthly-asc" | "gb-asc" | "traffic-desc" | "updated-desc";

/** metricLabel：该排序所用指标的名称；默认顺序与“最近数据更新”没有数值指标，为 null */
export const EXPLORER_SORT_OPTIONS: { key: ExplorerSortKey; label: string; metricLabel: string | null }[] = [
  { key: "default", label: "默认（收录顺序）", metricLabel: null },
  { key: "score-desc", label: "综合得分 从高到低", metricLabel: "综合得分" },
  { key: "monthly-asc", label: "月付价格 从低到高", metricLabel: "月付套餐价格" },
  { key: "gb-asc", label: "每 GB 成本 从低到高", metricLabel: "每 GB 成本" },
  { key: "traffic-desc", label: "流量 从高到低", metricLabel: "每月流量" },
  { key: "updated-desc", label: "最近数据更新", metricLabel: null },
];

export type StatusFilter =
  | ""
  | "plans_verified"
  | "profile_complete"
  | "speed_done"
  | "score_qualified"
  | "has_site_tests"
  | "has_external_tests"
  | "has_review";

export const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "不限" },
  { value: "plans_verified", label: "套餐已全部核验" },
  { value: "profile_complete", label: "品牌资料完整" },
  { value: "speed_done", label: "本站测速已完成" },
  { value: "score_qualified", label: "综合评分已达标" },
  { value: "has_site_tests", label: "有本站实测记录" },
  { value: "has_external_tests", label: "有外部测速数据" },
  { value: "has_review", label: "有深度评测文章" },
];

/**
 * 筛选条件。数值条件没填时是 null；0 是一个真实的边界（上限填 0 只匹配 ¥0 的套餐），
 * 输入框为空时要传 null，不要转成 0。
 */
export interface ExplorerFilters {
  /** 搜索词：匹配中文名、英文名、别名与 slug */
  query: string;
  /** 价格范围：周期套餐按月均价，选了一次性类别时按实际付款金额 */
  priceMin: number | null;
  priceMax: number | null;
  /** 流量范围（GB）：周期套餐按每月流量，选了一次性类别时按总流量 */
  trafficMin: number | null;
  trafficMax: number | null;
  maxCostPerGB: number | null;
  /** 套餐类别；空字符串表示不限 */
  planKind: PlanKind | "";
  /** 所选地区、平台必须全部包含 */
  regions: RegionCode[];
  platforms: ClientPlatform[];
  tag: BrandTagId | "";
  status: StatusFilter;
}

export const DEFAULT_EXPLORER_FILTERS: ExplorerFilters = {
  query: "",
  priceMin: null,
  priceMax: null,
  trafficMin: null,
  trafficMax: null,
  maxCostPerGB: null,
  planKind: "",
  regions: [],
  platforms: [],
  tag: "",
  status: "",
};

/* ---------- 搜索 ---------- */

/** 搜索词归一化：NFKC（全角字母数字转半角等）、转小写、去掉全部空白 */
export function normalizeQuery(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** 搜索词为空时全部匹配；否则在名称、英文名、每个别名与 slug 里做子串匹配（两边都先归一化） */
export function matchesQuery(b: Pick<BrandSummary, "name" | "nameEn" | "aliases" | "slug">, query: string): boolean {
  const q = normalizeQuery(query);
  if (q === "") return true;
  return [b.name, b.nameEn, ...b.aliases, b.slug].some((field) => typeof field === "string" && normalizeQuery(field).includes(q));
}

/* ---------- 数值的有无 ---------- */

/** 数值条件是否生效：null 表示没填；NaN 等无效数字同样按没填处理，不拿来比较 */
function isBound(v: number | null): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** 只有有限数字才算有数据；null、undefined、NaN 都按“暂无数据”处理，0 是数据 */
function known(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/* ---------- 条件计数 ---------- */

/** 已生效的条件数：搜索词 1，每个数值边界 1，套餐类别 1，每个地区 1，每个平台 1，标签 1，状态 1 */
export function countActiveExplorerFilters(f: ExplorerFilters): number {
  return (
    (normalizeQuery(f.query) !== "" ? 1 : 0) +
    [f.priceMin, f.priceMax, f.trafficMin, f.trafficMax, f.maxCostPerGB].filter(isBound).length +
    (f.planKind !== "" ? 1 : 0) +
    f.regions.length +
    f.platforms.length +
    (f.tag !== "" ? 1 : 0) +
    (f.status !== "" ? 1 : 0)
  );
}

/** 是否有套餐层面的条件（价格、流量、每 GB 成本、套餐类别） */
export function isPlanLevelActive(f: ExplorerFilters): boolean {
  return (
    isBound(f.priceMin) || isBound(f.priceMax) || isBound(f.trafficMin) || isBound(f.trafficMax) || isBound(f.maxCostPerGB) || f.planKind !== ""
  );
}

/* ---------- 套餐层面的匹配 ---------- */

/** 一次性类别：有有效期的一次性套餐、不限时流量包 */
function isOneOff(kind: PlanKind | ""): boolean {
  return kind === "one_time" || kind === "non_expiring";
}

/**
 * 套餐在当前类别口径下用来比较的价格：
 *  - 选了一次性类别（one_time / non_expiring）：实际付款金额；
 *  - 不限类别或选了周期类别：月均价。
 * 套餐与口径不一致时（例如不限类别时的流量包）返回 null，不把一次性金额和月均价混在一起。
 * 这里的 null 只表示这个口径下没有可比的数字，不代表价格未核实；
 * 页面要显示流量包的价格请直接用 p.price，并标明是实际付款金额。
 */
export function planPriceMetric(p: ExplorerPlanInput, planKind: PlanKind | ""): number | null {
  const oneOff = isOneOff(planKind);
  if (isOneOff(p.kind) !== oneOff) return null;
  return known(oneOff ? p.price : p.monthlyEquivalent);
}

/**
 * 套餐在当前类别口径下用来比较的流量（GB）：一次性类别看总流量，其余看每月流量。
 * 口径不一致时返回 null（同样只表示不可比，不代表流量未核实）；流量确实未核实的套餐也返回 null。
 */
export function planTrafficMetric(p: ExplorerPlanInput, planKind: PlanKind | ""): number | null {
  const oneOff = isOneOff(planKind);
  if (isOneOff(p.kind) !== oneOff) return null;
  return known(oneOff ? p.totalTrafficGB : p.monthlyTrafficGB);
}

/**
 * 候选套餐：
 *  - 选了类别：只看该类别的套餐；
 *  - 不限类别且有价格或流量条件：只看周期套餐（一次性套餐没有月均价与每月流量）；
 *  - 不限类别且只有每 GB 成本条件：全部套餐（每 GB 成本对两类套餐是同一个口径）。
 * 每次返回新数组。
 */
function candidatePlans<P extends ExplorerPlanInput>(plans: P[], planKind: PlanKind | "", periodOnly: boolean): P[] {
  if (planKind !== "") return plans.filter((p) => p.kind === planKind);
  if (periodOnly) return plans.filter((p) => !isOneOff(p.kind));
  return [...plans];
}

/** 数值是否落在范围内（两端都含）；没有数据的值不算满足任何条件 */
function inRange(value: number | null, min: number | null, max: number | null): boolean {
  if (value === null) return false;
  if (isBound(min) && !(value >= min)) return false;
  if (isBound(max) && !(value <= max)) return false;
  return true;
}

/**
 * 该品牌同时满足全部套餐条件的套餐（同一个套餐要满足所有生效的条件）。
 *
 * missing 为 true 表示没有数据可比、无法判断，而不是不符合。只在有数值条件时出现：
 *  - 该品牌一条套餐资料都没有；
 *  - 不限类别、按月均价或每月流量筛选，而该品牌没有周期套餐（只有一次性套餐，没有可比的月度数字）；
 *  - 某个生效的数值条件，在候选套餐里没有任何一条有对应的数据。
 * 选了类别、品牌有套餐但没有这个类别的，属于正常的不匹配，missing 为 false。
 * 没有任何套餐条件时返回全部套餐。
 */
export function matchingPlans<P extends ExplorerPlanInput>(b: { plans: P[] }, f: ExplorerFilters): { plans: P[]; missing: boolean } {
  const kind = f.planKind;
  const priceOn = isBound(f.priceMin) || isBound(f.priceMax);
  const trafficOn = isBound(f.trafficMin) || isBound(f.trafficMax);
  const costOn = isBound(f.maxCostPerGB);

  const candidates = candidatePlans(b.plans, kind, priceOn || trafficOn);
  if (!priceOn && !trafficOn && !costOn) return { plans: candidates, missing: false };

  if (candidates.length === 0) {
    // 选了类别、品牌有套餐但没有这个类别：明确不符合。其余情况（没有任何套餐，或没有可比的周期套餐）无从比较
    const lacksSelectedKind = kind !== "" && b.plans.length > 0;
    return { plans: [], missing: !lacksSelectedKind };
  }

  const price = (p: P) => planPriceMetric(p, kind);
  const traffic = (p: P) => planTrafficMetric(p, kind);
  const cost = (p: P) => known(p.costPerGB);

  const missing =
    (priceOn && candidates.every((p) => price(p) === null)) ||
    (trafficOn && candidates.every((p) => traffic(p) === null)) ||
    (costOn && candidates.every((p) => cost(p) === null));
  if (missing) return { plans: [], missing: true };

  const plans = candidates.filter(
    (p) =>
      (!priceOn || inRange(price(p), f.priceMin, f.priceMax)) &&
      (!trafficOn || inRange(traffic(p), f.trafficMin, f.trafficMax)) &&
      (!costOn || inRange(cost(p), null, f.maxCostPerGB)),
  );
  return { plans, missing: false };
}

/* ---------- 品牌层面的筛选 ---------- */

/** 单个条件对一个品牌的判定：符合 / 明确不符合 / 资料缺失、无法判断 */
type Verdict = "pass" | "fail" | "missing";

const STATUS_CHECKS: Record<Exclude<StatusFilter, "">, (b: ExplorerBrandInput) => boolean> = {
  plans_verified: (b) => b.statuses.plans.state === "all_verified",
  profile_complete: (b) => b.statuses.profile.state === "complete",
  speed_done: (b) => b.statuses.speed.state === "done",
  score_qualified: (b) => b.statuses.score.state === "qualified",
  has_site_tests: (b) => b.speed.count > 0 || b.fieldTests.site > 0,
  has_external_tests: (b) => b.fieldTests.external > 0,
  has_review: (b) => b.review !== null,
};

function matchesStatus(b: ExplorerBrandInput, status: StatusFilter): boolean {
  if (status === "") return true;
  // 未知取值（例如手改的地址栏参数）不算符合，避免把没核对过的品牌当成满足状态条件
  return Object.hasOwn(STATUS_CHECKS, status) && STATUS_CHECKS[status](b);
}

/** 所选项必须全部包含；品牌这一项资料为 null 时无法判断 */
function includesAll<T>(selected: T[], available: T[] | null): Verdict {
  if (selected.length === 0) return "pass";
  if (!Array.isArray(available)) return "missing";
  return selected.every((v) => available.includes(v)) ? "pass" : "fail";
}

export interface ExplorerResult<B extends ExplorerBrandInput = BrandSummary> {
  /** 符合全部条件的品牌，保持传入顺序 */
  results: B[];
  /** 没有任何条件明确不符合、只因所需资料缺失而无法判断的品牌数；每个品牌最多计一次 */
  excludedForMissing: number;
  /** 结果里每个品牌符合套餐条件的套餐数（键为品牌 id）；没有套餐条件时为空对象 */
  matchedPlanCount: Record<string, number>;
}

/**
 * 判定顺序与条件先后无关：
 *  - 只要有一个条件明确不符合，就是普通的不匹配，不计入 excludedForMissing；
 *  - 没有明确不符合、但有条件因资料缺失无法判断的，排除并计入 excludedForMissing（每个品牌一次）；
 *  - 其余进入结果。
 */
export function applyExplorerFilters<B extends ExplorerBrandInput>(brands: B[], f: ExplorerFilters): ExplorerResult<B> {
  const planLevel = isPlanLevelActive(f);
  const results: B[] = [];
  const matchedPlanCount: Record<string, number> = {};
  let excludedForMissing = 0;

  for (const b of brands) {
    let planVerdict: Verdict = "pass";
    let planCount: number | null = null;
    if (planLevel) {
      const matched = matchingPlans(b, f);
      planCount = matched.plans.length;
      planVerdict = matched.missing ? "missing" : planCount > 0 ? "pass" : "fail";
    }

    const verdicts: Verdict[] = [
      matchesQuery(b, f.query) ? "pass" : "fail",
      f.tag === "" || b.tags.includes(f.tag) ? "pass" : "fail",
      matchesStatus(b, f.status) ? "pass" : "fail",
      includesAll(f.regions, b.regions),
      includesAll(f.platforms, b.clientPlatforms),
      planVerdict,
    ];

    if (verdicts.includes("fail")) continue;
    if (verdicts.includes("missing")) {
      excludedForMissing += 1;
      continue;
    }
    results.push(b);
    if (planCount !== null) matchedPlanCount[b.id] = planCount;
  }

  return { results, excludedForMissing, matchedPlanCount };
}

/* ---------- 排序 ---------- */

export interface RankedBrands<B extends ExplorerBrandInput = BrandSummary> {
  /** 参与排序的品牌，已按所选方式排好（默认顺序时是全部品牌） */
  ranked: B[];
  /** 没有该项数据的品牌，按收录顺序排列，不参与这项排序 */
  unranked: B[];
}

/** 排序方向：1 从低到高，-1 从高到低 */
const SORT_DIRECTION: Record<Exclude<ExplorerSortKey, "default">, 1 | -1> = {
  "score-desc": -1,
  "monthly-asc": 1,
  "gb-asc": 1,
  "traffic-desc": -1,
  "updated-desc": -1,
};

/** 某种排序方式下用来比较的值；该品牌没有这项数据时返回 null。默认顺序没有排序指标 */
export function sortMetric(b: ExplorerBrandInput, sort: ExplorerSortKey): number | string | null {
  switch (sort) {
    case "score-desc":
      return known(b.score.overall);
    case "monthly-asc":
      return known(b.lowestMonthlyPlan?.price);
    case "gb-asc":
      return known(b.lowestCostPerGB?.value);
    case "traffic-desc":
      return known(b.maxMonthlyTrafficGB);
    case "updated-desc":
      // 日期是 YYYY-MM-DD 字符串，按字符串比较即可
      return b.updatedAt || null;
    default:
      return null;
  }
}

/** 默认顺序：收录顺序（displayOrder）从小到大，未设置的排最后，再按名称 */
function compareDefaultOrder(a: Pick<ExplorerBrandInput, "displayOrder" | "name">, b: Pick<ExplorerBrandInput, "displayOrder" | "name">): number {
  const orderA = a.displayOrder ?? null;
  const orderB = b.displayOrder ?? null;
  if (orderA !== orderB) {
    if (orderA === null) return 1;
    if (orderB === null) return -1;
    return orderA - orderB;
  }
  return a.name.localeCompare(b.name, "zh-CN");
}

/** 升序比较：数值按大小，日期字符串按字典序 */
function compareMetric(a: number | string, b: number | string): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * 按某种方式排序：
 *  - 默认顺序：全部品牌按收录顺序排列，unranked 为空；
 *  - 其他方式：有该项数据的品牌按指标排序，指标相同的按收录顺序；
 *    没有该项数据的品牌放进 unranked（按收录顺序），不当成 0 参与排序。
 * 不改动传入的数组。
 */
export function rankBrands<B extends ExplorerBrandInput>(list: B[], sort: ExplorerSortKey): RankedBrands<B> {
  const inDefaultOrder = [...list].sort(compareDefaultOrder);
  // 未知的排序方式按默认顺序处理，不把所有品牌都说成“没有数据”
  if (sort === "default" || !Object.hasOwn(SORT_DIRECTION, sort)) return { ranked: inDefaultOrder, unranked: [] };

  const direction = SORT_DIRECTION[sort];
  const measured: { brand: B; metric: number | string }[] = [];
  const unranked: B[] = [];
  for (const brand of inDefaultOrder) {
    const metric = sortMetric(brand, sort);
    if (metric === null) unranked.push(brand);
    else measured.push({ brand, metric });
  }

  measured.sort((x, y) => direction * compareMetric(x.metric, y.metric) || compareDefaultOrder(x.brand, y.brand));
  return { ranked: measured.map((row) => row.brand), unranked };
}
