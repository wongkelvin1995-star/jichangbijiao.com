import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyExplorerFilters,
  countActiveExplorerFilters,
  DEFAULT_EXPLORER_FILTERS,
  EXPLORER_SORT_OPTIONS,
  isPlanLevelActive,
  matchesQuery,
  matchingPlans,
  normalizeQuery,
  planPriceMetric,
  planTrafficMetric,
  rankBrands,
  sortMetric,
  STATUS_FILTER_OPTIONS,
  type ExplorerFilters,
  type ExplorerSortKey,
  type StatusFilter,
} from "../lib/explorer";
import type { BrandSummary, PlanView } from "../lib/view-models";

import { makeBrandSummary, makePlanView, makeStatuses } from "./helpers";

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;

const filters = (over: Partial<ExplorerFilters>): ExplorerFilters => ({ ...DEFAULT_EXPLORER_FILTERS, ...over });
const ids = (list: { id: string }[]): string[] => list.map((x) => x.id);

/** 月付套餐：月均价等于价格，每月流量等于流量额度；流量为 null 表示未核实 */
function monthly(id: string, price: number, trafficGB: number | null): PlanView {
  return makePlanView({
    id,
    price,
    trafficGB,
    monthlyEquivalent: price,
    monthlyTrafficGB: trafficGB,
    totalTrafficGB: trafficGB,
    costPerGB: trafficGB === null ? null : round4(price / trafficGB),
  });
}

/** 年付套餐（流量每月重置）：月均价 = 价格 / 12 */
function annual(id: string, price: number, monthlyGB: number): PlanView {
  return makePlanView({
    id,
    kind: "annual",
    billingCycle: "annual",
    billingLabel: "年付",
    price,
    months: 12,
    monthlyEquivalent: round2(price / 12),
    trafficGB: monthlyGB,
    monthlyTrafficGB: monthlyGB,
    totalTrafficGB: monthlyGB * 12,
    costPerGB: round4(price / (monthlyGB * 12)),
  });
}

/** 一次性套餐：没有月均价与每月流量，只有实际付款金额与总流量 */
function pack(id: string, kind: "one_time" | "non_expiring", price: number, totalGB: number | null): PlanView {
  return makePlanView({
    id,
    kind,
    billingCycle: "one_time",
    billingLabel: "一次性",
    price,
    trafficGB: totalGB,
    trafficPeriod: "total",
    validityDays: kind === "non_expiring" ? "never" : 180,
    tier: "one_time",
    months: null,
    monthlyEquivalent: null,
    monthlyTrafficGB: null,
    totalTrafficGB: totalGB,
    costPerGB: totalGB === null ? null : round4(price / totalGB),
  });
}

describe("筛选与排序选项", () => {
  it("排序选项的顺序、名称与指标名称固定", () => {
    assert.deepEqual(EXPLORER_SORT_OPTIONS, [
      { key: "default", label: "默认（收录顺序）", metricLabel: null },
      { key: "score-desc", label: "综合得分 从高到低", metricLabel: "综合得分" },
      { key: "monthly-asc", label: "月付价格 从低到高", metricLabel: "月付套餐价格" },
      { key: "gb-asc", label: "每 GB 成本 从低到高", metricLabel: "每 GB 成本" },
      { key: "traffic-desc", label: "流量 从高到低", metricLabel: "每月流量" },
      { key: "updated-desc", label: "最近数据更新", metricLabel: null },
    ]);
  });

  it("状态选项的顺序与名称固定", () => {
    assert.deepEqual(STATUS_FILTER_OPTIONS, [
      { value: "", label: "不限" },
      { value: "plans_verified", label: "套餐已全部核验" },
      { value: "profile_complete", label: "品牌资料完整" },
      { value: "speed_done", label: "本站测速已完成" },
      { value: "score_qualified", label: "综合评分已达标" },
      { value: "has_site_tests", label: "有本站实测记录" },
      { value: "has_external_tests", label: "有外部测速数据" },
      { value: "has_review", label: "有深度评测文章" },
    ]);
  });

  it("默认筛选条件：什么都没选", () => {
    assert.deepEqual(DEFAULT_EXPLORER_FILTERS, {
      query: "",
      priceMin: null,
      priceMax: null,
      trafficMin: null,
      trafficMax: null,
      maxCostPerGB: null,
      planKind: "",
      regions: [],
      platforms: [],
      tag: "",
      status: "",
    });
  });
});

describe("normalizeQuery", () => {
  it("全角转半角、转小写、去掉全部空白", () => {
    assert.equal(normalizeQuery("ＦＬＹＶ"), "flyv");
    assert.equal(normalizeQuery("  Sogo 云\t"), "sogo云");
    assert.equal(normalizeQuery("青禾　加速"), "青禾加速");
    assert.equal(normalizeQuery(" \n\t　"), "");
  });
});

