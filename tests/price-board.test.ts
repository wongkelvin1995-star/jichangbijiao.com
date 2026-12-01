import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  availablePriceSorts,
  countPlansByKind,
  isOneOffKind,
  PLAN_KIND_HINT,
  PLAN_KIND_LABEL,
  PLAN_KIND_ORDER,
  planKindOf,
  planSortMetric,
  PRICE_SORT_LABEL,
  rankPlans,
  type PriceSort,
} from "../lib/price-board";
import type { BillingCycle, PlanKind } from "../lib/types";
import type { PlanView } from "../lib/view-models";

import { makePlanView } from "./helpers";

const ALL_SORTS: PriceSort[] = ["price-asc", "monthly-asc", "gb-asc", "traffic-desc"];

/** 月付套餐（makePlanView 的默认值：¥20、每月 100 GB） */
const monthly = (id: string, over: Partial<PlanView> = {}): PlanView => makePlanView({ id, ...over });

/** 年付套餐：¥120，每月 100 GB，折算月价 ¥10 */
const annual = (id: string, over: Partial<PlanView> = {}): PlanView =>
  makePlanView({
    id,
    billingCycle: "annual",
    billingLabel: "年付",
    price: 120,
    months: 12,
    monthlyEquivalent: 10,
    monthlyTrafficGB: 100,
    totalTrafficGB: 1200,
    costPerGB: 0.1,
    kind: "annual",
    ...over,
  });

/** 一次性套餐：¥30 买 200 GB，180 天有效；没有月均价，也没有每月流量 */
const oneOff = (id: string, over: Partial<PlanView> = {}): PlanView =>
  makePlanView({
    id,
    billingCycle: "one_time",
    billingLabel: "一次性",
    price: 30,
    trafficGB: 200,
    trafficPeriod: "total",
    validityDays: 180,
    tier: "one_time",
    months: null,
    monthlyEquivalent: null,
    monthlyTrafficGB: null,
    totalTrafficGB: 200,
    costPerGB: 0.15,
    kind: "one_time",
    ...over,
  });

/** 不限时流量包：一次性付款，官方说明流量不过期 */
const pack = (id: string, over: Partial<PlanView> = {}): PlanView => oneOff(id, { validityDays: "never", kind: "non_expiring", ...over });

const rows = (ranked: { plan: PlanView; rank: number }[]) => ranked.map((r) => [r.plan.id, r.rank]);
const ids = (plans: PlanView[]) => plans.map((p) => p.id);

/** 每种计费周期在流量会过期（或有效期未知）时的类别。用 Record 写，新增计费周期时这里必须补上 */
const KIND_BY_CYCLE: Record<BillingCycle, PlanKind> = {
  monthly: "monthly",
  quarterly: "quarterly",
  semiannual: "semiannual",
  annual: "annual",
  biennial: "multi_year",
  triennial: "multi_year",
  one_time: "one_time",
};
const ALL_CYCLES = Object.keys(KIND_BY_CYCLE) as BillingCycle[];

