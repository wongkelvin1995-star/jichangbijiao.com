/**
 * 文章内的价格分布表 PlanPriceStats（components/article/DataBlocks.tsx）：独享 / 定制套餐单独成行（审计 CA-15，复核 R2-09）。
 *  - 月付等各计费类别的常规行不含 tier 为 custom 的套餐，月付行的中位数和最高价只反映常规月付；
 *  - 独享 / 定制套餐按计费类别单列，排在全部常规行之后，标签写明「独享 / 定制」；
 *  - 每个已核实套餐只统计一次；表格下方的说明写明定制套餐单列；
 *  - 嵌入这张表的 4 篇指南，表格前后的说明也写明定制套餐单列。
 * 真实数据的期望值按 data/*.json 现算，不调用被测函数。
 * 运行：npx tsx --test tests/data-blocks.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as DataBlocksModule from "../components/article/DataBlocks";
import brandsJson from "../data/brands.json";
import plansJson from "../data/plans.json";
import { PLAN_TIER_LABEL } from "../lib/format";
import type { Brand, Plan, PlanKind } from "../lib/types";
import type { PlanView } from "../lib/view-models";

// DataBlocks 经由 lib/view-models.ts 与 lib/data.ts 读数据，它们第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { PlanPriceStats, buildPriceStatRows, planPriceStatsCaption } = localRequire("../components/article/DataBlocks") as typeof DataBlocksModule;

const CUSTOM = PLAN_TIER_LABEL.custom;

const MONTHS: Record<PlanKind, number | null> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, multi_year: 24, one_time: null, non_expiring: null };

/** 一个最简的套餐视图；流量按每月 trafficGB 算出每 GB 成本，传入的字段覆盖默认值 */
function plan(id: string, kind: PlanKind, price: number, over: Partial<PlanView> = {}): PlanView {
  const months = MONTHS[kind];
  const trafficGB = over.trafficGB === undefined ? 100 : over.trafficGB;
  const totalTrafficGB = trafficGB === null ? null : months ? trafficGB * months : trafficGB;
  return {
    id,
    brandId: "demo",
    brandName: "示例品牌",
    brandSlug: "demo",
    brandOrder: 1,
    name: id,
    billingCycle: kind === "multi_year" ? "biennial" : kind === "non_expiring" ? "one_time" : kind,
    billingLabel: "",
    price,
    currency: "CNY",
    trafficGB,
    trafficPeriod: months ? "monthly" : "total",
    deviceLimit: "unlimited",
    speedLimitMbps: "unlimited",
    validityDays: kind === "non_expiring" ? "never" : null,
    tier: "period",
    notes: null,
    dataStatus: "verified",
    verifiedAt: "2026-11-24",
    months,
    monthlyEquivalent: months ? Math.round((price / months) * 100) / 100 : null,
    monthlyTrafficGB: months ? trafficGB : null,
    totalTrafficGB,
    costPerGB: totalTrafficGB ? price / totalTrafficGB : null,
    kind,
    isExample: false,
    ...over,
  };
}

type Rows = ReturnType<typeof buildPriceStatRows>;
const brief = (rows: Rows) => rows.map((r) => [r.label, r.count, r.min, r.mid, r.max]);

describe("buildPriceStatRows：独享 / 定制套餐不进常规行（复核 R2-09）", () => {
  it("月付行只统计常规月付，定制档单列一行", () => {
    const rows = buildPriceStatRows([
      plan("m20", "monthly", 20),
      plan("m50", "monthly", 50),
      plan("m200", "monthly", 200),
      plan("c680", "monthly", 680, { tier: "custom", trafficGB: 500 }),
      plan("c999", "monthly", 999, { tier: "custom", trafficGB: null }),
    ]);
    assert.deepEqual(brief(rows), [
      ["月付", 3, "¥20.00", "¥50.00", "¥200.00"],
      [`${CUSTOM}（月付）`, 2, "¥680.00", "¥839.50", "¥999.00"],
    ]);
    assert.deepEqual(
      rows.map((r) => r.custom),
      [false, true],
    );
    // 定制档的每 GB 成本只用算得出的那一个（¥680 ÷ 500 GB），流量缺失的不当成 0
    assert.equal(rows[1].perGB, "¥1.360/GB");
    assert.equal(rows[1].monthly, "¥839.50");
  });

  it("定制行排在全部常规行之后，连一次性类别也在它前面", () => {
    const rows = buildPriceStatRows([
      plan("c680", "monthly", 680, { tier: "custom" }),
      plan("pack", "non_expiring", 108),
      plan("m19", "monthly", 19),
    ]);
    assert.deepEqual(
      rows.map((r) => r.label),
      ["月付", "不限时流量包", `${CUSTOM}（月付）`],
    );
  });

  it("定制套餐按计费类别分行，顺序与常规行相同；只有定制档的类别不会冒出空的常规行", () => {
    const rows = buildPriceStatRows([plan("c-annual", "annual", 6000, { tier: "custom" }), plan("c-monthly", "monthly", 550, { tier: "custom" }), plan("q", "quarterly", 57)]);
    assert.deepEqual(
      rows.map((r) => r.label),
      ["季付", `${CUSTOM}（月付）`, `${CUSTOM}（年付）`],
    );
  });

  it("不同币种仍然分开成行，标签注明币种", () => {
    const rows = buildPriceStatRows([
      plan("cny", "monthly", 20),
      plan("usd", "monthly", 5, { currency: "USD" }),
      plan("usd-custom", "monthly", 90, { currency: "USD", tier: "custom" }),
    ]);
    assert.deepEqual(
      rows.map((r) => r.label),
      ["月付", "月付（美元计价）", `${CUSTOM}（月付，美元计价）`],
    );
    assert.equal(rows[2].min, "US$90.00");
  });

  it("没有定制套餐时不出现定制行，说明也不提定制套餐", () => {
    const rows = buildPriceStatRows([plan("m20", "monthly", 20), plan("a99", "annual", 99, { tier: "annual_lite" })]);
    assert.deepEqual(
      rows.map((r) => r.label),
      ["月付", "年付"],
    );
    assert.equal(planPriceStatsCaption(rows), "统计只包含已核实的套餐，数值随资料更新自动变化");
  });

  it("有定制行时，说明写明月付等行不含定制套餐、定制套餐单列在最后", () => {
    const caption = planPriceStatsCaption([{ custom: false }, { custom: true }]);
    assert.match(caption, /月付等各计费类别的行不含独享 \/ 定制套餐/);
    assert.match(caption, /单列在表格最后/);
  });
});

