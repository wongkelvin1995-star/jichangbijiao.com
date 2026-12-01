import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computePlanEconomics, formatCostPerGB, lowestCostPerGB, lowestMonthlyEquivalent } from "../lib/pricing";
import type { Plan } from "../lib/types";

const base: Omit<Plan, "id" | "billingCycle" | "price" | "trafficGB" | "trafficPeriod"> = {
  brandId: "b",
  name: "p",
  currency: "CNY",
  dataStatus: "verified",
  sourceIds: ["s"],
  updatedAt: "2026-11-01",
};

function plan(p: Partial<Plan> & Pick<Plan, "id" | "billingCycle" | "price" | "trafficGB" | "trafficPeriod">): Plan {
  return { ...base, ...p };
}

describe("computePlanEconomics", () => {
  it("月付每月重置：月均 = 价格，每 GB = 价格 / 月流量", () => {
    const e = computePlanEconomics(plan({ id: "m", billingCycle: "monthly", price: 15, trafficGB: 100, trafficPeriod: "monthly" }));
    assert.equal(e.months, 1);
    assert.equal(e.monthlyEquivalent, 15);
    assert.equal(e.monthlyTrafficGB, 100);
    assert.equal(e.totalTrafficGB, 100);
    assert.equal(e.costPerGB, 0.15);
  });

  it("年付每月重置：月均 = 价格 / 12，周期总流量 = 月流量 × 12", () => {
    const e = computePlanEconomics(plan({ id: "a", billingCycle: "annual", price: 120, trafficGB: 100, trafficPeriod: "monthly" }));
    assert.equal(e.months, 12);
    assert.equal(e.monthlyEquivalent, 10);
    assert.equal(e.totalTrafficGB, 1200);
    assert.equal(e.costPerGB, 0.1);
  });

  it("季付周期总量：月流量 = 总量 / 3", () => {
    const e = computePlanEconomics(plan({ id: "q", billingCycle: "quarterly", price: 60, trafficGB: 300, trafficPeriod: "per_cycle" }));
    assert.equal(e.months, 3);
    assert.equal(e.monthlyEquivalent, 20);
    assert.equal(e.monthlyTrafficGB, 100);
    assert.equal(e.totalTrafficGB, 300);
    assert.equal(e.costPerGB, 0.2);
  });

  it("一次性流量包：没有月均概念，仍可计算每 GB", () => {
    const e = computePlanEconomics(plan({ id: "o", billingCycle: "one_time", price: 30, trafficGB: 200, trafficPeriod: "total", validityDays: 180 }));
    assert.equal(e.months, null);
    assert.equal(e.monthlyEquivalent, null);
    assert.equal(e.monthlyTrafficGB, null);
    assert.equal(e.totalTrafficGB, 200);
    assert.equal(e.costPerGB, 0.15);
  });

  it("每 GB 成本保留 6 位小数，显示时只取一次整，不会两次进位", () => {
    // 485 ÷ (350 × 12) = 0.1154761…；先取 4 位再取 3 位会变成 0.116，正确的 3 位是 0.115
    const e = computePlanEconomics(plan({ id: "y", billingCycle: "annual", price: 485, trafficGB: 350, trafficPeriod: "monthly" }));
    assert.equal(e.costPerGB, 0.115476);
    assert.equal(formatCostPerGB(e.costPerGB), "¥0.115/GB");
  });

  it("流量未核实时每 GB 成本为 null（不得估算）", () => {
    const e = computePlanEconomics(plan({ id: "n", billingCycle: "monthly", price: 15, trafficGB: null, trafficPeriod: "monthly" }));
    assert.equal(e.costPerGB, null);
    assert.equal(e.monthlyTrafficGB, null);
    assert.equal(e.monthlyEquivalent, 15);
  });
});

describe("lowest helpers", () => {
  const plans = [
    plan({ id: "m", billingCycle: "monthly", price: 15, trafficGB: 100, trafficPeriod: "monthly" }),
    plan({ id: "a", billingCycle: "annual", price: 120, trafficGB: 100, trafficPeriod: "monthly" }),
    plan({ id: "o", billingCycle: "one_time", price: 30, trafficGB: 200, trafficPeriod: "total" }),
  ];
  it("最低月均来自年付换算，但保留原套餐以便展示实际付款周期", () => {
    const r = lowestMonthlyEquivalent(plans);
    assert.equal(r?.value, 10);
    assert.equal(r?.plan.id, "a");
    assert.equal(r?.plan.price, 120);
  });
  it("最低每 GB 成本", () => {
    const r = lowestCostPerGB(plans);
    assert.equal(r?.value, 0.1);
    assert.equal(r?.plan.id, "a");
  });
  it("空列表返回 null", () => {
    assert.equal(lowestMonthlyEquivalent([]), null);
    assert.equal(lowestCostPerGB([]), null);
  });
});
