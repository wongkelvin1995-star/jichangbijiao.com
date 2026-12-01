import { formatMoney } from "./format";
import type { Brand, Plan } from "./types";

/**
 * 资料面排名（不含实测）。
 *
 * 背景：综合分（lib/scoring.ts）要五个维度都有分数才输出。站长已说明本站暂不提供实测截图，
 * 两个实测维度暂不计分，客户端与服务两项的编辑评估也还没有录入，所以综合分暂时算不出来。
 * 站长 2026-11-17 决定：先按已核实的资料排出名次。这个文件就是那套规则。
 *
 * 它和综合分是两回事，名字也不一样（「资料分」「资料面排名」），不能互相顶替：
 *  - 只给三样已核实的资料计分：月付入门价、月付各档平均每 GB 单价、订阅链接政策；
 *  - 节点数、地区数、线路类型、协议、成立时间、「不限速」、流媒体与 AI 解锁名单都是品牌方材料，
 *    本站没有逐个核查，一律不读；品牌方提供的测速记录更不会进来；
 *  - 退款、试用、客服渠道、支付方式、支持的系统只展示不计分：要么各家一样，要么要靠判断力分档，
 *    要么「资料没写」不等于「没有」，按没写扣分等于惩罚资料写得少的品牌；
 *  - 赞助、推广链接、优惠码、收录顺序不参与计分，也不用来决定并列品牌的先后——
 *    计算开始前就只留下允许读取的字段（见 pickBrand / pickPlan），其余字段根本进不来；
 *  - 品牌资料本身没有核实（dataStatus 不是 verified）的品牌不参与排名。
 *
 * 规则只写在 PROFILE_RANK_CONFIG 这一张常量表里；页面上的方法说明由 profileRankMethod() 从同一张表生成，
 * 不允许页面写一套、代码算一套。
 *
 * 方案来源：2026-11-17 的独立设计评审（保守方案）。项目实现与原型脚本、以及审查时不看代码、只按规则描述
 * 写的独立复算，对 18 家的名次、分数与分档逐项一致。测试用的是手算的小夹具（tests/profile-ranking.test.ts），
 * 不锁定真实数据——品牌调价后名次本来就该变。逐家的核对清单用 scripts/profile-ranking-report.ts 生成。
 */

export const PROFILE_RANK_CONFIG = {
  version: "资料分 v1（2026-11）",
  boardTitle: "资料面排名",
  /** 固定跟在榜单名称后面的标记，任何出现名次的地方都要带 */
  boardTag: "不含实测",
  scoreName: "资料分",
  /** 权重：整数百分比，合计 100 */
  weights: { entryPrice: 45, unitPrice: 45, subscription: 10 },
  labels: { entryPrice: "月付入门价", unitPrice: "月付每 GB 单价", subscription: "订阅链接政策" },
  /** 价格两项共用的取数范围：只取「已核实、按月付款、人民币标价的常规周期套餐」 */
  pricePlans: {
    billingCycle: "monthly",
    tier: "period",
    dataStatus: "verified",
    currency: "CNY",
    /** 备注含这段文字的套餐不计入：读者看到榜单时不一定还买得到，拿不准就不往好里算 */
    excludeNoteContains: "限时开放",
  },
  /** 价格换成分数：等于榜内中位数得 atMedian 分，每便宜一半加 perHalving 分，每贵一倍减 perHalving 分 */
  priceFormula: { atMedian: 60, perHalving: 40, min: 0, max: 100 },
  /** 订阅链接政策（clients.subscriptionPolicy 枚举）对应的分数 */
  subscriptionPoints: { provided: 100, on_request: 50, not_recommended: 50, not_provided: 0 },
  subscriptionLabels: {
    provided: "正常提供订阅链接",
    on_request: "需向客服申请订阅链接",
    not_recommended: "官方不推荐使用订阅链接",
    not_provided: "不提供订阅链接（仅官方客户端）",
  },
  /** 稳健性检验：三项权重各在基准上下多少个百分点内逐一试算 */
  neighborhoodPct: 10,
  bandLabels: { top: "靠前", middle: "中段", bottom: "靠后" },
} as const;

