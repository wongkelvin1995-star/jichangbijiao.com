/**
 * 文章里的数据组件与数字护栏共用的纯计算（审计 CB-05、CB-12、CB-13、CA-06、CB-17，复核 R2-10）。
 *
 * 指南与对比文章里的全站性数字（低价档位的价格区间、品牌数、长周期折扣、设备台数……）都从这里现算，
 * 资料更新后跟着变，正文里不再手写这些数字：
 *  - components/article/ArticleDataBlocks.tsx 用它渲染正文里的数据表与 <DataFigure>；
 *  - scripts/guards/article-numbers.ts 用它核对放不进组件的文字（frontmatter、lib/scenarios.ts 的摘要、全站性说法）。
 * 这里不读文件、不依赖服务端：输入是数组。页面传 getBrands({ includeExamples: false }) 与 getPlans()（lib/data），
 * 校验脚本传它自己读出的已发布品牌与套餐。品牌只传已发布、非演示的；套餐在 livePlans 里再筛一遍。
 */
import { BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS, NO_DATA_LABEL, nodeCountLabel, subscriptionLabel } from "./format";
import { computePlanEconomics } from "./pricing";
import { isLimitedTimePlan } from "./profile-ranking";
import { REGIONS, regionLabel } from "./regions";
import type { BillingCycle, Brand, Plan } from "./types";

// ---------- 取数范围 ----------

/** 进入文章统计的一个套餐，连同所属品牌与换算值（换算规则与价格表相同，见 lib/pricing.ts） */
export interface LivePlan {
  plan: Plan;
  brand: Brand;
  /** 计费周期月数；一次性套餐为 null */
  months: number | null;
  /** 折算月价（一次付款 ÷ 月数），只是换算值；一次性套餐为 null */
  monthlyEquivalent: number | null;
  /** 每月流量；一次性总流量为 null */
  monthlyTrafficGB: number | null;
  /** 周期内总流量 */
  totalTrafficGB: number | null;
  costPerGB: number | null;
}

/**
 * 文章统计的取数范围：属于传入品牌（调用方只传已发布、非演示的品牌）、已核实、非演示、人民币标价的套餐。
 * 顺序保持 plans 的原顺序；各统计自己写明排序与并列时的先后。
 */
export function livePlans(brands: readonly Brand[], plans: readonly Plan[]): LivePlan[] {
  const byId = new Map(brands.map((b) => [b.id, b] as const));
  const out: LivePlan[] = [];
  for (const plan of plans) {
    const brand = byId.get(plan.brandId);
    if (!brand || plan.isExample || plan.dataStatus !== "verified" || plan.currency !== "CNY") continue;
    out.push({ plan, brand, ...computePlanEconomics(plan) });
  }
  return out;
}

/** 常规月付：按月付款的周期套餐，不含标注「限时开放」的活动档（与资料面排名的取数口径相同） */
export function isRegularMonthly(lp: LivePlan): boolean {
  return lp.plan.billingCycle === "monthly" && lp.plan.tier === "period" && !isLimitedTimePlan(lp.plan);
}

/** 常规周期套餐：tier 为 period、不是限时活动档 */
function isRegularPeriod(plan: Plan): boolean {
  return plan.tier === "period" && !isLimitedTimePlan(plan);
}

/** 不限时流量包：一次付款的套餐，独享 / 定制不算 */
function isPack(lp: LivePlan): boolean {
  return lp.plan.billingCycle === "one_time" && lp.plan.tier !== "custom";
}

// ---------- 排序与格式 ----------

