/**
 * 价格榜载荷（lib/price-board-view.ts，审计 PF-01）：
 *  - 编码再解码，每个套餐的 17 个字段与原来的 PlanView 完全相同，顺序不变，key 是套餐在载荷里的位置；
 *  - 品牌按 brandId 去重，备注按原文去重，没有备注记作 -1、解码回 null；
 *  - 解码后的套餐与原来的 PlanView 在每个类别、每种排序下排出同样的名次和先后（价格榜看到的结果不变）。
 * 运行：npx tsx --test tests/price-board-view.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PLAN_KIND_ORDER, rankPlans, type PriceSort } from "../lib/price-board";
import { decodePriceBoard, encodePriceBoard, type PriceBoardData, type PriceBoardPlan } from "../lib/price-board-view";
import type { BillingCycle, PlanKind } from "../lib/types";
import type { PlanView } from "../lib/view-models";

import { makePlanView } from "./helpers";

/** 价格榜读到的 17 个字段（不含 key） */
const FIELDS = [
  "brandName",
  "brandSlug",
  "brandOrder",
  "name",
  "billingLabel",
  "price",
  "currency",
  "validityDays",
  "notes",
  "dataStatus",
  "verifiedAt",
  "months",
  "monthlyEquivalent",
  "monthlyTrafficGB",
  "totalTrafficGB",
  "costPerGB",
  "kind",
] as const satisfies readonly (keyof PriceBoardPlan & keyof PlanView)[];

const SORTS: PriceSort[] = ["price-asc", "monthly-asc", "gb-asc", "traffic-desc"];

const pick = (p: PlanView | PriceBoardPlan) => Object.fromEntries(FIELDS.map((f) => [f, p[f]]));

const JIA = { brandId: "jia", brandName: "甲云", brandSlug: "jia-yun", brandOrder: 1 };
const YI = { brandId: "yi", brandName: "乙加速", brandSlug: "yi", brandOrder: null };
const BING = { brandId: "bing", brandName: "丙", brandSlug: "bing", brandOrder: 3 };

/** 周期套餐与一次性套餐混在一起，带限时备注、重复备注、空字符串备注、美元标价和各种缺失值 */
const SAMPLE: PlanView[] = [
  makePlanView({ id: "jia-m1", ...JIA, name: "入门", price: 15, monthlyEquivalent: 15, monthlyTrafficGB: 100, totalTrafficGB: 100, costPerGB: 0.15, notes: "限时开放" }),
  makePlanView({ id: "yi-m1", ...YI, name: "标准", notes: "流量每月重置" }),
  makePlanView({
    id: "jia-y1",
    ...JIA,
    billingCycle: "annual",
    billingLabel: "年付",
    name: "年付",
    price: 120,
    months: 12,
    monthlyEquivalent: 10,
    totalTrafficGB: 1200,
    costPerGB: 0.1,
    kind: "annual",
    notes: "流量每月重置",
  }),
  makePlanView({
    id: "bing-p1",
    ...BING,
    billingCycle: "one_time",
    billingLabel: "一次性",
    name: "不限时包",
    price: 30,
    currency: "USD",
    trafficGB: 200,
    trafficPeriod: "total",
    validityDays: "never",
    tier: "one_time",
    months: null,
    monthlyEquivalent: null,
    monthlyTrafficGB: null,
    totalTrafficGB: 200,
    costPerGB: 0.15,
    kind: "non_expiring",
    dataStatus: "pending",
    verifiedAt: null,
  }),
  makePlanView({
    id: "yi-o1",
    ...YI,
    billingCycle: "one_time",
    billingLabel: "一次性",
    name: "短期包",
    price: 9,
    trafficGB: null,
    trafficPeriod: "total",
    validityDays: 30,
    tier: "one_time",
    months: null,
    monthlyEquivalent: null,
    monthlyTrafficGB: null,
    totalTrafficGB: null,
    costPerGB: null,
    kind: "one_time",
  }),
  makePlanView({ id: "jia-m2", ...JIA, name: "进阶", price: 15, monthlyEquivalent: 15, trafficGB: null, monthlyTrafficGB: null, totalTrafficGB: null, costPerGB: null }),
  makePlanView({
    id: "bing-q1",
    ...BING,
    billingCycle: "quarterly",
    billingLabel: "季付",
    name: "季付",
    price: 54,
    months: 3,
    monthlyEquivalent: 18,
    totalTrafficGB: 300,
    costPerGB: 0.18,
    kind: "quarterly",
    notes: "",
  }),
];

/** 每个类别在测试里用哪种计费周期 */
const CYCLE_OF: Record<PlanKind, BillingCycle> = {
  monthly: "monthly",
  quarterly: "quarterly",
  semiannual: "semiannual",
  annual: "annual",
  multi_year: "biennial",
  one_time: "one_time",
  non_expiring: "one_time",
};
const MONTHS_OF: Partial<Record<PlanKind, number>> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, multi_year: 24 };