describe("matchesQuery", () => {
  const brand = { name: "青禾加速", nameEn: "Qinghe Speed", aliases: ["青禾", "QH 加速"], slug: "qinghe-jiasu" };

  it("中文名称的任意一段都能搜到", () => {
    assert.equal(matchesQuery(brand, "青禾加速"), true);
    assert.equal(matchesQuery(brand, "禾加"), true);
  });

  it("英文名称不区分大小写", () => {
    assert.equal(matchesQuery(brand, "qinghe"), true);
    assert.equal(matchesQuery(brand, "SPEED"), true);
  });

  it("别名与 slug 也能搜到", () => {
    assert.equal(matchesQuery(brand, "QH加速"), true);
    assert.equal(matchesQuery(brand, "jiasu"), true);
    assert.equal(matchesQuery(brand, "qinghe-jiasu"), true);
  });

  it("全角与半角等价", () => {
    assert.equal(matchesQuery(brand, "ＱＩＮＧＨＥ"), true);
    assert.equal(matchesQuery(brand, "Ｑｉｎｇｈｅ　Ｓｐｅｅｄ"), true);
    assert.equal(matchesQuery({ ...brand, nameEn: "ＱＩＮＧＨＥ" }, "qinghe"), true);
  });

  it("搜索词与名称里的空白都被忽略", () => {
    assert.equal(matchesQuery(brand, "  青 禾 加 速  "), true);
    assert.equal(matchesQuery(brand, "qinghespeed"), true);
    assert.equal(matchesQuery(brand, "qh 加 速"), true);
  });

  it("空搜索词或只有空白时全部匹配", () => {
    assert.equal(matchesQuery(brand, ""), true);
    assert.equal(matchesQuery(brand, " 　\t"), true);
  });

  it("对不上的搜索词不匹配；没有英文名与别名的品牌也能正常判断", () => {
    assert.equal(matchesQuery(brand, "蓝鲸"), false);
    assert.equal(matchesQuery(brand, "qinghe speedy"), false);
    const bare = { name: "白鹭", nameEn: null, aliases: [], slug: "bailu" };
    assert.equal(matchesQuery(bare, "白"), true);
    assert.equal(matchesQuery(bare, "egret"), false);
  });
});

describe("countActiveExplorerFilters / isPlanLevelActive", () => {
  it("默认条件为 0，也没有套餐条件", () => {
    assert.equal(countActiveExplorerFilters(DEFAULT_EXPLORER_FILTERS), 0);
    assert.equal(isPlanLevelActive(DEFAULT_EXPLORER_FILTERS), false);
  });

  it("搜索词 1、每个数值边界 1、类别 1、每个地区与平台各 1、标签 1、状态 1", () => {
    const f = filters({
      query: "青禾",
      priceMin: 10,
      priceMax: 30,
      trafficMin: 100,
      trafficMax: 500,
      maxCostPerGB: 0.2,
      planKind: "monthly",
      regions: ["HK", "JP"],
      platforms: ["ios"],
      tag: "bgp",
      status: "has_review",
    });
    assert.equal(countActiveExplorerFilters(f), 12);
  });

  it("只有空白的搜索词不算条件", () => {
    assert.equal(countActiveExplorerFilters(filters({ query: " 　 " })), 0);
  });

  it("填 0 是一个生效的条件，不等于没填", () => {
    assert.equal(countActiveExplorerFilters(filters({ priceMin: 0 })), 1);
    assert.equal(isPlanLevelActive(filters({ priceMin: 0 })), true);
    assert.equal(countActiveExplorerFilters(filters({ maxCostPerGB: 0 })), 1);
  });

  it("价格、流量、每 GB 成本、套餐类别任意一项都算套餐条件", () => {
    const planLevel: Partial<ExplorerFilters>[] = [
      { priceMin: 5 },
      { priceMax: 30 },
      { trafficMin: 100 },
      { trafficMax: 500 },
      { maxCostPerGB: 0.2 },
      { planKind: "annual" },
    ];
    for (const over of planLevel) assert.equal(isPlanLevelActive(filters(over)), true, JSON.stringify(over));
  });

  it("搜索词、地区、平台、标签、状态不算套餐条件", () => {
    const f = filters({ query: "青禾", regions: ["HK"], platforms: ["ios"], tag: "bgp", status: "has_review" });
    assert.equal(isPlanLevelActive(f), false);
  });
});

describe("planPriceMetric / planTrafficMetric", () => {
  const month = monthly("month", 30, 100);
  const year = annual("year", 120, 100);
  const forever = pack("forever", "non_expiring", 9, 50);
  const timed = pack("timed", "one_time", 25, 200);

  it("周期套餐：月均价与每月流量", () => {
    assert.equal(planPriceMetric(month, ""), 30);
    assert.equal(planPriceMetric(month, "monthly"), 30);
    assert.equal(planTrafficMetric(month, "monthly"), 100);
    // 年付 ¥120 的月均价是 ¥10，不是实际付款的 ¥120
    assert.equal(planPriceMetric(year, ""), 10);
    assert.equal(planPriceMetric(year, "annual"), 10);
    assert.equal(planTrafficMetric(year, "annual"), 100);
  });

  it("选了一次性类别：实际付款金额与总流量", () => {
    assert.equal(planPriceMetric(forever, "non_expiring"), 9);
    assert.equal(planTrafficMetric(forever, "non_expiring"), 50);
    assert.equal(planPriceMetric(timed, "one_time"), 25);
    assert.equal(planTrafficMetric(timed, "one_time"), 200);
  });

  it("口径不一致时没有可比的值：流量包不给月均价，周期套餐不给一次性金额", () => {
    assert.equal(planPriceMetric(forever, ""), null);
    assert.equal(planTrafficMetric(forever, ""), null);
    assert.equal(planPriceMetric(timed, "monthly"), null);
    assert.equal(planPriceMetric(month, "one_time"), null);
    assert.equal(planTrafficMetric(month, "non_expiring"), null);
  });

  it("流量未核实时为 null，不是 0", () => {
    assert.equal(planTrafficMetric(monthly("unverified", 20, null), ""), null);
    assert.equal(planTrafficMetric(pack("unverified-pack", "one_time", 20, null), "one_time"), null);
  });

  it("价格为 0 是数据，不是缺失", () => {
    assert.equal(planPriceMetric(monthly("free", 0, 10), ""), 0);
  });
});