export type ProfileRankConfig = typeof PROFILE_RANK_CONFIG;
export type ProfileDimension = keyof ProfileRankConfig["weights"];
export type ProfileBand = keyof ProfileRankConfig["bandLabels"];
type SubscriptionPolicy = keyof ProfileRankConfig["subscriptionPoints"];

export const PROFILE_DIMENSIONS = Object.keys(PROFILE_RANK_CONFIG.weights) as ProfileDimension[];

export interface ProfilePlanTier {
  planId: string;
  planName: string;
  price: number;
  trafficGB: number;
  /** 价格 ÷ 每月流量，保留 4 位小数 */
  perGB: number;
}

export interface ProfileRankRow {
  brandId: string;
  /** 名次；资料分相同的品牌并列同一名次，下一个名次跳过并列占掉的位置（1、2、2、4） */
  rank: number;
  tied: boolean;
  /** 资料分，0–100 的整数 */
  total: number;
  scores: Record<ProfileDimension, number>;
  /** 月付入门价取自哪一档 */
  entry: ProfilePlanTier;
  /** 各月付档位每 GB 单价的算术平均，保留 4 位小数 */
  unitPrice: number;
  tiers: ProfilePlanTier[];
  policy: SubscriptionPolicy;
  /** 换权重之后名次是否仍然成立：见 bandOf */
  band: ProfileBand;
  /** 权重邻域内这家出现过的最好与最差名次（并列时按并列的名次数字记，用于显示） */
  rankBest: number;
  rankWorst: number;
}

/** 去掉订阅链接政策重算后，一个品牌的名次怎么变；并列标记照实带上 */
export interface ProfileRankMover {
  brandId: string;
  from: number;
  fromTied: boolean;
  to: number;
  toTied: boolean;
}

/** 「名次跟着什么走」：由数据算出，页面上照实写，不写死 */
export interface ProfileRankDrivers {
  /** 资料分与三项分数各自的等级相关（Spearman，并列取平均名次）；1 表示先后完全一致 */
  rho: Record<ProfileDimension, number>;
  /**
   * 去掉订阅链接政策（价格两项按比例分摊它的权重）重算后，名次变动最大的品牌。
   * 变动一样大的全部列出（按原来的名次先后），不替读者挑出一家；
   * 名次都没变、或各家订阅政策得分都一样（这时的变动只来自取整）为 null。
   */
  withoutSubscription: { places: number; movers: ProfileRankMover[] } | null;
}

/**
 * 被排除的限时套餐对这家品牌的实际影响，页面据此逐家说明，不写一句固定的结论。
 * 按品牌判断一次，同一品牌的几条限时档共用同一个结论（不会一句说入门价变了、下一句又说没变）：
 *  - entry_changed：至少有一条限时档比最便宜的常规月付档便宜，入门价改按常规月付档 entry 计；
 *  - entry_unchanged：常规月付档不比任何一条限时档贵，入门价不受影响；
 *  - no_regular_tier：去掉限时档以后没有可计分的月付档，品牌因此不参与排名；
 *  - brand_unranked：品牌因为别的原因（资料未核实、订阅政策未写明）不参与排名。
 */
export type ExcludedPlanEffect = { kind: "entry_changed"; entry: ProfilePlanTier } | { kind: "entry_unchanged" } | { kind: "no_regular_tier" } | { kind: "brand_unranked" };

export interface ProfileExcludedPlan {
  brandId: string;
  planId: string;
  planName: string;
  price: number;
  trafficGB: number;
  effect: ExcludedPlanEffect;
}

export interface ProfileRanking {
  rows: ProfileRankRow[];
  /** 缺计分所需资料、不参与排名的品牌；不补 0 分，也不用别家的数值代替 */
  unranked: { brandId: string; missing: string[] }[];
  medians: { entryPrice: number; unitPrice: number };
  /** 按规则排除的套餐（目前只有备注写明限时开放的），以及它对这家品牌的实际影响 */
  excludedPlans: ProfileExcludedPlan[];
  /** 稳健性检验一共试了多少组权重 */
  neighborhoodCombos: number;
  drivers: ProfileRankDrivers | null;
}