describe("planKindOf", () => {
  it("周期套餐按计费周期归类，两年付与三年付合并为一类", () => {
    assert.equal(planKindOf({ billingCycle: "monthly" }), "monthly");
    assert.equal(planKindOf({ billingCycle: "quarterly" }), "quarterly");
    assert.equal(planKindOf({ billingCycle: "semiannual" }), "semiannual");
    assert.equal(planKindOf({ billingCycle: "annual" }), "annual");
    assert.equal(planKindOf({ billingCycle: "biennial" }), "multi_year");
    assert.equal(planKindOf({ billingCycle: "triennial" }), "multi_year");
  });

  it("一次性套餐：流量不过期的是不限时流量包，其余是一次性（有有效期）", () => {
    assert.equal(planKindOf({ billingCycle: "one_time", validityDays: "never" }), "non_expiring");
    assert.equal(planKindOf({ billingCycle: "one_time", validityDays: 180 }), "one_time");
    assert.equal(planKindOf({ billingCycle: "one_time", validityDays: 1 }), "one_time");
  });

  it("一次性套餐的有效期未核实（null 或没有这个字段）时，不推断成不过期", () => {
    assert.equal(planKindOf({ billingCycle: "one_time", validityDays: null }), "one_time");
    assert.equal(planKindOf({ billingCycle: "one_time" }), "one_time");
  });

  it("每一种计费周期与有效期的组合：只有“一次性 + 不过期”会变成不限时流量包", () => {
    const validities: (number | "never" | null | undefined)[] = ["never", 30, 365, null, undefined];
    assert.equal(ALL_CYCLES.length, 7);
    for (const billingCycle of ALL_CYCLES) {
      for (const validityDays of validities) {
        const expected: PlanKind = billingCycle === "one_time" && validityDays === "never" ? "non_expiring" : KIND_BY_CYCLE[billingCycle];
        assert.equal(planKindOf({ billingCycle, validityDays }), expected, `${billingCycle} / ${String(validityDays)}`);
      }
      // 没有 validityDays 这个键时，与有效期未知的结果相同
      assert.equal(planKindOf({ billingCycle }), KIND_BY_CYCLE[billingCycle], billingCycle);
    }
  });

  it("可以直接传完整的套餐视图对象", () => {
    assert.equal(planKindOf(makePlanView({ id: "m" })), "monthly");
    assert.equal(planKindOf(makePlanView({ id: "k", billingCycle: "one_time", validityDays: "never" })), "non_expiring");
  });
});

describe("套餐类别常量", () => {
  it("展示顺序包含全部 7 个类别，各出现一次", () => {
    assert.deepEqual(PLAN_KIND_ORDER, ["monthly", "quarterly", "semiannual", "annual", "multi_year", "one_time", "non_expiring"]);
    assert.equal(new Set(PLAN_KIND_ORDER).size, PLAN_KIND_ORDER.length);
  });

  it("每个类别都有名称和一句说明，说明里不用破折号", () => {
    // 0x2014 与 0x2013 是两种破折号
    const dashes = [0x2014, 0x2013].map((code) => String.fromCharCode(code));
    for (const kind of PLAN_KIND_ORDER) {
      assert.ok(PLAN_KIND_LABEL[kind].length > 0, kind);
      assert.ok(PLAN_KIND_HINT[kind].endsWith("。"), kind);
      const text = PLAN_KIND_LABEL[kind] + PLAN_KIND_HINT[kind];
      assert.equal(
        dashes.some((dash) => text.includes(dash)),
        false,
        kind,
      );
    }
    assert.deepEqual(Object.keys(PLAN_KIND_LABEL).sort(), [...PLAN_KIND_ORDER].sort());
    assert.deepEqual(Object.keys(PLAN_KIND_HINT).sort(), [...PLAN_KIND_ORDER].sort());
  });

  it("只有两种一次性类别算一次性", () => {
    assert.deepEqual(
      PLAN_KIND_ORDER.filter((k) => isOneOffKind(k)),
      ["one_time", "non_expiring"],
    );
  });
});

describe("availablePriceSorts", () => {
  it("周期套餐有四种排序方式", () => {
    for (const kind of ["monthly", "quarterly", "semiannual", "annual", "multi_year"] as const) {
      assert.deepEqual(availablePriceSorts(kind), ["price-asc", "monthly-asc", "gb-asc", "traffic-desc"], kind);
    }
  });

  it("一次性类别没有折算月价这一项", () => {
    assert.deepEqual(availablePriceSorts("one_time"), ["price-asc", "gb-asc", "traffic-desc"]);
    assert.deepEqual(availablePriceSorts("non_expiring"), ["price-asc", "gb-asc", "traffic-desc"]);
  });

  it("每种排序方式都有名称；返回的是新数组，改动它不影响下一次调用", () => {
    for (const kind of PLAN_KIND_ORDER) {
      for (const sort of availablePriceSorts(kind)) assert.ok(PRICE_SORT_LABEL[sort].length > 0, sort);
    }
    availablePriceSorts("monthly").length = 0;
    availablePriceSorts("one_time").length = 0;
    assert.equal(availablePriceSorts("monthly").length, 4);
    assert.equal(availablePriceSorts("one_time").length, 3);
  });
});

