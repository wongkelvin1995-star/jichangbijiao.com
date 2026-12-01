/**
 * 首页与 /compare/ 传给浏览器的精简数据（审计 PF-01），以及首页 Title（2026-11-25 站长决定）：
 *  - 精简的筛选卡片加上按需载入的套餐，筛选、排序与「代表套餐」的结果和完整的 BrandSummary 逐项相同；
 *  - 比较工具的 CompareBrand 经过一次 JSON 往返（与按需载入相同）后，compare-insights 的四个函数结果和完整数据相同；
 *  - 默认组合、首页双品牌表格与首页价格预览的顺序和内容与原组件相同，不改动传入的数组；
 *  - 传给浏览器的数据不超过各自的大小上限；
 *  - 首页 Title 与描述的文案和现算的品牌数；
 *  - app/ 与 components/ 里不再生成 /compare/<slug>/ 形式的链接（审计 LK-04，对比文章在 /articles/<slug>/）；
 *  - 按需载入的状态：失败时只写没有载入成功的那一家（审计 A-3），载入卡片交给常驻的状态区播报、不带 aria-busy（审计 A-4）；
 *  - 首页价格说明不再说下面的表可以筛选（审计 X-01）。
 * 前面几组只加载 lib 模块；最后两组用 react-dom/server 渲染不带 CSS 的组件（DataLoadState、DualCompare、PricingValue）。
 * 真实数据的期望值用原组件的写法现算，不调用被测函数。
 * 运行：npx tsx --test tests/home-compare-views.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DataLoadState, dataLoadMessage, pairLoadState } from "../components/compare/DataLoadState";
import { DualCompare } from "../components/home/DualCompare";
import { PricingValue } from "../components/home/PricingValue";
import { toDualCompareView, type CompareBrand } from "../lib/compare-brand";
import { buildComparedFields, buildKeyDifferences, buildSelectionGuide, comparePlansByKind } from "../lib/compare-insights";
import { derivePair } from "../lib/compare-store";
import { applyFilters, DEFAULT_FILTERS, isPlanLevelActive, representativePlan, sortBrands, type FilterableBrand, type Filters, type SortKey } from "../lib/filters";
import { BILLING_CYCLE_ORDER } from "../lib/format";
import { BOARD_BRAND_SLUGS } from "../lib/home-brand-board";
import { lowestCostPerGBNote } from "../lib/pricing";
import { HOME_H1, HOME_SEO, homeSeoText, MAIN_NAV } from "../lib/site";
import type * as DataModule from "../lib/data";
import type * as HomeCompareViewsModule from "../lib/home-compare-views";
import type * as HomeSeoModule from "../lib/home-seo";
import type * as ViewModelsModule from "../lib/view-models";
import type { BrandSummary, PlanView } from "../lib/view-models";

// 被测模块与 lib/view-models.ts、lib/data.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const views = localRequire("../lib/home-compare-views") as typeof HomeCompareViewsModule;
const { getHomeSeo } = localRequire("../lib/home-seo") as typeof HomeSeoModule;
const { getAllPlanViews, getBrandSummaries } = localRequire("../lib/view-models") as typeof ViewModelsModule;
const { getRealBrands } = localRequire("../lib/data") as typeof DataModule;

const summaries = getBrandSummaries();
/** 与浏览器拿到的一样：经过一次 JSON 序列化 */
const roundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
const KB = 1024;

/** 原 CompareLab / DualCompare / FilterSystem 里的排序写法（选择器顺序） */
const originalOrder = (list: BrandSummary[]) =>
  [...list].sort((x, y) => (x.displayOrder ?? Infinity) - (y.displayOrder ?? Infinity) || x.name.localeCompare(y.name, "zh-CN"));