/** 计分允许读取的品牌字段。别的字段——包括全部商业字段和品牌自述——在这里就被丢掉了。 */
interface ScoringBrand {
  id: string;
  verified: boolean;
  policy: string | null;
}
/** 计分允许读取的套餐字段 */
interface ScoringPlan {
  id: string;
  brandId: string;
  name: string;
  billingCycle: string;
  tier: string | null;
  dataStatus: string;
  currency: string;
  price: number | null;
  trafficGB: number | null;
  trafficPeriod: string | null;
  notes: string | null;
}

function pickBrand(b: Brand): ScoringBrand {
  return { id: b.id, verified: b.dataStatus === "verified", policy: b.clients?.subscriptionPolicy ?? null };
}
function pickPlan(p: Plan): ScoringPlan {
  return {
    id: p.id,
    brandId: p.brandId,
    name: p.name,
    billingCycle: p.billingCycle,
    tier: p.tier ?? null,
    dataStatus: p.dataStatus,
    currency: p.currency,
    price: typeof p.price === "number" ? p.price : null,
    trafficGB: typeof p.trafficGB === "number" ? p.trafficGB : null,
    trafficPeriod: p.trafficPeriod ?? null,
    notes: p.notes ?? null,
  };
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** 中位数：从小到大排，取中间两个的平均（个数为奇数时取正中间那个） */
export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (!n) return Number.NaN;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** 价格换成分数：对数刻度，限制在 min–max，四舍五入到整数 */
export function priceScore(value: number, med: number, f: ProfileRankConfig["priceFormula"] = PROFILE_RANK_CONFIG.priceFormula): number {
  return Math.round(Math.min(f.max, Math.max(f.min, f.atMedian - f.perHalving * Math.log2(value / med))));
}

/**
 * 这个套餐是否因为「限时开放」而不计入资料分。
 * 计分（priceInputs）与综合资料卡（lib/ranking-facts.ts）都用这一个判断，
 * 卡片上遇到限时档会注明「不计入资料分」，两处说法不会对不上。
 */
export function isLimitedTimePlan(plan: { notes?: string | null }, cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): boolean {
  return typeof plan.notes === "string" && plan.notes.includes(cfg.pricePlans.excludeNoteContains);
}

interface PriceInputs {
  tiers: ProfilePlanTier[];
  excluded: ScoringPlan[];
}

/** 一个品牌用来算价格分的月付档位，按价格从低到高 */
function priceInputs(brandId: string, plans: ScoringPlan[], cfg: ProfileRankConfig): PriceInputs {
  const pp = cfg.pricePlans;
  const eligible = plans.filter(
    (p) =>
      p.brandId === brandId &&
      p.billingCycle === pp.billingCycle &&
      p.tier === pp.tier &&
      p.dataStatus === pp.dataStatus &&
      p.currency === pp.currency &&
      // 月付套餐的流量要么按月重置、要么按周期（一个月）给一次，两种都是「每月多少」
      (p.trafficPeriod === "monthly" || p.trafficPeriod === "per_cycle") &&
      p.price !== null &&
      p.price > 0 &&
      p.trafficGB !== null &&
      p.trafficGB > 0,
  );
  const excluded = eligible.filter((p) => isLimitedTimePlan(p, cfg));
  const used = eligible
    .filter((p) => !excluded.includes(p))
    .sort((a, b) => (a.price as number) - (b.price as number) || (b.trafficGB as number) - (a.trafficGB as number) || (a.id < b.id ? -1 : 1));
  return {
    excluded,
    tiers: used.map((p) => ({
      planId: p.id,
      planName: p.name,
      price: p.price as number,
      trafficGB: p.trafficGB as number,
      perGB: round4((p.price as number) / (p.trafficGB as number)),
    })),
  };
}

interface Candidate {
  brandId: string;
  policy: SubscriptionPolicy;
  entry: ProfilePlanTier;
  unitPrice: number;
  tiers: ProfilePlanTier[];
}

interface Scored extends Candidate {
  scores: Record<ProfileDimension, number>;
  total: number;
  rank: number;
  tied: boolean;
  /** 并列组里有几家（不并列为 1） */
  tieSize: number;
}

/** 用一组权重给全部候选品牌算分并排出名次 */
function scoreCandidates(candidates: Candidate[], weights: Record<ProfileDimension, number>, cfg: ProfileRankConfig): { rows: Scored[]; medians: ProfileRanking["medians"] } {
  const medians = {
    entryPrice: median(candidates.map((c) => c.entry.price)),
    unitPrice: round4(median(candidates.map((c) => c.unitPrice))),
  };
  const rows: Scored[] = candidates.map((c) => {
    const scores = {
      entryPrice: priceScore(c.entry.price, medians.entryPrice, cfg.priceFormula),
      unitPrice: priceScore(c.unitPrice, medians.unitPrice, cfg.priceFormula),
      subscription: cfg.subscriptionPoints[c.policy],
    };
    // 权重与分项分都是整数：用整数运算四舍五入（.5 进位），不受浮点误差影响，
    // 页面上显示的三个分项分乘以权重相加就能复算出显示的资料分
    const sum = weights.entryPrice * scores.entryPrice + weights.unitPrice * scores.unitPrice + weights.subscription * scores.subscription;
    return { ...c, scores, total: Math.floor((sum + 50) / 100), rank: 0, tied: false, tieSize: 1 };
  });
  // 资料分高的在前；同分并列。并列品牌的显示先后按品牌 id 的字母顺序——
  // 不用收录顺序（displayOrder），不用任何商业字段，也不拿第二个指标硬拆。
  rows.sort((a, b) => b.total - a.total || (a.brandId < b.brandId ? -1 : a.brandId > b.brandId ? 1 : 0));
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1;
  });
  for (const r of rows) {
    r.tieSize = rows.filter((x) => x.rank === r.rank).length;
    r.tied = r.tieSize > 1;
  }
  return { rows, medians };
}