describe("applyExplorerFilters：套餐条件要落在同一个套餐上", () => {
  // 一个便宜的小套餐加一个贵的大套餐：没有哪一个套餐同时便宜又量大
  const split = makeBrandSummary({ id: "split", name: "拆分", plans: [monthly("split-small", 10, 50), monthly("split-large", 40, 500)] });
  // 有一个套餐同时满足：¥12 / 400 GB
  const single = makeBrandSummary({ id: "single", name: "单项", plans: [monthly("single-fit", 12, 400), monthly("single-big", 30, 800)] });
  const brands = [split, single];

  it("便宜的小套餐加贵的大套餐，不算“又便宜又量大”", () => {
    const f = filters({ priceMax: 15, trafficMin: 300 });
    const r = applyExplorerFilters(brands, f);
    assert.deepEqual(ids(r.results), ["single"]);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(r.matchedPlanCount, { single: 1 });
    assert.deepEqual(matchingPlans(split, f), { plans: [], missing: false });
    assert.deepEqual(ids(matchingPlans(single, f).plans), ["single-fit"]);
  });

  it("单独看价格或单独看流量时，两个品牌各有套餐符合", () => {
    assert.deepEqual(applyExplorerFilters(brands, filters({ priceMax: 15 })).matchedPlanCount, { split: 1, single: 1 });
    assert.deepEqual(applyExplorerFilters(brands, filters({ trafficMin: 300 })).matchedPlanCount, { split: 1, single: 2 });
  });

  it("范围的两端都含", () => {
    assert.deepEqual(ids(applyExplorerFilters(brands, filters({ priceMin: 12, priceMax: 12 })).results), ["single"]);
    assert.deepEqual(ids(applyExplorerFilters(brands, filters({ priceMin: 12.01, priceMax: 29.99 })).results), []);
    assert.deepEqual(ids(applyExplorerFilters(brands, filters({ trafficMin: 500, trafficMax: 500 })).results), ["split"]);
    // split-large 的每 GB 成本正好是 0.08
    assert.deepEqual(ids(applyExplorerFilters([split], filters({ maxCostPerGB: 0.08 })).results), ["split"]);
    assert.deepEqual(ids(applyExplorerFilters([split], filters({ maxCostPerGB: 0.0799 })).results), []);
  });

  it("每 GB 成本上限也要和价格落在同一个套餐上", () => {
    // split-small ¥10 但每 GB ¥0.2；split-large 每 GB ¥0.08 但要 ¥40
    const r = applyExplorerFilters(brands, filters({ priceMax: 15, maxCostPerGB: 0.1 }));
    assert.deepEqual(ids(r.results), ["single"]);
    assert.equal(r.excludedForMissing, 0);
  });

  it("没有套餐条件时不统计套餐数，matchingPlans 返回全部套餐的副本", () => {
    const r = applyExplorerFilters(brands, filters({ query: "拆分" }));
    assert.deepEqual(ids(r.results), ["split"]);
    assert.deepEqual(r.matchedPlanCount, {});
    const all = matchingPlans(split, DEFAULT_EXPLORER_FILTERS);
    assert.deepEqual(ids(all.plans), ["split-small", "split-large"]);
    assert.equal(all.missing, false);
    assert.notEqual(all.plans, split.plans);
  });

  it("matchedPlanCount 只包含结果里的品牌", () => {
    const r = applyExplorerFilters(brands, filters({ query: "单项", priceMax: 15 }));
    assert.deepEqual(ids(r.results), ["single"]);
    assert.deepEqual(r.matchedPlanCount, { single: 1 });
  });
});

describe("applyExplorerFilters：一次性套餐", () => {
  const mixed = makeBrandSummary({
    id: "mixed",
    name: "混合",
    plans: [monthly("mixed-monthly", 30, 100), pack("mixed-forever", "non_expiring", 9, 50), pack("mixed-timed", "one_time", 25, 200)],
  });
  const onlyMonthly = makeBrandSummary({ id: "only-monthly", name: "只有月付", plans: [monthly("om-a", 15, 100)] });

  it("不限类别时，价格与流量条件只看周期套餐，流量包不参与", () => {
    // ¥9 的不限时流量包不能让品牌通过“月均价不超过 ¥10”
    const cheap = applyExplorerFilters([mixed], filters({ priceMax: 10 }));
    assert.deepEqual(cheap.results, []);
    assert.equal(cheap.excludedForMissing, 0);
    // 总量 200 GB 的一次性套餐不能让品牌通过“每月流量不少于 150 GB”
    assert.deepEqual(applyExplorerFilters([mixed], filters({ trafficMin: 150 })).results, []);
    // 周期套餐自己符合时照常通过，而且只数周期套餐
    assert.deepEqual(applyExplorerFilters([mixed], filters({ priceMax: 30 })).matchedPlanCount, { mixed: 1 });
  });

  it("选了不限时流量包：按实际付款金额与总流量匹配", () => {
    const byPrice = filters({ planKind: "non_expiring", priceMax: 10 });
    assert.deepEqual(applyExplorerFilters([mixed], byPrice).matchedPlanCount, { mixed: 1 });
    assert.deepEqual(ids(matchingPlans(mixed, byPrice).plans), ["mixed-forever"]);
    assert.deepEqual(ids(applyExplorerFilters([mixed], filters({ planKind: "non_expiring", priceMax: 10, trafficMin: 50 })).results), ["mixed"]);
    const tooBig = applyExplorerFilters([mixed], filters({ planKind: "non_expiring", priceMax: 10, trafficMin: 60 }));
    assert.deepEqual(tooBig.results, []);
    assert.equal(tooBig.excludedForMissing, 0);
  });

  it("选了一次性（有有效期）：同样按实际付款金额与总流量，两种一次性类别互不混用", () => {
    const f = filters({ planKind: "one_time", priceMin: 20, priceMax: 30, trafficMin: 200 });
    assert.deepEqual(ids(matchingPlans(mixed, f).plans), ["mixed-timed"]);
    // ¥9 的是不限时流量包，不属于“一次性（有有效期）”
    assert.deepEqual(applyExplorerFilters([mixed], filters({ planKind: "one_time", priceMax: 10 })).results, []);
  });

  it("选了周期类别：只看该类别，按月均价比较", () => {
    const yearly = makeBrandSummary({ id: "yearly", name: "年付便宜", plans: [monthly("y-month", 15, 100), annual("y-year", 120, 100)] });
    assert.deepEqual(ids(matchingPlans(yearly, filters({ planKind: "annual", priceMax: 10 })).plans), ["y-year"]);
    assert.deepEqual(applyExplorerFilters([yearly], filters({ planKind: "monthly", priceMax: 10 })).results, []);
    // 不限类别时年付套餐按月均价 ¥10 参与
    assert.deepEqual(ids(matchingPlans(yearly, filters({ priceMax: 10 })).plans), ["y-year"]);
  });

  it("只选套餐类别、不填数值：有该类别套餐的品牌通过，并数出该类别的套餐数", () => {
    const r = applyExplorerFilters([mixed, onlyMonthly], filters({ planKind: "non_expiring" }));
    assert.deepEqual(ids(r.results), ["mixed"]);
    assert.deepEqual(r.matchedPlanCount, { mixed: 1 });
    assert.equal(r.excludedForMissing, 0);
  });

  it("不限类别且只有每 GB 成本条件时，流量包也参与（每 GB 成本对两类套餐是同一个口径）", () => {
    // mixed-monthly 每 GB ¥0.3，mixed-forever ¥0.18，mixed-timed ¥0.125
    const f = filters({ maxCostPerGB: 0.15 });
    assert.deepEqual(ids(matchingPlans(mixed, f).plans), ["mixed-timed"]);
    assert.deepEqual(applyExplorerFilters([mixed], f).matchedPlanCount, { mixed: 1 });
  });

  it("每 GB 成本与月均价一起筛时只看周期套餐，流量包的成本不能替周期套餐过关", () => {
    const r = applyExplorerFilters([mixed], filters({ maxCostPerGB: 0.15, priceMax: 50 }));
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 0);
  });
});

