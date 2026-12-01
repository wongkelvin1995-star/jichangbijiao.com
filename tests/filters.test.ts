import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyFilters, cheapestMatch, countActiveFilters, DEFAULT_FILTERS, isPlanLevelActive, matchingPlans, representativePlan, sortBrands } from "../lib/filters";
import type { BrandSummary } from "../lib/view-models";

import { makeBrandSummary, makePlanView } from "./helpers";

const summary = (over: Partial<BrandSummary> & Pick<BrandSummary, "id" | "name">): BrandSummary => makeBrandSummary(over);

/* ---------- 夹具：品牌层面的汇总字段与套餐保持一致 ---------- */

/** 一条套餐资料都没有 */
const unknown = summary({ id: "unknown", name: "未核实" });

/** 只有一个月付小包：¥8，每月 50 GB，¥0.16/GB */
const cheapMonthly = makePlanView({ id: "c-m", brandId: "cheap", name: "小包", price: 8, trafficGB: 50, monthlyEquivalent: 8, monthlyTrafficGB: 50, totalTrafficGB: 50, costPerGB: 0.16 });
const cheap = summary({
  id: "cheap",
  name: "便宜",
  plans: [cheapMonthly],
  lowestMonthly: { value: 8, planId: "c-m", planName: "小包", billingLabel: "月付", price: 8, months: 1 },
  lowestCostPerGB: { value: 0.16, planId: "c-m", planName: "小包" },
  maxMonthlyTrafficGB: 50,
  billingCycles: ["monthly"],
  regions: ["HK", "SG"],
  clientPlatforms: ["windows", "android"],
  deviceLimit: 2,
});

/**
 * 月付 ¥30 / 每月 100 GB（¥0.30/GB），年付 ¥240 / 每月 300 GB（月均 ¥20，¥0.0667/GB）。
 * 品牌层面的最低月均（¥20）、最低每 GB（¥0.0667）、最大月流量（300 GB）都来自年付——
 * 按月付款拿不到其中任何一个。
 */
const premiumMonthly = makePlanView({ id: "p-m", brandId: "premium", name: "月付标准", price: 30, trafficGB: 100, monthlyEquivalent: 30, monthlyTrafficGB: 100, totalTrafficGB: 100, costPerGB: 0.3 });
const premiumAnnual = makePlanView({
  id: "p-y",
  brandId: "premium",
  name: "年付大包",
  billingCycle: "annual",
  billingLabel: "年付",
  price: 240,
  trafficGB: 300,
  months: 12,
  monthlyEquivalent: 20,
  monthlyTrafficGB: 300,
  totalTrafficGB: 3600,
  costPerGB: 0.066667,
  kind: "annual",
});
const premium = summary({
  id: "premium",
  name: "专线",
  plans: [premiumMonthly, premiumAnnual],
  lowestMonthly: { value: 20, planId: "p-y", planName: "年付大包", billingLabel: "年付", price: 240, months: 12 },
  lowestCostPerGB: { value: 0.066667, planId: "p-y", planName: "年付大包" },
  maxMonthlyTrafficGB: 300,
  billingCycles: ["monthly", "annual"],
  regions: ["HK", "JP", "SG", "US"],
  clientPlatforms: ["windows", "macos", "ios", "android", "linux", "router"],
  deviceLimit: "unlimited",
  speed: { ...unknown.speed, count: 12, regions: ["HK", "JP"] },
});

/** 只有一个一次性流量包：¥30，共 200 GB，¥0.15/GB；没有月均价，也没有每月流量 */
const oneTimePack = makePlanView({
  id: "o-1",
  brandId: "pack",
  name: "流量包",
  billingCycle: "one_time",
  billingLabel: "一次性",
  price: 30,
  trafficGB: 200,
  trafficPeriod: "total",
  months: null,
  monthlyEquivalent: null,
  monthlyTrafficGB: null,
  totalTrafficGB: 200,
  costPerGB: 0.15,
  kind: "one_time",
});
const packOnly = summary({
  id: "pack",
  name: "只有流量包",
  plans: [oneTimePack],
  lowestCostPerGB: { value: 0.15, planId: "o-1", planName: "流量包" },
  billingCycles: ["one_time"],
  regions: ["HK"],
  clientPlatforms: ["windows"],
  deviceLimit: 3,
});