interface RankRange {
  /** 出现过的最好名次（并列时就是并列的名次数字，也是并列组占的第一个位置） */
  best: number;
  /** 出现过的最差名次数字（显示用） */
  worst: number;
  /** 出现过的最差位置：并列组占掉的最后一个位置（名次 + 并列家数 − 1），判断分档用 */
  worstPos: number;
}

/**
 * 稳健性检验：三项权重各在基准 ±neighborhoodPct 个百分点之内（步长 1、不为负、合计 100）逐组试算，
 * 记下每家出现过的最好与最差名次。
 */
function rankRanges(candidates: Candidate[], cfg: ProfileRankConfig): { combos: number; range: Map<string, RankRange> } {
  const base = cfg.weights;
  const step = cfg.neighborhoodPct;
  const range = new Map<string, RankRange>();
  let combos = 0;
  for (let w1 = base.entryPrice - step; w1 <= base.entryPrice + step; w1++) {
    for (let w2 = base.unitPrice - step; w2 <= base.unitPrice + step; w2++) {
      const w3 = 100 - w1 - w2;
      if (w1 < 0 || w2 < 0 || w3 < Math.max(0, base.subscription - step) || w3 > base.subscription + step) continue;
      combos++;
      for (const r of scoreCandidates(candidates, { entryPrice: w1, unitPrice: w2, subscription: w3 }, cfg).rows) {
        const e = range.get(r.brandId) ?? { best: Number.POSITIVE_INFINITY, worst: 0, worstPos: 0 };
        e.best = Math.min(e.best, r.rank);
        e.worst = Math.max(e.worst, r.rank);
        e.worstPos = Math.max(e.worstPos, r.rank + r.tieSize - 1);
        range.set(r.brandId, e);
      }
    }
  }
  return { combos, range };
}

/**
 * 分档：换权重之后，占的位置始终落在前三分之一以内的才算「靠前」，始终落在后三分之一以内的才算「靠后」，
 * 其余都是「中段」——中段品牌的名次会随权重变动，不应逐名解读。
 *
 * 用的是位置而不是名次数字：三家并列第 2 名占的是第 2–4 位，最差位置记 4。
 * 这样全部并列时不会人人都算「靠前」，并列组跨过三分之一的边界时也不会多算。
 *
 * 边界按比例算、不取整，而且前后对称：后三分之一按倒数的位置算（倒数第 k 位 = total + 1 − 位置）。
 * 18 家时前 6 位算前三分之一、倒数 6 位（第 13–18 位）算后三分之一；
 * 19 家时同样是前 6 位与倒数 6 位（第 14–19 位）——「靠后」不会比「靠前」多一个名额。
 */