/* ---------- 真实数据：按 data/*.json 现算期望值 ---------- */

const PUBLISHED = new Set((brandsJson as unknown as Brand[]).filter((b) => b.status === "published" && !b.isExample).map((b) => b.id));
const VERIFIED = (plansJson as unknown as Plan[]).filter((p) => PUBLISHED.has(p.brandId) && !p.isExample && p.dataStatus === "verified");

const money = (v: number) => `¥${v.toFixed(2)}`;
function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** 渲染出来的表格：每行的标签与 6 个数字格（去掉标签） */
function renderedRows(html: string): { label: string; cells: string[] }[] {
  const body = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => {
    const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1].replace(/<[^>]+>/g, ""));
    return { label: cells[0], cells: cells.slice(1) };
  });
}

describe("PlanPriceStats：用站内已核实套餐渲染（复核 R2-09）", () => {
  const html = renderToStaticMarkup(createElement(PlanPriceStats));
  const rows = renderedRows(html);
  const regularMonthly = VERIFIED.filter((p) => p.billingCycle === "monthly" && p.tier !== "custom").map((p) => p.price);
  const customMonthly = VERIFIED.filter((p) => p.billingCycle === "monthly" && p.tier === "custom").map((p) => p.price);

  it("数据里有常规月付和月付定制档（否则这组检查没有意义）", () => {
    assert.ok(regularMonthly.length > 0);
    assert.ok(customMonthly.length > 0);
  });

  it("月付行只统计常规月付：套餐数、最低、中位数、最高都与常规月付一致，最高价不是定制档的价格", () => {
    const row = rows.find((r) => r.label === "月付");
    assert.ok(row, "表里没有月付行");
    assert.deepEqual(row.cells.slice(0, 4), [
      String(regularMonthly.length),
      money(Math.min(...regularMonthly)),
      money(medianOf(regularMonthly)),
      money(Math.max(...regularMonthly)),
    ]);
    assert.ok(Math.max(...regularMonthly) < Math.min(...customMonthly), "按现在的数据，定制档都比常规月付贵；混进月付行时最高价会变成定制档的价格");
  });

  it("定制档单列在最后：标签写明「独享 / 定制」，套餐数与价格区间与数据一致", () => {
    const customRows = rows.filter((r) => r.label.startsWith(CUSTOM));
    assert.ok(customRows.length > 0, "表里没有独享 / 定制行");
    assert.deepEqual(
      rows.slice(-customRows.length).map((r) => r.label),
      customRows.map((r) => r.label),
      "独享 / 定制行应当排在全部常规行之后",
    );
    const row = customRows.find((r) => r.label === `${CUSTOM}（月付）`);
    assert.ok(row, "表里没有月付的独享 / 定制行");
    assert.deepEqual(row.cells.slice(0, 4), [String(customMonthly.length), money(Math.min(...customMonthly)), money(medianOf(customMonthly)), money(Math.max(...customMonthly))]);
  });

  it("每个已核实套餐只统计一次：各行套餐数加起来等于已核实套餐总数", () => {
    const total = rows.reduce((sum, r) => sum + Number(r.cells[0]), 0);
    assert.equal(total, VERIFIED.length);
  });

  it("表格下方的说明与读屏标题写明定制套餐单列", () => {
    assert.ok(html.includes("月付等各计费类别的行不含独享 / 定制套餐"), "figcaption 没有说明定制套餐单列");
    assert.match(html, /<caption class="sr-only">[^<]*独享 \/ 定制套餐单列在最后/);
  });
});

describe("嵌入 PlanPriceStats 的指南：表格的说明与组件一致（复核 R2-09）", () => {
  const dir = path.join(process.cwd(), "content", "guides");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mdx") && fs.readFileSync(path.join(dir, f), "utf8").includes("<PlanPriceStats />"));

  it("4 篇指南嵌入了这张表", () => {
    assert.deepEqual(files.sort(), ["cost-per-gb-analysis.mdx", "plan-price-comparison-method.mdx", "scenario-low-budget.mdx", "traffic-and-device-limits.mdx"]);
  });

  for (const file of files) {
    it(`${file}：表格前的说明写明独享 / 定制套餐单列`, () => {
      const text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n/g, "\n");
      const before = text.slice(0, text.indexOf("<PlanPriceStats />"));
      const lead = before.slice(before.lastIndexOf("\n\n", before.length - 3));
      assert.match(lead, /独享 \/ 定制套餐/, `${file} 表格前一段：${lead.trim()}`);
    });
  }
});