/** 月付 ¥15，流量未核实（所以也没有每 GB 成本） */
const unknownTrafficPlan = makePlanView({ id: "u-m", brandId: "untraffic", name: "流量待核实", price: 15, trafficGB: null, monthlyEquivalent: 15, monthlyTrafficGB: null, totalTrafficGB: null, costPerGB: null });
const untraffic = summary({
  id: "untraffic",
  name: "流量未核实",
  plans: [unknownTrafficPlan],
  lowestMonthly: { value: 15, planId: "u-m", planName: "流量待核实", billingLabel: "月付", price: 15, months: 1 },
  billingCycles: ["monthly"],
});

const all = [unknown, cheap, premium];
const ids = (r: { results: BrandSummary[] }) => r.results.map((b) => b.id);

describe("applyFilters", () => {
  it("无筛选条件时返回全部", () => {
    const r = applyFilters(all, DEFAULT_FILTERS);
    assert.equal(r.results.length, 3);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(r.matched, {});
  });

  it("预算筛选：缺少可核实价格的品牌不参与匹配并计数", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, budget: 10 });
    assert.deepEqual(ids(r), ["cheap"]);
    assert.equal(r.excludedForMissing, 1);
  });

  it("地区需全部包含", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, regions: ["HK", "JP"] });
    assert.deepEqual(ids(r), ["premium"]);
  });

  it("设备数量：不限设备满足任何下限，缺失不匹配", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, minDevices: 3 });
    assert.deepEqual(ids(r), ["premium"]);
    assert.equal(r.excludedForMissing, 1);
    const u = applyFilters(all, { ...DEFAULT_FILTERS, minDevices: "unlimited" });
    assert.deepEqual(ids(u), ["premium"]);
  });

  it("只看有实测资料", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, requireTests: true });
    assert.deepEqual(ids(r), ["premium"]);
  });

  it("购买周期：品牌没有这个周期的套餐是不符合，不算资料缺失", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, cycle: "annual" });
    assert.deepEqual(ids(r), ["premium"]);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(
      r.matched.premium.map((p) => p.id),
      ["p-y"],
    );
  });

  it("组合条件可产生空结果", () => {
    const r = applyFilters(all, { ...DEFAULT_FILTERS, budget: 10, regions: ["US"] });
    assert.equal(r.results.length, 0);
  });
});

