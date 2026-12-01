/**
 * 文章数据组件与它们的计算（lib/article-data.ts、components/article/ArticleDataBlocks.tsx；审计 CB-05、CB-12、CB-13、CA-06，复核 R2-10）。
 *  - 金额与区间的写法：¥19、¥19.9、¥6.58、¥19–¥20、100–150 GB；
 *  - 低价档位、按用量算花费、大流量月付、长周期折扣、设备与路由器、正文数字：按 data/*.json 现算期望值，不调用被测函数；
 *  - 组件服务端渲染出来的表格与文字与这些数字一致，缺失值显示「暂无可核实数据」；
 *  - 全部 MDX 里 <DataFigure name="…"> 与 <BrandProfileTable columns="…"> 的写法都有效，写错的名称直接报错。
 * 运行：npx tsx --test tests/article-data.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as BlocksModule from "../components/article/ArticleDataBlocks";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import plansJson from "../data/plans.json";
import {
  ARTICLE_FIGURE_NAMES,
  articleFigures,
  BRAND_PROFILE_COLUMNS,
  brandProfileText,
  budgetFacts,
  cycleDiscountStats,
  deviceRouterFacts,
  gbRange,
  livePlans,
  monthlyPlanPicks,
  parseProfileColumns,
  usageCostExample,
  yuan,
  yuanRange,
} from "../lib/article-data";
import { fieldTestSlug, unlockScope } from "../lib/field-tests";
import type { Brand, FieldTest, Plan } from "../lib/types";

// ArticleDataBlocks 经由 lib/data.ts 与 lib/record-links.ts 读数据，它们第一行是 import "server-only"：
// 先把这个标记包换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const Blocks = localRequire("../components/article/ArticleDataBlocks") as typeof BlocksModule;

/* ---------- 按 data/*.json 独立现算的期望值 ---------- */

const orderOf = (b: Brand) => b.displayOrder ?? Number.POSITIVE_INFINITY;
const BRANDS = (brandsJson as unknown as Brand[])
  .filter((b) => b.status === "published" && !b.isExample)
  .sort((a, b) => orderOf(a) - orderOf(b) || a.name.localeCompare(b.name, "zh-CN"));
const BRAND = new Map(BRANDS.map((b) => [b.id, b]));
const PLANS = plansJson as unknown as Plan[];
const LIVE = PLANS.filter((p) => BRAND.has(p.brandId) && !p.isExample && p.dataStatus === "verified" && p.currency === "CNY");

const MONTHS: Record<Plan["billingCycle"], number | null> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, biennial: 24, triennial: 36, one_time: null };
const limitedTime = (p: Plan) => (p.notes ?? "").includes("限时开放");
const regularMonthly = (p: Plan) => p.billingCycle === "monthly" && p.tier === "period" && !limitedTime(p);
const monthlyGB = (p: Plan) => (p.trafficGB === null || p.trafficPeriod === "total" ? null : p.trafficPeriod === "per_cycle" ? p.trafficGB / (MONTHS[p.billingCycle] ?? 1) : p.trafficGB);
const totalGB = (p: Plan) => (p.trafficGB === null ? null : p.trafficPeriod === "monthly" ? p.trafficGB * (MONTHS[p.billingCycle] ?? 1) : p.trafficGB);
const r2 = (n: number) => Math.round(n * 100) / 100;
const monthlyEq = (p: Plan) => (MONTHS[p.billingCycle] ? r2(p.price / (MONTHS[p.billingCycle] as number)) : null);
const brandOrder = (p: Plan) => orderOf(BRAND.get(p.brandId) as Brand);
/** 价格从低到高，同价按品牌收录顺序、再按套餐 ID */
const byPrice = (a: Plan, b: Plan) => a.price - b.price || brandOrder(a) - brandOrder(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const money = (v: number) => `¥${String(Number(v.toFixed(2)))}`;
const range = (a: number, b: number) => (money(a) === money(b) ? money(a) : `${money(a)}–${money(b)}`);
const gbText = (a: number, b: number) => (a === b ? `${a} GB` : `${a}–${b} GB`);
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const regular = LIVE.filter(regularMonthly);
const floorMin = Math.min(...regular.map((p) => p.price));
const FLOOR = regular.filter((p) => p.price <= floorMin + 1 + 1e-9);
const LITE = LIVE.filter((p) => p.tier === "annual_lite");
const PACKS = LIVE.filter((p) => p.billingCycle === "one_time" && p.tier !== "custom");

const CYCLES = [
  ["quarterly", "季付", 3],
  ["semiannual", "半年付", 6],
  ["annual", "年付", 12],
  ["biennial", "两年付", 24],
  ["triennial", "三年付", 36],
] as const;
/** 同一品牌、同名、流量相同的常规周期套餐与月付套餐，算出省下的比例 */
const DISCOUNTS = CYCLES.map(([cycle, label, months]) => {
  const pairs = LIVE.filter((l) => l.billingCycle === cycle && l.tier === "period" && !limitedTime(l)).flatMap((l) =>
    LIVE.filter((m) => regularMonthly(m) && m.brandId === l.brandId && m.name === l.name && m.trafficGB === l.trafficGB).map((m) => ({ brandId: l.brandId, d: 1 - l.price / (m.price * months) })),
  );
  return { cycle, label, pairs };
}).filter((c) => c.pairs.length);

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->/g, "");
/** 去掉标签，并还原 React 转义过的字符 */
const textOf = (h: string) =>
  h
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
/** tbody 里每一行各格的纯文字 */
function rows(h: string): string[][] {
  const body = h.slice(h.indexOf("<tbody>"), h.indexOf("</tbody>"));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => textOf(c[1])));
}

