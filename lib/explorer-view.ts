/**
 * 品牌百科（/brands/ #list）的品牌搜索与筛选交给客户端的精简品牌资料。
 *
 * 为什么不直接传 BrandSummary：BrandExplorer 是客户端组件，它的 props 会原样写进页面 HTML 里的 RSC 数据。
 * 完整的 BrandSummary 约 288.9 KB，其中三分之二是每个套餐的完整 PlanView，另有评分明细、评测摘要、测速汇总等卡片和筛选都不读的字段。
 * 这里只留下两类字段，约 64.5 KB：
 *  - 搜索、筛选与排序要读的（lib/explorer.ts 的 ExplorerBrandInput）；
 *  - 品牌卡片要显示的（components/brand/BrandCard.tsx）。
 *
 * 规则：
 *  - ExplorerBrand 是 BrandSummary 的结构子集：完整的 BrandSummary 照样可以交给 BrandCard 和 lib/explorer.ts；
 *  - toExplorerBrandWire 逐个字段挑选，不展开整个对象：官网、购买链接、优惠码这类商业字段不会进到客户端；
 *  - 只换编码，不改数值：套餐压成定长元组，decodeExplorerBrands 原样还原，服务端渲染与浏览器里用的是同一份数据；
 *  - 只有类型导入：客户端组件可以直接引用（lib/view-models.ts 是服务端模块，这里只取它的类型）。
 */
import type { ExplorerBrandInput, ExplorerPlanInput } from "./explorer";
import type { Currency, PlanKind } from "./types";
import type { BrandSummary, PlanView } from "./view-models";

/** 品牌百科里一个套餐用到的字段：筛选读的数值，加上卡片按套餐 id 查币种用的 id 与 currency */
export type ExplorerPlan = ExplorerPlanInput & Pick<PlanView, "id" | "currency">;

/** 品牌百科的一个品牌：筛选与排序读的字段，加上品牌卡片显示的字段 */
export interface ExplorerBrand
  extends Omit<ExplorerBrandInput, "plans" | "lowestMonthlyPlan">,
    Pick<
      BrandSummary,
      | "summary"
      | "positioning"
      | "icon"
      | "isExample"
      | "sponsored"
      | "deviceLimit"
      | "lineTypes"
      | "card"
      | "highlights"
      | "planKinds"
      | "planCount"
      | "verifiedPlanCount"
      | "lowestMonthlyPlan"
      | "monthlyTrafficRange"
    > {
  /** 卡片在没有月付套餐时写一行「折算月均最低」，只用到这四个字段 */
  lowestMonthly: Pick<NonNullable<BrandSummary["lowestMonthly"]>, "value" | "planId" | "billingLabel" | "price"> | null;
  plans: ExplorerPlan[];
}

/** [id, 类别, 一次付款金额, 币种, 折算月均, 每月流量, 总流量, 每 GB 成本] */
export type ExplorerPlanRow = [
  id: string,
  kind: PlanKind,
  price: number,
  currency: Currency,
  monthlyEquivalent: number | null,
  monthlyTrafficGB: number | null,
  totalTrafficGB: number | null,
  costPerGB: number | null,
];

/** 传给客户端的形式：套餐压成元组，其余字段与 ExplorerBrand 相同 */
export interface ExplorerBrandWire extends Omit<ExplorerBrand, "plans"> {
  plans: ExplorerPlanRow[];
}

/** 服务端：从完整的 BrandSummary 逐个字段挑出品牌百科要用的部分（白名单，不展开原对象） */
export function toExplorerBrandWire(b: BrandSummary): ExplorerBrandWire {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    nameEn: b.nameEn,
    aliases: b.aliases,
    summary: b.summary,
    positioning: b.positioning,
    icon: b.icon,
    isExample: b.isExample,
    sponsored: b.sponsored,
    displayOrder: b.displayOrder,
    updatedAt: b.updatedAt,
    regions: b.regions,
    clientPlatforms: b.clientPlatforms,
    deviceLimit: b.deviceLimit,
    lineTypes: b.lineTypes,
    card: b.card,
    highlights: b.highlights,
    tags: b.tags,
    planKinds: b.planKinds,
    planCount: b.planCount,
    verifiedPlanCount: b.verifiedPlanCount,
    lowestMonthlyPlan: b.lowestMonthlyPlan,
    lowestMonthly: b.lowestMonthly
      ? { value: b.lowestMonthly.value, planId: b.lowestMonthly.planId, billingLabel: b.lowestMonthly.billingLabel, price: b.lowestMonthly.price }
      : null,
    lowestCostPerGB: b.lowestCostPerGB ? { value: b.lowestCostPerGB.value } : null,
    maxMonthlyTrafficGB: b.maxMonthlyTrafficGB,
    monthlyTrafficRange: b.monthlyTrafficRange,
    statuses: b.statuses,
    score: { overall: b.score.overall },
    speed: { count: b.speed.count },
    fieldTests: { site: b.fieldTests.site, external: b.fieldTests.external },
    review: b.review ? { title: b.review.title } : null,
    plans: b.plans.map((p): ExplorerPlanRow => [p.id, p.kind, p.price, p.currency, p.monthlyEquivalent, p.monthlyTrafficGB, p.totalTrafficGB, p.costPerGB]),
  };
}

/** 客户端（以及服务端渲染时）：把套餐元组还原成对象，其余字段原样保留 */
export function decodeExplorerBrands(list: readonly ExplorerBrandWire[]): ExplorerBrand[] {
  return list.map((w) => ({
    ...w,
    plans: w.plans.map(([id, kind, price, currency, monthlyEquivalent, monthlyTrafficGB, totalTrafficGB, costPerGB]) => ({
      id,
      kind,
      price,
      currency,
      monthlyEquivalent,
      monthlyTrafficGB,
      totalTrafficGB,
      costPerGB,
    })),
  }));
}
