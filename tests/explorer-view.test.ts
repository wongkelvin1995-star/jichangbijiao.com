/**
 * 品牌百科的精简品牌资料（lib/explorer-view.ts，审计 PF-01）：
 *  - 套餐压成元组再还原，8 个字段不变；
 *  - 白名单：传给客户端的对象只有列出的字段，官网、购买链接、优惠码、评测结论等不在里面；
 *  - 类型：完整的 BrandSummary 能当 ExplorerBrand 用，解码后的品牌能交给 lib/explorer.ts；
 *  - 搜索、筛选与排序对精简品牌和完整 BrandSummary 给出同样的结果；
 *  - 品牌卡片对两者输出同样的 HTML（卡片要读的字段一个不缺）。
 * 运行：npx tsx --test tests/explorer-view.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BrandCard } from "../components/brand/BrandCard";
import {
  applyExplorerFilters,
  DEFAULT_EXPLORER_FILTERS,
  EXPLORER_SORT_OPTIONS,
  matchingPlans,
  rankBrands,
  type ExplorerBrandInput,
  type ExplorerFilters,
} from "../lib/explorer";
import { decodeExplorerBrands, toExplorerBrandWire, type ExplorerBrand, type ExplorerBrandWire } from "../lib/explorer-view";
import type { BrandSummary, PlanView } from "../lib/view-models";

import { makeBrandSummary, makePlanView, makeStatuses } from "./helpers";

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const ids = (list: { id: string }[]): string[] => list.map((x) => x.id);

function monthly(id: string, price: number, gb: number | null, over: Partial<PlanView> = {}): PlanView {
  return makePlanView({
    id,
    price,
    trafficGB: gb,
    monthlyEquivalent: price,
    monthlyTrafficGB: gb,
    totalTrafficGB: gb,
    costPerGB: gb === null ? null : round4(price / gb),
    ...over,
  });
}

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

const REVIEW: NonNullable<BrandSummary["review"]> = {
  title: "飞鸟 品牌档案",
  verdict: "测试用的一句话结论",
  updatedAt: "2026-11-10",
  charCount: 3200,
  fit: ["测试用的适合情况"],
  notFit: ["测试用的需要先确认的情况"],
};

/** 覆盖卡片的各个分支：有月付 / 只有年付 / 只有流量包 / 没有套餐、有无评测、演示与赞助、美元标价、带图标 */
const BRANDS: BrandSummary[] = [
  makeBrandSummary({
    id: "fly",
    name: "飞鸟",
    nameEn: "FlyBird",
    aliases: ["飞鸟云"],
    displayOrder: 1,
    updatedAt: "2026-11-12",
    summary: "测试用的品牌简介。",
    positioning: "测试用的品牌自述定位",
    dataStatus: "verified",
    verifiedAt: "2026-11-10",
    officialUrl: "https://example.invalid/",
    purchaseUrl: "https://example.invalid/buy",
    purchaseLinkType: "affiliate",
    promoCode: "FLYTEST10",
    icon: { src: "/brand-icons/fly.svg", width: 64, height: 64, kind: "site_icon" },
    regions: ["HK", "JP", "SG", "US", "TW", "KR"],
    clientPlatforms: ["windows", "ios", "android"],
    deviceLimit: 3,
    lineTypes: ["IEPL 专线"],
    tags: ["dedicated_line"],
    highlights: ["特点一", "特点二", "特点三", "特点四", "特点五"],
    card: { line: "IEPL 专线", advantage: "优势", usage: "使用", caution: "注意" },
    plans: [monthly("fly-m", 15, 100), annual("fly-y", 120, 100)],
    planKinds: ["monthly", "annual"],
    planCount: 2,
    verifiedPlanCount: 2,
    lowestMonthlyPlan: { price: 15, planId: "fly-m", planName: "套餐", trafficGB: 100 },
    lowestMonthly: { value: 10, planId: "fly-y", planName: "套餐", billingLabel: "年付", price: 120, months: 12 },
    lowestCostPerGB: { value: 0.1, planId: "fly-y", planName: "套餐" },
    maxMonthlyTrafficGB: 100,
    monthlyTrafficRange: { min: 100, max: 100 },
    review: REVIEW,
    statuses: makeStatuses({ plans: { state: "all_verified", verified: 2, total: 2 } }),
  }),
  makeBrandSummary({
    id: "packer",
    name: "流量包铺",
    displayOrder: 2,
    updatedAt: "2026-11-02",
    regions: ["HK"],
    clientPlatforms: ["ios"],
    tags: ["non_expiring_pack"],
    plans: [pack("packer-k", "non_expiring", 9, 100), pack("packer-t", "one_time", 25, 200)],
    planKinds: ["one_time", "non_expiring"],
    planCount: 2,
    verifiedPlanCount: 1,
    lowestCostPerGB: { value: 0.09, planId: "packer-k", planName: "套餐" },
    fieldTests: { site: 0, external: 2, latestExternalAt: "2026-07-18T21:00:00+08:00" },
    statuses: makeStatuses({ speed: { ...makeStatuses().speed, externalRecords: 2 } }),
  }),
  makeBrandSummary({
    id: "big",
    name: "大流量",
    nameEn: "BigFlow",
    displayOrder: 3,
    updatedAt: "2026-11-20",
    sponsored: true,
    regions: ["JP", "US"],
    clientPlatforms: ["windows", "macos"],
    deviceLimit: "unlimited",
    plans: [monthly("big-a", 30, 500), monthly("big-b", 60, 1000, { currency: "USD" })],
    planKinds: ["monthly"],
    planCount: 2,
    verifiedPlanCount: 2,
    lowestMonthlyPlan: { price: 30, planId: "big-a", planName: "大档", trafficGB: 500 },
    lowestCostPerGB: { value: 0.06, planId: "big-a", planName: "大档" },
    maxMonthlyTrafficGB: 1000,
    monthlyTrafficRange: { min: 500, max: 1000 },
    score: { overall: 80, modelVersion: "v1", dimensions: [] },
    speed: { ...makeBrandSummary({ id: "t", name: "t" }).speed, count: 3 },
  }),
  makeBrandSummary({
    id: "yearly",
    name: "只有年付",
    displayOrder: 6,
    updatedAt: "2026-11-05",
    regions: ["SG"],
    plans: [annual("yearly-y", 99.9, 80)],
    planKinds: ["annual"],
    planCount: 1,
    verifiedPlanCount: 0,
    lowestMonthly: { value: 8.33, planId: "yearly-y", planName: "年付档", billingLabel: "年付", price: 99.9, months: 12 },
    lowestCostPerGB: { value: 0.1041, planId: "yearly-y", planName: "年付档" },
    maxMonthlyTrafficGB: 80,
    monthlyTrafficRange: { min: 80, max: 80 },
  }),
  makeBrandSummary({ id: "blank", name: "空白", updatedAt: "2026-11-01" }),
  makeBrandSummary({
    id: "free",
    name: "免费档",
    displayOrder: 5,
    updatedAt: "2026-11-15",
    isExample: true,
    regions: ["HK", "JP"],
    clientPlatforms: ["windows", "ios"],
    plans: [monthly("free-a", 0, 10)],
    planKinds: ["monthly"],
    planCount: 1,
    verifiedPlanCount: 1,
    lowestMonthlyPlan: { price: 0, planId: "free-a", planName: "免费", trafficGB: 10 },
    lowestCostPerGB: { value: 0, planId: "free-a", planName: "免费" },
    maxMonthlyTrafficGB: 10,
    monthlyTrafficRange: { min: 10, max: 10 },
    score: { overall: 0, modelVersion: "v1", dimensions: [] },
  }),
  makeBrandSummary({
    id: "mixed",
    name: "混合",
    displayOrder: 4,
    updatedAt: "2026-11-12",
    clientPlatforms: ["android"],
    plans: [monthly("mixed-m", 20, null), annual("mixed-y", 100, 50), pack("mixed-t", "one_time", 25, 200)],
    planKinds: ["monthly", "annual", "one_time"],
    planCount: 3,
    verifiedPlanCount: 3,
    lowestMonthlyPlan: { price: 20, planId: "mixed-m", planName: "月付档", trafficGB: null },
    lowestCostPerGB: { value: 0.125, planId: "mixed-t", planName: "流量包" },
    maxMonthlyTrafficGB: 50,
    monthlyTrafficRange: { min: 50, max: 50 },
    review: { ...REVIEW, title: "混合 品牌档案", verdict: null },
  }),
];