describe("countPlansByKind", () => {
  it("没有套餐时每个类别都是 0，键齐全", () => {
    assert.deepEqual(countPlansByKind([]), {
      monthly: 0,
      quarterly: 0,
      semiannual: 0,
      annual: 0,
      multi_year: 0,
      one_time: 0,
      non_expiring: 0,
    });
  });

  it("按类别计数，没出现的类别保持 0", () => {
    const counts = countPlansByKind([monthly("m1"), monthly("m2"), annual("y1"), pack("p1"), { kind: "multi_year" }]);
    assert.deepEqual(counts, {
      monthly: 2,
      quarterly: 0,
      semiannual: 0,
      annual: 1,
      multi_year: 1,
      one_time: 0,
      non_expiring: 1,
    });
  });
});

describe("planSortMetric", () => {
  it("四种排序各取对应的字段", () => {
    const p = annual("y", { price: 120, monthlyEquivalent: 10, costPerGB: 0.1, monthlyTrafficGB: 100, totalTrafficGB: 1200 });
    assert.equal(planSortMetric(p, "price-asc"), 120);
    assert.equal(planSortMetric(p, "monthly-asc"), 10);
    assert.equal(planSortMetric(p, "gb-asc"), 0.1);
  });

  it("流量：周期套餐看每月流量，一次性类别看总流量", () => {
    assert.equal(planSortMetric(annual("y", { monthlyTrafficGB: 100, totalTrafficGB: 1200 }), "traffic-desc"), 100);
    assert.equal(planSortMetric(oneOff("o", { monthlyTrafficGB: null, totalTrafficGB: 200 }), "traffic-desc"), 200);
    assert.equal(planSortMetric(pack("k", { monthlyTrafficGB: null, totalTrafficGB: 500 }), "traffic-desc"), 500);
  });

  it("缺失的值返回 null，不返回 0", () => {
    const unknown = monthly("u", { trafficGB: null, monthlyTrafficGB: null, totalTrafficGB: null, costPerGB: null });
    assert.equal(planSortMetric(unknown, "gb-asc"), null);
    assert.equal(planSortMetric(unknown, "traffic-desc"), null);
    assert.equal(planSortMetric(oneOff("o"), "monthly-asc"), null);
    assert.equal(planSortMetric(monthly("n", { costPerGB: Number.NaN }), "gb-asc"), null);
  });
});