describe("套餐条件要由同一个套餐同时满足", () => {
  it("月付 + 每 GB ≤ ¥0.10：不再匹配只有年付才拿得到这个单价的品牌", () => {
    // 旧规则会匹配 premium：品牌最低每 GB ¥0.0667 ≤ ¥0.10，而且「有」月付套餐——但这两样不在同一个套餐上
    assert.ok(premium.lowestCostPerGB!.value <= 0.1 && premium.billingCycles.includes("monthly"));
    const monthly = applyFilters([cheap, premium], { ...DEFAULT_FILTERS, cycle: "monthly", maxCostPerGB: 0.1 });
    assert.deepEqual(ids(monthly), []);
    assert.equal(monthly.excludedForMissing, 0);

    const annual = applyFilters([cheap, premium], { ...DEFAULT_FILTERS, cycle: "annual", maxCostPerGB: 0.1 });
    assert.deepEqual(ids(annual), ["premium"]);
    const anyCycle = applyFilters([cheap, premium], { ...DEFAULT_FILTERS, maxCostPerGB: 0.1 });
    assert.deepEqual(
      anyCycle.matched.premium.map((p) => p.id),
      ["p-y"],
    );
  });

  it("月均预算与每月流量要落在同一个套餐上，不把便宜的小套餐和贵的大套餐拼在一起", () => {
    // 年付大包：月均 ¥20、每月 300 GB，两项都满足
    assert.deepEqual(ids(applyFilters([cheap, premium], { ...DEFAULT_FILTERS, budget: 25, minTraffic: 200 })), ["premium"]);
    // 限定月付：月付标准 ¥30 超预算，品牌层面的 ¥20 和 300 GB 都来自年付，不能拿来凑
    assert.deepEqual(ids(applyFilters([cheap, premium], { ...DEFAULT_FILTERS, budget: 25, minTraffic: 200, cycle: "monthly" })), []);
    // 小包 ¥8、每月 50 GB：预算够，但流量不够 200 GB
    assert.deepEqual(ids(applyFilters([cheap], { ...DEFAULT_FILTERS, budget: 10, minTraffic: 200 })), []);
    assert.deepEqual(ids(applyFilters([cheap], { ...DEFAULT_FILTERS, budget: 10, minTraffic: 50 })), ["cheap"]);
  });

  it("一次性流量包：每 GB 成本可以筛；月均预算与每月流量对它不适用", () => {
    assert.deepEqual(ids(applyFilters([packOnly], { ...DEFAULT_FILTERS, maxCostPerGB: 0.2 })), ["pack"]);
    // 没选周期、按月均预算筛：只有流量包，没有可比的月度数字 → 资料缺失
    const noCycle = applyFilters([packOnly], { ...DEFAULT_FILTERS, budget: 50 });
    assert.deepEqual(ids(noCycle), []);
    assert.equal(noCycle.excludedForMissing, 1);
    // 选了「一次性」又按月均预算筛：两项条件本来就不能同时成立 → 普通的不符合，不算资料缺失
    const oneTime = applyFilters([packOnly], { ...DEFAULT_FILTERS, budget: 50, cycle: "one_time" });
    assert.deepEqual(ids(oneTime), []);
    assert.equal(oneTime.excludedForMissing, 0);
    assert.deepEqual(ids(applyFilters([packOnly], { ...DEFAULT_FILTERS, cycle: "one_time", maxCostPerGB: 0.2 })), ["pack"]);
  });

  it("流量未核实：按流量或每 GB 成本筛时算资料缺失；按预算筛不受影响；选了品牌没有的周期是不符合", () => {
    for (const f of [{ minTraffic: 50 }, { maxCostPerGB: 0.5 }]) {
      const r = applyFilters([untraffic], { ...DEFAULT_FILTERS, ...f });
      assert.deepEqual(ids(r), []);
      assert.equal(r.excludedForMissing, 1, JSON.stringify(f));
    }
    assert.deepEqual(ids(applyFilters([untraffic], { ...DEFAULT_FILTERS, budget: 20 })), ["untraffic"]);
    const annual = applyFilters([untraffic], { ...DEFAULT_FILTERS, cycle: "annual", maxCostPerGB: 0.5 });
    assert.deepEqual(ids(annual), []);
    assert.equal(annual.excludedForMissing, 0);
  });

  it("判定与条件先后无关：只要有一项明确不符合，就不算资料缺失", () => {
    // 套餐条件无从判断（只有流量包、按月均预算筛），但地区明确不符合
    const r = applyFilters([packOnly], { ...DEFAULT_FILTERS, budget: 50, regions: ["US"] });
    assert.deepEqual(ids(r), []);
    assert.equal(r.excludedForMissing, 0);
  });

  it("没有套餐条件时不返回 matched；isPlanLevelActive 只看四个套餐条件", () => {
    assert.equal(isPlanLevelActive(DEFAULT_FILTERS), false);
    assert.equal(isPlanLevelActive({ ...DEFAULT_FILTERS, regions: ["HK"], minDevices: 3, requireTests: true }), false);
    for (const f of [{ budget: 10 }, { minTraffic: 50 }, { maxCostPerGB: 0.1 }, { cycle: "monthly" as const }]) assert.equal(isPlanLevelActive({ ...DEFAULT_FILTERS, ...f }), true);
    assert.deepEqual(applyFilters(all, { ...DEFAULT_FILTERS, regions: ["HK"] }).matched, {});
  });

  it("matchingPlans：没有任何套餐条件时返回全部套餐；没有套餐资料时按有无数值条件区分缺失与不符合", () => {
    assert.deepEqual(
      matchingPlans(premium, DEFAULT_FILTERS).plans.map((p) => p.id),
      ["p-m", "p-y"],
    );
    assert.deepEqual(matchingPlans(unknown, { ...DEFAULT_FILTERS, cycle: "monthly" }), { plans: [], missing: false });
    assert.deepEqual(matchingPlans(unknown, { ...DEFAULT_FILTERS, maxCostPerGB: 0.1 }), { plans: [], missing: true });
  });
});