describe("applyExplorerFilters：缺少数据的品牌", () => {
  const noTraffic = makeBrandSummary({ id: "no-traffic", name: "流量未核实", plans: [monthly("nt-a", 20, null), monthly("nt-b", 35, null)] });
  const partTraffic = makeBrandSummary({ id: "part-traffic", name: "部分核实", plans: [monthly("pt-a", 20, null), monthly("pt-b", 50, 300)] });
  const noPlans = makeBrandSummary({ id: "no-plans", name: "没有套餐" });
  const onlyMonthly = makeBrandSummary({ id: "only-monthly", name: "只有月付", plans: [monthly("om-a", 20, 100)] });
  const onlyPacks = makeBrandSummary({ id: "only-packs", name: "只有流量包", plans: [pack("op-a", "non_expiring", 9, 100)] });
  const blank = makeBrandSummary({ id: "blank", name: "空白" });

  it("流量条件：候选套餐都没有流量数据时排除并计数", () => {
    const f = filters({ trafficMin: 50 });
    const r = applyExplorerFilters([noTraffic, onlyMonthly], f);
    assert.deepEqual(ids(r.results), ["only-monthly"]);
    assert.equal(r.excludedForMissing, 1);
    assert.deepEqual(matchingPlans(noTraffic, f), { plans: [], missing: true });
  });

  it("缺失的流量不当成 0：不会通过“流量不超过 100 GB”", () => {
    const r = applyExplorerFilters([noTraffic], filters({ trafficMax: 100 }));
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 1);
  });

  it("缺失的每 GB 成本不当成 0：不会通过成本上限", () => {
    const r = applyExplorerFilters([noTraffic, onlyMonthly], filters({ maxCostPerGB: 0.5 }));
    assert.deepEqual(ids(r.results), ["only-monthly"]);
    assert.equal(r.excludedForMissing, 1);
  });

  it("没有数据的套餐自己不算符合，同品牌里有数据的套餐照常参与", () => {
    const r = applyExplorerFilters([partTraffic], filters({ trafficMin: 100 }));
    assert.deepEqual(r.matchedPlanCount, { "part-traffic": 1 });
    assert.equal(r.excludedForMissing, 0);
  });

  it("只要有一个候选套餐有数据，就是普通的不匹配，不算缺少数据", () => {
    // pt-a 便宜但流量未核实，pt-b 流量够但超出预算
    const f = filters({ priceMax: 30, trafficMin: 100 });
    const r = applyExplorerFilters([partTraffic], f);
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(matchingPlans(partTraffic, f), { plans: [], missing: false });
  });

  it("选了类别时只看该类别的套餐有没有数据，别的类别有数据不能代替", () => {
    // 月付套餐的流量未核实，年付套餐有流量数据
    const mixedData = makeBrandSummary({ id: "mixed-data", name: "月付未核实", plans: [monthly("md-month", 20, null), annual("md-year", 120, 100)] });
    const byMonthly = filters({ planKind: "monthly", trafficMin: 50 });
    assert.deepEqual(matchingPlans(mixedData, byMonthly), { plans: [], missing: true });
    assert.equal(applyExplorerFilters([mixedData], byMonthly).excludedForMissing, 1);
    // 不限类别或选年付时，年付套餐有数据，照常匹配
    assert.deepEqual(ids(matchingPlans(mixedData, filters({ trafficMin: 50 })).plans), ["md-year"]);
    assert.deepEqual(ids(matchingPlans(mixedData, filters({ planKind: "annual", trafficMin: 50 })).plans), ["md-year"]);
  });

  it("逐项判断有没有数据：流量一项完全没有数据就计为缺少数据，价格有数据也一样", () => {
    // 两个套餐都有价格（¥20、¥35），都没有流量数据
    const f = filters({ priceMax: 10, trafficMin: 50 });
    assert.deepEqual(matchingPlans(noTraffic, f), { plans: [], missing: true });
    const r = applyExplorerFilters([noTraffic], f);
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 1);
  });

  it("一条套餐资料都没有的品牌：有数值条件时计为缺少数据", () => {
    assert.equal(applyExplorerFilters([noPlans], filters({ priceMax: 30 })).excludedForMissing, 1);
    assert.equal(applyExplorerFilters([noPlans], filters({ planKind: "annual", maxCostPerGB: 0.2 })).excludedForMissing, 1);
    assert.deepEqual(matchingPlans(noPlans, filters({ trafficMin: 1 })), { plans: [], missing: true });
  });

  it("只选了套餐类别时，没有套餐的品牌是普通的不匹配", () => {
    const r = applyExplorerFilters([noPlans], filters({ planKind: "annual" }));
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 0);
  });

  it("有套餐但没有所选类别：普通的不匹配，不算缺少数据", () => {
    const f = filters({ planKind: "annual", priceMax: 30 });
    const r = applyExplorerFilters([onlyMonthly], f);
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(matchingPlans(onlyMonthly, f), { plans: [], missing: false });
  });

  it("不限类别时只有流量包的品牌：没有可比的月均价与每月流量，计为缺少数据而不是不符合", () => {
    const byPrice = filters({ priceMax: 30 });
    const r = applyExplorerFilters([onlyPacks], byPrice);
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 1);
    assert.deepEqual(matchingPlans(onlyPacks, byPrice), { plans: [], missing: true });
    assert.equal(applyExplorerFilters([onlyPacks], filters({ trafficMin: 50 })).excludedForMissing, 1);
    // 换成流量包类别后按实际付款金额匹配
    assert.deepEqual(ids(applyExplorerFilters([onlyPacks], filters({ planKind: "non_expiring", priceMax: 30 })).results), ["only-packs"]);
    // 每 GB 成本对流量包同样适用（¥9 / 100 GB）
    assert.deepEqual(ids(applyExplorerFilters([onlyPacks], filters({ maxCostPerGB: 0.1 })).results), ["only-packs"]);
    // 选了周期类别而品牌没有该类别：普通的不匹配
    assert.equal(applyExplorerFilters([onlyPacks], filters({ planKind: "monthly", priceMax: 30 })).excludedForMissing, 0);
  });

  it("价格为 0 是数据：免费套餐能通过价格上限，也不算缺少数据", () => {
    const free = makeBrandSummary({ id: "free", name: "免费档", plans: [monthly("free-a", 0, 10)] });
    const r = applyExplorerFilters([free], filters({ priceMax: 5 }));
    assert.deepEqual(ids(r.results), ["free"]);
    assert.equal(r.excludedForMissing, 0);
    // 上限填 0 时只有 ¥0 的套餐符合
    assert.deepEqual(ids(applyExplorerFilters([free, onlyMonthly], filters({ priceMax: 0 })).results), ["free"]);
  });

  it("无效数字（NaN）不算生效的条件，也不会把品牌说成缺少数据", () => {
    const f = filters({ priceMax: Number.NaN });
    assert.equal(countActiveExplorerFilters(f), 0);
    assert.equal(isPlanLevelActive(f), false);
    const r = applyExplorerFilters([noPlans, onlyMonthly], f);
    assert.deepEqual(ids(r.results), ["no-plans", "only-monthly"]);
    assert.equal(r.excludedForMissing, 0);
  });

  it("同一个品牌缺多项数据也只计一次", () => {
    // 地区、平台资料都是 null，也没有任何套餐
    const f = filters({ regions: ["HK"], platforms: ["ios"], priceMax: 30, trafficMin: 10, maxCostPerGB: 1 });
    const r = applyExplorerFilters([blank, noTraffic], f);
    assert.deepEqual(r.results, []);
    assert.equal(r.excludedForMissing, 2);
    assert.equal(applyExplorerFilters([blank], f).excludedForMissing, 1);
  });

  it("已经有条件明确不符合的品牌，不计入缺少数据", () => {
    // 搜索词对不上
    assert.equal(applyExplorerFilters([blank], filters({ query: "别的名字", regions: ["HK"], priceMax: 30 })).excludedForMissing, 0);
    // 没有所选标签
    assert.equal(applyExplorerFilters([blank], filters({ tag: "bgp", regions: ["HK"] })).excludedForMissing, 0);
    // 状态不符合
    assert.equal(applyExplorerFilters([blank], filters({ status: "has_review", platforms: ["ios"] })).excludedForMissing, 0);
    // 地区明确不包含所选项，平台资料缺失
    const noJapan = makeBrandSummary({ id: "no-japan", name: "没有日本", regions: ["HK"] });
    assert.equal(applyExplorerFilters([noJapan], filters({ regions: ["JP"], platforms: ["ios"] })).excludedForMissing, 0);
    // 其余条件都对得上时才计数
    assert.equal(applyExplorerFilters([blank], filters({ query: "空白", regions: ["HK"], priceMax: 30 })).excludedForMissing, 1);
  });
});

