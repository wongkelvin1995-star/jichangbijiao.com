import { compareHref } from "./compare-store";
import { computePlanEconomics } from "./pricing";
import type { Brand, BrandCardNotes, Currency, Plan } from "./types";

/**
 * 关于页「核心关注品牌」的名单（站长 2026-12-01 指定）。
 *
 * 这是编辑指定的展示顺序，不是排名：不读评分、不读价格高低，也不改变站内任何价格排序、筛选和比较结果。
 * 按数据排出来的名次只在 /ranking/（资料面排名）。
 *  - 先按下面的 slug 顺序排站长点名的 12 家，其余已发布的品牌按 displayOrder（收录顺序）接在后面；
 *  - 只列已发布的品牌：点名的品牌还是草稿或已下线时不出现，发布之后自动出现在指定的位置；
 *  - 价格取这个品牌已核实的年付套餐里一次付款最少的一档，折合月均 = 年付金额 ÷ 12；
 *    页面上必须同时写出「年付折合月均」和一次要付的年付金额，不能当成月付价格；
 *  - 核心特色取品牌卡片资料（data/brand-cards.json）的「优势」一行，没有录入就留空，页面显示「暂无可核实数据」。
 * 纯函数，不读文件，测试可以直接传入数据。
 */
export const ABOUT_CORE_BRAND_SLUGS: readonly string[] = [
  "lingdongyun", // 灵动云
  "muguang-jiasu", // 暮光加速
  "breezenet", // 微风网络
  "feimaoyun", // 飞猫云
  "dalaoyun", // 大佬云
  "flyv", // FLYV
  "wavenet", // 浪网
  "yinxingren", // 隐形人
  "tiziyun", // 梯子云
  "wuyou", // 无忧连接
  "firefly", // Firefly
  "quanqiuyun", // 全球云
];

/** 名单上方必须写出的说明 */
export const ABOUT_BRAND_ORDER_LABEL = "编辑指定的展示顺序，不是排名";

/** 价格一栏的名称：年付金额换算出来的月均，不是月付价格 */
export const ANNUAL_MONTHLY_LABEL = "年付折合月均";

export interface AboutBrandAnnual {
  planId: string;
  planName: string;
  /** 年付一次要付的金额 */
  price: number;
  currency: Currency;
  /** 年付金额 ÷ 12，保留两位小数 */
  monthlyEquivalent: number;
  /** 这一档每月可用的流量（GB）；资料里没有或无法按月换算时为 null */
  monthlyTrafficGB: number | null;
}

export interface AboutBrandRow {
  id: string;
  slug: string;
  name: string;
  /** 是否在站长点名的 12 家里 */
  core: boolean;
  /** 线路（品牌卡片资料）；没有录入时为 null */
  line: string | null;
  /** 核心特色（品牌卡片资料的「优势」）；没有录入时为 null */
  feature: string | null;
  /** 已核实的最低年付套餐；没有年付套餐时为 null */
  annual: AboutBrandAnnual | null;
  /** 购买入口是不是联盟推广链接（只用来在商业关系说明里统计，不影响顺序） */
  affiliate: boolean;
  /** 品牌档案页 */
  brandHref: string;
  /** 对比工具，预先选上这个品牌 */
  compareHref: string;
}

/** 这个品牌已核实的年付套餐里一次付款最少的一档；金额相同时取数据里排在前面的 */
export function lowestAnnualPlan(plans: readonly Plan[]): AboutBrandAnnual | null {
  let best: Plan | null = null;
  for (const plan of plans) {
    if (plan.billingCycle !== "annual" || plan.dataStatus !== "verified") continue;
    if (!best || plan.price < best.price) best = plan;
  }
  if (!best) return null;
  const eco = computePlanEconomics(best);
  if (eco.monthlyEquivalent === null) return null;
  return {
    planId: best.id,
    planName: best.name,
    price: best.price,
    currency: best.currency,
    monthlyEquivalent: eco.monthlyEquivalent,
    monthlyTrafficGB: eco.monthlyTrafficGB,
  };
}

/**
 * 生成关于页的品牌名单。
 * brands 传全部品牌或已发布的品牌都可以，这里只留已发布、非演示的；cardOf 按品牌 id 取卡片资料。
 */
export function buildAboutBrandList(
  brands: readonly Brand[],
  plans: readonly Plan[],
  cardOf: (brandId: string) => Pick<BrandCardNotes, "line" | "advantage"> | undefined,
): AboutBrandRow[] {
  const published = brands.filter((b) => b.status === "published" && !b.isExample);
  const bySlug = new Map(published.map((b) => [b.slug, b]));
  const core = ABOUT_CORE_BRAND_SLUGS.map((slug) => bySlug.get(slug)).filter((b): b is Brand => !!b);
  const coreIds = new Set(core.map((b) => b.id));
  // 其余品牌：与 lib/data.ts 的默认排列相同，按 displayOrder 升序，没有设置的排最后，再按名称
  const rest = published
    .filter((b) => !coreIds.has(b.id))
    .sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity) || a.name.localeCompare(b.name, "zh-CN"));
  return [...core, ...rest].map((b) => {
    const card = cardOf(b.id);
    return {
      id: b.id,
      slug: b.slug,
      name: b.name,
      core: coreIds.has(b.id),
      line: card?.line?.trim() || null,
      feature: card?.advantage?.trim() || null,
      annual: lowestAnnualPlan(plans.filter((p) => p.brandId === b.id && !p.isExample)),
      affiliate: b.purchaseLinkType === "affiliate" && !!b.purchaseUrl,
      brandHref: `/brands/${b.slug}/`,
      compareHref: compareHref([b.slug]),
    };
  });
}
