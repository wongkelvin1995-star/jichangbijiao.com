/**
 * 相似品牌：只按可核对的客观事实打分，不含主观评价。
 *  - 共同的分类标签（lib/brand-tags.ts）：每个 2 分；
 *  - 月付起步价（月付周期里价格最低的套餐）：较贵的一方比较便宜的一方贵出不超过 20% 记 2 分，不超过 40% 记 1 分；
 *    月付起步价不含限时开放档（与资料面排名同一规则，审计 CE-07）：最便宜的月付档是限时档时，改用最便宜的常规月付档；
 *  - 节点地区：重合度（交集 ÷ 并集）不低于 0.8 记 1 分。
 * 任何一方缺少数据的项目不计分，也不出现在理由里。
 * 理由只用固定句式陈述得分的事实：共同标签（最多两个）、两边的月付起步价、节点地区。
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 */
import { BRAND_TAG_LABEL, BRAND_TAGS } from "./brand-tags";
import { rankBrands } from "./explorer";
import { isLimitedTimePlan } from "./profile-ranking";
import { regularMonthlyPlan } from "./ranking-facts";
import type { BrandTagId, Currency } from "./types";
import type { BrandSummary } from "./view-models";

export interface SimilarBrand {
  brand: BrandSummary;
  /** 与目标品牌共同的分类标签，按 BRAND_TAGS 的顺序 */
  sharedTags: BrandTagId[];
  score: number;
  /** 得分依据的简短说明，只陈述事实 */
  reasons: string[];
}

const POINTS_PER_SHARED_TAG = 2;
/** 理由里最多列出几个共同标签（得分仍按全部共同标签计算，sharedTags 也保留全部） */
const MAX_TAG_REASONS = 2;
/** 月付起步价的两档门槛（百分比）与对应得分 */
const PRICE_CLOSE_PCT = 20;
const PRICE_CLOSE_POINTS = 2;
const PRICE_NEAR_PCT = 40;
const PRICE_NEAR_POINTS = 1;
const REGION_OVERLAP_MIN = 0.8;
const REGION_OVERLAP_POINTS = 1;

const CURRENCY_SYMBOL: Record<Currency, string> = { CNY: "¥", USD: "US$" };

/**
 * 月付起步价及其币种；币种取自对应的套餐，找不到该套餐时按站内默认的人民币。
 * 最便宜的月付档是限时开放档时不拿它比较：改用最便宜的常规月付档，没有常规月付档就不比较价格（审计 CE-07）
 */
function monthlyStart(b: BrandSummary): { price: number; currency: Currency } | null {
  const lowest = b.lowestMonthlyPlan;
  if (!lowest || !Number.isFinite(lowest.price)) return null;
  const plan = b.plans.find((p) => p.id === lowest.planId);
  if (plan && isLimitedTimePlan(plan)) {
    const regular = regularMonthlyPlan(b.plans);
    return regular ? { price: regular.price, currency: regular.currency } : null;
  }
  return { price: lowest.price, currency: plan?.currency ?? "CNY" };
}

/**
 * 较贵的一方比较便宜的一方贵出的比例是否不超过 pct%。
 * 以较低价为基数是最严格的算法：这里成立，换成较高价或平均价作基数也一定成立。
 * 先换算成“分”再做整数比较，避免 9.9、11.88 这类小数的浮点误差影响临界值。
 */
function withinPercent(a: number, b: number, pct: number): boolean {
  const x = Math.round(a * 100);
  const y = Math.round(b * 100);
  const low = Math.min(x, y);
  const high = Math.max(x, y);
  return (high - low) * 100 <= pct * low;
}

/** 两组地区的重合度（交集 ÷ 并集）；两边都没有列出地区时无从比较，返回 null */
function regionOverlap(a: readonly string[], b: readonly string[]): number | null {
  const setA = new Set(a);
  const setB = new Set(b);
  const union = new Set([...setA, ...setB]).size;
  if (union === 0) return null;
  let shared = 0;
  for (const code of setA) if (setB.has(code)) shared += 1;
  return shared / union;
}

