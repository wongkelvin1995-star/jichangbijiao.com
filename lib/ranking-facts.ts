import { CLIENT_PLATFORM_LABEL, formatGB, formatMoney, nodeCountLabel } from "./format";
import { formatCostPerGB } from "./pricing";
import { isLimitedTimePlan, PROFILE_RANK_CONFIG } from "./profile-ranking";
import { FIELD_TEST_DIMENSIONS, FIELD_TEST_POLICY, type FieldTestPolicy, type ScoreDimension } from "./scoring";
import { TRAFFIC_PENDING_LABEL, trafficPendingOf } from "./traffic-pending";
import type { BrandSummary, ScoreView } from "./view-models";

/**
 * 排行榜卡片上的「已核实综合资料」。
 *
 * 榜单在没有综合分的时候，不再把每个品牌写成一串「数据不足」的进度，而是把已经核对过的资料摆出来：
 * 套餐与价格、线路与节点、设备与客户端、客服与退款，以及品牌卡里那条「注意」。
 *
 * 这里只做整理和排版，不产生任何新数字：
 *  - 每一段文字都直接取自 BrandSummary 里已有的字段，字段为空就不写那一段；
 *  - 一整行都没有可写的内容时 text 为 null，页面显示「暂无可核实数据」，不补零也不估算；
 *  - 不给分、不排序；名次只由综合分或资料面排名（lib/profile-ranking.ts）决定。
 */

export type BrandFactKey = "plans" | "network" | "clients" | "support" | "caution";

export interface BrandFact {
  key: BrandFactKey;
  label: string;
  /** null 表示这一行没有可核实的内容 */
  text: string | null;
}

export type BrandFactInput = Pick<
  BrandSummary,
  | "planCount"
  | "verifiedPlanCount"
  | "lowestMonthlyPlan"
  | "lowestCostPerGB"
  | "lineTypes"
  | "protocols"
  | "regions"
  | "nodeCount"
  | "nodeCountPlus"
  | "deviceLimit"
  | "clientPlatforms"
  | "subscriptionLabel"
  | "supportChannels"
  | "refundNote"
  | "card"
> & {
  /**
   * 用来查「每 GB 最低」那个套餐是哪种计费周期，以及最便宜的月付档是不是限时档
   * （限时档不计入资料分，卡片上要注明，并给出计分用的常规月付起价）
   */
  plans: Pick<BrandSummary["plans"][number], "id" | "billingLabel" | "name" | "price" | "kind" | "tier" | "notes" | "trafficGB">[];
};

const SEP = " · ";

/** 最便宜的常规月付档：月付、常规周期档（tier 为 period）、不是限时开放档；没有为 undefined。综合资料卡与品牌速览共用 */
export function regularMonthlyPlan<P extends Pick<BrandSummary["plans"][number], "kind" | "tier" | "notes" | "price">>(plans: readonly P[]): P | undefined {
  return plans
    .filter((p) => p.kind === "monthly" && p.tier === PROFILE_RANK_CONFIG.pricePlans.tier && !isLimitedTimePlan(p))
    .sort((x, y) => x.price - y.price)[0];
}

export function buildBrandFacts(b: BrandFactInput): BrandFact[] {
  // 套餐与价格：月付价是实际按月支付的金额；每 GB 最低注明来自哪一档、哪种周期，
  // 免得把年付才有的单价读成月付也能拿到
  const plans: string[] = [];
  if (b.planCount > 0) {
    plans.push(b.verifiedPlanCount >= b.planCount ? `${b.planCount} 个套餐全部已核验` : `${b.planCount} 个套餐，其中 ${b.verifiedPlanCount} 个已核验`);
    if (b.lowestMonthlyPlan) {
      const lowest = b.lowestMonthlyPlan;
      // 带上档位名：最便宜的月付档可能是限时档（如「节假日限时」），不写名字读者看不出来
      const traffic = lowest.trafficGB !== null ? `，每月 ${formatGB(lowest.trafficGB)}` : "";
      const lowestPlan = b.plans.find((p) => p.id === lowest.planId);
      if (lowestPlan && isLimitedTimePlan(lowestPlan)) {
        // 限时档：照实写出来，但注明它不计入资料分；再给出资料分实际用的常规月付起价，
        // 免得同一页上名次表写一个起价、资料卡写另一个却不说为什么
        plans.push(`月付 ${formatMoney(lowest.price)} 起（${lowest.planName}${traffic}；${PROFILE_RANK_CONFIG.pricePlans.excludeNoteContains}，不计入${PROFILE_RANK_CONFIG.scoreName}）`);
        const regular = regularMonthlyPlan(b.plans);
        if (regular) {
          const rt = regular.trafficGB !== null ? `，每月 ${formatGB(regular.trafficGB)}` : "";
          plans.push(`常规月付 ${formatMoney(regular.price)} 起（${regular.name}${rt}）`);
        }
      } else {
        plans.push(`月付 ${formatMoney(lowest.price)} 起（${lowest.planName}${traffic}）`);
      }
    }
    if (b.lowestCostPerGB) {
      const lowestPlan = b.plans.find((p) => p.id === b.lowestCostPerGB?.planId);
      const cycle = lowestPlan?.billingLabel;
      // 这一档的流量按 TB 换算录入、口径待确认时，单价也跟着待确认（审计 CD-13）
      const pending = trafficPendingOf(lowestPlan?.notes) ? `，${TRAFFIC_PENDING_LABEL}` : "";
      // formatCostPerGB 自带 /GB 后缀，前面不再写「每 GB」
      plans.push(`最低 ${formatCostPerGB(b.lowestCostPerGB.value)}（${b.lowestCostPerGB.planName}${cycle ? `，${cycle}` : ""}${pending}）`);
    }
  }

  const network: string[] = [];
  if (b.lineTypes?.length) network.push(b.lineTypes.join("、"));
  // 协议和线路类别是两层东西，分开写，不混成一项
  if (b.protocols?.length) network.push(`协议 ${b.protocols.join("、")}`);
  if (b.regions?.length) network.push(`${b.regions.length} 个地区`);
  if (b.nodeCount !== null) network.push(`${nodeCountLabel(b.nodeCount, b.nodeCountPlus)} 个节点`);

  const clients: string[] = [];
  if (b.deviceLimit !== null) clients.push(b.deviceLimit === "unlimited" ? "官方说明不限设备" : `限 ${b.deviceLimit} 台设备`);
  if (b.clientPlatforms?.length) clients.push(b.clientPlatforms.map((p) => CLIENT_PLATFORM_LABEL[p]).join("、"));
  if (b.subscriptionLabel) clients.push(b.subscriptionLabel);

  const support: string[] = [];
  if (b.supportChannels?.length) support.push(`客服：${b.supportChannels.join("、")}`);
  if (b.refundNote) support.push(`退款：${b.refundNote}`);

  const facts: BrandFact[] = [
    { key: "plans", label: "套餐与价格", text: plans.length ? plans.join(SEP) : null },
    { key: "network", label: "线路与节点", text: network.length ? network.join(SEP) : null },
    { key: "clients", label: "设备与客户端", text: clients.length ? clients.join(SEP) : null },
    { key: "support", label: "客服与退款", text: support.length ? support.join(SEP) : null },
  ];
  // 「注意」来自品牌卡说明，没有录入就不占一行
  if (b.card?.caution) facts.push({ key: "caution", label: "购买前留意", text: b.card.caution });
  return facts;
}