describe("测试数据", () => {
  it("至少有两个已发布品牌、每个品牌都能生成比较资料", () => {
    assert.ok(summaries.length >= 2);
    assert.deepEqual(views.getCompareBrandSlugs(), summaries.map((s) => s.slug));
    for (const s of summaries) assert.equal(views.getCompareBrandBySlug(s.slug)?.slug, s.slug);
    assert.equal(views.getCompareBrandBySlug("not-a-brand"), null);
  });
});

describe("首页筛选：精简卡片 + 按需载入的套餐，与完整数据结果相同", () => {
  const cards = roundTrip(views.getFilterBrandCards(summaries));
  const payload = roundTrip(views.getFilterPlansPayload(summaries));
  const merged = cards.map((c) => ({ ...c, plans: payload.plans[c.id] ?? [] }));
  const withoutPlans = cards.map((c) => ({ ...c, plans: [] }));

  const SORTS: SortKey[] = ["default", "price-asc", "price-desc", "traffic-desc", "traffic-asc", "gb-asc"];
  const combos: Filters[] = [];
  for (const budget of [null, 10, 20, 50])
    for (const minTraffic of [null, 100, 500])
      for (const maxCostPerGB of [null, 0.1, 0.2])
        for (const cycle of ["", "monthly", "annual", "one_time"] as Filters["cycle"][])
          combos.push({ ...DEFAULT_FILTERS, budget, minTraffic, maxCostPerGB, cycle });
  const extras: Partial<Filters>[] = [
    { regions: ["HK"] },
    { regions: ["HK", "JP"] },
    { regions: ["US", "SG"] },
    { platforms: ["linux"] },
    { platforms: ["router"] },
    { platforms: ["ios", "android"] },
    { minDevices: 3 },
    { minDevices: 5 },
    { minDevices: "unlimited" },
    { requireTests: true },
    { budget: 20, regions: ["HK"] },
    { maxCostPerGB: 0.2, platforms: ["windows"] },
    { cycle: "monthly", minDevices: 3 },
    { cycle: "one_time", maxCostPerGB: 0.5, requireTests: true },
  ];
  for (const extra of extras) combos.push({ ...DEFAULT_FILTERS, ...extra });

  /** 一次筛选的全部可见结果：结果、缺数据计数、符合条件的套餐、六种排序与每张卡片上的代表套餐 */
  function snapshot<B extends FilterableBrand>(brands: B[], f: Filters) {
    const r = applyFilters(brands, f);
    return {
      results: r.results.map((b) => b.id),
      excludedForMissing: r.excludedForMissing,
      matched: Object.fromEntries(Object.entries(r.matched).map(([id, plans]) => [id, plans.map((p) => p.id)])),
      sorted: SORTS.map((sort) => sortBrands(r.results, sort, r.matched).map((b) => b.id)),
      representative: SORTS.map((sort) => r.results.map((b) => (r.matched[b.id] ? (representativePlan(r.matched[b.id], sort)?.id ?? null) : null))),
    };
  }

  it(`${combos.length} 组条件 × 6 种排序，结果逐项相同`, () => {
    assert.ok(combos.length >= 150);
    for (const f of combos) assert.deepEqual(snapshot(merged, f), snapshot(summaries, f), JSON.stringify(f));
  });

  it("没有套餐条件时不需要套餐：套餐还没载入，结果也相同", () => {
    for (const f of combos.filter((x) => !isPlanLevelActive(x))) assert.deepEqual(snapshot(withoutPlans, f), snapshot(summaries, f), JSON.stringify(f));
  });

  it("卡片字段与原卡片显示的值相同（最低每 GB 那一档的付款说明用全部套餐现算）", () => {
    summaries.forEach((s, k) => {
      const c = cards[k];
      assert.equal(c.slug, s.slug);
      assert.equal(c.lowestCostPerGBNote, lowestCostPerGBNote(s));
      assert.deepEqual(c.lowestMonthly, s.lowestMonthly ? { value: s.lowestMonthly.value, billingLabel: s.lowestMonthly.billingLabel, price: s.lowestMonthly.price } : null);
      assert.equal(c.lowestCostPerGB?.value ?? null, s.lowestCostPerGB?.value ?? null);
      assert.equal(c.maxMonthlyTrafficGB, s.maxMonthlyTrafficGB);
      assert.deepEqual(c.speed, { count: s.speed.count, avgLatencyMs: s.speed.avgLatencyMs, regionCount: s.speed.regions.length });
      assert.deepEqual(c.card, s.card);
      assert.equal(c.updatedAt, s.updatedAt);
    });
  });

  it("套餐资料覆盖每个品牌，每个品牌的套餐顺序不变", () => {
    for (const s of summaries) assert.deepEqual(payload.plans[s.id].map((p) => p.id), s.plans.map((p) => p.id));
  });
});

