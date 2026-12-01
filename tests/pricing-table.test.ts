/**
 * 套餐价格表（components/home/PricingTable.tsx → PricingTableClient.tsx，数据与筛选在 lib/pricing-table.ts）：
 * 审计 UI-02、PF-04、PF-01、CD-04。
 *  - 精简数据：编码再解码与 PlanView 一致；品牌表按下拉顺序；备注去重；体积不到 PlanView[] 的 30%；
 *  - 筛选与排序：与改版前 PricingTable.tsx:64-83 的算法逐个比对顺序；单元格文案与改版前的函数逐个比对；
 *  - 服务端 HTML：每个套餐一行都在，没有 hidden 行（表格排版显示全部行）；卡片排版的分批只靠 data-more 标记；
 *  - 精简版、单品牌、品牌页的分批（多于 12 个先显示 10 个）、brandLinks=false；
 *  - 分批按钮：剩下的不超过一批时只有「显示全部」（审计 C-R2-05）；
 *  - 滚动框：长表才带 data-long（限高）；服务端照旧输出可聚焦的区域，水合后按能否滚动再改（审计 C-R2-04、C-R2-07）；
 *  - 不运行脚本时的 noscript 样式：只用 data 属性，显示全部卡片、藏起只靠脚本的按钮（审计 C-R2-08）；
 *  - 备注里有品牌对速度、稳定性的说法时显示「品牌自述，本站未实测」，没有时不显示；说明用页面上的字段名「说明」（审计 C-R2-09）；
 *  - CSS：卡片排版 A、B 两段只差前缀；data-more 只由卡片排版的规则隐藏；限高只给 data-long；表格放得下的分界 = 表格最小宽度 + 框的边框（审计 C-R2-06）。
 * 期望值按真实数据（getAllPlanViews）现算，不写死套餐数。
 * 运行：npx tsx --test tests/pricing-table.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import type * as PlanTablesModule from "../components/brand/detail/PlanTables";
import type * as PricingTableClientModule from "../components/home/PricingTableClient";
import { BILLING_CYCLE_ORDER, formatGB, formatMoney, NO_DATA_LABEL, validityLabel } from "../lib/format";
import {
  BRAND_PLAN_ROWS,
  CLAIM_NOTE_PATTERN,
  CLAIM_NOTES_DISCLAIMER,
  decodePricingTable,
  DEFAULT_PRICING_FILTERS,
  encodePricingTable,
  filterAndSortPricingRows,
  periodLabel,
  PRICING_TABLE_ROWS,
  trafficLabel,
  type PricingFilters,
  type PricingSort,
  type PricingTableData,
} from "../lib/pricing-table";
import { TRAFFIC_PENDING_TAG, trafficPendingOf } from "../lib/traffic-pending";
import type { BillingCycle } from "../lib/types";
import type * as ViewModelsModule from "../lib/view-models";
import type { PlanView } from "../lib/view-models";

// lib/view-models.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，在 Node 里直接加载会抛错，先换成空模块。
// 价格表的客户端组件引入 CSS Module，Node 没有 CSS 加载器：.css 换成空对象，类名都是 undefined，不影响这里检查的标记。
// 每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const { getAllPlanViews } = localRequire("../lib/view-models") as typeof ViewModelsModule;
const { PricingTableClient } = localRequire("../components/home/PricingTableClient") as typeof PricingTableClientModule;
const { PlanTables } = localRequire("../components/brand/detail/PlanTables") as typeof PlanTablesModule;

const PLANS = getAllPlanViews();
const DATA = encodePricingTable(PLANS);
const ROWS = decodePricingTable(DATA);
const SORTS: PricingSort[] = ["monthly-asc", "monthly-desc", "gb-asc", "price-asc", "traffic-desc"];
const CSS_FILE = path.join(process.cwd(), "components", "home", "pricing-table.module.css");

/* ---------- 改版前的算法（PricingTable.tsx:35-45、64-83 原样搬来，作对照） ---------- */

function oldTrafficLabel(p: PlanView): string {
  if (p.trafficGB === null) return NO_DATA_LABEL;
  if (p.trafficPeriod === "monthly") return `${formatGB(p.trafficGB)}/月`;
  if (p.trafficPeriod === "per_cycle") return `${formatGB(p.trafficGB)}/周期`;
  return `${formatGB(p.trafficGB)}（一次性）`;
}

function oldPeriodLabel(p: PlanView): string {
  if (p.billingCycle === "one_time") return p.validityDays ? `一次性 · ${validityLabel(p.validityDays)}` : "一次性";
  return `${p.billingLabel} · ${p.months} 个月`;
}