export function bandOf(bestPos: number, worstPos: number, total: number): ProfileBand {
  if (worstPos <= total / 3) return "top";
  if (total + 1 - bestPos <= total / 3) return "bottom";
  return "middle";
}

/** 等级相关（Spearman）：先把两列数各自换成名次（并列取平均名次），再算这两列名次的相关系数 */
export function spearman(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return Number.NaN;
  const rank = (vs: number[]) => {
    const order = vs.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const out = new Array<number>(n);
    for (let i = 0; i < n; ) {
      let j = i;
      while (j + 1 < n && order[j + 1].v === order[i].v) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) out[order[k].i] = avg;
      i = j + 1;
    }
    return out;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const mx = mean(rx);
  const my = mean(ry);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  // 某一列全部相同（没有先后可言）时相关系数没有定义
  return dx === 0 || dy === 0 ? Number.NaN : num / Math.sqrt(dx * dy);
}

/** 去掉订阅链接政策后的权重：价格两项按原来的比例分摊它的那一份，合计仍是 100（45 / 45 / 10 → 50 / 50 / 0） */
export function weightsWithoutSubscription(cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): Record<ProfileDimension, number> {
  const w = cfg.weights;
  const entry = Math.round((w.entryPrice * 100) / (w.entryPrice + w.unitPrice));
  return { entryPrice: entry, unitPrice: 100 - entry, subscription: 0 };
}

/**
 * 去掉订阅链接政策重算（权重见 weightsWithoutSubscription），找出名次变动最大的品牌。
 * 变动一样大的全部列出，顺序同原来的名次（并列按品牌 id）。
 */
function subscriptionMovers(base: Scored[], candidates: Candidate[], cfg: ProfileRankConfig): ProfileRankDrivers["withoutSubscription"] {
  // 各家订阅政策得分都一样时，这一项不影响先后；重算出来的名次变动只会来自取整，不能算到它头上
  if (new Set(base.map((r) => r.scores.subscription)).size < 2) return null;
  const alt = new Map(scoreCandidates(candidates, weightsWithoutSubscription(cfg), cfg).rows.map((r) => [r.brandId, r]));
  const moves: ProfileRankMover[] = base.map((r) => {
    const a = alt.get(r.brandId) as Scored;
    return { brandId: r.brandId, from: r.rank, fromTied: r.tied, to: a.rank, toTied: a.tied };
  });
  const places = Math.max(0, ...moves.map((m) => Math.abs(m.to - m.from)));
  if (!places) return null;
  return { places, movers: moves.filter((m) => Math.abs(m.to - m.from) === places) };
}

function computeDrivers(base: Scored[], candidates: Candidate[], cfg: ProfileRankConfig): ProfileRankDrivers | null {
  if (base.length < 3) return null;
  const totals = base.map((r) => r.total);
  const rho = {} as Record<ProfileDimension, number>;
  for (const d of Object.keys(cfg.weights) as ProfileDimension[]) rho[d] = spearman(totals, base.map((r) => r.scores[d]));
  return { rho, withoutSubscription: subscriptionMovers(base, candidates, cfg) };
}

/**
 * 给已发布的品牌算资料分、排名次。
 * 调用方负责只传入要参与排名的品牌（已发布、非演示）；这里只读 pickBrand / pickPlan 留下的字段。
 */