const WIRES: ExplorerBrandWire[] = BRANDS.map(toExplorerBrandWire);
const SLIM: ExplorerBrand[] = decodeExplorerBrands(WIRES);

/** toExplorerBrandWire 输出的全部字段 */
const WIRE_KEYS = [
  "id",
  "slug",
  "name",
  "nameEn",
  "aliases",
  "summary",
  "positioning",
  "icon",
  "isExample",
  "sponsored",
  "displayOrder",
  "updatedAt",
  "regions",
  "clientPlatforms",
  "deviceLimit",
  "lineTypes",
  "card",
  "highlights",
  "tags",
  "planKinds",
  "planCount",
  "verifiedPlanCount",
  "lowestMonthlyPlan",
  "lowestMonthly",
  "lowestCostPerGB",
  "maxMonthlyTrafficGB",
  "monthlyTrafficRange",
  "statuses",
  "score",
  "speed",
  "fieldTests",
  "review",
  "plans",
];

describe("toExplorerBrandWire / decodeExplorerBrands：往返", () => {
  it("套餐压成 8 个值的元组，还原后 8 个字段不变、顺序不变", () => {
    BRANDS.forEach((b, i) => {
      for (const row of WIRES[i].plans) assert.equal(row.length, 8);
      assert.deepEqual(
        SLIM[i].plans,
        b.plans.map((p) => ({
          id: p.id,
          kind: p.kind,
          price: p.price,
          currency: p.currency,
          monthlyEquivalent: p.monthlyEquivalent,
          monthlyTrafficGB: p.monthlyTrafficGB,
          totalTrafficGB: p.totalTrafficGB,
          costPerGB: p.costPerGB,
        })),
        b.id,
      );
    });
  });

  it("套餐以外的字段解码时原样保留", () => {
    const withoutPlans = (o: object) => Object.fromEntries(Object.entries(o).filter(([key]) => key !== "plans"));
    WIRES.forEach((wire, i) => assert.deepEqual(withoutPlans(SLIM[i]), withoutPlans(wire), wire.id));
  });

  it("线上的数据是纯 JSON：序列化再解析后解码结果不变（RSC 传给客户端就是这样走一遍）", () => {
    const viaJson = JSON.parse(JSON.stringify(WIRES)) as ExplorerBrandWire[];
    assert.deepEqual(decodeExplorerBrands(viaJson), SLIM);
  });

  it("不改动传入的品牌", () => {
    const before = structuredClone(BRANDS);
    decodeExplorerBrands(BRANDS.map(toExplorerBrandWire));
    assert.deepEqual(BRANDS, before);
  });
});