describe("applyExplorerFilters：品牌层面的条件", () => {
  const wide = makeBrandSummary({
    id: "wide",
    name: "港日新",
    nameEn: "Wide Net",
    aliases: ["三地"],
    regions: ["HK", "JP", "SG"],
    clientPlatforms: ["windows", "ios", "router"],
    tags: ["dedicated_line", "router"],
    plans: [monthly("wide-a", 20, 200)],
  });
  const narrow = makeBrandSummary({
    id: "narrow",
    name: "仅香港",
    regions: ["HK"],
    clientPlatforms: ["windows"],
    tags: ["bgp"],
    plans: [monthly("narrow-a", 12, 60)],
  });
  const unknown = makeBrandSummary({ id: "unknown", name: "未核实" });
  const all = [wide, narrow, unknown];

  it("没有任何条件时返回全部，保持传入顺序", () => {
    const r = applyExplorerFilters(all, DEFAULT_EXPLORER_FILTERS);
    assert.deepEqual(ids(r.results), ["wide", "narrow", "unknown"]);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(r.matchedPlanCount, {});
  });

  it("搜索词：中文名、英文名、别名都能筛出品牌", () => {
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ query: "香港" })).results), ["narrow"]);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ query: "wide net" })).results), ["wide"]);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ query: "三地" })).results), ["wide"]);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ query: "不存在" })).results), []);
  });

  it("地区需全部包含；地区资料缺失的品牌排除并计数", () => {
    const r = applyExplorerFilters(all, filters({ regions: ["HK", "JP"] }));
    assert.deepEqual(ids(r.results), ["wide"]);
    assert.equal(r.excludedForMissing, 1);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ regions: ["HK"] })).results), ["wide", "narrow"]);
  });

  it("平台需全部包含；平台资料缺失的品牌排除并计数", () => {
    const r = applyExplorerFilters(all, filters({ platforms: ["windows", "router"] }));
    assert.deepEqual(ids(r.results), ["wide"]);
    assert.equal(r.excludedForMissing, 1);
  });

  it("标签：只留下带有该标签的品牌；没有标签不算缺少数据", () => {
    const r = applyExplorerFilters(all, filters({ tag: "bgp" }));
    assert.deepEqual(ids(r.results), ["narrow"]);
    assert.equal(r.excludedForMissing, 0);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ tag: "router" })).results), ["wide"]);
    assert.deepEqual(ids(applyExplorerFilters(all, filters({ tag: "linux" })).results), []);
  });

  it("品牌条件与套餐条件同时生效", () => {
    const r = applyExplorerFilters(all, filters({ regions: ["HK"], priceMax: 15 }));
    assert.deepEqual(ids(r.results), ["narrow"]);
    assert.deepEqual(r.matchedPlanCount, { narrow: 1 });
    // unknown 的地区与套餐资料都缺：计一次
    assert.equal(r.excludedForMissing, 1);
  });

  it("不改动传入的品牌数组与筛选条件", () => {
    const brands = [wide, narrow, unknown];
    const f = filters({ query: "港", regions: ["HK"], platforms: ["windows"], priceMax: 30, planKind: "monthly" });
    const brandsBefore = structuredClone(brands);
    const filtersBefore = structuredClone(f);
    applyExplorerFilters(brands, f);
    assert.deepEqual(brands, brandsBefore);
    assert.deepEqual(f, filtersBefore);
  });
});