export function computeProfileRanking(brands: Brand[], plans: Plan[], cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): ProfileRanking {
  const scoringPlans = plans.map(pickPlan);
  const candidates: Candidate[] = [];
  const unranked: ProfileRanking["unranked"] = [];
  const excludedPlans: ProfileRanking["excludedPlans"] = [];

  for (const b of brands.map(pickBrand)) {
    const pi = priceInputs(b.id, scoringPlans, cfg);
    const missing: string[] = [];
    if (!b.verified) missing.push("品牌资料未核实");
    if (!pi.tiers.length) missing.push("没有已核实的月付常规套餐");
    const policy = b.policy !== null && b.policy in cfg.subscriptionPoints ? (b.policy as SubscriptionPolicy) : null;
    if (!policy) missing.push("订阅链接政策未写明");
    if (pi.excluded.length) {
      // 影响按品牌判断一次：只要有一条限时档比常规入门档便宜，入门价就是因为排除它们才换的
      const cheapestExcluded = Math.min(...pi.excluded.map((p) => p.price as number));
      const effect: ExcludedPlanEffect = !pi.tiers.length
        ? { kind: "no_regular_tier" }
        : missing.length
          ? { kind: "brand_unranked" }
          : cheapestExcluded < pi.tiers[0].price
            ? { kind: "entry_changed", entry: pi.tiers[0] }
            : { kind: "entry_unchanged" };
      for (const p of pi.excluded) {
        excludedPlans.push({ brandId: b.id, planId: p.id, planName: p.name, price: p.price as number, trafficGB: p.trafficGB as number, effect });
      }
    }
    if (missing.length || !policy) {
      unranked.push({ brandId: b.id, missing });
      continue;
    }
    const perGB = pi.tiers.map((t) => t.perGB);
    candidates.push({
      brandId: b.id,
      policy,
      entry: pi.tiers[0],
      unitPrice: round4(perGB.reduce((a, c) => a + c, 0) / perGB.length),
      tiers: pi.tiers,
    });
  }

  if (!candidates.length) {
    return { rows: [], unranked, medians: { entryPrice: Number.NaN, unitPrice: Number.NaN }, excludedPlans, neighborhoodCombos: 0, drivers: null };
  }

  const base = scoreCandidates(candidates, cfg.weights, cfg);
  const { combos, range } = rankRanges(candidates, cfg);
  const n = base.rows.length;
  const rows: ProfileRankRow[] = base.rows.map((r) => {
    const e = range.get(r.brandId) ?? { best: r.rank, worst: r.rank, worstPos: r.rank + r.tieSize - 1 };
    return {
      brandId: r.brandId,
      rank: r.rank,
      tied: r.tied,
      total: r.total,
      scores: r.scores,
      entry: r.entry,
      unitPrice: r.unitPrice,
      tiers: r.tiers,
      policy: r.policy,
      band: bandOf(e.best, e.worstPos, n),
      rankBest: e.best,
      rankWorst: e.worst,
    };
  });
  return { rows, unranked, medians: base.medians, excludedPlans, neighborhoodCombos: combos, drivers: computeDrivers(base.rows, candidates, cfg) };
}