/* ---------- 写法 ---------- */

describe("金额与流量的写法", () => {
  it("yuan：最多两位小数，去掉末尾的 0", () => {
    assert.equal(yuan(19), "¥19");
    assert.equal(yuan(19.9), "¥19.9");
    assert.equal(yuan(6.58), "¥6.58");
    assert.equal(yuan(10), "¥10");
    assert.equal(yuan(79 / 12), "¥6.58");
    assert.equal(yuan(19.99), "¥19.99");
  });

  it("yuanRange、gbRange：两端相同只写一个，否则用短横（U+2013、不加空格）连接", () => {
    assert.equal(yuanRange(19, 20), "¥19–¥20");
    assert.equal(yuanRange(20, 20), "¥20");
    assert.equal(yuanRange(6.583, 6.58), "¥6.58");
    assert.equal(gbRange(100, 150), "100–150 GB");
    assert.equal(gbRange(50, 50), "50 GB");
  });
});

/* ---------- 小夹具：取数范围与并列规则 ---------- */

function brand(id: string, displayOrder: number, over: Partial<Brand> = {}): Brand {
  return { id, slug: id, name: id, status: "published", dataStatus: "verified", summary: "", sourceIds: [], createdAt: "2026-11-01", updatedAt: "2026-11-01", displayOrder, ...over };
}
function plan(id: string, brandId: string, billingCycle: Plan["billingCycle"], price: number, over: Partial<Plan> = {}): Plan {
  return {
    id,
    brandId,
    name: id,
    billingCycle,
    price,
    currency: "CNY",
    trafficGB: 100,
    trafficPeriod: billingCycle === "one_time" ? "total" : "monthly",
    deviceLimit: "unlimited",
    validityDays: billingCycle === "one_time" ? "never" : null,
    tier: billingCycle === "one_time" ? "one_time" : "period",
    notes: null,
    dataStatus: "verified",
    sourceIds: [],
    updatedAt: "2026-11-01",
    ...over,
  };
}