describe("cheapestMatch：卡片上写付款最少的那个套餐", () => {
  it("实际付款金额最低的优先；同价时每 GB 成本低的在前", () => {
    assert.equal(cheapestMatch([premiumAnnual, premiumMonthly])?.id, "p-m");
    const sameA = makePlanView({ id: "s-a", price: 20, costPerGB: 0.2 });
    const sameB = makePlanView({ id: "s-b", price: 20, costPerGB: 0.1 });
    assert.equal(cheapestMatch([sameA, sameB])?.id, "s-b");
    assert.equal(cheapestMatch([]), null);
  });
});

describe("sortBrands", () => {
  it("默认按收录顺序排列，未设置顺序的排最后", () => {
    const second = summary({ id: "second", name: "甲", displayOrder: 2 });
    const first = summary({ id: "first", name: "乙", displayOrder: 1 });
    const sixth = summary({ id: "sixth", name: "丙", displayOrder: 6 });
    const unordered = summary({ id: "unordered", name: "阿" });
    assert.deepEqual(
      sortBrands([unordered, sixth, second, first], "default").map((b) => b.id),
      ["first", "second", "sixth", "unordered"],
    );
  });

  it("按月均价格升序，缺失排最后", () => {
    assert.deepEqual(
      sortBrands(all, "price-asc").map((b) => b.id),
      ["cheap", "premium", "unknown"],
    );
  });
  it("按流量降序，缺失排最后", () => {
    assert.deepEqual(
      sortBrands(all, "traffic-desc").map((b) => b.id),
      ["premium", "cheap", "unknown"],
    );
  });
  it("按每 GB 成本升序（没有套餐条件时看品牌全部套餐里最低的）", () => {
    assert.deepEqual(
      sortBrands(all, "gb-asc").map((b) => b.id),
      ["premium", "cheap", "unknown"],
    );
  });

  it("不改变原数组", () => {
    const copy = [...all];
    sortBrands(all, "price-desc");
    assert.deepEqual(all, copy);
  });
});

/*
 * 检验排序口径的一对品牌：品牌层面的数字（来自年付）与「只看月付」时的数字，给出相反的先后。
 *  flip：月付 ¥25 / 每月 100 GB（¥0.25/GB）；年付 ¥120 / 每月 500 GB（月均 ¥10，¥0.02/GB）
 *  mono：只有月付 ¥15 / 每月 200 GB（¥0.075/GB）
 */
const flipMonthly = makePlanView({ id: "f-m", brandId: "flip", name: "月付档", price: 25, trafficGB: 100, monthlyEquivalent: 25, monthlyTrafficGB: 100, totalTrafficGB: 100, costPerGB: 0.25 });
const flipAnnual = makePlanView({
  id: "f-y",
  brandId: "flip",
  name: "年付档",
  billingCycle: "annual",
  billingLabel: "年付",
  price: 120,
  trafficGB: 500,
  months: 12,
  monthlyEquivalent: 10,
  monthlyTrafficGB: 500,
  totalTrafficGB: 6000,
  costPerGB: 0.02,
  kind: "annual",
});
const flip = summary({
  id: "flip",
  name: "翻转",
  plans: [flipMonthly, flipAnnual],
  lowestMonthly: { value: 10, planId: "f-y", planName: "年付档", billingLabel: "年付", price: 120, months: 12 },
  lowestCostPerGB: { value: 0.02, planId: "f-y", planName: "年付档" },
  maxMonthlyTrafficGB: 500,
  billingCycles: ["monthly", "annual"],
});
const monoMonthly = makePlanView({ id: "m-m", brandId: "mono", name: "唯一档", price: 15, trafficGB: 200, monthlyEquivalent: 15, monthlyTrafficGB: 200, totalTrafficGB: 200, costPerGB: 0.075 });
const mono = summary({
  id: "mono",
  name: "单档",
  plans: [monoMonthly],
  lowestMonthly: { value: 15, planId: "m-m", planName: "唯一档", billingLabel: "月付", price: 15, months: 1 },
  lowestCostPerGB: { value: 0.075, planId: "m-m", planName: "唯一档" },
  maxMonthlyTrafficGB: 200,
  billingCycles: ["monthly"],
});