describe("applyExplorerFilters：状态筛选", () => {
  const base = makeBrandSummary({ id: "base", name: "基础" });
  const blankSpeed = makeStatuses().speed;
  const all: BrandSummary[] = [
    base,
    makeBrandSummary({ id: "verified", name: "套餐已核验", statuses: makeStatuses({ plans: { state: "all_verified", verified: 4, total: 4 } }) }),
    makeBrandSummary({ id: "partly", name: "套餐部分核验", statuses: makeStatuses({ plans: { state: "partly_verified", verified: 2, total: 4 } }) }),
    makeBrandSummary({
      id: "complete",
      name: "资料完整",
      statuses: makeStatuses({ profile: { state: "complete", filled: 13, total: 13, missing: [] } }),
    }),
    makeBrandSummary({
      id: "speed-done",
      name: "测速完成",
      statuses: makeStatuses({ speed: { ...blankSpeed, state: "done", siteTests: 8, recentTests: 8, recentRegions: 3 } }),
      speed: { ...base.speed, count: 8, regions: ["HK", "JP", "SG"] },
    }),
    makeBrandSummary({
      id: "speed-started",
      name: "测速进行中",
      statuses: makeStatuses({ speed: { ...blankSpeed, state: "in_progress", siteTests: 2, recentTests: 2, recentRegions: 1 } }),
      speed: { ...base.speed, count: 2, regions: ["HK"] },
    }),
    makeBrandSummary({ id: "qualified", name: "评分达标", statuses: makeStatuses({ score: { state: "qualified", sufficient: 5, total: 5, pausedDimensions: 0 } }) }),
    makeBrandSummary({ id: "site-field", name: "本站实测", fieldTests: { site: 1, external: 0, latestExternalAt: null } }),
    makeBrandSummary({ id: "external", name: "外部数据", fieldTests: { site: 0, external: 2, latestExternalAt: "2026-07-18T21:00:00+08:00" } }),
    makeBrandSummary({ id: "reviewed", name: "有评测", review: { title: "有评测 档案", verdict: null, updatedAt: "2026-11-10", charCount: 3200, fit: [], notFit: [] } }),
  ];

  const expected: Record<Exclude<StatusFilter, "">, string[]> = {
    plans_verified: ["verified"],
    profile_complete: ["complete"],
    speed_done: ["speed-done"],
    score_qualified: ["qualified"],
    has_site_tests: ["speed-done", "speed-started", "site-field"],
    has_external_tests: ["external"],
    has_review: ["reviewed"],
  };

  it("选项里的每一种状态都只留下符合的品牌", () => {
    for (const { value } of STATUS_FILTER_OPTIONS) {
      const r = applyExplorerFilters(all, filters({ status: value }));
      if (value === "") {
        assert.equal(r.results.length, all.length);
        continue;
      }
      assert.deepEqual(ids(r.results), expected[value], value);
      assert.equal(r.excludedForMissing, 0, value);
    }
  });

  it("本站实测记录：测速记录或其他本站实测任意一种都算；外部数据不算", () => {
    const siteIds = ids(applyExplorerFilters(all, filters({ status: "has_site_tests" })).results);
    assert.ok(siteIds.includes("site-field"));
    assert.ok(!siteIds.includes("external"));
  });

  it("套餐只核验了一部分，不算“套餐已全部核验”", () => {
    assert.ok(!ids(applyExplorerFilters(all, filters({ status: "plans_verified" })).results).includes("partly"));
  });

  it("未知的状态取值不放行任何品牌", () => {
    const r = applyExplorerFilters(all, filters({ status: "constructor" as StatusFilter }));
    assert.deepEqual(r.results, []);
  });
});