describe("rankPlans", () => {
  it("不同计费类别的套餐不混在一个排名里", () => {
    const plans = [
      monthly("m-20", { price: 20, monthlyEquivalent: 20 }),
      // 年付折算月价更低，但不能排进月付榜
      annual("y-10", { price: 120, monthlyEquivalent: 10 }),
      oneOff("o-5", { price: 5 }),
      pack("k-3", { price: 3 }),
      monthly("m-15", { price: 15, monthlyEquivalent: 15 }),
    ];
    assert.deepEqual(rows(rankPlans(plans, "monthly", "monthly-asc").ranked), [
      ["m-15", 1],
      ["m-20", 2],
    ]);
    assert.deepEqual(rows(rankPlans(plans, "monthly", "price-asc").ranked), [
      ["m-15", 1],
      ["m-20", 2],
    ]);
    assert.deepEqual(rows(rankPlans(plans, "annual", "price-asc").ranked), [["y-10", 1]]);
    assert.deepEqual(rows(rankPlans(plans, "one_time", "price-asc").ranked), [["o-5", 1]]);
    assert.deepEqual(rows(rankPlans(plans, "non_expiring", "price-asc").ranked), [["k-3", 1]]);

    for (const kind of PLAN_KIND_ORDER) {
      for (const sort of ALL_SORTS) {
        const { ranked, unranked } = rankPlans(plans, kind, sort);
        const picked = [...ranked.map((r) => r.plan), ...unranked];
        assert.ok(
          picked.every((p) => p.kind === kind),
          `${kind} / ${sort}`,
        );
        assert.equal(picked.length, plans.filter((p) => p.kind === kind).length, `${kind} / ${sort}`);
      }
    }
  });

  it("没有该类别的套餐时两个列表都为空", () => {
    assert.deepEqual(rankPlans([monthly("m")], "quarterly", "price-asc"), { ranked: [], unranked: [] });
    assert.deepEqual(rankPlans([], "monthly", "price-asc"), { ranked: [], unranked: [] });
  });

  it("排序值缺失的套餐进未排名列表，保持传入顺序，不当成 0 排到最前", () => {
    const missing = { trafficGB: null, monthlyTrafficGB: null, totalTrafficGB: null, costPerGB: null };
    const plans = [
      monthly("unknown-1", missing),
      monthly("b", { costPerGB: 0.3, monthlyTrafficGB: 50 }),
      monthly("unknown-2", missing),
      monthly("a", { costPerGB: 0.1, monthlyTrafficGB: 200 }),
    ];

    const byGB = rankPlans(plans, "monthly", "gb-asc");
    assert.deepEqual(rows(byGB.ranked), [
      ["a", 1],
      ["b", 2],
    ]);
    assert.deepEqual(ids(byGB.unranked), ["unknown-1", "unknown-2"]);

    // 流量从多到少：缺失值同样不参与，不会被当成 0 垫底
    const byTraffic = rankPlans(plans, "monthly", "traffic-desc");
    assert.deepEqual(rows(byTraffic.ranked), [
      ["a", 1],
      ["b", 2],
    ]);
    assert.deepEqual(ids(byTraffic.unranked), ["unknown-1", "unknown-2"]);

    // 实际付款每个套餐都有，全部参与排名
    assert.equal(rankPlans(plans, "monthly", "price-asc").unranked.length, 0);
  });

  it("真实的 0（例如 0 元套餐）照常参与排名，和缺失值是两回事", () => {
    const plans = [monthly("paid", { price: 10 }), monthly("free", { price: 0, monthlyEquivalent: 0, costPerGB: 0 })];
    for (const sort of ["price-asc", "monthly-asc", "gb-asc"] as const) {
      const { ranked, unranked } = rankPlans(plans, "monthly", sort);
      assert.equal(ranked[0].plan.id, "free", sort);
      assert.equal(ranked[0].rank, 1, sort);
      assert.equal(unranked.length, 0, sort);
    }
  });

  it("排序值相同的并列同一名次，下一个名次跳号（1、1、3）", () => {
    const plans = [
      monthly("c", { price: 20, brandOrder: 3 }),
      monthly("a", { price: 10, brandOrder: 1 }),
      monthly("b", { price: 10, brandOrder: 2 }),
    ];
    assert.deepEqual(rows(rankPlans(plans, "monthly", "price-asc").ranked), [
      ["a", 1],
      ["b", 1],
      ["c", 3],
    ]);
  });

  it("并列出现在中间和末尾时名次同样跳号（1、2、2、4、4、4、7）", () => {
    const prices = [10, 20, 20, 30, 30, 30, 40];
    const plans = prices.map((price, i) => monthly(`p${i}`, { price, brandOrder: i }));
    assert.deepEqual(
      rankPlans([...plans].reverse(), "monthly", "price-asc").ranked.map((r) => r.rank),
      [1, 2, 2, 4, 4, 4, 7],
    );
  });

  it("并列时先看实际付款，名次仍然相同", () => {
    // 每 GB 成本相同，付款金额不同
    const plans = [
      monthly("big", { price: 30, costPerGB: 0.1 }),
      monthly("small", { price: 10, costPerGB: 0.1 }),
      monthly("mid", { price: 20, costPerGB: 0.1 }),
    ];
    assert.deepEqual(rows(rankPlans(plans, "monthly", "gb-asc").ranked), [
      ["small", 1],
      ["mid", 1],
      ["big", 1],
    ]);
  });

  it("付款也相同时按品牌收录顺序，未设置顺序的排最后", () => {
    const plans = [monthly("none", { brandOrder: null }), monthly("second", { brandOrder: 2 }), monthly("first", { brandOrder: 1 })];
    assert.deepEqual(ids(rankPlans(plans, "monthly", "price-asc").ranked.map((r) => r.plan)), ["first", "second", "none"]);
  });

  it("收录顺序也相同时按品牌名（中文按拼音），最后按套餐名", () => {
    const byBrand = [monthly("bo", { brandName: "博" }), monthly("a", { brandName: "阿" })];
    assert.deepEqual(ids(rankPlans(byBrand, "monthly", "price-asc").ranked.map((r) => r.plan)), ["a", "bo"]);

    const byName = [monthly("p2", { name: "B 套餐" }), monthly("p1", { name: "A 套餐" })];
    assert.deepEqual(ids(rankPlans(byName, "monthly", "price-asc").ranked.map((r) => r.plan)), ["p1", "p2"]);
  });

  it("流量从多到少：一次性类别按总流量排，周期套餐按每月流量排", () => {
    const oneOffs = [
      oneOff("small", { totalTrafficGB: 100 }),
      oneOff("unknown", { trafficGB: null, totalTrafficGB: null, costPerGB: null }),
      oneOff("big", { totalTrafficGB: 500 }),
    ];
    const a = rankPlans(oneOffs, "one_time", "traffic-desc");
    assert.deepEqual(rows(a.ranked), [
      ["big", 1],
      ["small", 2],
    ]);
    assert.deepEqual(ids(a.unranked), ["unknown"]);

    const packs = [pack("k-200", { totalTrafficGB: 200 }), pack("k-1000", { totalTrafficGB: 1000 })];
    assert.deepEqual(ids(rankPlans(packs, "non_expiring", "traffic-desc").ranked.map((r) => r.plan)), ["k-1000", "k-200"]);

    // 年付：每月流量多的在前，即使另一个套餐的周期总流量更大
    const annuals = [
      annual("total-big", { monthlyTrafficGB: 100, totalTrafficGB: 2400 }),
      annual("monthly-big", { monthlyTrafficGB: 150, totalTrafficGB: 1800 }),
    ];
    assert.deepEqual(ids(rankPlans(annuals, "annual", "traffic-desc").ranked.map((r) => r.plan)), ["monthly-big", "total-big"]);
  });

  it("流量并列时名次相同，先后按实际付款从低到高", () => {
    const plans = [
      monthly("pricey", { price: 30, monthlyTrafficGB: 200 }),
      monthly("cheap", { price: 10, monthlyTrafficGB: 200 }),
      monthly("more", { price: 50, monthlyTrafficGB: 500 }),
    ];
    assert.deepEqual(rows(rankPlans(plans, "monthly", "traffic-desc").ranked), [
      ["more", 1],
      ["cheap", 2],
      ["pricey", 2],
    ]);
  });

  it("一次性类别没有折算月价：按它排序时全部进未排名列表", () => {
    const plans = [oneOff("o1"), oneOff("o2", { price: 10 })];
    const { ranked, unranked } = rankPlans(plans, "one_time", "monthly-asc");
    assert.equal(ranked.length, 0);
    assert.deepEqual(ids(unranked), ["o1", "o2"]);
  });

  it("不改动传入的数组与套餐对象", () => {
    const plans = [
      monthly("c", { price: 30 }),
      annual("y"),
      monthly("a", { price: 10 }),
      monthly("u", { costPerGB: null, monthlyTrafficGB: null }),
      oneOff("o"),
      monthly("b", { price: 20 }),
    ];
    const before = structuredClone(plans);
    const refs = [...plans];
    for (const kind of PLAN_KIND_ORDER) {
      for (const sort of ALL_SORTS) rankPlans(plans, kind, sort);
    }
    assert.deepEqual(plans, before);
    assert.equal(plans.length, refs.length);
    plans.forEach((p, i) => assert.equal(p, refs[i]));

    // 结果里放的是原来的套餐对象，不是副本
    const { ranked } = rankPlans(plans, "monthly", "price-asc");
    assert.equal(ranked[0].plan, plans[2]);
  });
});
