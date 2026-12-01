/**
 * 排行榜页「品牌速览」的行数据（lib/ranking-summary.ts，站长决定改版 /ranking/ #brands）：
 *  - 名次照抄传入的榜单（含并列），其余品牌按收录顺序跟在后面、不给名次；未知与重复的品牌 ID 跳过；
 *  - 最低月付只取 lowestMonthlyPlan（实际按月付款的最低价），币种取那一档套餐的币种；
 *    只有年付的品牌不拿折算月均（lowestMonthly）顶替；没有套餐时与「暂无月付套餐」区分开；
 *  - 最便宜的月付档是限时开放档时标出来，并给出常规月付起价，与综合资料卡（buildBrandFacts）同一个数；
 *  - 页面组件 BrandRankSummary：限时说明自成一行，不放在价格格里（审计 B-02），其余行的标记不变。
 * 运行：npx tsx --test tests/ranking-summary.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { BrandRankSummary } from "../components/ranking/BrandRankSummary";
import { formatMoney } from "../lib/format";
import { PROFILE_RANK_CONFIG } from "../lib/profile-ranking";
import { buildBrandFacts, regularMonthlyPlan } from "../lib/ranking-facts";
import { buildBrandRankSummary } from "../lib/ranking-summary";
import type { BrandSummary, PlanView } from "../lib/view-models";

import { makeBrandSummary, makePlanView } from "./helpers";

const monthly = (id: string, price: number, over: Partial<PlanView> = {}): PlanView =>
  makePlanView({ id, name: id, price, monthlyEquivalent: price, costPerGB: Math.round((price / 100) * 10000) / 10000, ...over });

const annual = (id: string, price: number): PlanView =>
  makePlanView({ id, name: id, billingCycle: "annual", billingLabel: "年付", price, months: 12, monthlyEquivalent: Math.round((price / 12) * 100) / 100, kind: "annual" });

/** 有月付套餐的品牌：最低月付指向最便宜的那一档 */
function brandWith(id: string, plans: PlanView[], over: Partial<BrandSummary> = {}): BrandSummary {
  const cheapest = plans.filter((p) => p.kind === "monthly").reduce<PlanView | null>((best, p) => (best === null || p.price < best.price ? p : best), null);
  return makeBrandSummary({
    id,
    name: `品牌${id}`,
    plans,
    planCount: plans.length,
    lowestMonthlyPlan: cheapest ? { price: cheapest.price, planId: cheapest.id, planName: cheapest.name, trafficGB: cheapest.trafficGB } : null,
    ...over,
  });
}

const BRANDS = ["a", "b", "c", "d", "e"].map((id, i) => brandWith(id, [monthly(`${id}-m`, 20 + i)]));
const rank = (brandId: string, n: number, tied = false) => ({ brandId, rank: n, tied });

describe("buildBrandRankSummary：先后与名次", () => {
  it("有名次的品牌按传入的先后（含并列），其余按收录顺序跟在后面、不给名次", () => {
    const rows = buildBrandRankSummary(BRANDS, [rank("c", 1), rank("a", 2, true), rank("e", 2, true), rank("b", 4)]);
    assert.deepEqual(
      rows.map((r) => [r.id, r.rank]),
      [
        ["c", { rank: 1, tied: false }],
        ["a", { rank: 2, tied: true }],
        ["e", { rank: 2, tied: true }],
        ["b", { rank: 4, tied: false }],
        ["d", null],
      ],
    );
  });

  it("未知的品牌 ID 与重复项跳过，每个品牌只出现一次（取第一次出现的名次）", () => {
    const rows = buildBrandRankSummary(BRANDS, [rank("ghost", 1), rank("b", 1), rank("b", 3), rank("d", 2)]);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["b", "d", "a", "c", "e"],
    );
    assert.deepEqual(rows[0].rank, { rank: 1, tied: false });
    assert.equal(new Set(rows.map((r) => r.id)).size, BRANDS.length);
  });

  it("没有任何名次（既没有综合榜也没有资料面排名）时全部按收录顺序列出", () => {
    const rows = buildBrandRankSummary(BRANDS, []);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["a", "b", "c", "d", "e"],
    );
    assert.ok(rows.every((r) => r.rank === null));
  });

  it("没有品牌时返回空列表", () => {
    assert.deepEqual(buildBrandRankSummary([], [rank("a", 1)]), []);
  });

  it("名称、slug、演示与赞助标记原样带上", () => {
    const sponsored = brandWith("s", [monthly("s-m", 10)], { slug: "s-slug", sponsored: true, isExample: true });
    const [row] = buildBrandRankSummary([sponsored], []);
    assert.deepEqual([row.name, row.slug, row.sponsored, row.isExample], ["品牌s", "s-slug", true, true]);
  });

  it("不改动传入的品牌与名次列表", () => {
    const brands = structuredClone(BRANDS);
    const ranked = [rank("c", 1), rank("a", 2)];
    const before = structuredClone(ranked);
    buildBrandRankSummary(brands, ranked);
    assert.deepEqual(brands, BRANDS);
    assert.deepEqual(ranked, before);
  });
});