function oldRows(plans: readonly PlanView[], f: PricingFilters): PlanView[] {
  const { cycle, tier, brand, verifiedOnly, sort } = f;
  const inf = (v: number | null, dir: 1 | -1) => (v === null ? (dir === 1 ? Infinity : -Infinity) : v);
  let list = plans.filter((p) => (cycle === "all" ? true : p.billingCycle === cycle));
  if (tier !== "all") list = list.filter((p) => p.tier === tier);
  if (brand !== "all") list = list.filter((p) => p.brandId === brand);
  if (verifiedOnly) list = list.filter((p) => p.dataStatus === "verified");
  const cycleRank = (c: BillingCycle) => BILLING_CYCLE_ORDER.indexOf(c);
  switch (sort) {
    case "monthly-asc":
      return [...list].sort((a, b) => inf(a.monthlyEquivalent, 1) - inf(b.monthlyEquivalent, 1) || cycleRank(a.billingCycle) - cycleRank(b.billingCycle));
    case "monthly-desc":
      return [...list].sort((a, b) => inf(b.monthlyEquivalent, -1) - inf(a.monthlyEquivalent, -1));
    case "gb-asc":
      return [...list].sort((a, b) => inf(a.costPerGB, 1) - inf(b.costPerGB, 1));
    case "price-asc":
      return [...list].sort((a, b) => a.price - b.price);
    case "traffic-desc":
      return [...list].sort((a, b) => inf(b.monthlyTrafficGB ?? b.totalTrafficGB, -1) - inf(a.monthlyTrafficGB ?? a.totalTrafficGB, -1));
  }
}

/* ---------- 渲染与解析 ---------- */

type ClientProps = Parameters<typeof PricingTableClient>[0];