describe("取数范围与并列规则（夹具）", () => {
  const A = brand("a", 2);
  const B = brand("b", 1);

  it("livePlans 只取传入品牌的已核实、非演示、人民币套餐", () => {
    const list = livePlans(
      [A],
      [
        plan("ok", "a", "monthly", 20),
        plan("other-brand", "c", "monthly", 20),
        plan("pending", "a", "monthly", 20, { dataStatus: "pending" }),
        plan("example", "a", "monthly", 20, { isExample: true }),
        plan("usd", "a", "monthly", 3, { currency: "USD" }),
      ],
    );
    assert.deepEqual(
      list.map((lp) => lp.plan.id),
      ["ok"],
    );
    assert.equal(list[0].brand, A);
    assert.equal(list[0].costPerGB, 0.2);
  });

  it("常规月付最低一档：最低价加 ¥1 以内（含边界）；限时活动档不进最低一档，但算进价签最低的月付", () => {
    const facts = budgetFacts(
      [A, B],
      [
        plan("a19", "a", "monthly", 19, { trafficGB: 100 }),
        plan("b20", "b", "monthly", 20, { trafficGB: 150 }),
        plan("a20.01", "a", "monthly", 20.01),
        plan("promo", "a", "monthly", 9.9, { notes: "节假日限时开放" }),
        plan("custom", "a", "monthly", 5, { tier: "custom" }),
      ],
    );
    assert.deepEqual(
      facts.monthlyFloor?.plans.map((lp) => lp.plan.id),
      ["a19", "b20"],
    );
    assert.deepEqual([facts.monthlyFloor?.min, facts.monthlyFloor?.max, facts.monthlyFloor?.trafficMin, facts.monthlyFloor?.trafficMax], [19, 20, 100, 150]);
    assert.equal(facts.cheapestMonthlyAnyPrice, 9.9, "独享 / 定制不算，限时活动档算");
  });

  it("按用量算花费：同价按品牌收录顺序；流量包的可用月数与折合每月各保留 1 位小数", () => {
    const u = usageCostExample(
      [A, B],
      [
        plan("a-lite", "a", "annual", 96, { tier: "annual_lite", trafficGB: 60 }),
        plan("b-lite", "b", "annual", 96, { tier: "annual_lite", trafficGB: 60 }),
        plan("small-lite", "b", "annual", 50, { tier: "annual_lite", trafficGB: 30 }),
        plan("m", "a", "monthly", 19),
        plan("pack", "a", "one_time", 147, { trafficGB: 247 }),
      ],
      50,
    );
    assert.deepEqual(
      u.rows.map((r) => [r.kind, r.lp.plan.id, r.coverageMonths, r.monthlyCost]),
      [
        ["annual_lite", "b-lite", 12, 8],
        ["annual_lite", "a-lite", 12, 8],
        ["monthly", "m", 1, 19],
        ["pack", "pack", 4.9, 29.8],
      ],
    );
  });

  it("没有任何套餐时各项为 null，正文数字显示「暂无可核实数据」", () => {
    const facts = budgetFacts([A], []);
    assert.equal(facts.monthlyFloor, null);
    assert.equal(facts.annualLite, null);
    assert.equal(facts.packs, null);
    const fig = articleFigures([A], []);
    assert.equal(fig.monthlyFloorRange, "暂无可核实数据");
    assert.equal(fig.annualDiscountMedian, "暂无可核实数据");
    assert.equal(fig.publishedBrandCount, "1");
  });

  it("长周期折扣：正好省 20% 不算「不到 20%」", () => {
    const rows = cycleDiscountStats([A], [plan("x", "a", "monthly", 10, { name: "X" }), plan("y", "a", "annual", 96, { name: "X" })]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].label, "年付");
    assert.equal(rows[0].below20, 0);
  });
});

/* ---------- 真实数据 ---------- */

describe("低价档位（按 data/*.json 现算）", () => {
  const facts = budgetFacts(BRANDS, PLANS);

  it("常规月付最低一档：价格不超过常规月付最低价加 ¥1 的常规月付", () => {
    assert.ok(FLOOR.length > 0);
    const f = facts.monthlyFloor;
    assert.ok(f);
    assert.deepEqual(
      f.plans.map((lp) => lp.plan.id).sort(),
      FLOOR.map((p) => p.id).sort(),
    );
    assert.equal(f.min, floorMin);
    assert.equal(f.max, Math.max(...FLOOR.map((p) => p.price)));
    assert.equal(f.trafficMin, Math.min(...FLOOR.map((p) => monthlyGB(p) as number)));
    assert.equal(f.trafficMax, Math.max(...FLOOR.map((p) => monthlyGB(p) as number)));
  });

  it("年付小包：一次付款、折算月价与每月流量的范围", () => {
    const l = facts.annualLite;
    assert.ok(l);
    assert.equal(l.plans.length, LITE.length);
    assert.equal(l.min, Math.min(...LITE.map((p) => p.price)));
    assert.equal(l.max, Math.max(...LITE.map((p) => p.price)));
    assert.equal(l.monthlyMin, Math.min(...LITE.map((p) => monthlyEq(p) as number)));
    assert.equal(l.monthlyMax, Math.max(...LITE.map((p) => monthlyEq(p) as number)));
    assert.equal(l.trafficMin, Math.min(...LITE.map((p) => monthlyGB(p) as number)));
    assert.equal(l.trafficMax, Math.max(...LITE.map((p) => monthlyGB(p) as number)));
  });

  it("不限时流量包：个数、起价、是否都不过期", () => {
    const p = facts.packs;
    assert.ok(p);
    assert.equal(p.count, PACKS.length);
    assert.equal(p.minPrice, Math.min(...PACKS.map((x) => x.price)));
    assert.equal(p.allNeverExpire, PACKS.every((x) => x.validityDays === "never"));
    assert.ok(Math.abs((p.minPerGB as number) - Math.min(...PACKS.map((x) => x.price / (totalGB(x) as number)))) < 1e-5);
  });

  it("价签最低的月付（含限时活动档）与周期套餐最低的折算月价", () => {
    assert.equal(facts.cheapestMonthlyAnyPrice, Math.min(...LIVE.filter((p) => p.billingCycle === "monthly" && p.tier !== "custom").map((p) => p.price)));
    assert.equal(facts.lowestPeriodMonthlyEquivalent, Math.min(...LIVE.filter((p) => p.tier === "period").map((p) => monthlyEq(p) as number)));
  });
});