describe("比较工具：CompareBrand 经过 JSON 往返后，比较文字与完整数据相同", () => {
  const slim = new Map(summaries.map((s) => [s.id, roundTrip(views.toCompareBrand(s))]));

  it("全部有序品牌对：关键差异、逐项对照、选择参考与按类别的价格拆解", () => {
    let pairs = 0;
    for (const x of summaries) {
      for (const y of summaries) {
        if (x.id === y.id) continue;
        const cx = slim.get(x.id) as CompareBrand;
        const cy = slim.get(y.id) as CompareBrand;
        const label = `${x.slug} / ${y.slug}`;
        assert.deepEqual(buildKeyDifferences(cx, cy), buildKeyDifferences(x, y), label);
        assert.deepEqual(buildComparedFields(cx, cy), buildComparedFields(x, y), label);
        assert.deepEqual(buildSelectionGuide(cx, cy), buildSelectionGuide(x, y), label);
        assert.deepEqual(comparePlansByKind(cx, cy), comparePlansByKind(x, y), label);
        pairs++;
      }
    }
    assert.equal(pairs, summaries.length * (summaries.length - 1));
  });

  it("不带评分、购买链接与资料面排名", () => {
    for (const c of slim.values()) {
      for (const key of ["score", "profileRank", "purchaseUrl", "officialUrl", "purchaseLinkType", "highlights", "aliases"]) {
        assert.equal(key in c, false, `${c.slug} 不应带 ${key}`);
      }
    }
  });

  it("默认组合：索引按选择器顺序，带来的两家就是 derivePair 用空清单推出的 A、B", () => {
    const { index, initialBrands } = views.getCompareLabProps(summaries);
    const expectedOrder = originalOrder(summaries).map((s) => s.slug);
    assert.deepEqual(
      index.map((x) => x.slug),
      expectedOrder,
    );
    const { a, b } = derivePair([], expectedOrder);
    assert.deepEqual(Object.keys(initialBrands).sort(), [a, b].sort());
    for (const slug of [a, b]) {
      const s = summaries.find((x) => x.slug === slug) as BrandSummary;
      assert.deepEqual(initialBrands[slug], views.toCompareBrand(s));
    }
    // 索引里是选择器、候选与最近比较要用的字段
    for (const x of index) assert.deepEqual(Object.keys(x).sort(), ["aliases", "displayOrder", "icon", "id", "isExample", "name", "nameEn", "slug"]);
  });
});