describe("toExplorerBrandWire：白名单", () => {
  it("只输出列出的字段，商业字段与评测正文不在里面", () => {
    for (const wire of WIRES) {
      assert.deepEqual(Object.keys(wire).sort(), [...WIRE_KEYS].sort(), wire.id);
      for (const key of ["officialUrl", "purchaseUrl", "purchaseLinkType", "promoCode", "claimedStreaming", "claimedAi", "profileRank", "sourceCount"]) {
        assert.equal(Object.hasOwn(wire, key), false, `${wire.id} 带了 ${key}`);
      }
    }
  });

  it("嵌套对象也只留卡片和筛选要读的字段", () => {
    const fly = WIRES[0];
    assert.deepEqual(Object.keys(fly.review ?? {}), ["title"]);
    assert.deepEqual(Object.keys(fly.score), ["overall"]);
    assert.deepEqual(Object.keys(fly.speed), ["count"]);
    assert.deepEqual(Object.keys(fly.fieldTests), ["site", "external"]);
    assert.deepEqual(Object.keys(fly.lowestCostPerGB ?? {}), ["value"]);
    assert.deepEqual(Object.keys(fly.lowestMonthly ?? {}), ["value", "planId", "billingLabel", "price"]);
    assert.equal(WIRES[4].review, null);
    assert.equal(WIRES[4].lowestMonthly, null);
    assert.equal(WIRES[4].lowestCostPerGB, null);
  });

  it("序列化后的文本里找不到官网、购买链接、优惠码与评测结论", () => {
    const text = JSON.stringify(WIRES);
    assert.doesNotMatch(text, /example\.invalid|FLYTEST10|affiliate/);
    assert.equal(text.includes(REVIEW.verdict as string), false);
  });
});

describe("类型：精简品牌与完整 BrandSummary 互相兼容", () => {
  it("完整的 BrandSummary 能当 ExplorerBrand 用；解码后的品牌能交给 lib/explorer.ts", () => {
    // 这两行能通过 tsc 就说明结构兼容；运行时再确认是同一个品牌
    const asCard: ExplorerBrand = BRANDS[0];
    const asInput: ExplorerBrandInput = decodeExplorerBrands([toExplorerBrandWire(BRANDS[0])])[0];
    assert.equal(asCard.id, asInput.id);
  });
});

