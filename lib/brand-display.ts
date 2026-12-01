/**
 * 品牌页侧栏、正文与对比文章对照表共用的两句资料说明（审计 CD-12）：
 *  - 地区数：资料列出的地区里只有一部分给出节点数时说清楚，不把「列出的地区」读成「覆盖的地区」；
 *  - 设备限制：品牌说明不限设备、但部分套餐类别有台数限制时分开写，不只写「官方说明不限」。
 * 只整理已有字段，不产生新数字。纯函数，服务端与客户端都可以直接使用。
 */
import { deviceLimitLabel, PLAN_TIER_LABEL } from "./format";
import type { Plan, RegionCode } from "./types";

/** 「共 13 个地区，其中 6 个给出节点数」；全部给出节点数或没有分地区节点数时只写「共 N 个地区」 */
export function regionCountNote(regions: readonly RegionCode[], nodesByRegion: Partial<Record<RegionCode, number>> | null | undefined): string {
  const base = `共 ${regions.length} 个地区`;
  if (!nodesByRegion) return base;
  const counted = regions.filter((r) => typeof nodesByRegion[r] === "number").length;
  return counted > 0 && counted < regions.length ? `${base}，其中 ${counted} 个给出节点数` : base;
}

/** deviceLimitSummary 读到的套餐字段：品牌页的 PlanView 与 data/plans.json 的 Plan 都可以直接传 */
export interface DeviceLimitPlan {
  tier?: Plan["tier"];
  deviceLimit?: number | "unlimited" | null;
}

/**
 * 设备限制的写法。品牌说明不限设备、但有套餐写了台数时：「不限时流量包限 1–3 台，其余套餐官方说明不限」（类别名取 PLAN_TIER_LABEL，没有类别的按周期套餐）；
 * 其余情况与 deviceLimitLabel 相同（品牌写了台数就写台数，没有资料写「暂无可核实数据」）。
 */
export function deviceLimitSummary(brandLimit: number | "unlimited" | null | undefined, plans: readonly DeviceLimitPlan[]): string {
  const limited = plans.flatMap((p) => (typeof p.deviceLimit === "number" ? [{ tier: p.tier ?? "period", limit: p.deviceLimit }] : []));
  if (brandLimit !== "unlimited" || !limited.length) return deviceLimitLabel(brandLimit);
  const tiers = [...new Set(limited.map((p) => p.tier))].map((t) => PLAN_TIER_LABEL[t]);
  const min = Math.min(...limited.map((p) => p.limit));
  const max = Math.max(...limited.map((p) => p.limit));
  return `${tiers.join("、")}限 ${min === max ? min : `${min}–${max}`} 台，其余套餐官方说明不限`;
}