describe("sortMetric", () => {
  const full = makeBrandSummary({
    id: "full",
    name: "数据齐全",
    updatedAt: "2026-11-12",
    score: { overall: 86.5, modelVersion: "v1", dimensions: [] },
    // 换算的最低月均价（来自年付）是 ¥10，月付套餐的实际最低价是 ¥15
    lowestMonthly: { value: 10, planId: "full-year", planName: "入门", billingLabel: "年付", price: 120, months: 12 },
    lowestMonthlyPlan: { price: 15, planId: "full-month", planName: "入门", trafficGB: 100 },
    lowestCostPerGB: { value: 0.1, planId: "full-year", planName: "入门" },
    maxMonthlyTrafficGB: 500,
  });
  const empty = makeBrandSummary({ id: "empty", name: "暂无数据", updatedAt: "2026-11-11" });

  it("每种排序方式取对应的指标", () => {
    assert.equal(sortMetric(full, "default"), null);
    assert.equal(sortMetric(full, "score-desc"), 86.5);
    assert.equal(sortMetric(full, "gb-asc"), 0.1);
    assert.equal(sortMetric(full, "traffic-desc"), 500);
    assert.equal(sortMetric(full, "updated-desc"), "2026-11-12");
  });

  it("月付价格取月付套餐的实际价格，不取换算的月均价", () => {
    assert.equal(sortMetric(full, "monthly-asc"), 15);
    // 只有年付、没有月付套餐的品牌：没有月付价格
    const annualOnly = makeBrandSummary({ id: "annual-only", name: "只有年付", lowestMonthly: full.lowestMonthly });
    assert.equal(sortMetric(annualOnly, "monthly-asc"), null);
  });

  it("没有数据时返回 null，不是 0", () => {
    const numeric: ExplorerSortKey[] = ["score-desc", "monthly-asc", "gb-asc", "traffic-desc"];
    for (const key of numeric) assert.equal(sortMetric(empty, key), null, key);
    assert.equal(sortMetric(empty, "updated-desc"), "2026-11-11");
  });

  it("得分或价格为 0 是数据，原样返回", () => {
    const zero = makeBrandSummary({
      id: "zero",
      name: "零",
      score: { overall: 0, modelVersion: "v1", dimensions: [] },
      lowestMonthlyPlan: { price: 0, planId: "zero-free", planName: "免费档", trafficGB: 10 },
    });
    assert.equal(sortMetric(zero, "score-desc"), 0);
    assert.equal(sortMetric(zero, "monthly-asc"), 0);
  });
});