/** 方法说明：全部由常量表生成，方法页与榜单用的是同一份文字 */
export function profileRankMethod(cfg: ProfileRankConfig = PROFILE_RANK_CONFIG) {
  const f = cfg.priceFormula;
  const sp = cfg.subscriptionPoints;
  const scale = `等于榜内品牌的中位数得 ${f.atMedian} 分，是中位数的一半得 ${f.atMedian + f.perHalving} 分，是中位数的两倍得 ${f.atMedian - f.perHalving} 分（对数刻度：${f.atMedian} − ${f.perHalving} × log2(本品牌数值 ÷ 中位数)，限制在 ${f.min}–${f.max}，四舍五入到整数）`;
  const scope = `只取已核实、按月付款、人民币标价的常规周期套餐；季付、半年付、年付与多年付、年付小包、一次性流量包、独享定制套餐都不算，备注写明「${cfg.pricePlans.excludeNoteContains}」的套餐也不算；价格是标价，不含优惠码折扣`;
  const policies = (Object.keys(sp) as SubscriptionPolicy[]).map((k) => `${cfg.subscriptionLabels[k]} ${sp[k]} 分`).join("；");
  return {
    items: [
      {
        key: "entryPrice" as const,
        label: cfg.labels.entryPrice,
        weightPct: cfg.weights.entryPrice,
        rule: `该品牌最便宜的月付套餐卖多少钱，也就是「先买一个月试试」最少要花的钱。${scale}。`,
      },
      {
        key: "unitPrice" as const,
        label: cfg.labels.unitPrice,
        weightPct: cfg.weights.unitPrice,
        rule: `该品牌每一档月付套餐的每 GB 单价（价格 ÷ 每月流量，保留 4 位小数）取算术平均，不挑其中任何一档，免得靠一个超大流量档把单价拉低。${scale}。`,
      },
      {
        key: "subscription" as const,
        label: cfg.labels.subscription,
        weightPct: cfg.weights.subscription,
        rule: `能不能用 Clash、小火箭这类第三方客户端，按品牌档案里登记的订阅链接政策给分：${policies}。`,
      },
    ],
    scope: `取数范围：${scope}。品牌资料本身没有核实的品牌不参与排名。`,
    total: `${cfg.scoreName} = 三项分数 × 权重相加，四舍五入到整数（.5 进位）。分项分都是整数，用页面上显示的分项分就能复算。`,
    ties: `${cfg.scoreName}相同的品牌并列同一名次，下一个名次跳过并列占掉的位置；并列品牌不分先后，显示顺序按品牌 ID 的字母顺序，与收录顺序、推广合作都无关。`,
    missing: "品牌资料未核实、没有已核实的月付常规套餐、或订阅链接政策未写明的品牌不参与排名，列在榜单之后并写明缺哪一项；不用 0 分、平均分或其他品牌的数值代替。",
    bands: `把三项权重各在基准上下 ${cfg.neighborhoodPct} 个百分点内逐组试算：占的位置始终在前三分之一的标「${cfg.bandLabels.top}」，始终在后三分之一（按倒数的位置算，和前三分之一一样多）的标「${cfg.bandLabels.bottom}」，其余都是「${cfg.bandLabels.middle}」。并列按并列组占的全部位置算：三家并列第 2 名占第 2–4 位，所以并列组跨过三分之一的边界时算「${cfg.bandLabels.middle}」；表里「换权重后」写的是出现过的名次数字，并列时就是并列的名次。中段品牌的名次会随权重变动，相差两三分不代表有明显差距。`,
    relative: `${cfg.scoreName}是相对分：以榜内品牌的中位数为 ${f.atMedian} 分，品牌增减或任何一家调价，所有品牌的分数都会跟着小幅变动。`,
    notScored:
      "不计分的资料：节点数、地区数、线路类型、协议、成立时间、是否限速、流媒体与 AI 解锁名单都是品牌方材料，本站没有逐个核查；退款、试用、客服渠道、支付方式、支持的系统只展示不计分。赞助、推广链接、优惠码与收录顺序不参与计分，也不用来决定并列品牌的先后。品牌方提供的测速记录不会进入计算。",
  };
}

/** 榜单上必须出现的限制说明，顺序即显示顺序；第一条要放在最显眼的位置 */
export function profileRankDisclaimers(cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): string[] {
  return [
    "这是资料面的排名，不是速度或稳定性的排名。本站暂不提供实测截图，名次不含任何实测数据，不代表哪家更快、更稳；名次靠前也不等于推荐。",
    `计分只用三项已核实的资料：${cfg.labels.entryPrice}、${cfg.labels.unitPrice}、${cfg.labels.subscription}。九成权重是月付价格，名次基本跟着月付价格走，和套餐价格榜的排序比较接近；便宜不等于好。`,
    "价格只算按月付款的常规套餐标价，不含优惠码折扣；年付、多年付、一次性流量包、定制套餐和限时开放的套餐不参与计分。",
    `只有标了「${cfg.bandLabels.top}」「${cfg.bandLabels.bottom}」的品牌经得起换权重；「${cfg.bandLabels.middle}」品牌的名次会随权重变动，资料分相同的品牌并列、不分先后。`,
    "本站的购买入口含推广链接。推广链接、优惠码、赞助与收录顺序不参与计分，也不用来决定并列品牌的先后。",
    "退款与试用条件不计分，付款前请看各品牌的「购买前留意」。建议先月付验证，再考虑长周期。",
  ];
}

/** 等级相关系数换成一句话：按绝对值分强弱，负数写明方向，不把「先后大多相反」说成「关系不大」 */
export function closeness(rho: number): string {
  if (Number.isNaN(rho)) return "无法比较";
  if (rho >= 0.7) return "很接近";
  if (rho >= 0.4) return "部分一致";
  if (rho > -0.4) return "关系不大";
  return "大多相反";
}