function pack(id: string, brandId: string, price: number, totalGB: number) {
  return makePlanView({
    id,
    brandId,
    name: `${totalGB} GB 包`,
    billingCycle: "one_time",
    billingLabel: "一次性",
    price,
    trafficGB: totalGB,
    trafficPeriod: "total",
    months: null,
    monthlyEquivalent: null,
    monthlyTrafficGB: null,
    totalTrafficGB: totalGB,
    costPerGB: Math.round((price / totalGB) * 1e6) / 1e6,
    kind: "one_time",
  });
}

describe("排序：有套餐条件时按卡片上写的代表套餐排", () => {
  const pair = [flip, mono];
  const order = (f: Partial<typeof DEFAULT_FILTERS>, sort: Parameters<typeof sortBrands>[1]) => {
    const r = applyFilters(pair, { ...DEFAULT_FILTERS, ...f });
    return sortBrands(r.results, sort, r.matched).map((b) => b.id);
  };

  it("没有套餐条件时按品牌全部套餐排（这里是年付的数字）", () => {
    const by = (sort: Parameters<typeof sortBrands>[1]) => sortBrands(pair, sort).map((b) => b.id);
    assert.deepEqual(by("price-asc"), ["flip", "mono"]); // ¥10 < ¥15
    assert.deepEqual(by("price-desc"), ["mono", "flip"]);
    assert.deepEqual(by("traffic-desc"), ["flip", "mono"]); // 500 GB > 200 GB
    assert.deepEqual(by("traffic-asc"), ["mono", "flip"]);
    assert.deepEqual(by("gb-asc"), ["flip", "mono"]); // ¥0.02 < ¥0.075
  });

  it("只看月付时，五种排序的先后都和上面相反：年付的数字不能拿来给月付排序", () => {
    const m = { cycle: "monthly" as const };
    assert.deepEqual(order(m, "price-asc"), ["mono", "flip"]); // ¥15 < ¥25
    assert.deepEqual(order(m, "price-desc"), ["flip", "mono"]);
    assert.deepEqual(order(m, "traffic-desc"), ["mono", "flip"]); // 200 GB > 100 GB
    assert.deepEqual(order(m, "traffic-asc"), ["flip", "mono"]);
    assert.deepEqual(order(m, "gb-asc"), ["mono", "flip"]); // ¥0.075 < ¥0.25
  });

  it("一个品牌有几个符合条件的套餐时，按排序选代表：月均取最低、流量取每月最大、每 GB 取最低、默认取付款最少", () => {
    const f = { maxCostPerGB: 0.5 }; // flip 的两个套餐都符合
    const r = applyFilters([flip], { ...DEFAULT_FILTERS, ...f });
    assert.equal(representativePlan(r.matched.flip, "price-asc")?.id, "f-y");
    assert.equal(representativePlan(r.matched.flip, "price-desc")?.id, "f-y");
    assert.equal(representativePlan(r.matched.flip, "traffic-desc")?.id, "f-y");
    assert.equal(representativePlan(r.matched.flip, "traffic-asc")?.id, "f-y");
    assert.equal(representativePlan(r.matched.flip, "gb-asc")?.id, "f-y");
    assert.equal(representativePlan(r.matched.flip, "default")?.id, "f-m"); // 付款 ¥25 < ¥120
    // 最小、最大取反了先后就会变：flip 的代表是月均 ¥10、每月 500 GB；mono 是 ¥15、200 GB
    assert.deepEqual(order(f, "price-asc"), ["flip", "mono"]);
    assert.deepEqual(order(f, "traffic-desc"), ["flip", "mono"]);
  });

  it("只看一次性流量包时，价格按实际付款金额、流量按总流量排（流量包没有月均价与每月流量）", () => {
    const pa = summary({ id: "pa", name: "包甲", plans: [pack("a-1", "pa", 30, 200)], billingCycles: ["one_time"] });
    const pb = summary({ id: "pb", name: "包乙", plans: [pack("b-1", "pb", 20, 400)], billingCycles: ["one_time"] });
    const r = applyFilters([pa, pb], { ...DEFAULT_FILTERS, cycle: "one_time" });
    const by = (sort: Parameters<typeof sortBrands>[1]) => sortBrands(r.results, sort, r.matched).map((b) => b.id);
    assert.deepEqual(by("price-asc"), ["pb", "pa"]); // ¥20 < ¥30
    assert.deepEqual(by("price-desc"), ["pa", "pb"]);
    assert.deepEqual(by("traffic-desc"), ["pb", "pa"]); // 共 400 GB > 共 200 GB
    assert.deepEqual(by("traffic-asc"), ["pa", "pb"]);
  });
});