describe("每月用 50 GB 的花费（按 data/*.json 现算）", () => {
  const u = usageCostExample(BRANDS, PLANS, 50);
  const lite = LITE.filter((p) => !limitedTime(p) && (monthlyGB(p) ?? 0) >= 50).sort(byPrice).slice(0, 2);
  const monthly = regular.filter((p) => (monthlyGB(p) ?? 0) >= 50).sort(byPrice)[0];
  const pack = [...PACKS].sort((a, b) => a.price / (totalGB(a) as number) - b.price / (totalGB(b) as number) || byPrice(a, b))[0];

  it("年付小包最便宜的两档、常规月付最便宜的一档、每 GB 最便宜的流量包", () => {
    assert.deepEqual(
      u.rows.map((r) => r.lp.plan.id),
      [...lite.map((p) => p.id), monthly.id, pack.id],
    );
    assert.deepEqual(
      u.rows.map((r) => r.kind),
      ["annual_lite", "annual_lite", "monthly", "pack"],
    );
  });

  it("可用多久与折合每月：年付 12 个月、月付 1 个月；流量包 = 总流量 ÷ 50，包价 ÷ 可用月数", () => {
    const [a, b, m, p] = u.rows;
    assert.deepEqual([a.coverageMonths, a.monthlyCost], [12, monthlyEq(lite[0])]);
    assert.deepEqual([b.coverageMonths, b.monthlyCost], [12, monthlyEq(lite[1])]);
    assert.deepEqual([m.coverageMonths, m.monthlyCost], [1, monthly.price]);
    const months = (totalGB(pack) as number) / 50;
    assert.deepEqual([p.coverageMonths, p.monthlyCost], [Math.round(months * 10) / 10, Math.round((pack.price / months) * 10) / 10]);
  });
});

describe("每月 500 GB 及以上的月付档（按 data/*.json 现算）", () => {
  const expected = BRANDS.map((b) => ({
    b,
    p: regular
      .filter((p) => p.brandId === b.id && (monthlyGB(p) ?? 0) >= 500)
      .sort((x, y) => x.price - y.price || (monthlyGB(y) as number) - (monthlyGB(x) as number) || (x.id < y.id ? -1 : 1))[0],
  }));
  const picks = monthlyPlanPicks(BRANDS, PLANS, { minMonthlyGB: 500 });

  it("每个品牌最便宜的一档，按价格、再按收录顺序；没有这类月付档的品牌单独列出", () => {
    const withPick = expected.filter((e) => e.p).map((e) => e.p as Plan);
    assert.deepEqual(
      picks.rows.map((lp) => lp.plan.id),
      [...withPick].sort(byPrice).map((p) => p.id),
    );
    assert.deepEqual(
      picks.brandsWithout.map((b) => b.id),
      expected.filter((e) => !e.p).map((e) => e.b.id),
    );
  });

  it("渲染：每行一个品牌链接、价格、流量与每 GB 单价；说明写出没有这类月付档的品牌", () => {
    const h = html(createElement(Blocks.MonthlyPlanPicks, { minMonthlyGB: 500 }));
    const r = rows(h);
    assert.equal(r.length, picks.rows.length);
    picks.rows.forEach((lp, i) => {
      assert.equal(r[i][0], lp.brand.name);
      assert.equal(r[i][1], lp.plan.name);
      assert.equal(r[i][2], money(lp.plan.price));
      assert.match(r[i][3], new RegExp(`^${monthlyGB(lp.plan)} GB`));
    });
    assert.match(h, /<figcaption[^>]*>每个品牌只列每月流量不低于 500 GB 的常规月付里最便宜的一档；/);
    if (picks.brandsWithout.length) assert.ok(h.includes(`没有这类月付档的品牌：${picks.brandsWithout.map((b) => b.name).join("、")}。`));
    for (const lp of picks.rows) assert.match(h, new RegExp(`<a href="/brands/${lp.brand.slug}/?">${lp.brand.name}</a>`));
  });

  it("流量换算待确认的套餐（官方按 TB 标注）在流量与每 GB 单价后面都标「（换算待确认）」，其余不标", () => {
    // 1800 GB 以上的档位里有官方按 TB 标注、换算待确认的套餐；按套餐说明判断，不写死是哪几家
    const big = monthlyPlanPicks(BRANDS, PLANS, { minMonthlyGB: 1800 });
    const pending = (p: Plan) => /官方标注\s*[\d.]+\s*TB，按\s*\d+\s*GB\s*录入[^；;。]*?待确认/.test(p.notes ?? "");
    assert.ok(big.rows.some((lp) => pending(lp.plan)), "数据里应有换算待确认的大流量月付，否则这条检查没有对象");
    const r = rows(html(createElement(Blocks.MonthlyPlanPicks, { minMonthlyGB: 1800 })));
    big.rows.forEach((lp, i) => {
      const tagged = [r[i][3], r[i][4]].map((c) => c.endsWith("（换算待确认）"));
      assert.deepEqual(tagged, pending(lp.plan) ? [true, true] : [false, false], lp.plan.id);
    });
  });
});