function rankPhrase(rank: number, tied: boolean): string {
  return `${tied ? "并列" : ""}第 ${rank} 名`;
}

function movePhrase(m: ProfileRankMover): string {
  return `从${rankPhrase(m.from, m.fromTied)}${m.to < m.from ? "升到" : "降到"}${rankPhrase(m.to, m.toTied)}`;
}

/**
 * 「名次主要跟着什么走」：由当前数据算出来的一句话，页面上照实写。
 * 数据变了，这句话跟着变；不写死某个系数或某个品牌。变动最大的品牌有几家就写几家。
 */
export function profileRankDriversText(drivers: ProfileRankDrivers | null, nameOf: (brandId: string) => string, cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): string | null {
  if (!drivers) return null;
  const { rho, withoutSubscription: shift } = drivers;
  const fmt = (v: number) => (Number.isNaN(v) ? "无法计算" : v.toFixed(2));
  const parts = [
    `按当前数据，${cfg.scoreName}的高低和「${cfg.labels.entryPrice}」的先后${closeness(rho.entryPrice)}（等级相关系数 ${fmt(rho.entryPrice)}，1 表示先后完全一致），和「${cfg.labels.unitPrice}」的先后${closeness(rho.unitPrice)}（${fmt(rho.unitPrice)}）。`,
  ];
  if (shift) {
    const head = `「${cfg.labels.subscription}」只占 ${cfg.weights.subscription}% 的权重，但去掉这一项重算（价格两项按比例分摊它的权重），`;
    if (shift.movers.length === 1) {
      const m = shift.movers[0];
      parts.push(`${head}名次变动最大的是${nameOf(m.brandId)}（${shift.places} 名）：${movePhrase(m)}。`);
    } else {
      const list = shift.movers.map((m) => `${nameOf(m.brandId)}${movePhrase(m)}`).join("；");
      parts.push(`${head}名次变动最大的有 ${shift.movers.length} 家，各变动 ${shift.places} 名：${list}。`);
    }
  }
  return parts.join("");
}

/**
 * 按规则不计入资料分的套餐：先列出套餐和原因，再逐家写明实际影响（入门价换没换、品牌是否因此不参与排名）。
 * 影响由 computeProfileRanking 按数据判断，这里只负责把它写成句子，不写一句固定的结论。
 */
export function profileExcludedPlansText(excluded: ProfileExcludedPlan[], nameOf: (brandId: string) => string, cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): string | null {
  if (!excluded.length) return null;
  const list = excluded.map((p) => `${nameOf(p.brandId)}「${p.planName}」${formatMoney(p.price)} / ${p.trafficGB} GB`).join("；");
  const effects = new Set(
    excluded.map((p) => {
      const name = nameOf(p.brandId);
      switch (p.effect.kind) {
        case "entry_changed":
          return `${name}的入门价因此按最便宜的常规月付档「${p.effect.entry.planName}」${formatMoney(p.effect.entry.price)} 计。`;
        case "entry_unchanged":
          return `${name}的常规月付档不比限时档贵，入门价不受影响。`;
        case "no_regular_tier":
          return `${name}去掉这类套餐后没有可计分的月付档，因此不参与排名。`;
        case "brand_unranked":
          return `${name}因为其他原因不参与排名，见榜单后的说明。`;
      }
    }),
  );
  return `按规则不计入${cfg.scoreName}的套餐：${list}。备注写明「${cfg.pricePlans.excludeNoteContains}」，读者看到榜单时不一定还买得到，所以这类套餐既不算入门价，也不算进每 GB 单价的平均。${[...effects].join("")}`;
}

/** 品牌页评分卡上的口径提示：资料分与「套餐性价比」用的套餐范围不同，两者高低可能相反 */
export function profileScopeNote(cfg: ProfileRankConfig = PROFILE_RANK_CONFIG): string {
  return `${cfg.scoreName}只算按月付款的常规套餐；下面「套餐性价比」取的是全部周期（含年付、多年付）里最低的每 GB 成本，口径不同，两者高低可能相反。`;
}