/** 再造一批数值交错、有并列也有缺失值的套餐，覆盖每个类别，用来对比排名 */
function generated(): PlanView[] {
  const brands = [JIA, YI, BING, { brandId: "ding", brandName: "丁", brandSlug: "ding", brandOrder: 2 }];
  const prices = [10, 15, 15, 20, 30, 9.9];
  return Array.from({ length: 56 }, (_, i) => {
    const kind: PlanKind = PLAN_KIND_ORDER[i % PLAN_KIND_ORDER.length];
    const oneOff = kind === "one_time" || kind === "non_expiring";
    const price = prices[i % prices.length];
    const traffic = i % 5 === 0 ? null : 50 * ((i % 4) + 1);
    return makePlanView({
      id: `g${i}`,
      ...brands[i % brands.length],
      name: `档位 ${i % 3}`,
      billingCycle: CYCLE_OF[kind],
      price,
      validityDays: kind === "non_expiring" ? "never" : oneOff ? 90 : null,
      months: MONTHS_OF[kind] ?? null,
      monthlyEquivalent: oneOff ? null : i % 7 === 3 ? null : price,
      trafficGB: traffic,
      monthlyTrafficGB: oneOff ? null : traffic,
      totalTrafficGB: traffic,
      costPerGB: traffic === null ? null : Math.round((price / traffic) * 10000) / 10000,
      notes: i % 6 === 0 ? null : `备注 ${i % 4}`,
      kind,
    });
  });
}

describe("encodePriceBoard / decodePriceBoard：往返", () => {
  it("每个套餐的 17 个字段与原来的 PlanView 相同，顺序不变，key 是位置", () => {
    for (const plans of [SAMPLE, generated()]) {
      const decoded = decodePriceBoard(encodePriceBoard(plans));
      assert.equal(decoded.length, plans.length);
      decoded.forEach((p, i) => {
        assert.equal(p.key, i);
        assert.deepEqual(pick(p), pick(plans[i]), plans[i].id);
      });
    }
  });

  it("解码出来的对象只有这 17 个字段加 key，不带价格榜不读的字段", () => {
    const [first] = decodePriceBoard(encodePriceBoard(SAMPLE));
    assert.deepEqual(Object.keys(first).sort(), [...FIELDS, "key"].sort());
  });

  it("载荷是纯 JSON：序列化再解析后解码结果不变（RSC 传给客户端就是这样走一遍）", () => {
    const data = encodePriceBoard(SAMPLE);
    const viaJson = JSON.parse(JSON.stringify(data)) as PriceBoardData;
    assert.deepEqual(decodePriceBoard(viaJson), decodePriceBoard(data));
  });

  it("空列表", () => {
    assert.deepEqual(encodePriceBoard([]), { brands: [], notes: [], rows: [] });
    assert.deepEqual(decodePriceBoard({ brands: [], notes: [], rows: [] }), []);
  });

  it("不改动传入的套餐", () => {
    const plans = generated();
    const before = structuredClone(plans);
    encodePriceBoard(plans);
    assert.deepEqual(plans, before);
  });
});

describe("encodePriceBoard：去重", () => {
  it("品牌按 brandId 去重，按第一次出现的先后；每行记的是品牌表里的位置", () => {
    const data = encodePriceBoard(SAMPLE);
    assert.deepEqual(data.brands, [
      ["甲云", "jia-yun", 1],
      ["乙加速", "yi", null],
      ["丙", "bing", 3],
    ]);
    assert.deepEqual(
      data.rows.map((r) => r[0]),
      [0, 1, 0, 2, 1, 0, 2],
    );
  });

  it("同名不同 ID 的品牌各占一项，不按名称合并", () => {
    const twin = { brandId: "jia-2", brandName: "甲云", brandSlug: "jia-yun-2", brandOrder: 9 };
    const data = encodePriceBoard([makePlanView({ id: "x", ...JIA }), makePlanView({ id: "y", ...twin })]);
    assert.equal(data.brands.length, 2);
    assert.deepEqual(
      decodePriceBoard(data).map((p) => p.brandSlug),
      ["jia-yun", "jia-yun-2"],
    );
  });

  it("备注按原文去重；没有备注记作 -1 并解码回 null；空字符串是一条备注，不当成没有", () => {
    const data = encodePriceBoard(SAMPLE);
    assert.deepEqual(data.notes, ["限时开放", "流量每月重置", ""]);
    assert.deepEqual(
      data.rows.map((r) => r[6]),
      [0, 1, 1, -1, -1, -1, 2],
    );
    const decoded = decodePriceBoard(data);
    assert.equal(decoded[2].notes, "流量每月重置");
    assert.equal(decoded[3].notes, null);
    assert.equal(decoded[6].notes, "");
  });

  it("每行是 15 个值的定长元组", () => {
    for (const row of encodePriceBoard(generated()).rows) assert.equal(row.length, 15);
  });
});

describe("解码后的套餐与 PlanView 排出同样的名次", () => {
  it("每个类别 × 每种排序：名次、先后与未排序的套餐都相同", () => {
    for (const plans of [SAMPLE, generated()]) {
      const decoded = decodePriceBoard(encodePriceBoard(plans));
      for (const kind of PLAN_KIND_ORDER) {
        for (const sort of SORTS) {
          const original = rankPlans(plans, kind, sort);
          const slim = rankPlans(decoded, kind, sort);
          assert.deepEqual(
            slim.ranked.map((r) => [r.plan.key, r.rank]),
            original.ranked.map((r) => [plans.indexOf(r.plan), r.rank]),
            `${kind} / ${sort}`,
          );
          assert.deepEqual(
            slim.unranked.map((p) => p.key),
            original.unranked.map((p) => plans.indexOf(p)),
            `${kind} / ${sort}`,
          );
        }
      }
    }
  });
});
