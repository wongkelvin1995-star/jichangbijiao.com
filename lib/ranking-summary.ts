/**
 * 排行榜页「品牌速览」（/ranking/ #brands）的行数据：名次、品牌与最低月付。
 *
 * 站长决定：排行榜页不再放完整的品牌搜索与筛选（那在品牌百科 /brands/），
 * 改成一张服务端输出的速览表，只列品牌名称、名次和最低月付价格，再链接到品牌百科去筛选。
 *
 * 规则：
 *  - 名次只照抄页面上那张榜已经排出的名次（综合榜，或资料面排名（不含实测）），这里不排序、不计分；
 *    有名次的品牌按传入的先后排，其余品牌按平台收录顺序跟在后面，不给名次；
 *  - 最低月付只取 BrandSummary.lowestMonthlyPlan：月付套餐里实际按月付款的最低价。
 *    不读 lowestMonthly（年付或长周期折算出来的月均价），没有月付套餐就是没有，不拿别的周期顶替；
 *  - 最便宜的月付档是限时开放档时照实标出来，并给出常规月付起价（与综合资料卡用同一个 regularMonthlyPlan，两处不会说两样）；
 *  - 不产生新数字：价格、币种、档位名都来自已有字段。
 */
import { isLimitedTimePlan } from "./profile-ranking";
import { regularMonthlyPlan } from "./ranking-facts";
import type { Currency } from "./types";
import type { BrandSummary } from "./view-models";

export interface SummaryRank {
  rank: number;
  tied: boolean;
}

export interface SummaryPrice {
  price: number;
  currency: Currency;
  planName: string;
}

export interface BrandRankSummaryRow {
  id: string;
  name: string;
  slug: string;
  isExample: boolean;
  sponsored: boolean;
  /** 页面上那张榜给出的名次；没有参与排名的品牌为 null */
  rank: SummaryRank | null;
  /**
   * 最低月付（lowestMonthlyPlan）；没有月付套餐为 null。
   * limited：这一档是限时开放档；regular：限时档之外最便宜的常规月付档，没有为 null
   */
  monthly: (SummaryPrice & { limited: boolean; regular: SummaryPrice | null }) | null;
  /** 有没有任何套餐：用来区分「暂无月付套餐」与「暂无可核实数据」 */
  hasPlans: boolean;
}

function toRow(b: BrandSummary, rank: SummaryRank | null): BrandRankSummaryRow {
  const lowest = b.lowestMonthlyPlan;
  const plan = lowest ? b.plans.find((p) => p.id === lowest.planId) : undefined;
  const limited = !!plan && isLimitedTimePlan(plan);
  const regular = limited ? regularMonthlyPlan(b.plans) : undefined;
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    isExample: b.isExample,
    sponsored: b.sponsored,
    rank,
    monthly: lowest
      ? {
          price: lowest.price,
          currency: plan?.currency ?? "CNY",
          planName: lowest.planName,
          limited,
          regular: regular ? { price: regular.price, currency: regular.currency, planName: regular.name } : null,
        }
      : null,
    hasPlans: b.planCount > 0,
  };
}

/**
 * 先按传入的先后列出有名次的品牌（未知的品牌 ID 与重复项跳过），
 * 再按 brands 的顺序（平台收录顺序）列出其余品牌，不给名次。每个品牌只出现一次。
 */
export function buildBrandRankSummary(brands: readonly BrandSummary[], ranked: readonly ({ brandId: string } & SummaryRank)[]): BrandRankSummaryRow[] {
  const byId = new Map(brands.map((b) => [b.id, b]));
  const listed = new Set<string>();
  const rows: BrandRankSummaryRow[] = [];

  for (const r of ranked) {
    const b = byId.get(r.brandId);
    if (!b || listed.has(b.id)) continue;
    listed.add(b.id);
    rows.push(toRow(b, { rank: r.rank, tied: r.tied }));
  }
  for (const b of brands) {
    if (listed.has(b.id)) continue;
    listed.add(b.id);
    rows.push(toRow(b, null));
  }
  return rows;
}