describe("边界与混合资料", () => {
  it("边界值算符合：月均正好等于预算、每 GB 正好等于上限、每月流量正好等于下限", () => {
    const exactPlan = makePlanView({ id: "e-m", brandId: "exact", price: 20, trafficGB: 200, monthlyEquivalent: 20, monthlyTrafficGB: 200, totalTrafficGB: 200, costPerGB: 0.1 });
    const exact = summary({ id: "exact", name: "正好", plans: [exactPlan] });
    assert.deepEqual(ids(applyFilters([exact], { ...DEFAULT_FILTERS, budget: 20 })), ["exact"]);
    assert.deepEqual(ids(applyFilters([exact], { ...DEFAULT_FILTERS, maxCostPerGB: 0.1 })), ["exact"]);
    assert.deepEqual(ids(applyFilters([exact], { ...DEFAULT_FILTERS, minTraffic: 200 })), ["exact"]);
  });

  it("同一品牌既有流量未核实的定制档、也有普通档：按普通档判断，不算资料缺失", () => {
    const custom = makePlanView({ id: "x-c", brandId: "mixed", name: "定制", price: 600, trafficGB: null, monthlyEquivalent: 600, monthlyTrafficGB: null, totalTrafficGB: null, costPerGB: null, tier: "custom" });
    const normal = makePlanView({ id: "x-n", brandId: "mixed", name: "普通", price: 20, trafficGB: 100, monthlyEquivalent: 20, monthlyTrafficGB: 100, totalTrafficGB: 100, costPerGB: 0.2 });
    const mixed = summary({ id: "mixed", name: "混合", plans: [custom, normal] });
    for (const f of [{ minTraffic: 50 }, { maxCostPerGB: 0.5 }]) {
      const r = applyFilters([mixed], { ...DEFAULT_FILTERS, ...f });
      assert.deepEqual(ids(r), ["mixed"], JSON.stringify(f));
      assert.equal(r.excludedForMissing, 0, JSON.stringify(f));
      assert.deepEqual(
        r.matched.mixed.map((p) => p.id),
        ["x-n"],
      );
    }
  });

  it("cheapestMatch 同价同单价时按套餐 id 取，结果稳定", () => {
    const later = makePlanView({ id: "t-2", price: 20, costPerGB: 0.2 });
    const earlier = makePlanView({ id: "t-1", price: 20, costPerGB: 0.2 });
    assert.equal(cheapestMatch([later, earlier])?.id, "t-1");
  });
});

describe("countActiveFilters", () => {
  it("统计激活的筛选条件数量", () => {
    assert.equal(countActiveFilters(DEFAULT_FILTERS), 0);
    assert.equal(countActiveFilters({ ...DEFAULT_FILTERS, budget: 10, regions: ["HK", "JP"], requireTests: true }), 4);
  });
});