describe("rankBrands", () => {
  const scoreOf = (overall: number | null) => ({ overall, modelVersion: "v1", dimensions: [] });
  const startAt = (price: number) => ({ price, planId: "start", planName: "入门", trafficGB: 100 });
  const gbAt = (value: number) => ({ value, planId: "start", planName: "入门" });

  // 收录顺序：first(1) → gap(2) → third(3) → 未设置顺序的按名称：Alpha → Beta
  const first = makeBrandSummary({
    id: "first",
    name: "一号",
    displayOrder: 1,
    updatedAt: "2026-11-12",
    score: scoreOf(90),
    lowestMonthlyPlan: startAt(15),
    lowestCostPerGB: gbAt(0.1),
    maxMonthlyTrafficGB: 500,
  });
  // 评分、月付价格、每 GB 成本、流量全部暂无数据
  const gap = makeBrandSummary({ id: "gap", name: "二号", displayOrder: 2, updatedAt: "2026-11-11" });
  const third = makeBrandSummary({
    id: "third",
    name: "三号",
    displayOrder: 3,
    updatedAt: "2026-11-10",
    score: scoreOf(80),
    lowestMonthlyPlan: startAt(20),
    lowestCostPerGB: gbAt(0.2),
    maxMonthlyTrafficGB: 300,
  });
  // 各项指标都与 third 并列，但没有设置收录顺序
  const alpha = makeBrandSummary({
    id: "alpha",
    name: "Alpha",
    updatedAt: "2026-11-10",
    score: scoreOf(80),
    lowestMonthlyPlan: startAt(20),
    lowestCostPerGB: gbAt(0.2),
    maxMonthlyTrafficGB: 300,
  });
  // 全部暂无数据，也没有设置收录顺序
  const beta = makeBrandSummary({ id: "beta", name: "Beta", updatedAt: "2026-11-13" });
  const shuffled = [beta, alpha, third, gap, first];

  const ALL_KEYS: ExplorerSortKey[] = EXPLORER_SORT_OPTIONS.map((o) => o.key);

  it("默认顺序：收录顺序从小到大，未设置的排最后并按名称，全部进入 ranked", () => {
    const r = rankBrands(shuffled, "default");
    assert.deepEqual(ids(r.ranked), ["first", "gap", "third", "alpha", "beta"]);
    assert.deepEqual(r.unranked, []);
  });

  it("默认顺序里未设置收录顺序的品牌按中文名称（拼音）排列", () => {
    const bei = makeBrandSummary({ id: "bei", name: "贝塔" });
    const a = makeBrandSummary({ id: "a", name: "阿尔法" });
    const ordered = makeBrandSummary({ id: "ordered", name: "西格玛", displayOrder: 7 });
    assert.deepEqual(ids(rankBrands([bei, a, ordered], "default").ranked), ["ordered", "a", "bei"]);
  });

  it("综合得分从高到低；没有得分的品牌不参与排序", () => {
    const r = rankBrands(shuffled, "score-desc");
    assert.deepEqual(ids(r.ranked), ["first", "third", "alpha"]);
    assert.deepEqual(ids(r.unranked), ["gap", "beta"]);
  });

  it("月付价格从低到高", () => {
    const r = rankBrands(shuffled, "monthly-asc");
    assert.deepEqual(ids(r.ranked), ["first", "third", "alpha"]);
    assert.deepEqual(ids(r.unranked), ["gap", "beta"]);
  });

  it("每 GB 成本从低到高", () => {
    const r = rankBrands(shuffled, "gb-asc");
    assert.deepEqual(ids(r.ranked), ["first", "third", "alpha"]);
    assert.deepEqual(ids(r.unranked), ["gap", "beta"]);
  });

  it("流量从高到低", () => {
    const r = rankBrands(shuffled, "traffic-desc");
    assert.deepEqual(ids(r.ranked), ["first", "third", "alpha"]);
    assert.deepEqual(ids(r.unranked), ["gap", "beta"]);
  });

  it("最近数据更新：日期从新到旧，每个品牌都有更新日期", () => {
    const r = rankBrands(shuffled, "updated-desc");
    assert.deepEqual(ids(r.ranked), ["beta", "first", "gap", "third", "alpha"]);
    assert.deepEqual(r.unranked, []);
  });

  it("每种排序都按指标本身排，与收录顺序相反时也一样", () => {
    // 收录越早的品牌各项指标越靠后：得分低、价格高、每 GB 贵、流量少、更新早
    const early = makeBrandSummary({
      id: "early",
      name: "先收录",
      displayOrder: 1,
      updatedAt: "2026-11-01",
      score: scoreOf(60),
      lowestMonthlyPlan: startAt(45),
      lowestCostPerGB: gbAt(0.45),
      maxMonthlyTrafficGB: 80,
    });
    const middle = makeBrandSummary({
      id: "middle",
      name: "中间",
      displayOrder: 2,
      updatedAt: "2026-11-05",
      score: scoreOf(75),
      lowestMonthlyPlan: startAt(30),
      lowestCostPerGB: gbAt(0.3),
      maxMonthlyTrafficGB: 200,
    });
    const late = makeBrandSummary({
      id: "late",
      name: "后收录",
      displayOrder: 3,
      updatedAt: "2026-11-09",
      score: scoreOf(90),
      lowestMonthlyPlan: startAt(15),
      lowestCostPerGB: gbAt(0.1),
      maxMonthlyTrafficGB: 500,
    });
    const list = [middle, early, late];
    assert.deepEqual(ids(rankBrands(list, "default").ranked), ["early", "middle", "late"]);
    for (const key of ["score-desc", "monthly-asc", "gb-asc", "traffic-desc", "updated-desc"] as const) {
      const r = rankBrands(list, key);
      assert.deepEqual(ids(r.ranked), ["late", "middle", "early"], key);
      assert.deepEqual(r.unranked, [], key);
    }
  });

  it("指标并列时按收录顺序：设置了顺序的在前", () => {
    for (const key of ["score-desc", "monthly-asc", "gb-asc", "traffic-desc", "updated-desc"] as const) {
      const ranked = ids(rankBrands([alpha, third], key).ranked);
      assert.deepEqual(ranked, ["third", "alpha"], key);
    }
  });

  it("没有数据的品牌按收录顺序排在 unranked，与传入顺序无关", () => {
    assert.deepEqual(ids(rankBrands([beta, gap, first], "score-desc").unranked), ["gap", "beta"]);
    assert.deepEqual(ids(rankBrands([gap, beta, first], "score-desc").unranked), ["gap", "beta"]);
  });

  it("缺失值不当成 0：价格为 null 的品牌不会排到最便宜的位置", () => {
    const free = makeBrandSummary({ id: "free", name: "免费档", displayOrder: 9, score: scoreOf(0), lowestMonthlyPlan: startAt(0) });
    const byPrice = rankBrands([gap, first, free], "monthly-asc");
    // 真正是 ¥0 的品牌排第一；没有价格的品牌不在排名里
    assert.deepEqual(ids(byPrice.ranked), ["free", "first"]);
    assert.deepEqual(ids(byPrice.unranked), ["gap"]);
    const byScore = rankBrands([gap, first, free], "score-desc");
    // 得分真的是 0 的品牌排在有得分的最后；没有得分的品牌不在排名里
    assert.deepEqual(ids(byScore.ranked), ["first", "free"]);
    assert.deepEqual(ids(byScore.unranked), ["gap"]);
  });

  it("ranked 与 unranked 合起来正好是传入的全部品牌", () => {
    for (const key of ALL_KEYS) {
      const r = rankBrands(shuffled, key);
      assert.deepEqual([...ids(r.ranked), ...ids(r.unranked)].sort(), ids(shuffled).sort(), key);
    }
  });

  it("不改动传入的数组", () => {
    for (const key of ALL_KEYS) {
      // 每次新建数组并与写死的顺序比较，不借用 shuffled：别的用例已经把它传给过 rankBrands，
      // 如果实现原地排序，shuffled 早就被排好了，拿它当参照反而查不出来
      const input = [beta, alpha, third, gap, first];
      const r = rankBrands(input, key);
      assert.deepEqual(ids(input), ["beta", "alpha", "third", "gap", "first"], `${key} 改动了传入的数组`);
      assert.notEqual(r.ranked, input, `${key} 直接返回了传入的数组`);
    }
  });

  it("空列表与未知的排序方式都能安全处理", () => {
    assert.deepEqual(rankBrands([], "score-desc"), { ranked: [], unranked: [] });
    // 未知的排序方式按默认顺序处理，不把品牌都归到“没有数据”
    const r = rankBrands(shuffled, "bogus" as ExplorerSortKey);
    assert.deepEqual(ids(r.ranked), ["first", "gap", "third", "alpha", "beta"]);
    assert.deepEqual(r.unranked, []);
  });
});