describe("首页双品牌比较", () => {
  it("表格内容：前 4 个套餐、套餐总数、地区数与最低每 GB 那一档的说明", () => {
    for (const s of summaries) {
      const v = toDualCompareView(roundTrip(views.toCompareBrand(s)));
      assert.deepEqual(
        v.topPlans.map((p) => p.id),
        s.plans.slice(0, 4).map((p) => p.id),
      );
      assert.equal(v.planTotal, s.plans.length);
      assert.equal(v.speed.regionCount, s.speed.regions.length);
      assert.equal(v.lowestCostPerGB, s.lowestCostPerGB?.value ?? null);
      assert.equal(v.lowestCostPerGBNote, lowestCostPerGBNote(s));
      assert.deepEqual(v.lowestMonthlyPlan, s.lowestMonthlyPlan ? { price: s.lowestMonthlyPlan.price, planName: s.lowestMonthlyPlan.planName, trafficGB: s.lowestMonthlyPlan.trafficGB } : null);
    }
  });

  it("默认组合与原组件相同：选择器顺序的第一个品牌和下一个不同的品牌", () => {
    const { index, initial } = views.getDualCompareProps(summaries);
    const sorted = originalOrder(summaries);
    const a = sorted[0].slug;
    const b = sorted.find((x) => x.slug !== a)?.slug as string;
    assert.deepEqual(Object.keys(initial).sort(), [a, b].sort());
    assert.deepEqual(
      index.map((x) => x.slug),
      sorted.map((x) => x.slug),
    );
    for (const x of index) assert.deepEqual(Object.keys(x).sort(), ["displayOrder", "id", "isExample", "name", "slug"]);
  });
});

describe("首页价格预览", () => {
  const plans = getAllPlanViews();

  it("与原精简价格表的默认排序（月均价格从低到高，同价按计费周期）前 8 行相同，字段照抄", () => {
    const inf = (v: number | null) => (v === null ? Infinity : v);
    const rank = (p: PlanView) => BILLING_CYCLE_ORDER.indexOf(p.billingCycle);
    const expected = [...plans].sort((a, b) => inf(a.monthlyEquivalent) - inf(b.monthlyEquivalent) || rank(a) - rank(b)).slice(0, 8);
    const rows = views.selectHomePricePreview(plans);
    assert.equal(rows.length, Math.min(8, plans.length));
    assert.deepEqual(
      rows.map((r) => plans[r.i].id),
      expected.map((p) => p.id),
    );
    rows.forEach((r, k) => {
      const p = expected[k];
      assert.deepEqual(
        [r.brandSlug, r.brandName, r.name, r.billingCycle, r.billingLabel, r.months, r.price, r.currency, r.monthlyEquivalent],
        [p.brandSlug, p.brandName, p.name, p.billingCycle, p.billingLabel, p.months, p.price, p.currency, p.monthlyEquivalent],
      );
      assert.deepEqual(
        [r.trafficGB, r.trafficPeriod, r.costPerGB, r.deviceLimit, r.validityDays, r.tier, r.note, r.dataStatus, r.verifiedAt, r.isExample],
        [p.trafficGB, p.trafficPeriod, p.costPerGB, p.deviceLimit, p.validityDays, p.tier, p.notes, p.dataStatus, p.verifiedAt, p.isExample],
      );
    });
  });

  it("不改动传入的数组", () => {
    const before = plans.map((p) => p.id);
    views.selectHomePricePreview(plans);
    assert.deepEqual(
      plans.map((p) => p.id),
      before,
    );
  });
});

describe("传给浏览器的数据大小", () => {
  it("筛选卡片 < 30 KB，品牌索引 < 10 KB，每个 CompareBrand < 32 KB，默认组合 < 45 KB，首页双品牌比较 < 12 KB", () => {
    const cards = views.getFilterBrandCards(summaries);
    const { index, initialBrands } = views.getCompareLabProps(summaries);
    const dual = views.getDualCompareProps(summaries);
    assert.ok(bytes(cards) < 30 * KB, `FilterBrandCard[] ${bytes(cards)} B`);
    assert.ok(bytes(index) < 10 * KB, `index ${bytes(index)} B`);
    for (const s of summaries) {
      const c = views.toCompareBrand(s);
      assert.ok(bytes(c) < 32 * KB, `${s.slug} ${bytes(c)} B`);
    }
    assert.ok(bytes(initialBrands) < 45 * KB, `initialBrands ${bytes(initialBrands)} B`);
    assert.ok(bytes(dual) < 12 * KB, `DualCompare ${bytes(dual)} B`);
  });
});