/** 价格去掉多余的尾零：20 → ¥20，19.90 → ¥19.9 */
function plainPrice(value: number, currency: Currency): string {
  return `${CURRENCY_SYMBOL[currency]}${Math.round(value * 100) / 100}`;
}

/** “同为”与标签名之间：标签以英文或数字开头时加一个空格，与站内中英文混排的写法一致 */
function sharedTagReason(id: BrandTagId): string {
  const label = BRAND_TAG_LABEL[id];
  return /^[A-Za-z0-9]/.test(label) ? `同为 ${label}` : `同为${label}`;
}

/** 每个标签在这批品牌里有多少家带有 */
function countTagHolders(brands: BrandSummary[]): Map<BrandTagId, number> {
  const holders = new Map<BrandTagId, number>();
  for (const b of brands) {
    for (const id of new Set(b.tags)) holders.set(id, (holders.get(id) ?? 0) + 1);
  }
  return holders;
}

function scoreAgainst(target: BrandSummary, brand: BrandSummary, holders: Map<BrandTagId, number>): SimilarBrand {
  const reasons: string[] = [];
  let score = 0;

  const sharedTags = BRAND_TAGS.map((t) => t.id).filter((id) => target.tags.includes(id) && brand.tags.includes(id));
  score += sharedTags.length * POINTS_PER_SHARED_TAG;
  // 理由里先列这批品牌中较少见的共同标签：人人都有的标签说明不了两家相似。
  // 稳定排序，同样常见的标签保持 BRAND_TAGS 的顺序。
  const featured = [...sharedTags].sort((x, y) => (holders.get(x) ?? 0) - (holders.get(y) ?? 0)).slice(0, MAX_TAG_REASONS);
  for (const id of featured) reasons.push(sharedTagReason(id));

  // 两边都有月付套餐且币种相同才比较价格
  const mine = monthlyStart(target);
  const theirs = monthlyStart(brand);
  if (mine && theirs && mine.currency === theirs.currency) {
    const pair = `（${plainPrice(mine.price, mine.currency)} 与 ${plainPrice(theirs.price, theirs.currency)}）`;
    if (withinPercent(mine.price, theirs.price, PRICE_CLOSE_PCT)) {
      score += PRICE_CLOSE_POINTS;
      reasons.push(`月付起步价接近${pair}`);
    } else if (withinPercent(mine.price, theirs.price, PRICE_NEAR_PCT)) {
      score += PRICE_NEAR_POINTS;
      reasons.push(`月付起步价相差 ${PRICE_NEAR_PCT}% 以内${pair}`);
    }
  }

  if (target.regions && brand.regions) {
    const overlap = regionOverlap(target.regions, brand.regions);
    if (overlap !== null && overlap >= REGION_OVERLAP_MIN) {
      score += REGION_OVERLAP_POINTS;
      reasons.push("节点地区基本一致");
    }
  }

  return { brand, sharedTags, score, reasons };
}

/**
 * 找出与目标品牌相似的品牌，最多 limit 个（默认 3 个）。
 *  - 不含目标品牌自己；演示数据与正式数据互不推荐（isExample 必须一致）。
 *  - 只保留得分大于 0 的品牌，按得分从高到低排列，得分相同的按收录顺序。
 *  - 理由最多列两个共同标签，优先列参与比较的品牌里较少见的。
 *  - 不改动传入的数组。
 */
export function findSimilarBrands(target: BrandSummary, all: BrandSummary[], limit = 3): SimilarBrand[] {
  const candidates = all.filter((b) => b.id !== target.id && b.isExample === target.isExample);
  const holders = countTagHolders([target, ...candidates]);
  // 先排成收录顺序，再按得分做稳定排序，同分的品牌就保持收录顺序
  const scored = rankBrands(candidates, "default")
    .ranked.map((brand) => scoreAgainst(target, brand, holders))
    .filter((s) => s.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(0, Math.floor(limit)));
}