/** 平台收录顺序（displayOrder），未设置的排最后，再按名称；与 lib/data.ts 的默认排列相同 */
function compareBrands(a: Brand, b: Brand): number {
  return (a.displayOrder ?? Number.POSITIVE_INFINITY) - (b.displayOrder ?? Number.POSITIVE_INFINITY) || a.name.localeCompare(b.name, "zh-CN");
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 价格从低到高；同价按品牌收录顺序，再按套餐 ID，结果与数据文件里的先后无关 */
function byPrice(a: LivePlan, b: LivePlan): number {
  return a.plan.price - b.plan.price || compareBrands(a.brand, b.brand) || compareText(a.plan.id, b.plan.id);
}

/** 最多两位小数，去掉末尾的 0：19 → 19，19.90 → 19.9，6.583 → 6.58 */
function trim2(v: number): string {
  return String(Number(v.toFixed(2)));
}

/** 金额：¥19、¥19.9、¥6.58、¥10 */
export function yuan(v: number): string {
  return `¥${trim2(v)}`;
}

/** 金额区间：两端写出来一样时只写一个，否则用短横（U+2013，不加空格）连接，例如 ¥19–¥20 */
export function yuanRange(a: number, b: number): string {
  const x = yuan(a);
  const y = yuan(b);
  return x === y ? x : `${x}–${y}`;
}

/** 流量区间：100 GB、100–150 GB */
export function gbRange(a: number, b: number): string {
  const x = trim2(a);
  const y = trim2(b);
  return x === y ? `${x} GB` : `${x}–${y} GB`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** 只取有限数字 */
function finite(values: readonly (number | null | undefined)[]): number[] {
  return values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
}

function minOf(values: readonly (number | null | undefined)[]): number | null {
  const v = finite(values);
  return v.length ? Math.min(...v) : null;
}

function maxOf(values: readonly (number | null | undefined)[]): number | null {
  const v = finite(values);
  return v.length ? Math.max(...v) : null;
}

/** 中位数：个数为偶数时取中间两个的平均；没有输入时为 null，不当成 0 */
function medianOf(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// ---------- 低价档位（scenario-low-budget、scenario-daily-web、术语页） ----------

/** 「常规月付最低一档」的价格带宽：价格不超过常规月付最低价加这个金额的，都算最低一档 */
export const MONTHLY_FLOOR_BAND_YUAN = 1;

export interface PriceBand {
  /** 最低一次付款 */
  min: number;
  max: number;
  /** 每月流量的范围；都没有流量数据时为 null */
  trafficMin: number | null;
  trafficMax: number | null;
  /** 这一组的套餐，按价格从低到高 */
  plans: LivePlan[];
}

export interface AnnualLiteBand extends PriceBand {
  /** 折算月价的范围（只是换算值，年付小包要一次付清一年） */
  monthlyMin: number | null;
  monthlyMax: number | null;
}

export interface PackFacts {
  minPrice: number;
  /** 每 GB 单价（包价 ÷ 总流量）的最低、最高与中位数 */
  minPerGB: number | null;
  maxPerGB: number | null;
  medianPerGB: number | null;
  count: number;
  /** 资料都写明流量不过期（validityDays 为 "never"） */
  allNeverExpire: boolean;
  plans: LivePlan[];
}

export interface BudgetFacts {
  /** 常规月付最低一档：价格不超过常规月付最低价 + MONTHLY_FLOOR_BAND_YUAN 的常规月付 */
  monthlyFloor: PriceBand | null;
  /** 年付小包（tier 为 annual_lite） */
  annualLite: AnnualLiteBand | null;
  /** 不限时流量包（一次付款，独享 / 定制除外） */
  packs: PackFacts | null;
  /** 价签最低的月付：按月付款、不是独享 / 定制，含标注限时开放的活动档 */
  cheapestMonthlyAnyPrice: number | null;
  /** 周期套餐（tier 为 period，含限时活动档）里最低的折算月价 */
  lowestPeriodMonthlyEquivalent: number | null;
}

function priceBand(list: LivePlan[]): PriceBand | null {
  if (!list.length) return null;
  const plans = [...list].sort(byPrice);
  const traffic = plans.map((p) => p.monthlyTrafficGB);
  return {
    min: plans[0].plan.price,
    max: plans[plans.length - 1].plan.price,
    trafficMin: minOf(traffic),
    trafficMax: maxOf(traffic),
    plans,
  };
}

export function budgetFacts(brands: readonly Brand[], plans: readonly Plan[]): BudgetFacts {
  const live = livePlans(brands, plans);

  const regular = live.filter(isRegularMonthly);
  const floorPrice = minOf(regular.map((p) => p.plan.price));
  // 浮点误差：19.99 + 1 这类加法不能把正好在边界上的价格挤出去
  const monthlyFloor = floorPrice === null ? null : priceBand(regular.filter((p) => p.plan.price <= floorPrice + MONTHLY_FLOOR_BAND_YUAN + 1e-9));

  const liteBand = priceBand(live.filter((p) => p.plan.tier === "annual_lite"));
  const annualLite: AnnualLiteBand | null = liteBand
    ? { ...liteBand, monthlyMin: minOf(liteBand.plans.map((p) => p.monthlyEquivalent)), monthlyMax: maxOf(liteBand.plans.map((p) => p.monthlyEquivalent)) }
    : null;

  const packList = live.filter(isPack).sort(byPrice);
  const perGB = finite(packList.map((p) => p.costPerGB));
  const packs: PackFacts | null = packList.length
    ? {
        minPrice: packList[0].plan.price,
        minPerGB: minOf(perGB),
        maxPerGB: maxOf(perGB),
        medianPerGB: medianOf(perGB),
        count: packList.length,
        allNeverExpire: packList.every((p) => p.plan.validityDays === "never"),
        plans: packList,
      }
    : null;

  return {
    monthlyFloor,
    annualLite,
    packs,
    cheapestMonthlyAnyPrice: minOf(live.filter((p) => p.plan.billingCycle === "monthly" && p.plan.tier !== "custom").map((p) => p.plan.price)),
    lowestPeriodMonthlyEquivalent: minOf(live.filter((p) => p.plan.tier === "period").map((p) => p.monthlyEquivalent)),
  };
}

// ---------- 按月用量算花费（scenario-low-budget 的 50 GB 示例） ----------

export type UsageCostKind = "annual_lite" | "monthly" | "pack";

export interface UsageCostRow {
  kind: UsageCostKind;
  lp: LivePlan;
  /** 一次付款能用多少个月：年付小包与月付按计费周期；流量包 = 总流量 ÷ 每月用量，保留 1 位小数 */
  coverageMonths: number;
  /** 折合每月花费（换算值）：年付小包与月付是折算月价；流量包 = 包价 ÷（总流量 ÷ 每月用量），保留 1 位小数 */
  monthlyCost: number;
}

/** 类型名带 Data，与同名的数据组件（ArticleDataBlocks.tsx 的 UsageCostExample）区分 */
export interface UsageCostExampleData {
  usageGB: number;
  rows: UsageCostRow[];
}

/**
 * 每月实际用 usageGB 时三类低价套餐各花多少钱：
 *  (a) 每月额度不少于 usageGB 的年付小包里最便宜的两档；
 *  (b) 每月额度不少于 usageGB 的常规月付里最便宜的一档；
 *  (c) 每 GB 单价最低的不限时流量包。
 * 同价按品牌收录顺序、再按套餐 ID 决定先后。标注限时开放的活动档不计入（表格说明写着“不含限时开放的活动档”）。
 */
export function usageCostExample(brands: readonly Brand[], plans: readonly Plan[], usageGB: number): UsageCostExampleData {
  const live = livePlans(brands, plans);
  const enough = (lp: LivePlan) => lp.monthlyTrafficGB !== null && lp.monthlyTrafficGB >= usageGB;
  const rows: UsageCostRow[] = [];

  const lite = live.filter((lp) => lp.plan.tier === "annual_lite" && !isLimitedTimePlan(lp.plan) && enough(lp)).sort(byPrice);
  for (const lp of lite.slice(0, 2)) {
    rows.push({ kind: "annual_lite", lp, coverageMonths: lp.months ?? 12, monthlyCost: lp.monthlyEquivalent ?? lp.plan.price / 12 });
  }

  const monthly = live.filter((lp) => isRegularMonthly(lp) && enough(lp)).sort(byPrice)[0];
  if (monthly) rows.push({ kind: "monthly", lp: monthly, coverageMonths: 1, monthlyCost: monthly.plan.price });

  const pack = live
    .filter((lp) => isPack(lp) && lp.costPerGB !== null && lp.totalTrafficGB !== null && lp.totalTrafficGB > 0)
    .sort((a, b) => (a.costPerGB as number) - (b.costPerGB as number) || byPrice(a, b))[0];
  if (pack && usageGB > 0) {
    const months = (pack.totalTrafficGB as number) / usageGB;
    rows.push({ kind: "pack", lp: pack, coverageMonths: round1(months), monthlyCost: round1(pack.plan.price / months) });
  }

  return { usageGB, rows };
}

// ---------- 大流量月付（scenario-4k-streaming） ----------

export interface MonthlyPickBounds {
  minMonthlyGB?: number;
  maxMonthlyGB?: number;
}

/** 类型名带 Data，与同名的数据组件（ArticleDataBlocks.tsx 的 MonthlyPlanPicks）区分 */
export interface MonthlyPlanPicksData {
  /** 每个品牌一行：每月流量在范围内的常规月付里最便宜的一档；按价格、再按品牌收录顺序 */
  rows: LivePlan[];
  /** 没有这类月付档的品牌，按收录顺序 */
  brandsWithout: Brand[];
}

export function monthlyPlanPicks(brands: readonly Brand[], plans: readonly Plan[], bounds: MonthlyPickBounds = {}): MonthlyPlanPicksData {
  const { minMonthlyGB, maxMonthlyGB } = bounds;
  const inBounds = (gb: number | null) =>
    gb !== null && (minMonthlyGB === undefined || gb >= minMonthlyGB) && (maxMonthlyGB === undefined || gb <= maxMonthlyGB);
  const candidates = livePlans(brands, plans).filter((lp) => isRegularMonthly(lp) && inBounds(lp.monthlyTrafficGB));

  const rows: LivePlan[] = [];
  const brandsWithout: Brand[] = [];
  for (const brand of [...brands].sort(compareBrands)) {
    // 同一品牌同价时，流量多的那档在前，再按套餐 ID
    const best = candidates
      .filter((lp) => lp.brand.id === brand.id)
      .sort((a, b) => a.plan.price - b.plan.price || (b.monthlyTrafficGB ?? 0) - (a.monthlyTrafficGB ?? 0) || compareText(a.plan.id, b.plan.id))[0];
    if (best) rows.push(best);
    else brandsWithout.push(brand);
  }
  rows.sort(byPrice);
  return { rows, brandsWithout };
}

// ---------- 长周期比连续月付省多少（monthly-vs-annual-plans、对比文章的百分比护栏） ----------

/** 统计的长周期，按月数从短到长 */
export const LONG_CYCLES: readonly BillingCycle[] = ["quarterly", "semiannual", "annual", "biennial", "triennial"];

/** 同一品牌、同名、每月流量相同的一组长周期套餐与月付套餐 */
export interface CyclePair {
  long: Plan;
  monthly: Plan;
  months: number;
  /** 长周期一次付款 ÷（月付价 × 月数） */
  ratio: number;
}

/**
 * 找出同名对照组：长周期套餐与同一品牌、同名、流量相同的月付套餐配成一组。
 * regularOnly 为 true 时两边都必须是常规周期套餐（tier 为 period、不是限时活动档），折扣统计用；
 * 为 false 时不看类别，百分比护栏用（能对上的组越多，越不会误报）。
 */
export function sameNameCyclePairs(plans: readonly Plan[], options: { regularOnly: boolean }): CyclePair[] {
  const ok = (p: Plan) => !options.regularOnly || isRegularPeriod(p);
  const monthly = plans.filter((p) => p.billingCycle === "monthly" && ok(p));
  const out: CyclePair[] = [];
  for (const long of plans) {
    const months = BILLING_CYCLE_MONTHS[long.billingCycle];
    if (!LONG_CYCLES.includes(long.billingCycle) || !months || !ok(long)) continue;
    for (const m of monthly) {
      if (m.brandId !== long.brandId || m.name !== long.name || m.trafficGB !== long.trafficGB || !(m.price > 0)) continue;
      out.push({ long, monthly: m, months, ratio: long.price / (m.price * months) });
    }
  }
  return out;
}

export interface CycleDiscountRow {
  cycle: BillingCycle;
  /** 季付、半年付、年付、两年付、三年付 */
  label: string;
  months: number;
  /** 对照组数 */
  pairs: number;
  /** 涉及的品牌数 */
  brands: number;
  /** 省下的比例 = 1 − 长周期一次付款 ÷（月付价 × 月数），0–1 */
  min: number;
  median: number;
  max: number;
  /** 省下不到 20% 的组数 */
  below20: number;
}

/** 各长周期比连续月付省下的比例；只统计已核实的常规周期套餐，没有对照组的周期不出行 */
export function cycleDiscountStats(brands: readonly Brand[], plans: readonly Plan[]): CycleDiscountRow[] {
  const pairs = sameNameCyclePairs(
    livePlans(brands, plans).map((lp) => lp.plan),
    { regularOnly: true },
  );
  const rows: CycleDiscountRow[] = [];
  for (const cycle of LONG_CYCLES) {
    const group = pairs.filter((p) => p.long.billingCycle === cycle);
    if (!group.length) continue;
    const discounts = group.map((p) => 1 - p.ratio);
    rows.push({
      cycle,
      label: BILLING_CYCLE_LABEL[cycle],
      months: group[0].months,
      pairs: group.length,
      brands: new Set(group.map((p) => p.long.brandId)).size,
      min: Math.min(...discounts),
      median: medianOf(discounts) as number,
      max: Math.max(...discounts),
      // 1 − 96 ÷ 120 在浮点里是 0.19999999999999996，正好 20% 的不能算成「不到 20%」
      below20: discounts.filter((d) => d < 0.2 - 1e-9).length,
    });
  }
  return rows;
}

/** 百分比的写法：保留 1 位小数，例如 20.0% */
export function percent1(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

// ---------- 设备台数与路由器（scenario-multi-device 等） ----------

/** 类型名带 Data，与同名的数据组件（ArticleDataBlocks.tsx 的 DeviceRouterFacts）区分 */
export interface DeviceRouterFactsData {
  /** 已核实的周期套餐数（tier 为 period，各付款周期都算） */
  periodTotal: number;
  /** 其中资料写明不限设备的 */
  periodUnlimited: number;
  /** 其中写了台数上限的 */
  periodLimited: LivePlan[];
  /** 全部写了台数上限的套餐，按台数、品牌收录顺序、套餐 ID */
  limitedPlans: LivePlan[];
  /** 写了台数上限的套餐都是一次性流量包（没有这类套餐时为 false） */
  limitedAllOneTime: boolean;
  limitMin: number | null;
  limitMax: number | null;
  /** 品牌资料的平台列表写明支持路由器（clients.platforms.router 为 true）的品牌，按收录顺序 */
  routerBrands: Brand[];
  /** 其余品牌数（没有写明支持路由器：未列出或待核实） */
  otherBrandCount: number;
}

export function deviceRouterFacts(brands: readonly Brand[], plans: readonly Plan[]): DeviceRouterFactsData {
  const live = livePlans(brands, plans);
  const period = live.filter((lp) => lp.plan.tier === "period");
  const limit = (lp: LivePlan) => (typeof lp.plan.deviceLimit === "number" ? lp.plan.deviceLimit : null);
  const limitedPlans = live
    .filter((lp) => limit(lp) !== null)
    .sort((a, b) => (limit(a) as number) - (limit(b) as number) || compareBrands(a.brand, b.brand) || compareText(a.plan.id, b.plan.id));
  const routerBrands = brands.filter((b) => b.clients?.platforms?.router === true).sort(compareBrands);
  return {
    periodTotal: period.length,
    periodUnlimited: period.filter((lp) => lp.plan.deviceLimit === "unlimited").length,
    periodLimited: period.filter((lp) => limit(lp) !== null),
    limitedPlans,
    limitedAllOneTime: limitedPlans.length > 0 && limitedPlans.every((lp) => lp.plan.billingCycle === "one_time"),
    limitMin: minOf(limitedPlans.map(limit)),
    limitMax: maxOf(limitedPlans.map(limit)),
    routerBrands,
    otherBrandCount: brands.length - routerBrands.length,
  };
}

// ---------- 品牌资料表（BrandProfileTable 的列） ----------

/** 表头文字；标「品牌自述」的列本站未核实 */
export const BRAND_PROFILE_COLUMNS = {
  lineTypes: "线路类型（品牌资料）",
  regions: "节点地区（品牌资料）",
  nodes: "节点数（品牌资料）",
  protocols: "协议",
  subscription: "订阅链接政策",
  speedPolicy: "倍率、限速与流量规则（品牌自述）",
  support: "客服渠道与响应说明（品牌资料）",
  claimedAi: "AI 工具（品牌自述）",
  aiRecords: "品牌方提供的 AI 检测（本站未复测）",
} as const;

export type BrandProfileColumn = keyof typeof BRAND_PROFILE_COLUMNS;

function isBrandProfileColumn(name: string): name is BrandProfileColumn {
  return Object.prototype.hasOwnProperty.call(BRAND_PROFILE_COLUMNS, name);
}

/** MDX 里 columns="regions,nodes,lineTypes" 的写法：按逗号拆开；写错的列名直接报错，构建时就能发现 */
export function parseProfileColumns(spec: string): BrandProfileColumn[] {
  return spec.split(",").map((raw) => {
    const name = raw.trim();
    if (!isBrandProfileColumn(name)) throw new Error(`未知的品牌资料列：${name}`);
    return name;
  });
}

/** 非空字符串，空白与空串当作没有 */
function text(v: string | null | undefined): string | null {
  const t = v?.trim();
  return t ? t : null;
}

function joined(list: readonly string[] | null | undefined): string | null {
  return list?.length ? text(list.join("、")) : null;
}

/** 品牌资料表一格的文字；没有可核实资料时为 null（页面显示「暂无可核实数据」）。aiRecords 列是链接，不在这里生成 */
export function brandProfileText(brand: Brand, col: Exclude<BrandProfileColumn, "aiRecords">): string | null {
  switch (col) {
    case "lineTypes":
      return joined(brand.lineTypes);
    case "regions": {
      if (!brand.regions?.length) return null;
      // 按站内统一的地区顺序列出，各品牌同一列可以对着看
      const order = (code: string) => {
        const i = REGIONS.findIndex((r) => r.code === code);
        return i < 0 ? REGIONS.length : i;
      };
      const names = [...brand.regions].sort((a, b) => order(a) - order(b)).map((c) => regionLabel(c));
      return `${brand.regions.length} 个：${names.join("、")}`;
    }
    case "nodes": {
      if (brand.nodeCount === null || brand.nodeCount === undefined) return null;
      // 只有一部分地区给出节点数时写清楚，不把资料列出的地区读成都有节点数（审计 CD-12）
      const counted = brand.nodesByRegion ? Object.values(brand.nodesByRegion).filter((n) => typeof n === "number").length : 0;
      return `${nodeCountLabel(brand.nodeCount, brand.nodeCountPlus)}${counted ? `，${counted} 个地区给出节点数` : "，没有分地区数量"}`;
    }
    case "protocols":
      return joined(brand.protocols);
    case "subscription":
      return subscriptionLabel(brand.clients);
    case "speedPolicy":
      return text(brand.officialClaims?.speedPolicy);
    case "support": {
      const parts = [joined(brand.support?.channels), text(brand.support?.responseNote)].filter((p): p is string => !!p);
      return parts.length ? parts.join(" · ") : null;
    }
    case "claimedAi":
      return joined(brand.officialClaims?.ai);
  }
}

// ---------- 正文里的单个数字（<DataFigure name="…" />） ----------

export const ARTICLE_FIGURE_NAMES = [
  "publishedBrandCount",
  "clashFormatBrandCount",
  "subscriptionNotProvidedCount",
  "monthlyFloorRange",
  "monthlyFloorTraffic",
  "annualLiteRange",
  "annualLiteMonthlyRange",
  "annualLiteTraffic",
  "packMinPrice",
  "annualDiscountMedian",
  "annualPairsBelow20",
] as const;

export type ArticleFigureName = (typeof ARTICLE_FIGURE_NAMES)[number];

export function isArticleFigureName(name: string): name is ArticleFigureName {
  return (ARTICLE_FIGURE_NAMES as readonly string[]).includes(name);
}

/**
 * 正文里可以引用的全站性数字，已经按页面写法排好版（¥19–¥20、100–150 GB、20.0%）。
 * 算不出来的一律是「暂无可核实数据」，不写 0。
 */
export function articleFigures(brands: readonly Brand[], plans: readonly Plan[]): Record<ArticleFigureName, string> {
  const facts = budgetFacts(brands, plans);
  const floor = facts.monthlyFloor;
  const lite = facts.annualLite;
  const annual = cycleDiscountStats(brands, plans).find((r) => r.cycle === "annual") ?? null;
  const traffic = (band: PriceBand | null) => (band && band.trafficMin !== null && band.trafficMax !== null ? gbRange(band.trafficMin, band.trafficMax) : NO_DATA_LABEL);

  return {
    publishedBrandCount: String(brands.length),
    clashFormatBrandCount: String(brands.filter((b) => (b.clients?.subscriptionFormats ?? []).some((f) => /clash|mihomo/i.test(f))).length),
    // 官方不提供订阅链接：政策写明 not_provided；政策没写、格式列表为空数组的，按 lib/format.ts 的约定也算不提供
    subscriptionNotProvidedCount: String(
      brands.filter((b) => {
        const policy = b.clients?.subscriptionPolicy;
        const formats = b.clients?.subscriptionFormats;
        return policy === "not_provided" || ((policy === null || policy === undefined) && Array.isArray(formats) && formats.length === 0);
      }).length,
    ),
    monthlyFloorRange: floor ? yuanRange(floor.min, floor.max) : NO_DATA_LABEL,
    monthlyFloorTraffic: traffic(floor),
    annualLiteRange: lite ? yuanRange(lite.min, lite.max) : NO_DATA_LABEL,
    annualLiteMonthlyRange: lite && lite.monthlyMin !== null && lite.monthlyMax !== null ? yuanRange(lite.monthlyMin, lite.monthlyMax) : NO_DATA_LABEL,
    annualLiteTraffic: traffic(lite),
    packMinPrice: facts.packs ? yuan(facts.packs.minPrice) : NO_DATA_LABEL,
    annualDiscountMedian: annual ? percent1(annual.median) : NO_DATA_LABEL,
    annualPairsBelow20: annual ? `${annual.below20} 组（共 ${annual.pairs} 组）` : NO_DATA_LABEL,
  };
}