describe("首页 Title 与描述（2026-11-25 站长决定）", () => {
  it("18 家、其中 7 家时的文案", () => {
    const seo = homeSeoText(18, 7);
    assert.equal(seo.title, "机场比较：18 家机场套餐价格、每 GB 成本与线路对比");
    assert.ok(!seo.title.includes("｜"));
    assert.ok([...seo.title].length <= 70);
    assert.ok(seo.description.includes("本页汇总 18 家机场的套餐价格与每 GB 成本，其中 7 家"));
    const length = [...seo.description].length;
    assert.ok(length >= 50 && length <= 200, `描述 ${length} 字`);
  });

  it("数不是正整数时去掉这个数，不写 0 家；对照表为 0 家时不写「其中…」那一句", () => {
    const none = homeSeoText(0, 0);
    assert.equal(none.title, "机场比较：机场套餐价格、每 GB 成本与线路对比");
    assert.ok(!/\d/.test(none.title + none.description));
    assert.ok(!none.description.includes("其中"));
    assert.ok(none.description.includes("本页汇总机场的套餐价格与每 GB 成本，并提供"));
    assert.ok(!homeSeoText(18, 0).description.includes("其中"));
    assert.ok(!/\d/.test(homeSeoText(Number.NaN, -1).title));
  });

  it("getHomeSeo 用现算的品牌数：已发布的真实品牌，与对照表里已发布的品牌", () => {
    const real = getRealBrands();
    const published = new Set(real.map((b) => b.slug));
    const board = BOARD_BRAND_SLUGS.filter((slug) => published.has(slug)).length;
    const seo = getHomeSeo();
    assert.deepEqual(seo, { ...homeSeoText(real.length, board), h1: HOME_H1 });
    assert.ok(seo.title.includes(`${real.length} 家`));
    assert.equal(HOME_SEO.h1, "2026 机场比较与机场推荐指南");
  });

  it("主导航里排行榜的说明是「排名、价格榜与品牌速览」", () => {
    assert.equal(MAIN_NAV.find((item) => item.href === "/ranking/")?.description, "排名、价格榜与品牌速览");
  });
});

describe("审计 LK-04：不再生成 /compare/<slug>/ 形式的链接", () => {
  it("app/ 与 components/ 的源码里没有拼 /compare/${…}/ 或 \"/compare/\" + … 的写法", () => {
    const root = path.join(__dirname, "..");
    const offenders: string[] = [];
    for (const dir of ["app", "components"]) {
      const files = fs.readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).filter((f) => /\.(tsx?|jsx?|mdx?)$/.test(f));
      for (const file of files) {
        const text = fs.readFileSync(path.join(root, dir, file), "utf8");
        if (/\/compare\/\$\{[^}]*\}\//.test(text) || /["'`]\/compare\/["'`]\s*\+/.test(text)) offenders.push(`${dir}/${file}`);
      }
    }
    assert.deepEqual(offenders, []);
  });
});