describe("长周期比连续月付省多少（按 data/*.json 现算）", () => {
  const stats = cycleDiscountStats(BRANDS, PLANS);

  it("各周期的对照组数、涉及品牌、最少 / 中位数 / 最多与「不到 20%」的组数", () => {
    assert.deepEqual(
      stats.map((r) => r.label),
      DISCOUNTS.map((c) => c.label),
    );
    for (const c of DISCOUNTS) {
      const row = stats.find((r) => r.cycle === c.cycle);
      assert.ok(row, c.label);
      const d = c.pairs.map((p) => p.d);
      assert.equal(row.pairs, d.length, c.label);
      assert.equal(row.brands, new Set(c.pairs.map((p) => p.brandId)).size, c.label);
      assert.ok(Math.abs(row.min - Math.min(...d)) < 1e-12, c.label);
      assert.ok(Math.abs(row.median - median(d)) < 1e-12, c.label);
      assert.ok(Math.abs(row.max - Math.max(...d)) < 1e-12, c.label);
      assert.equal(row.below20, d.filter((x) => x < 0.2 - 1e-9).length, c.label);
    }
  });

  it("渲染：每个周期一行，百分比保留 1 位小数", () => {
    const r = rows(html(createElement(Blocks.CycleDiscountStats)));
    assert.deepEqual(
      r.map((cells) => cells[0]),
      DISCOUNTS.map((c) => c.label),
    );
    DISCOUNTS.forEach((c, i) => {
      const d = c.pairs.map((p) => p.d);
      const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
      assert.deepEqual(r[i].slice(1), [
        String(d.length),
        String(new Set(c.pairs.map((p) => p.brandId)).size),
        pct(Math.min(...d)),
        pct(median(d)),
        pct(Math.max(...d)),
        String(d.filter((x) => x < 0.2 - 1e-9).length),
      ]);
    });
  });
});

