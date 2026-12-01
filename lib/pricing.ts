import { BILLING_CYCLE_MONTHS, formatMoney } from "./format";
import { TRAFFIC_PENDING_LABEL, trafficPendingOf } from "./traffic-pending";
import type { Currency, Plan } from "./types";

/**
 * 套餐价格换算。
 *
 * 透明原则：年付等长周期套餐的“月均”只是换算值，UI 必须同时显示实际付款周期与一次付款金额。
 * 一次性套餐（one_time）没有“月均”概念，monthlyEquivalent 为 null。
 */

export interface PlanEconomics {
  /** 计费周期月数；一次性套餐为 null */
  months: number | null;
  /** 月均金额（price / months）；一次性套餐为 null */
  monthlyEquivalent: number | null;
  /** 每月可用流量（GB）；按 trafficPeriod 换算；无法换算为 null */
  monthlyTrafficGB: number | null;
  /** 每 GB 成本（按周期总价 / 周期总流量） */
  costPerGB: number | null;
  /** 周期内总流量 */
  totalTrafficGB: number | null;
}

export function computePlanEconomics(plan: Plan): PlanEconomics {
  const months = BILLING_CYCLE_MONTHS[plan.billingCycle];
  const monthlyEquivalent = months ? round2(plan.price / months) : null;

  let totalTrafficGB: number | null = null;
  let monthlyTrafficGB: number | null = null;

  if (plan.trafficGB !== null && plan.trafficGB !== undefined) {
    if (plan.trafficPeriod === "monthly") {
      monthlyTrafficGB = plan.trafficGB;
      totalTrafficGB = months ? plan.trafficGB * months : plan.trafficGB;
    } else if (plan.trafficPeriod === "per_cycle") {
      totalTrafficGB = plan.trafficGB;
      monthlyTrafficGB = months ? round2(plan.trafficGB / months) : null;
    } else {
      // total：一次性总量，不按月换算
      totalTrafficGB = plan.trafficGB;
      monthlyTrafficGB = null;
    }
  }

  // 保留 6 位小数：页面显示时还会再取 3 位，这里如果先取 4 位就成了两次进位——
  // 例如 485 ÷ 4200 = 0.11548，先取 4 位得 0.1155，再取 3 位变成 0.116，而正确的 3 位是 0.115。
  const costPerGB = totalTrafficGB && totalTrafficGB > 0 ? round6(plan.price / totalTrafficGB) : null;

  return { months, monthlyEquivalent, monthlyTrafficGB, costPerGB, totalTrafficGB };
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** 某品牌的最低月均价格（仅考虑可换算的套餐） */
export function lowestMonthlyEquivalent(plans: Plan[]): { value: number; plan: Plan } | null {
  let best: { value: number; plan: Plan } | null = null;
  for (const plan of plans) {
    const eco = computePlanEconomics(plan);
    if (eco.monthlyEquivalent === null) continue;
    if (!best || eco.monthlyEquivalent < best.value) best = { value: eco.monthlyEquivalent, plan };
  }
  return best;
}

/** 某品牌的最低每 GB 成本 */
export function lowestCostPerGB(plans: Plan[]): { value: number; plan: Plan } | null {
  let best: { value: number; plan: Plan } | null = null;
  for (const plan of plans) {
    const eco = computePlanEconomics(plan);
    if (eco.costPerGB === null) continue;
    if (!best || eco.costPerGB < best.value) best = { value: eco.costPerGB, plan };
  }
  return best;
}

export function formatCostPerGB(v: number | null): string {
  if (v === null) return "暂无可核实数据";
  if (v < 0.01) return `¥${v.toFixed(4)}/GB`;
  return `¥${v.toFixed(3)}/GB`;
}

/**
 * 「最低每 GB 成本」那一档的付款说明，例如「凌霄 · 三年付，一次付 ¥4860.00（36 个月）」。
 * 最低单价往往要年付、多年付或买流量包才拿得到：写出付款方式和一次要付的钱，免得读成按月付款也是这个单价。
 * 按 planId 去套餐列表里查；查不到就只写套餐名，不猜付款方式。凡是显示品牌最低每 GB 成本的地方都用它。
 * 那一档的流量是按 TB 换算录入、换算口径待确认的（FLYV、浪网的商业档），末尾加「；流量换算待确认」：单价由这个流量算出（审计 CD-13）。
 */
export function lowestCostPerGBNote(x: {
  lowestCostPerGB: { planId: string; planName: string } | null;
  plans: readonly { id: string; billingLabel: string; months: number | null; price: number; currency: Currency; notes?: string | null }[];
}): string | null {
  const lowest = x.lowestCostPerGB;
  if (!lowest) return null;
  const p = x.plans.find((plan) => plan.id === lowest.planId);
  if (!p) return lowest.planName;
  const upfront = p.months === null || p.months > 1 ? `，一次付 ${formatMoney(p.price, p.currency)}${p.months ? `（${p.months} 个月）` : ""}` : "";
  const pending = trafficPendingOf(p.notes) ? `；${TRAFFIC_PENDING_LABEL}` : "";
  return `${lowest.planName} · ${p.billingLabel}${upfront}${pending}`;
}