describe("搜索、筛选与排序：精简品牌与完整 BrandSummary 结果相同", () => {
  const f = (over: Partial<ExplorerFilters>): ExplorerFilters => ({ ...DEFAULT_EXPLORER_FILTERS, ...over });
  const CASES: [string, ExplorerFilters][] = [
    ["不限", DEFAULT_EXPLORER_FILTERS],
    ["搜索英文名", f({ query: "fly" })],
    ["搜索别名", f({ query: "飞鸟云" })],
    ["价格 0–20", f({ priceMin: 0, priceMax: 20 })],
    ["不限时流量包", f({ planKind: "non_expiring" })],
    ["不限时流量包 + 价格上限", f({ planKind: "non_expiring", priceMax: 10 })],
    ["一次性 + 流量下限", f({ planKind: "one_time", trafficMin: 150 })],
    ["每 GB 上限 0.1", f({ maxCostPerGB: 0.1 })],
    ["每月流量不少于 100 GB", f({ trafficMin: 100 })],
    ["地区 HK+JP", f({ regions: ["HK", "JP"] })],
    ["平台 iOS+Windows", f({ platforms: ["ios", "windows"] })],
    ["分类标签", f({ tag: "dedicated_line" })],
    ["有深度评测", f({ status: "has_review" })],
    ["有外部测速数据", f({ status: "has_external_tests" })],
    ["套餐已全部核验", f({ status: "plans_verified" })],
    ["地区 + 价格", f({ regions: ["HK"], priceMax: 20 })],
  ];
  const SORTS = EXPLORER_SORT_OPTIONS.map((o) => o.key);

  it("每组条件的结果、因缺资料排除的数目、符合条件的套餐数都相同；每种排序的先后也相同", () => {
    for (const [label, filters] of CASES) {
      const full = applyExplorerFilters(BRANDS, filters);
      const slim = applyExplorerFilters(SLIM, filters);
      assert.deepEqual(ids(slim.results), ids(full.results), label);
      assert.equal(slim.excludedForMissing, full.excludedForMissing, label);
      assert.deepEqual(slim.matchedPlanCount, full.matchedPlanCount, label);
      for (const sort of SORTS) {
        const a = rankBrands(full.results, sort);
        const b = rankBrands(slim.results, sort);
        assert.deepEqual(ids(b.ranked), ids(a.ranked), `${label} / ${sort}`);
        assert.deepEqual(ids(b.unranked), ids(a.unranked), `${label} / ${sort}`);
      }
      BRANDS.forEach((brand, i) => assert.deepEqual(ids(matchingPlans(SLIM[i], filters).plans), ids(matchingPlans(brand, filters).plans), `${label} / ${brand.id}`));
    }
  });

  it("对比的条件确实筛掉了品牌（不是空跑）", () => {
    const r = applyExplorerFilters(SLIM, f({ priceMin: 0, priceMax: 20 }));
    // 周期套餐的月均价在 0–20 之间：飞鸟（¥15、年付折合 ¥10）、只有年付（¥8.33）、免费档（¥0）、混合（¥20、年付折合 ¥8.33）
    assert.deepEqual(ids(r.results), ["fly", "yearly", "free", "mixed"]);
    // 只有流量包、没有套餐的两家没有可比的月均价
    assert.equal(r.excludedForMissing, 2);
    assert.deepEqual(ids(rankBrands(SLIM, "monthly-asc").ranked), ["free", "fly", "mixed", "big"]);
  });
});

describe("品牌卡片：精简品牌与完整 BrandSummary 输出同样的 HTML", () => {
  it("每个品牌，带或不带名次与匹配套餐数，输出都相同", () => {
    BRANDS.forEach((brand, i) => {
      for (const extra of [{}, { rank: 2, matchedPlans: 1 }]) {
        const full = renderToStaticMarkup(createElement(BrandCard, { brand, ...extra }));
        const slim = renderToStaticMarkup(createElement(BrandCard, { brand: SLIM[i], ...extra }));
        assert.equal(slim, full, brand.id);
      }
    });
  });

  it("卡片照常显示最低月付、没有月付时的折算月均说明，以及演示与赞助标记", () => {
    const html = (id: string) => renderToStaticMarkup(createElement(BrandCard, { brand: SLIM[ids(SLIM).indexOf(id)] }));
    assert.match(html("fly"), /¥15/);
    assert.match(html("yearly"), /暂无月付套餐/);
    assert.match(html("yearly"), /折算月均最低 ¥8\.33/);
    assert.match(html("free"), /演示数据/);
    assert.match(html("big"), /赞助/);
    assert.match(html("blank"), /暂无可核实数据/);
  });

  it("卡片带 .cv-card 与占位高度，离视口远时延后排版（审计 PF-03）", () => {
    const html = renderToStaticMarkup(createElement(BrandCard, { brand: SLIM[0] }));
    assert.match(html, /^<li class="cv-card card card-hover flex h-full min-w-0 flex-col p-5" style="--cv-card-h:900px">/);
  });
});