describe("设备台数与路由器（按 data/*.json 现算）", () => {
  const f = deviceRouterFacts(BRANDS, PLANS);
  const period = LIVE.filter((p) => p.tier === "period");
  const limited = LIVE.filter((p) => typeof p.deviceLimit === "number");
  const router = BRANDS.filter((b) => b.clients?.platforms?.router === true);

  it("周期套餐的台数、写了台数上限的套餐、写明支持路由器的品牌", () => {
    assert.equal(f.periodTotal, period.length);
    assert.equal(f.periodUnlimited, period.filter((p) => p.deviceLimit === "unlimited").length);
    assert.equal(f.periodLimited.length, period.filter((p) => typeof p.deviceLimit === "number").length);
    assert.deepEqual(
      f.limitedPlans.map((lp) => lp.plan.id).sort(),
      limited.map((p) => p.id).sort(),
    );
    assert.deepEqual(
      f.limitedPlans.map((lp) => lp.plan.deviceLimit),
      limited.map((p) => p.deviceLimit as number).sort((a, b) => a - b),
    );
    assert.equal(f.limitedAllOneTime, limited.length > 0 && limited.every((p) => p.billingCycle === "one_time"));
    assert.deepEqual(
      f.routerBrands.map((b) => b.id),
      router.map((b) => b.id),
    );
    assert.equal(f.otherBrandCount, BRANDS.length - router.length);
  });

  it("渲染：三条说明与数据一致", () => {
    const t = textOf(html(createElement(Blocks.DeviceRouterFacts)));
    const allUnlimited = period.every((p) => p.deviceLimit === "unlimited");
    if (allUnlimited) assert.ok(t.includes(`已核实的周期套餐 ${period.length} 条，资料全部写明不限设备。`), t);
    for (const p of limited) assert.ok(t.includes(`「${p.name}」${p.deviceLimit} 台`), p.id);
    if (router.length) assert.ok(t.includes(`写明支持路由器的：${router.map((b) => b.name).join("、")}（共 ${router.length} 家）；其余 ${BRANDS.length - router.length} 家`), t);
  });
});

describe("正文数字 articleFigures（按 data/*.json 现算）", () => {
  const fig = articleFigures(BRANDS, PLANS);
  const annual = DISCOUNTS.find((c) => c.cycle === "annual");

  it("每个名称都有值，写法与独立算出的一致", () => {
    assert.deepEqual(Object.keys(fig).sort(), [...ARTICLE_FIGURE_NAMES].sort());
    const formats = (b: Brand) => b.clients?.subscriptionFormats ?? [];
    assert.equal(fig.publishedBrandCount, String(BRANDS.length));
    assert.equal(fig.clashFormatBrandCount, String(BRANDS.filter((b) => formats(b).some((x) => /clash|mihomo/i.test(x))).length));
    assert.equal(
      fig.subscriptionNotProvidedCount,
      String(
        BRANDS.filter((b) => {
          const policy = b.clients?.subscriptionPolicy ?? null;
          const formats = b.clients?.subscriptionFormats;
          return policy === "not_provided" || (policy === null && Array.isArray(formats) && formats.length === 0);
        }).length,
      ),
    );
    assert.equal(fig.monthlyFloorRange, range(floorMin, Math.max(...FLOOR.map((p) => p.price))));
    assert.equal(fig.monthlyFloorTraffic, gbText(Math.min(...FLOOR.map((p) => monthlyGB(p) as number)), Math.max(...FLOOR.map((p) => monthlyGB(p) as number))));
    assert.equal(fig.annualLiteRange, range(Math.min(...LITE.map((p) => p.price)), Math.max(...LITE.map((p) => p.price))));
    assert.equal(fig.annualLiteMonthlyRange, range(Math.min(...LITE.map((p) => monthlyEq(p) as number)), Math.max(...LITE.map((p) => monthlyEq(p) as number))));
    assert.equal(fig.annualLiteTraffic, gbText(Math.min(...LITE.map((p) => monthlyGB(p) as number)), Math.max(...LITE.map((p) => monthlyGB(p) as number))));
    assert.equal(fig.packMinPrice, money(Math.min(...PACKS.map((p) => p.price))));
    assert.ok(annual);
    const d = annual.pairs.map((p) => p.d);
    assert.equal(fig.annualDiscountMedian, `${(median(d) * 100).toFixed(1)}%`);
    assert.equal(fig.annualPairsBelow20, `${d.filter((x) => x < 0.2 - 1e-9).length} 组（共 ${d.length} 组）`);
  });

  it("<DataFigure> 渲染成等宽数字；名称写错直接报错", () => {
    for (const name of ARTICLE_FIGURE_NAMES) {
      assert.equal(html(createElement(Blocks.DataFigure, { name })), `<span class="tnum">${fig[name]}</span>`, name);
    }
    assert.throws(() => renderToStaticMarkup(createElement(Blocks.DataFigure, { name: "noSuchFigure" })), /未知的数据数字：noSuchFigure/);
  });
});