const render = (props: ClientProps) => renderToString(createElement(PricingTableClient, props));
const tbodyOf = (html: string) => html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>") + "</tbody>".length);
/** tbody 里每一行的开始标签，按 DOM 顺序 */
const trTags = (tbody: string) => [...tbody.matchAll(/<tr(?=[\s>])[^>]*>/g)].map((m) => m[0]);
/** 每一行：首列 th 的开始标签与各个 td 的内容，按 DOM 顺序 */
function parseRows(tbody: string): { th: string; tds: string[] }[] {
  return [...tbody.matchAll(/<tr(?=[\s>])[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => ({
    th: (m[1].match(/<th scope="row"[^>]*>/) ?? [""])[0],
    tds: [...m[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((t) => t[1]),
  }));
}
/** React 在相邻的文本节点之间插入 <!-- -->；比较文字时去掉 */
const text = (html: string) => html.replace(/<!-- -->/g, "");
/** 与 React 输出的转义一致 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const brandPlans = (brandId: string) => PLANS.filter((p) => p.brandId === brandId);

/* ---------- 精简数据 ---------- */

describe("精简数据：encodePricingTable / decodePricingTable（审计 PF-01）", () => {
  it("读到了真实套餐", () => {
    assert.ok(PLANS.length > PRICING_TABLE_ROWS.threshold, "套餐太少，测不到分批显示");
    assert.equal(ROWS.length, PLANS.length);
  });

  it("编码再解码，每个套餐的字段都与 PlanView 一致", () => {
    const keys = [
      "brandId",
      "brandName",
      "brandSlug",
      "name",
      "billingCycle",
      "billingLabel",
      "months",
      "price",
      "currency",
      "trafficGB",
      "trafficPeriod",
      "deviceLimit",
      "validityDays",
      "tier",
      "dataStatus",
      "verifiedAt",
      "monthlyEquivalent",
      "costPerGB",
      "isExample",
    ] as const;
    PLANS.forEach((p, i) => {
      const r = ROWS[i];
      for (const k of keys) assert.deepEqual(r[k], p[k], `${p.id}.${k}`);
      assert.equal(r.note, p.notes, `${p.id}.notes`);
      assert.equal(r.trafficSort, p.monthlyTrafficGB ?? p.totalTrafficGB, `${p.id} 的流量排序值`);
      assert.equal(r.i, i);
    });
  });

  it("品牌表按品牌下拉的顺序：displayOrder（没有的排最后），再按名称", () => {
    const seen = new Map<string, PlanView>();
    for (const p of PLANS) if (!seen.has(p.brandId)) seen.set(p.brandId, p);
    const expected = [...seen.values()]
      .sort((a, b) => (a.brandOrder ?? Infinity) - (b.brandOrder ?? Infinity) || a.brandName.localeCompare(b.brandName, "zh-CN"))
      .map((p) => [p.brandId, p.brandName, p.brandSlug]);
    assert.deepEqual(DATA.brands, expected);
  });

  it("备注去重：没有重复，个数等于不同的非空备注数", () => {
    assert.equal(new Set(DATA.notes).size, DATA.notes.length);
    assert.equal(DATA.notes.length, new Set(PLANS.map((p) => p.notes).filter((n) => n !== null)).size);
  });

  it("体积不到 PlanView[] 的 30%", () => {
    const now = JSON.stringify(PLANS).length;
    const slim = JSON.stringify(DATA).length;
    assert.ok(slim < now * 0.3, `精简数据 ${slim} 字符，PlanView[] ${now} 字符`);
  });
});

/* ---------- 筛选、排序与文案 ---------- */

describe("筛选与排序：与改版前的算法相同", () => {
  const filters: Partial<PricingFilters>[] = [{}, { cycle: "annual" }, { cycle: "one_time" }, { tier: "annual_lite" }, { brand: DATA.brands[0][0] }, { verifiedOnly: true }];
  const index = new Map(PLANS.map((p, i) => [p, i]));

  for (const sort of SORTS) {
    for (const over of filters) {
      const f: PricingFilters = { ...DEFAULT_PRICING_FILTERS, ...over, sort };
      it(`${sort} ${JSON.stringify(over)}`, () => {
        const expected = oldRows(PLANS, f).map((p) => index.get(p));
        assert.deepEqual(
          filterAndSortPricingRows(ROWS, f).map((r) => r.i),
          expected,
        );
      });
    }
  }

  it("「只看已核实」：有待核实、已过期的套餐时同样过滤（每三个套餐改一个状态）", () => {
    const mixed = PLANS.map((p, i): PlanView => (i % 3 === 0 ? { ...p, dataStatus: i % 2 ? "pending" : "outdated" } : p));
    const mixedRows = decodePricingTable(encodePricingTable(mixed));
    const mixedIndex = new Map(mixed.map((p, i) => [p, i]));
    for (const sort of SORTS) {
      const f: PricingFilters = { ...DEFAULT_PRICING_FILTERS, verifiedOnly: true, sort };
      const expected = oldRows(mixed, f).map((p) => mixedIndex.get(p));
      assert.ok(expected.length < mixed.length);
      assert.deepEqual(
        filterAndSortPricingRows(mixedRows, f).map((r) => r.i),
        expected,
        sort,
      );
    }
  });

  it("不改动传入的行", () => {
    const before = ROWS.map((r) => r.i);
    filterAndSortPricingRows(ROWS, { ...DEFAULT_PRICING_FILTERS, sort: "price-asc" });
    assert.deepEqual(
      ROWS.map((r) => r.i),
      before,
    );
  });

  it("流量与付款周期的文案与改版前相同：一次性流量写「（一次性）」，不写成每月；换算待确认的流量后面加标注（审计 CD-13）", () => {
    PLANS.forEach((p, i) => {
      assert.equal(trafficLabel(ROWS[i]), `${oldTrafficLabel(p)}${trafficPendingOf(p.notes) ? `（${TRAFFIC_PENDING_TAG}）` : ""}`, p.id);
      assert.equal(periodLabel(ROWS[i]), oldPeriodLabel(p), p.id);
      if (p.trafficGB !== null && p.trafficPeriod === "total") assert.ok(trafficLabel(ROWS[i]).includes("（一次性）"), p.id);
    });
    // 真实数据里有换算待确认的套餐（FLYV、浪网的商业档），标注确实出现
    assert.ok(ROWS.some((r) => trafficLabel(r).endsWith(`（${TRAFFIC_PENDING_TAG}）`)));
  });
});

/* ---------- 服务端 HTML ---------- */

describe("/pricing/ 的服务端 HTML（审计 UI-02、PF-04）", () => {
  const html = render({ data: DATA });
  const tbody = tbodyOf(html);
  const tags = trTags(tbody);
  const sorted = filterAndSortPricingRows(ROWS, DEFAULT_PRICING_FILTERS);

  it("每个套餐一行都在 HTML 里，没有 hidden 行：表格排版显示全部行，桌面端抓取看到整张表", () => {
    assert.equal(tags.length, PLANS.length);
    assert.equal(tags.filter((t) => /\shidden(?:[\s=>])/.test(t)).length, 0);
    assert.ok(!/<tr[^>]*\shidden/.test(html));
  });

  it("卡片排版的分批只靠 data-more：前 initial 行没有标记，之后的行都有", () => {
    const marked = tags.map((t) => t.includes('data-more=""'));
    assert.equal(marked.filter(Boolean).length, PLANS.length - PRICING_TABLE_ROWS.initial);
    marked.forEach((m, k) => assert.equal(m, k >= PRICING_TABLE_ROWS.initial, `第 ${k + 1} 行`));
  });

  it("默认按月均价格从低到高，与筛选函数的顺序一致", () => {
    const hrefs = [...tbody.matchAll(/<th scope="row"[^>]*><a href="\/brands\/([^/"]+)\/?">/g)].map((m) => m[1]);
    assert.deepEqual(
      hrefs,
      sorted.map((r) => r.brandSlug),
    );
  });

  it("每个套餐名都在 HTML 里", () => {
    const missing = PLANS.filter((p) => !html.includes(esc(p.name))).map((p) => p.id);
    assert.deepEqual(missing, []);
  });

  it("行里没有 <!-- --> 文本分隔符，也没有 Suspense 边界：所有行直接输出在 tbody 里，静态 HTML 不会被挪出原位", () => {
    assert.equal((tbody.match(/<!-- -->/g) ?? []).length, 0);
    // 大的 Suspense 区块会被 React 移到 </main> 后面再用脚本搬回（2026-11-25 构建实测），价格表里不能有
    assert.equal((tbody.match(/<!--\$/g) ?? []).length, 0);
    assert.equal(trTags(tbody).length, PLANS.length);
  });

  it("视图默认 auto，表格与卡片按钮、视图切换分组和表格标题照旧（实验脚本按这些文字查找）", () => {
    assert.ok(html.includes('data-view="auto"'));
    assert.ok(html.includes('<caption class="sr-only">套餐价格总表</caption>'));
    assert.ok(html.includes('aria-label="视图切换"'));
    assert.ok(html.includes(">表格<"));
    assert.ok(html.includes(">卡片<"));
    // 服务端不知道屏宽：两个按钮都不标按下，按下的样子由 CSS 给出
    assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 0);
  });

  it("九列表头，「说明」是第 9 列", () => {
    const heads = [...html.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
    assert.deepEqual(heads, ["品牌 / 套餐", "实际付款周期", "一次付款", "月均（换算）", "流量", "每 GB 成本", "设备", "核实状态", "说明"]);
  });

  it("单元格：实际付款与付款周期并列，月均标明换算；缺失值写「暂无可核实数据」，一次性套餐月均写「不适用」", () => {
    const parsed = parseRows(tbody);
    assert.equal(parsed.length, sorted.length);
    parsed.forEach(({ tds }, k) => {
      const r = sorted[k];
      assert.equal(tds.length, 8, `${r.name} 的单元格数`);
      assert.ok(tds[0].endsWith(esc(periodLabel(r))), `${r.name} 的付款周期`);
      assert.equal(tds[1], esc(formatMoney(r.price, r.currency)), `${r.name} 的一次付款`);
      if (r.monthlyEquivalent === null) assert.equal(tds[2], '<span class="no-data">不适用</span>', `${r.name} 的月均`);
      else assert.equal(tds[2], `${esc(formatMoney(r.monthlyEquivalent, r.currency))}<small>按 ${r.months} 个月换算</small>`, `${r.name} 的月均`);
      assert.equal(tds[3], esc(trafficLabel(r)), `${r.name} 的流量`);
      if (r.costPerGB === null) assert.equal(tds[4], `<span class="no-data">${NO_DATA_LABEL}</span>`, `${r.name} 的每 GB 成本`);
      assert.equal(tds[7], r.note === null ? "" : esc(r.note), `${r.name} 的说明`);
    });
  });

  it("套餐说明同时留在首列的悬停提示（title）里", () => {
    const parsed = parseRows(tbody);
    parsed.forEach(({ th }, k) => {
      const r = sorted[k];
      assert.equal(th, r.note === null ? '<th scope="row">' : `<th scope="row" title="${esc(r.note)}">`, r.name);
    });
  });

  it("行里的核实徽标不再带 title（列名「核实状态」已经说明）", () => {
    assert.ok(!tbody.includes("数据核实状态"));
  });

  it("分批显示的计数与按钮：数量现算", () => {
    const t = text(html);
    const n = PLANS.length;
    const initial = PRICING_TABLE_ROWS.initial;
    assert.ok(t.includes(`，当前显示前 ${initial} 个`));
    // 剩下的多于一批才有「再显示」（审计 C-R2-05）
    if (n - initial > PRICING_TABLE_ROWS.step) assert.ok(t.includes(`>再显示 ${PRICING_TABLE_ROWS.step} 个</button>`));
    else assert.ok(!t.includes("再显示"));
    assert.ok(t.includes(`>显示全部 ${n} 个</button>`));
    assert.ok(t.includes(`共 <span class="tnum text-text">${n}</span> 个套餐`));
  });

  it("行里的链接只有品牌页地址，不带网址参数或 # 片段", () => {
    const hrefs = [...tbody.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.equal(hrefs.length, PLANS.length);
    // 结尾斜杠由 next.config 的 trailingSlash 在构建时决定，直接在 Node 里渲染 next/link 时会去掉，这里两种都接受
    for (const href of hrefs) assert.match(href, /^\/brands\/[a-z0-9-]+\/?$/);
  });
});

describe("其他用法：精简版、单品牌、品牌页、brandLinks=false", () => {
  it("compact：固定 8 行，没有分批标记，有「查看全部」链接到 /pricing/", () => {
    const html = render({ data: DATA, compact: true });
    const tags = trTags(tbodyOf(html));
    assert.equal(tags.length, PRICING_TABLE_ROWS.compact);
    assert.equal(tags.filter((t) => t.includes("data-more") || t.includes("hidden")).length, 0);
    assert.ok(html.includes("查看全部"));
    assert.match(html, /href="\/pricing\/?"/);
    assert.ok(!text(html).includes("再显示"));
  });

  it("单个品牌（不超过 threshold 个）且不显示品牌筛选：全部显示，没有分批按钮", () => {
    const largest = [...new Set(PLANS.map((p) => p.brandId))].map(brandPlans).sort((a, b) => b.length - a.length)[0];
    assert.ok(largest.length <= PRICING_TABLE_ROWS.threshold, "最大的品牌超过了 threshold，这条用例要改");
    const html = render({ data: encodePricingTable(largest), showBrandFilter: false });
    const tags = trTags(tbodyOf(html));
    assert.equal(tags.length, largest.length);
    assert.equal(tags.filter((t) => t.includes("data-more")).length, 0);
    assert.ok(!html.includes('aria-label="筛选品牌"'));
    assert.ok(!text(html).includes("再显示"));
  });

  it("brandLinks=false：行里没有指向品牌页的链接，品牌名照常显示", () => {
    const tbody = tbodyOf(render({ data: DATA, brandLinks: false }));
    assert.ok(!tbody.includes('href="/brands/'));
    assert.equal((tbody.match(/<th scope="row"[^>]*><span>[^<]+<\/span>/g) ?? []).length, PLANS.length);
  });

  it("品牌页（PlanTables）：多于 12 个套餐时卡片先显示 10 个，其余带 data-more；不多于 12 个全部显示；表格排版都是整表", () => {
    for (const brandId of new Set(PLANS.map((p) => p.brandId))) {
      const plans = brandPlans(brandId);
      const html = renderToString(createElement(PlanTables, { plans }));
      const tags = trTags(tbodyOf(html));
      const t = text(html);
      assert.equal(tags.length, plans.length, brandId);
      assert.equal(tags.filter((tag) => /\shidden/.test(tag)).length, 0, brandId);
      const expectMarked = plans.length > BRAND_PLAN_ROWS.threshold ? plans.length - BRAND_PLAN_ROWS.initial : 0;
      assert.equal(tags.filter((tag) => tag.includes('data-more=""')).length, expectMarked, brandId);
      if (expectMarked) {
        assert.ok(t.includes(`，当前显示前 ${BRAND_PLAN_ROWS.initial} 个`), brandId);
        // 剩下的不超过一批（step）时只有「显示全部」，两个按钮不再做同一件事（审计 C-R2-05）
        if (expectMarked > PRICING_TABLE_ROWS.step) assert.ok(t.includes(`>再显示 ${PRICING_TABLE_ROWS.step} 个</button>`), brandId);
        else assert.ok(!t.includes("再显示"), brandId);
        assert.ok(t.includes(`>显示全部 ${plans.length} 个</button>`), brandId);
      } else {
        assert.ok(!t.includes("再显示"), brandId);
      }
      // 原来手机上那句「表格视图可左右滑动……」已删，横滑提示由价格表自己按需显示
      assert.ok(!t.includes("表格视图可左右滑动"), brandId);
      assert.ok(!html.includes('aria-label="筛选品牌"'), brandId);
      // 品牌页的套餐表全是本品牌的套餐，行里不再链接回本页（brandLinks={false}，审计 CD-15）
      assert.ok(!tbodyOf(html).includes('href="/brands/'), brandId);
    }
  });

  it("品牌页（PlanTables）：最低实际付款那一档是限时开放档时，套餐名后面标「限时开放」（审计 CE-07）", () => {
    const limited = PLANS.filter((p) => p.notes?.includes("限时开放"));
    assert.ok(limited.length > 0, "真实数据里没有限时开放的套餐，这条用例要改");
    for (const brandId of new Set(limited.map((p) => p.brandId))) {
      const html = renderToString(createElement(PlanTables, { plans: brandPlans(brandId) }));
      assert.ok(text(html).includes(" · 限时开放"), brandId);
    }
    const plain = brandPlans("lingdongyun");
    assert.ok(!text(renderToString(createElement(PlanTables, { plans: plain }))).includes(" · 限时开放"));
  });
});

/* ---------- 分批按钮、滚动框、不运行脚本（审计 C-R2-04、05、07、08） ---------- */

/** 滚动框（<table> 的父元素）的开始标签 */
function scrollTag(html: string): string {
  const start = html.lastIndexOf("<div", html.indexOf("<table"));
  return html.slice(start, html.indexOf(">", start) + 1);
}
/** 「再显示 / 显示全部」按钮：[文字, class] */
const revealButtons = (html: string) => [...text(html).matchAll(/<button type="button" class="([^"]*)">((?:再显示|显示全部)[^<]*)<\/button>/g)].map((m) => [m[2], m[1]]);
/** 取前 n 个真实套餐 */
const firstPlans = (n: number) => {
  assert.ok(PLANS.length >= n, `套餐不足 ${n} 个，这条用例要改`);
  return encodePricingTable(PLANS.slice(0, n));
};

describe("分批按钮：剩下的不超过一批时只有「显示全部」（审计 C-R2-05）", () => {
  const { initial, step } = PRICING_TABLE_ROWS;

  it("剩下的多于一批：「再显示 step 个」加「显示全部」两个按钮", () => {
    assert.deepEqual(revealButtons(render({ data: firstPlans(initial + step + 1) })), [
      [`再显示 ${step} 个`, "btn-secondary btn-sm"],
      [`显示全部 ${initial + step + 1} 个`, "btn-ghost btn-sm"],
    ]);
  });

  it("剩下的正好一批或更少：只有「显示全部」，它是唯一的按钮，用有边框的样式", () => {
    // 正好剩一批（step 个），以及刚过不分批门槛（threshold + 1 行，剩 threshold + 1 - initial 个）
    for (const n of [initial + step, PRICING_TABLE_ROWS.threshold + 1]) {
      assert.deepEqual(revealButtons(render({ data: firstPlans(n) })), [[`显示全部 ${n} 个`, "btn-secondary btn-sm"]], String(n));
    }
  });
});

describe("滚动框：长表才限高，服务端照旧输出可聚焦的区域（审计 C-R2-04、C-R2-07）", () => {
  const { threshold } = PRICING_TABLE_ROWS;

  it("多于 threshold 行才带 data-long；/pricing/ 的整表带，不多于 threshold 行的不带", () => {
    assert.ok(scrollTag(render({ data: DATA })).includes('data-long=""'));
    assert.ok(scrollTag(render({ data: firstPlans(threshold + 1) })).includes('data-long=""'));
    assert.ok(!scrollTag(render({ data: firstPlans(threshold) })).includes("data-long"));
  });

  it("首页精简版（固定 8 行）不带 data-long", () => {
    assert.ok(!scrollTag(render({ data: DATA, compact: true })).includes("data-long"));
  });

  it("品牌页（PlanTables）：套餐都不多于 threshold 个，滚动框不限高", () => {
    for (const brandId of new Set(PLANS.map((p) => p.brandId))) {
      const plans = brandPlans(brandId);
      const tag = scrollTag(renderToString(createElement(PlanTables, { plans })));
      assert.equal(tag.includes("data-long"), plans.length > threshold, brandId);
    }
  });

  it("服务端 HTML 照旧是可聚焦、带名称的区域（与水合时的初始状态相同，没有水合差异；能不能滚由浏览器量过再改）", () => {
    for (const html of [render({ data: DATA }), render({ data: firstPlans(5), showBrandFilter: false })]) {
      const tag = scrollTag(html);
      assert.ok(tag.includes('tabindex="0"') && tag.includes('role="region"') && tag.includes('aria-label="套餐价格总表"'), tag);
    }
  });
});

describe("不运行脚本时（审计 C-R2-08）", () => {
  const html = render({ data: DATA });
  const css = fs.readFileSync(CSS_FILE, "utf8");
  const noscript = [...html.matchAll(/<noscript><style>([\s\S]*?)<\/style><\/noscript>/g)].map((m) => m[1]);

  it("每张价格表一段 noscript 样式，只用 data 属性选择（CSS Module 的类名构建后带哈希），文字不需要转义", () => {
    assert.equal(noscript.length, 1);
    assert.ok(!/\.[A-Za-z_-]/.test(noscript[0]), noscript[0]);
    assert.ok(!/["'<>&]/.test(noscript[0]), noscript[0]);
  });

  it("卡片排版（与 CSS 卡片排版 B 段同一个媒体查询）显示带 data-more 的卡片", () => {
    const media = css.match(/@media \(max-width: ([\d.]+rem)\) \{\s*\/\* ==== 卡片排版 B：/);
    assert.ok(media, "找不到卡片排版 B 段的媒体查询");
    assert.ok(noscript[0].includes(`@media (max-width:${media[1]}){[data-view] tbody tr[data-more]{display:grid!important}}`), noscript[0]);
  });

  it("只靠脚本工作的元素带 data-needs-js，并被藏起：视图切换、「当前显示前 N 个」、分批按钮", () => {
    assert.ok(noscript[0].includes("[data-view] [data-needs-js]{display:none!important}"));
    // 这里 CSS Module 换成了空对象，只由 styles.x 给的 class 不会输出，所以 class 写成可有可无
    assert.match(html, /<div role="group" aria-label="视图切换" class="[^"]*" data-needs-js="">/);
    assert.match(html, /<span(?: class="[^"]*")? data-needs-js="">，当前显示前 /);
    assert.match(html, /<div(?: class="[^"]*")? data-needs-js=""><button type="button" class="btn-secondary btn-sm">再显示/);
    assert.equal((html.match(/data-needs-js=""/g) ?? []).length, 3);
    // 不分批的表只有视图切换带标记
    assert.equal((render({ data: firstPlans(5) }).match(/data-needs-js=""/g) ?? []).length, 1);
  });

  it("行本身不受影响：仍然没有 hidden，data-more 照旧（noscript 只改样式）", () => {
    const tags = trTags(tbodyOf(html));
    assert.equal(tags.length, PLANS.length);
    assert.equal(tags.filter((t) => t.includes('data-more=""')).length, PLANS.length - PRICING_TABLE_ROWS.initial);
    assert.ok(!/<tr[^>]*\shidden/.test(html));
  });
});

/* ---------- 品牌自述的速度说法（审计 CD-04） ---------- */

describe("备注里的速度与稳定性说法：注明品牌自述、本站未实测（审计 CD-04）", () => {
  const one = (notes: string | null): PlanView => ({ ...PLANS[0], notes });

  it("每个关键词都会打开标记，普通备注不会", () => {
    for (const w of ["晚高峰不限速", "高峰不降速", "不限速", "线路稳定", "最大带宽 1000 Mbps", "1 Gbps 端口"]) {
      assert.equal(encodePricingTable([one(w)]).claimNotes, true, w);
    }
    for (const n of ["流量每月重置，未用完不结转", "不适用优惠码", null]) {
      assert.equal(encodePricingTable([one(n)]).claimNotes, false, String(n));
    }
  });

  it("真实数据：标记与备注是否命中一致；命中时表格下方显示一次说明", () => {
    const expected = PLANS.some((p) => p.notes !== null && CLAIM_NOTE_PATTERN.test(p.notes));
    assert.equal(DATA.claimNotes, expected);
    const html = render({ data: DATA });
    assert.equal(html.split(CLAIM_NOTES_DISCLAIMER).length - 1, expected ? 1 : 0);
    // 说明在表格之后（表格、卡片两种排版都显示）
    if (expected) assert.ok(html.indexOf(CLAIM_NOTES_DISCLAIMER) > html.indexOf("</table>"));
  });

  it("标记打开：显示说明", () => {
    const data = encodePricingTable(PLANS.slice(0, 3).map((p, k) => ({ ...p, notes: k === 1 ? "流量每月重置；晚高峰不限速" : null })));
    assert.equal(data.claimNotes, true);
    assert.ok(render({ data }).includes(CLAIM_NOTES_DISCLAIMER));
  });

  it("标记关闭：不显示说明", () => {
    const plain = PLANS.filter((p) => p.notes === null || !CLAIM_NOTE_PATTERN.test(p.notes));
    const data: PricingTableData = encodePricingTable(plain.length ? plain : [one(null)]);
    assert.equal(data.claimNotes, false);
    assert.ok(!render({ data }).includes(CLAIM_NOTES_DISCLAIMER));
  });

  it("没有套餐时只显示空状态，不显示说明", () => {
    const html = render({ data: encodePricingTable([]) });
    assert.ok(html.includes("暂无符合条件的套餐"));
    assert.ok(!html.includes(CLAIM_NOTES_DISCLAIMER));
    assert.ok(!html.includes("<table"));
  });

  it("用页面上的字段名「说明」：与第 9 列表头、卡片的「说明：」一致，不写数据字段名「备注」（审计 C-R2-09）", () => {
    assert.ok(CLAIM_NOTES_DISCLAIMER.startsWith("说明里的速度与稳定性说法"), CLAIM_NOTES_DISCLAIMER);
    assert.ok(!CLAIM_NOTES_DISCLAIMER.includes("备注"), CLAIM_NOTES_DISCLAIMER);
    assert.ok(render({ data: DATA }).includes('<th scope="col">说明</th>'));
    assert.match(fs.readFileSync(CSS_FILE, "utf8"), /td:nth-child\(9\)::before \{\s*content: "说明：";/);
  });
});

/* ---------- CSS ---------- */

describe("pricing-table.module.css（纯文本检查，不加载样式）", () => {
  const css = fs.readFileSync(CSS_FILE, "utf8");
  const range = (label: "A" | "B") => {
    const start = css.indexOf(`/* ==== 卡片排版 ${label}：`);
    const end = css.indexOf(`/* ==== 卡片排版 ${label} 结束 ==== */`);
    assert.ok(start >= 0 && end > start, `找不到卡片排版 ${label} 段的标记`);
    return { start, from: css.indexOf("*/", start) + 2, end: end + `/* ==== 卡片排版 ${label} 结束 ==== */`.length, to: end };
  };
  const norm = (s: string) =>
    s
      .replace(/\[data-view="(?:cards|auto)"\]/g, "[data-view=X]")
      .replace(/\s+/g, " ")
      .trim();

  it("卡片排版 A、B 两段只差前缀", () => {
    const a = range("A");
    const b = range("B");
    const blockA = css.slice(a.from, a.to);
    const blockB = css.slice(b.from, b.to);
    assert.ok(blockA.includes('[data-view="cards"]') && !blockA.includes('[data-view="auto"]'));
    assert.ok(blockB.includes('[data-view="auto"]') && !blockB.includes('[data-view="cards"]'));
    assert.equal(norm(blockA), norm(blockB));
  });

  it("data-more 只由卡片排版的规则隐藏：A、B 两段以外没有 [data-more]", () => {
    const a = range("A");
    const b = range("B");
    const outside = css.slice(0, a.start) + css.slice(a.end, b.start) + css.slice(b.end);
    assert.ok(!outside.includes("[data-more]"));
    assert.match(css.slice(a.from, a.to), /tbody tr\[data-more\] \{\s*display: none;\s*\}/);
  });

  /** 顶层规则（不在 @media / @container 里，行首没有缩进）的整段文字 */
  const topRule = (selector: string) => {
    const i = css.indexOf(`\n${selector} {`);
    assert.ok(i >= 0, `找不到顶层规则 ${selector}`);
    return css.slice(i, css.indexOf("}", i) + 1);
  };

  it("限高只给长表：.scroll 本身不限高，.scroll[data-long] 限 72svh；表格放得下时 data-long 的限高也取消（审计 C-R2-04）", () => {
    assert.ok(!topRule(".scroll").includes("max-height"), topRule(".scroll"));
    assert.match(topRule(".scroll[data-long]"), /max-height: max\(18rem, 72svh\);/);
    const fits = css.slice(css.indexOf("@container pricing-table (min-width:"));
    assert.match(fits.slice(0, fits.indexOf("\n}\n")), /\.scroll\[data-long\] \{\s*max-height: none;\s*\}/);
  });

  it("表格放得下的分界 = 表格最小宽度 + 框的左右边框；横滑提示的分界紧挨在它下面（审计 C-R2-06）", () => {
    const minWidth = Number(topRule(".root table").match(/min-width: ([\d.]+)rem;/)?.[1]);
    const border = Number(topRule(".scroll").match(/border: (\d+)px solid/)?.[1]);
    const fit = minWidth + (2 * border) / 16;
    const fitsAt = [...css.matchAll(/@container pricing-table \(min-width: ([\d.]+)rem\)/g)].map((m) => Number(m[1]));
    const hintAt = [...css.matchAll(/@container pricing-table \(max-width: ([\d.]+)rem\) \{\s*\.root\[data-view="(?:table|auto)"\] \.hint/g)].map((m) => Number(m[1]));
    assert.deepEqual(fitsAt, [fit]);
    assert.equal(hintAt.length, 2);
    for (const h of hintAt) assert.ok(h < fit && fit - h <= 0.01, `横滑提示到 ${h}rem，放得下从 ${fit}rem 起`);
  });
});