export interface FieldTestRow {
  label: string;
  text: string;
  /** paused：站点口径暂不计分；sufficient：已达门槛；insufficient：有记录但没到门槛 */
  state: "paused" | "sufficient" | "insufficient";
}

/**
 * 卡片上的实测一栏。
 * 两个实测维度都因站点口径不计分时，合成一行口径说明；
 * 只要有品牌已经有本站测速记录，就照旧分两行写各自的门槛进度。
 */
export function buildFieldTestRows(dimensions: ScoreView["dimensions"], policy: FieldTestPolicy = FIELD_TEST_POLICY): FieldTestRow[] {
  const dims = dimensions.filter((d) => FIELD_TEST_DIMENSIONS.includes(d.key as ScoreDimension));
  if (!dims.length) return [];
  if (dims.every((d) => d.paused)) return [{ label: "实测数据", text: `${policy.statement}，暂不计分`, state: "paused" }];
  return dims.map((d) => ({ label: d.label, text: d.completeness, state: d.sufficient ? "sufficient" : d.paused ? "paused" : "insufficient" }));
}

export interface DimensionCoverage {
  total: number;
  /** 这个维度已经有分数的品牌数 */
  scored: number;
  /** 所有品牌在这个维度上都是因站点口径不计分 */
  paused: boolean;
}

/** 某个评分维度在全部品牌里的覆盖情况，用于权重图例旁的状态说明 */
export function dimensionCoverage(brands: Pick<BrandSummary, "score">[], key: string): DimensionCoverage {
  const dims = brands.map((b) => b.score.dimensions.find((d) => d.key === key)).filter((d): d is ScoreView["dimensions"][number] => !!d);
  return {
    total: dims.length,
    scored: dims.filter((d) => d.sufficient && d.score !== null).length,
    paused: dims.length > 0 && dims.every((d) => d.paused),
  };
}

/**
 * 真实（非演示）品牌的实测维度是否全部因站点口径而不计分。
 * 榜单、模块说明、首屏统计卡都用这一个判断，免得同一页上一处说「暂不计分」、另一处说「数据不足」。
 */
export function fieldTestsPausedFor(brands: Pick<BrandSummary, "score" | "isExample">[]): boolean {
  const real = brands.filter((b) => !b.isExample);
  return real.length > 0 && FIELD_TEST_DIMENSIONS.every((d) => dimensionCoverage(real, d).paused);
}

/** 不依赖实测、但目前没有任何品牌有分数的评分维度（现在是客户端与服务两项的编辑评估） */
export function unscoredEditorialDimensions(brands: Pick<BrandSummary, "score" | "isExample">[]): string[] {
  const real = brands.filter((b) => !b.isExample);
  const first = real[0]?.score.dimensions ?? [];
  return first
    .filter((d) => !FIELD_TEST_DIMENSIONS.includes(d.key as ScoreDimension))
    .filter((d) => {
      const c = dimensionCoverage(real, d.key);
      return c.total > 0 && c.scored === 0;
    })
    .map((d) => d.label);
}

export function coverageLabel(c: DimensionCoverage): string {
  if (c.total === 0) return "暂无品牌";
  if (c.paused) return "暂不计分";
  if (c.scored === 0) return "尚未评分";
  if (c.scored === c.total) return `${c.total} 个品牌均已计分`;
  return `${c.scored}/${c.total} 个品牌已计分`;
}