describe("低价档位表与 50 GB 花费表的渲染", () => {
  const fig = articleFigures(BRANDS, PLANS);

  it("<LowBudgetTiers />：三行的金额、流量、折算月价与套餐数", () => {
    const h = html(createElement(Blocks.LowBudgetTiers));
    const r = rows(h);
    assert.deepEqual(
      r.map((c) => c[0]),
      ["常规月付最低一档", "年付小包", "不限时流量包"],
    );
    assert.deepEqual(r[0].slice(1, 5), [`每月 ${fig.monthlyFloorRange}`, fig.monthlyFloorTraffic, "不用折算，就是每月实付", `${FLOOR.length} 个`]);
    assert.deepEqual(r[1].slice(1, 5), [`一年一次 ${fig.annualLiteRange}`, fig.annualLiteTraffic, `${fig.annualLiteMonthlyRange}，只是换算值`, `${LITE.length} 个`]);
    assert.deepEqual(r[2].slice(1, 5), [`一次 ${fig.packMinPrice} 起`, "不按月重置，用完为止", "不适用", `${PACKS.length} 个`]);
    assert.match(h, /<caption class="sr-only">/);
    assert.match(h, /<p class="mt-2 text-xs leading-6 text-muted md:hidden">可左右滑动查看全部列<\/p>/);
    assert.match(h, /<figcaption[^>]*>常规月付最低一档指价格不超过常规月付最低价加 ¥1 的月付周期套餐/);
  });

  it("<UsageCostExample usageGB={50} />：表头写明「折合每月（换算值）」，每行一个品牌链接加「套餐名」", () => {
    const u = usageCostExample(BRANDS, PLANS, 50);
    const h = html(createElement(Blocks.UsageCostExample, { usageGB: 50 }));
    assert.ok(h.includes(">折合每月（换算值）</th>"));
    const r = rows(h);
    assert.equal(r.length, u.rows.length);
    u.rows.forEach((row, i) => {
      assert.equal(r[i][1], `${row.lp.brand.name}「${row.lp.plan.name}」`);
      if (row.kind === "pack") {
        assert.equal(r[i][2], `一次付 ${money(row.lp.plan.price)}（共 ${totalGB(row.lp.plan)} GB）`);
        assert.equal(r[i][3], `按每月 50 GB 约 ${row.coverageMonths} 个月`);
        assert.equal(r[i][4], `约 ${money(row.monthlyCost)}`);
      } else {
        assert.equal(r[i][2], `一次付 ${money(row.lp.plan.price)}`);
        assert.equal(r[i][3], `${row.coverageMonths} 个月`);
        assert.equal(r[i][4], money(row.monthlyCost));
      }
    });
  });
});