describe("按需载入的状态（审计 A-3、A-4）", () => {
  it("失败时只写没有载入成功的那一家，两家都失败才写两家；还在载入时写两家", () => {
    assert.deepEqual(pairLoadState({ name: "暮光加速", status: "ready" }, { name: "浪网", status: "error" }), { status: "error", what: "浪网 的资料" });
    assert.deepEqual(pairLoadState({ name: "浪网", status: "error" }, { name: "FLYV 飞V", status: "ready" }), { status: "error", what: "浪网 的资料" });
    assert.deepEqual(pairLoadState({ name: "浪网", status: "error" }, { name: "FLYV 飞V", status: "loading" }), { status: "error", what: "浪网 的资料" });
    assert.deepEqual(pairLoadState({ name: "浪网", status: "error" }, { name: "FLYV 飞V", status: "error" }), { status: "error", what: "浪网 与 FLYV 飞V 的资料" });
    assert.deepEqual(pairLoadState({ name: "灵动云", status: "ready" }, { name: "微风网络", status: "loading" }), { status: "loading", what: "灵动云 与 微风网络 的资料" });
  });

  it("卡片上的那句话与状态区播报的是同一句", () => {
    assert.equal(dataLoadMessage("loading", "灵动云 与 微风网络 的资料"), "正在载入灵动云 与 微风网络 的资料…");
    assert.equal(dataLoadMessage("error", "浪网 的资料"), "浪网 的资料没有载入成功，可能是网络中断。");
    assert.equal(dataLoadMessage("error", "套餐资料", "补充说明。"), "套餐资料没有载入成功，可能是网络中断。补充说明。");
  });

  it("卡片不带 aria-busy；announce={false} 时只做显示，不带 role 与 aria-live", () => {
    const render = (props: Parameters<typeof DataLoadState>[0]) => renderToStaticMarkup(createElement(DataLoadState, props));
    const loading = render({ status: "loading", what: "套餐资料" });
    assert.match(loading, /role="status"/);
    assert.match(loading, /aria-live="polite"/);
    assert.doesNotMatch(loading, /aria-busy/);
    assert.ok(loading.includes(dataLoadMessage("loading", "套餐资料")));
    assert.match(render({ status: "error", what: "套餐资料" }), /role="alert"/);
    for (const status of ["loading", "error"] as const) {
      const quiet = render({ status, what: "浪网 的资料", detail: "补充说明。", announce: false, onRetry: () => {} });
      assert.doesNotMatch(quiet, /role=|aria-live|aria-busy/, status);
      assert.ok(quiet.includes(dataLoadMessage(status, "浪网 的资料", status === "error" ? "补充说明。" : undefined)), status);
    }
  });

  it("首页双品牌比较：服务端 HTML 里已有常驻的读屏状态区（内容为空），默认组合的整张表直接输出", () => {
    const { index, initial } = views.getDualCompareProps(summaries);
    const html = renderToStaticMarkup(createElement(DualCompare, { index, initial, comparisons: [], dataVersion: "test" }));
    assert.ok(html.includes('<p class="sr-only" role="status" aria-live="polite"></p>'), "缺少常驻的状态区");
    assert.match(html, /<table[^>]*>/);
    assert.doesNotMatch(html, /正在载入|没有载入成功/);
  });

  it("首页筛选、首页双品牌比较与 /compare/ 的载入卡片都交给常驻的状态区播报", () => {
    for (const file of ["components/home/FilterSystem.tsx", "components/home/DualCompare.tsx", "components/compare/CompareLab.tsx"]) {
      const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
      // 每个 <DataLoadState …/> 元素（到它自己的 /> 为止）都要带 announce={false}
      const uses = src.split("<DataLoadState").slice(1).map((rest) => rest.slice(0, rest.indexOf("/>")));
      assert.ok(uses.length > 0, file);
      for (const use of uses) assert.ok(use.includes("announce={false}"), file);
    }
  });
});

describe("首页价格说明（审计 X-01）", () => {
  it("不再说下面的表可以筛选：筛选与只看已核验的套餐指向价格比较页，不写行数", () => {
    const html = renderToStaticMarkup(createElement(PricingValue));
    assert.ok(!html.includes("下面的总表可以"));
    const sentence = "下面列出总表里月均价格最低的几个套餐；按品牌、套餐类别与付款周期筛选，或只看已核验的套餐，请到价格比较页。";
    assert.ok(html.includes(sentence));
    assert.doesNotMatch(sentence, /\d/);
    // 段落其余部分不变：付款周期与核实日期的说明、两个链接
    assert.ok(html.includes("每一行都标注实际付款周期与核实日期； 折算月价只是换算值，不会被当成真实月付价。口径见"));
    assert.match(html, /href="\/methodology\/?"/);
    assert.match(html, /href="\/pricing\/?"/);
  });
});
