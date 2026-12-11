import type { BillingCycle, ClientPlatform, PlanKind } from "./types";

/**
 * 首页「按需求选择机场」（2026-12-11 站长决定：只做按条件分类，不做推荐卡片，不写推荐理由）。
 * 每一类都是一条写在页面上的数据条件，符合条件的品牌由套餐与品牌资料现算，不是排名，也不是编辑评价：
 *  - 低预算：常规月付里最低一档不超过 LOW_BUDGET_MAX 元；
 *  - 每 GB 成本低：全部套餐里最低的每 GB 成本排在所有品牌的前三分之一；
 *  - 大流量：周期套餐里每月流量最高的一档不少于 BIG_TRAFFIC_MIN GB；
 *  - 长期付费：有两年付或三年付；
 *  - 多设备与路由器：资料写明不限设备，并且客户端支持路由器；
 *  - 偶尔使用：有一次性或不限时的流量包。
 * 指令里的「多设备」「注重线路资料」「新手入门」三类不单独做：收录的品牌全部写明不限设备、全部支持四个主流系统、
 * 线路资料也全部写了专线，按这几条分类每一家都符合，等于没有分类；新手需要的条件（退款、上手难度）没有结构化数据。
 * 没有符合条件的品牌时，这一类不显示。
 */

/** 低预算：最低月付不超过多少元 */
export const LOW_BUDGET_MAX = 20;
/** 大流量：每月流量最高的一档不少于多少 GB */
export const BIG_TRAFFIC_MIN = 1500;

/** 分类用到的品牌字段（来自 BrandSummary） */
export interface NeedBrandInput {
  slug: string;
  name: string;
  isExample: boolean;
  displayOrder: number | null;
  lowestMonthlyPlan: { price: number; trafficGB: number | null } | null;
  lowestCostPerGB: { value: number } | null;
  maxMonthlyTrafficGB: number | null;
  billingCycles: BillingCycle[];
  deviceLimit: number | "unlimited" | null;
  clientPlatforms: ClientPlatform[] | null;
  planKinds: PlanKind[];
}

export interface NeedBrand {
  slug: string;
  name: string;
  /** 这一类里用来比较的数字，写成页面上的文字，例如「¥19.99/月」 */
  figure: string;
}

export interface NeedCategory {
  id: string;
  title: string;
  /** 页面上写出的条件 */
  rule: string;
  /** 适合什么人：只写用途，不评价品牌 */
  forWhom: string;
  brands: NeedBrand[];
  /** 进一步查看的站内页面 */
  more: { label: string; href: string };
}

const money = (n: number) => `¥${Number.isInteger(n) ? n : Number(n.toFixed(3)).toString()}`;
const byOrder = (a: NeedBrandInput, b: NeedBrandInput) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity) || a.name.localeCompare(b.name, "zh-CN");

export function buildNeedCategories(input: NeedBrandInput[]): NeedCategory[] {
  const brands = input.filter((b) => !b.isExample);

  const lowBudget = brands
    .filter((b) => b.lowestMonthlyPlan && b.lowestMonthlyPlan.price <= LOW_BUDGET_MAX)
    .sort((a, b) => a.lowestMonthlyPlan!.price - b.lowestMonthlyPlan!.price || byOrder(a, b))
    .map((b) => ({ slug: b.slug, name: b.name, figure: `${money(b.lowestMonthlyPlan!.price)}/月${b.lowestMonthlyPlan!.trafficGB ? ` · ${b.lowestMonthlyPlan!.trafficGB} GB` : ""}` }));

  const withCost = brands.filter((b) => b.lowestCostPerGB).sort((a, b) => a.lowestCostPerGB!.value - b.lowestCostPerGB!.value || byOrder(a, b));
  const costCut = withCost.length ? withCost[Math.ceil(withCost.length / 3) - 1].lowestCostPerGB!.value : null;
  const lowCost =
    costCut === null
      ? []
      : withCost.filter((b) => b.lowestCostPerGB!.value <= costCut).map((b) => ({ slug: b.slug, name: b.name, figure: `每 GB ${money(b.lowestCostPerGB!.value)}` }));

  const bigTraffic = brands
    .filter((b) => (b.maxMonthlyTrafficGB ?? 0) >= BIG_TRAFFIC_MIN)
    .sort((a, b) => (b.maxMonthlyTrafficGB ?? 0) - (a.maxMonthlyTrafficGB ?? 0) || byOrder(a, b))
    .map((b) => ({ slug: b.slug, name: b.name, figure: `最高 ${b.maxMonthlyTrafficGB} GB/月` }));

  const longTerm = brands
    .filter((b) => b.billingCycles.includes("biennial") || b.billingCycles.includes("triennial"))
    .sort(byOrder)
    .map((b) => ({
      slug: b.slug,
      name: b.name,
      figure: [b.billingCycles.includes("biennial") ? "两年付" : "", b.billingCycles.includes("triennial") ? "三年付" : ""].filter(Boolean).join("、"),
    }));

  const router = brands
    .filter((b) => b.deviceLimit === "unlimited" && (b.clientPlatforms ?? []).includes("router"))
    .sort(byOrder)
    .map((b) => ({ slug: b.slug, name: b.name, figure: "不限设备 · 支持路由器" }));

  const occasional = brands
    .filter((b) => b.planKinds.includes("one_time") || b.planKinds.includes("non_expiring"))
    .sort(byOrder)
    .map((b) => ({ slug: b.slug, name: b.name, figure: "有流量包" }));

  const all: NeedCategory[] = [
    {
      id: "low-budget",
      title: "低预算",
      rule: `常规月付最低一档不超过 ${money(LOW_BUDGET_MAX)}`,
      forWhom: "想先花小钱按月试用、确认能用再决定的人",
      brands: lowBudget,
      more: { label: "便宜机场怎么选", href: "/guides/scenario-low-budget/" },
    },
    {
      id: "low-cost-per-gb",
      title: "每 GB 成本低",
      rule: "全部套餐里最低的每 GB 成本，排在所有品牌的前三分之一",
      forWhom: "用量稳定、在意单价的人；最低单价多半来自长周期或大流量档，要一次付更多钱",
      brands: lowCost,
      more: { label: "每 GB 成本怎么算", href: "/guides/cost-per-gb-analysis/" },
    },
    {
      id: "big-traffic",
      title: "大流量",
      rule: `周期套餐里每月流量最高的一档不少于 ${BIG_TRAFFIC_MIN} GB`,
      forWhom: "常看高清视频、下载大文件或多人多设备一起用的人",
      brands: bigTraffic,
      more: { label: "流量多少够用", href: "/guides/traffic-and-device-limits/" },
    },
    {
      id: "long-term",
      title: "长期付费",
      rule: "提供两年付或三年付周期",
      forWhom: "已经确认长期使用、想锁定价格的人；付款前先看清退款条件",
      brands: longTerm,
      more: { label: "月付还是年付", href: "/guides/monthly-vs-annual-plans/" },
    },
    {
      id: "router",
      title: "多设备与路由器",
      rule: "资料写明不限设备，并且客户端支持路由器",
      forWhom: "想在路由器上统一接入、让家里多台设备一起用的人",
      brands: router,
      more: { label: "多设备使用选机场", href: "/guides/scenario-multi-device/" },
    },
    {
      id: "occasional",
      title: "偶尔使用",
      rule: "有一次性或不限时的流量包",
      forWhom: "用得少又不规律、不想按月续费的人",
      brands: occasional,
      more: { label: "套餐价格表", href: "/pricing/" },
    },
  ];
  return all.filter((c) => c.brands.length > 0);
}