describe("品牌资料表 <BrandProfileTable columns=\"…\" />", () => {
  const ALL = Object.keys(BRAND_PROFILE_COLUMNS).join(",");

  it("parseProfileColumns：按逗号拆开、去掉空格；写错的列名直接报错", () => {
    assert.deepEqual(parseProfileColumns("regions, nodes ,lineTypes"), ["regions", "nodes", "lineTypes"]);
    assert.throws(() => parseProfileColumns("regions,gameTests"), /未知的品牌资料列：gameTests/);
    assert.throws(() => renderToStaticMarkup(createElement(Blocks.BrandProfileTable, { columns: "speed" })), /未知的品牌资料列：speed/);
  });

  it("brandProfileText：节点数写明有几个地区给出节点数；没有资料时为 null", () => {
    for (const b of BRANDS) {
      const counted = b.nodesByRegion ? Object.values(b.nodesByRegion).filter((n) => typeof n === "number").length : 0;
      const nodes = brandProfileText(b, "nodes");
      if (b.nodeCount === null || b.nodeCount === undefined) assert.equal(nodes, null, b.id);
      else assert.equal(nodes, `${b.nodeCount}${b.nodeCountPlus ? "+" : ""}${counted ? `，${counted} 个地区给出节点数` : "，没有分地区数量"}`, b.id);
      assert.equal(brandProfileText(b, "lineTypes"), b.lineTypes?.length ? b.lineTypes.join("、") : null, b.id);
      assert.equal(brandProfileText(b, "regions") === null, !b.regions?.length, b.id);
    }
    const blank = brand("blank", 1);
    for (const col of Object.keys(BRAND_PROFILE_COLUMNS).filter((c) => c !== "aiRecords") as Exclude<keyof typeof BRAND_PROFILE_COLUMNS, "aiRecords">[]) {
      assert.equal(brandProfileText(blank, col), null, col);
    }
  });

  it("全部列：每个已发布品牌一行（按收录顺序），表头与 BRAND_PROFILE_COLUMNS 一致，缺失值显示「暂无可核实数据」", () => {
    const h = html(createElement(Blocks.BrandProfileTable, { columns: ALL }));
    const heads = [...h.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
    assert.deepEqual(heads, ["品牌", ...Object.values(BRAND_PROFILE_COLUMNS)]);
    const r = rows(h);
    assert.deepEqual(
      r.map((c) => c[0]),
      BRANDS.map((b) => b.name),
    );
    BRANDS.forEach((b, i) => {
      const keys = Object.keys(BRAND_PROFILE_COLUMNS) as (keyof typeof BRAND_PROFILE_COLUMNS)[];
      keys.forEach((col, j) => {
        if (col === "aiRecords") return;
        assert.equal(r[i][j + 1], brandProfileText(b, col) ?? "暂无可核实数据", `${b.id} ${col}`);
      });
    });
  });

  it("AI 检测列：只链接品牌方提供、检测了 AI 服务的已公开记录，链接文字带品牌名与日期；没有的写「无」", () => {
    const tests = (fieldTestsJson as unknown as FieldTest[]).filter((t) => t.status === "published" && !t.isExample && t.conductedBy !== "site");
    const aiOf = (b: Brand) => tests.filter((t) => t.brandId === b.id && t.kind === "node_unlock" && ["ai", "mixed"].includes(unlockScope(t.services) ?? ""));
    assert.ok(BRANDS.some((b) => aiOf(b).length), "数据里应有品牌方提供的 AI 检测，否则这条检查没有对象");
    const h = html(createElement(Blocks.BrandProfileTable, { columns: "aiRecords" }));
    const trs = [...h.slice(h.indexOf("<tbody>")).matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
    BRANDS.forEach((b, i) => {
      const cell = [...trs[i].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)][1][1];
      const links = [...cell.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => ({ href: m[1], text: m[2] }));
      const expected = aiOf(b);
      if (!expected.length) {
        assert.equal(textOf(cell), "无", b.id);
        return;
      }
      assert.deepEqual(
        links.map((l) => l.href.replace(/\/?$/, "/")).sort(),
        expected.map((t) => `/speedtests/${fieldTestSlug(t.id)}/`).sort(),
        b.id,
      );
      for (const l of links) {
        assert.ok(l.text.startsWith(b.name), `${b.id}：链接文字要带品牌名（${l.text}）`);
        assert.match(l.text, /（\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?）$/, l.text);
      }
    });
  });
});

describe("全部 MDX 里数据组件的写法", () => {
  const files = ["guides", "comparisons", "brands"].flatMap((dir) => {
    const full = path.join(process.cwd(), "content", dir);
    return fs.existsSync(full) ? fs.readdirSync(full).filter((f) => /\.mdx?$/.test(f)).map((f) => ({ file: `content/${dir}/${f}`, text: fs.readFileSync(path.join(full, f), "utf8") })) : [];
  });

  it("<DataFigure name=\"…\" /> 的名称都在 ARTICLE_FIGURE_NAMES 里，没有别的写法", () => {
    for (const { file, text } of files) {
      const all = text.match(/<DataFigure\b/g) ?? [];
      const strict = [...text.matchAll(/<DataFigure name="([^"]*)" \/>/g)];
      assert.equal(strict.length, all.length, `${file}：<DataFigure> 要写成 <DataFigure name="…" />`);
      for (const m of strict) assert.ok((ARTICLE_FIGURE_NAMES as readonly string[]).includes(m[1]), `${file}：未知的数据数字 ${m[1]}`);
    }
  });

  it("<BrandProfileTable columns=\"…\" /> 的列名都有效；其余数据组件的数字属性写成 {数字}", () => {
    for (const { file, text } of files) {
      const all = text.match(/<BrandProfileTable\b/g) ?? [];
      const strict = [...text.matchAll(/<BrandProfileTable columns="([^"]*)" \/>/g)];
      assert.equal(strict.length, all.length, `${file}：<BrandProfileTable> 要写成 <BrandProfileTable columns="…" />`);
      for (const m of strict) assert.doesNotThrow(() => parseProfileColumns(m[1]), `${file}：${m[1]}`);
      for (const m of text.matchAll(/<(MonthlyPlanPicks|UsageCostExample)\b([^>]*)\/>/g)) {
        const props = m[2].trim();
        if (m[1] === "UsageCostExample") assert.match(props, /^usageGB=\{\d+\}$/, `${file}：${m[0]}`);
        else assert.match(props, /^(?:(?:minMonthlyGB|maxMonthlyGB)=\{\d+\}\s*){1,2}$/, `${file}：${m[0]}`);
      }
    }
  });
});