describe("buildBrandRankSummary：最低月付", () => {
  it("取 lowestMonthlyPlan 的价格与档位名，币种取那一档套餐的币种", () => {
    const usd = brandWith("usd", [monthly("usd-m", 5, { currency: "USD" }), monthly("usd-big", 9, { currency: "USD" })]);
    const [row] = buildBrandRankSummary([usd], []);
    assert.deepEqual(row.monthly, { price: 5, currency: "USD", planName: "usd-m", limited: false, regular: null });
    assert.equal(row.hasPlans, true);
  });

  it("lowestMonthlyPlan 指向的套餐找不到时按人民币显示，也不当成限时档", () => {
    const orphan = makeBrandSummary({ id: "orphan", name: "孤儿", planCount: 1, lowestMonthlyPlan: { price: 12, planId: "missing", planName: "旧档", trafficGB: null } });
    const [row] = buildBrandRankSummary([orphan], []);
    assert.deepEqual(row.monthly, { price: 12, currency: "CNY", planName: "旧档", limited: false, regular: null });
  });

  it("只有年付、带折算月均（lowestMonthly）的品牌：最低月付为 null，不拿年付折算价顶替；hasPlans 为 true", () => {
    const yearly = brandWith("y", [annual("y-y", 120)], {
      lowestMonthly: { value: 10, planId: "y-y", planName: "y-y", billingLabel: "年付", price: 120, months: 12 },
    });
    const [row] = buildBrandRankSummary([yearly], [rank("y", 3)]);
    assert.equal(row.monthly, null);
    assert.equal(row.hasPlans, true);
    assert.deepEqual(row.rank, { rank: 3, tied: false });
  });

  it("一个套餐都没有：monthly 为 null，hasPlans 为 false（页面写暂无可核实数据）", () => {
    const [row] = buildBrandRankSummary([makeBrandSummary({ id: "none", name: "空白" })], []);
    assert.equal(row.monthly, null);
    assert.equal(row.hasPlans, false);
  });
});

describe("buildBrandRankSummary：限时开放档", () => {
  /** 最便宜的月付档是限时档；另有常规月付档、定制档和年付 */
  const limited = brandWith("lim", [
    monthly("节假日限时", 14.9, { notes: "限时开放；流量每月重置", trafficGB: 100 }),
    monthly("普通版", 19.9, { trafficGB: 150 }),
    monthly("专业版", 59.9, { trafficGB: 500 }),
    monthly("定制", 15, { tier: "custom" }),
    annual("年付", 11),
  ]);

  it("limited 为 true，regular 是最便宜的常规月付档（不看限时档、定制档和年付）", () => {
    const [row] = buildBrandRankSummary([limited], []);
    assert.deepEqual(row.monthly, {
      price: 14.9,
      currency: "CNY",
      planName: "节假日限时",
      limited: true,
      regular: { price: 19.9, currency: "CNY", planName: "普通版" },
    });
  });

  it("常规月付起价与综合资料卡（buildBrandFacts）写的是同一个数", () => {
    const [row] = buildBrandRankSummary([limited], []);
    const plansText = buildBrandFacts(limited).find((f) => f.key === "plans")?.text ?? "";
    assert.ok(row.monthly?.regular);
    assert.ok(plansText.includes(`常规月付 ${formatMoney(row.monthly.regular.price)} 起`), plansText);
    assert.ok(plansText.includes(`月付 ${formatMoney(row.monthly.price)} 起`), plansText);
  });

  it("限时档之外没有常规月付档时 regular 为 null", () => {
    const onlyLimited = brandWith("only", [monthly("限时", 9, { notes: "限时开放" }), monthly("定制", 10, { tier: "custom" }), annual("年付", 11)]);
    const [row] = buildBrandRankSummary([onlyLimited], []);
    assert.equal(row.monthly?.limited, true);
    assert.equal(row.monthly?.regular, null);
  });

  it("最便宜的月付档不是限时档时 limited 为 false，不给 regular", () => {
    const plain = brandWith("plain", [monthly("入门", 10), monthly("限时大包", 30, { notes: "限时开放" })]);
    const [row] = buildBrandRankSummary([plain], []);
    assert.deepEqual(row.monthly, { price: 10, currency: "CNY", planName: "入门", limited: false, regular: null });
  });
});

