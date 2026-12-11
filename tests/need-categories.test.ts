/**
 * 首页「按需求选择机场」（lib/need-categories.ts，2026-12-11）：条件现算、没有符合的品牌就不显示、不含演示品牌。
 * 运行：npx tsx --test tests/need-categories.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BIG_TRAFFIC_MIN, buildNeedCategories, LOW_BUDGET_MAX, type NeedBrandInput } from "../lib/need-categories";

const brand = (over: Partial<NeedBrandInput> & Pick<NeedBrandInput, "slug">): NeedBrandInput => ({
  name: over.slug,
  isExample: false,
  displayOrder: null,
  lowestMonthlyPlan: null,
  lowestCostPerGB: null,
  maxMonthlyTrafficGB: null,
  billingCycles: ["monthly"],
  deviceLimit: "unlimited",
  clientPlatforms: ["windows", "macos", "ios", "android"],
  planKinds: ["monthly"],
  ...over,
});

describe("按需求选择机场", () => {
  const input = [
    brand({ slug: "a", displayOrder: 1, lowestMonthlyPlan: { price: 19.99, trafficGB: 120 }, lowestCostPerGB: { value: 0.1 }, maxMonthlyTrafficGB: 2000, billingCycles: ["monthly", "triennial"] }),
    brand({ slug: "b", displayOrder: 2, lowestMonthlyPlan: { price: 25, trafficGB: 150 }, lowestCostPerGB: { value: 0.2 }, maxMonthlyTrafficGB: 600, clientPlatforms: ["windows", "router"] }),
    brand({ slug: "c", displayOrder: 3, lowestMonthlyPlan: { price: 14.9, trafficGB: 100 }, lowestCostPerGB: { value: 0.3 }, maxMonthlyTrafficGB: 1000, planKinds: ["monthly", "one_time"] }),
    brand({ slug: "demo", isExample: true, lowestMonthlyPlan: { price: 1, trafficGB: 1 } }),
  ];
  const cats = buildNeedCategories(input);
  const get = (id: string) => cats.find((c) => c.id === id);

  it("低预算：月付不超过门槛，按价格从低到高；不含演示品牌", () => {
    assert.equal(LOW_BUDGET_MAX, 20);
    assert.deepEqual(get("low-budget")?.brands.map((b) => b.slug), ["c", "a"]);
  });

  it("每 GB 成本低：前三分之一（3 家取 1 家）", () => {
    assert.deepEqual(get("low-cost-per-gb")?.brands.map((b) => b.slug), ["a"]);
  });

  it("大流量、长期付费、路由器、偶尔使用都按数据条件判断", () => {
    assert.ok(BIG_TRAFFIC_MIN >= 1000);
    assert.deepEqual(get("big-traffic")?.brands.map((b) => b.slug), ["a"]);
    assert.deepEqual(get("long-term")?.brands.map((b) => b.slug), ["a"]);
    assert.deepEqual(get("router")?.brands.map((b) => b.slug), ["b"]);
    assert.deepEqual(get("occasional")?.brands.map((b) => b.slug), ["c"]);
  });

  it("没有符合条件的品牌时，这一类不出现", () => {
    const only = buildNeedCategories([brand({ slug: "x", lowestMonthlyPlan: { price: 30, trafficGB: 100 } })]);
    assert.ok(!only.some((c) => c.id === "low-budget"));
    assert.ok(!only.some((c) => c.id === "router"));
    assert.ok(only.every((c) => c.brands.length > 0));
  });
});