describe("BrandRankSummary 的标记：限时说明自成一行（审计 B-02）", () => {
  /** 原来每一行的 class；不带限时说明的行保持不变 */
  const ROW_CLASS = "flex min-w-0 break-inside-avoid items-center gap-3 border-b border-border/60 py-2.5";
  const limited = brandWith("lim", [monthly("节假日限时", 14.9, { notes: "限时开放；流量每月重置" }), monthly("普通版", 19.9)], { slug: "lim" });
  const rows = buildBrandRankSummary([...BRANDS, limited], [rank("lim", 6, true), rank("a", 1)]);
  const html = renderToString(createElement(BrandRankSummary, { rows, listLabel: "测试" }));
  /** 每个 <li> 的开始标签与内容 */
  const items = [...html.matchAll(/<li class="([^"]*)">([\s\S]*?)<\/li>/g)].map((m) => ({ cls: m[1], body: m[2] }));
  const note = `${PROFILE_RANK_CONFIG.pricePlans.excludeNoteContains}，不计入${PROFILE_RANK_CONFIG.scoreName}；常规月付 ${formatMoney(19.9)} 起`;

  it("每个品牌一行", () => {
    assert.equal(items.length, BRANDS.length + 1);
  });

  it("限时档那一行：允许换行，说明是行里最后一个元素、占满一行靠右，不在价格格里", () => {
    const item = items.find((i) => i.body.includes("品牌lim"));
    assert.ok(item);
    assert.match(item.cls, /(^| )flex-wrap( |$)/);
    // 第三阶段 UI-04 把小号说明文字统一提到 12px（text-xs）
    assert.ok(item.body.endsWith(`<span class="basis-full text-right text-xs leading-4 text-muted">${note}</span>`), item.body);
    // 价格格（tnum shrink-0）里只有价格和「/月」
    const price = item.body.match(/<span class="tnum shrink-0 text-right text-sm">([\s\S]*?)<\/span><span class="basis-full/);
    assert.ok(price, item.body);
    assert.ok(!price[1].includes(PROFILE_RANK_CONFIG.scoreName), price[1]);
    assert.ok(price[1].includes(formatMoney(14.9)) && price[1].includes("/月"), price[1]);
  });

  it("其余的行与原来相同：class 不变，没有说明", () => {
    for (const item of items.filter((i) => !i.body.includes("品牌lim"))) {
      assert.equal(item.cls, ROW_CLASS);
      assert.ok(!item.body.includes("basis-full") && !item.body.includes(PROFILE_RANK_CONFIG.scoreName), item.body);
    }
  });
});

describe("regularMonthlyPlan：综合资料卡与品牌速览共用", () => {
  it("取最便宜的常规月付档，跳过限时档、非 period 档与其他周期；没有时为 undefined", () => {
    const plans = [monthly("限时", 9, { notes: "限时开放" }), monthly("贵", 30), monthly("便宜", 20), monthly("定制", 10, { tier: "custom" }), annual("年付", 5)];
    assert.equal(regularMonthlyPlan(plans)?.id, "便宜");
    assert.equal(regularMonthlyPlan([monthly("限时", 9, { notes: "限时开放" }), annual("年付", 5)]), undefined);
    assert.equal(regularMonthlyPlan([]), undefined);
  });

  it("不改动传入的数组", () => {
    const plans = [monthly("贵", 30), monthly("便宜", 20)];
    const before = plans.map((p) => p.id);
    regularMonthlyPlan(plans);
    assert.deepEqual(
      plans.map((p) => p.id),
      before,
    );
  });
});
