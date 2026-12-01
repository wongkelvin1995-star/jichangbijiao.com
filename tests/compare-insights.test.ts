import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  COMPARE_GROUPS,
  CONVERTED_MONTHLY_REMINDER,
  SCENARIO_INTRO,
  breakdownPlan,
  buildComparedFields,
  buildKeyDifferences,
  buildSelectionGuide,
  comparePlansByKind,
  countFieldStates,
  filterComparedFields,
  sortBreakdowns,
  type ComparedField,
  type DiffItem,
  type GuideSection,
} from "../lib/compare-insights";
import { NO_DATA_LABEL, TEST_CONDUCTOR_LABEL, formatDate } from "../lib/format";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import { PLAN_KIND_ORDER } from "../lib/price-board";
import type { BrandSummary } from "../lib/view-models";

import { makeBrandSummary, makePlanView, makeStatuses } from "./helpers";

/* ---------- 套餐 ---------- */

const monthlyEntry = makePlanView({ id: "a-m1", name: "入门", brandId: "alpha" });
const monthlyTop = makePlanView({
  id: "a-m2",
  name: "进阶",
  brandId: "alpha",
  price: 50,
  trafficGB: 500,
  monthlyEquivalent: 50,
  monthlyTrafficGB: 500,
  totalTrafficGB: 500,
  costPerGB: 0.1,
});
const annualLite = makePlanView({
  id: "a-y1",
  name: "年付小包",
  brandId: "alpha",
  billingCycle: "annual",
  billingLabel: "年付",
  price: 99,
  trafficGB: 40,
  trafficPeriod: "monthly",
  months: 12,
  monthlyEquivalent: 8.25,
  monthlyTrafficGB: 40,
  totalTrafficGB: 480,
  costPerGB: 0.2063,
  kind: "annual",
});
const annualBig = makePlanView({
  id: "a-y2",
  name: "年付标准",
  brandId: "alpha",
  billingCycle: "annual",
  billingLabel: "年付",
  price: 295,
  trafficGB: 300,
  trafficPeriod: "monthly",
  months: 12,
  monthlyEquivalent: 24.58,
  monthlyTrafficGB: 300,
  totalTrafficGB: 3600,
  costPerGB: 0.0819,
  kind: "annual",
});
const nonExpiring = makePlanView({
  id: "a-n1",
  name: "备用包",
  brandId: "alpha",
  billingCycle: "one_time",
  billingLabel: "一次性",
  price: 50,
  trafficGB: 100,
  trafficPeriod: "total",
  validityDays: "never",
  months: null,
  monthlyEquivalent: null,
  monthlyTrafficGB: null,
  totalTrafficGB: 100,
  costPerGB: 0.5,
  kind: "non_expiring",
});
const fixedTerm = makePlanView({
  id: "b-o1",
  name: "月内包",
  brandId: "beta",
  billingCycle: "one_time",
  billingLabel: "一次性",
  price: 30,
  trafficGB: 200,
  trafficPeriod: "total",
  validityDays: 30,
  months: null,
  monthlyEquivalent: null,
  monthlyTrafficGB: null,
  totalTrafficGB: 200,
  costPerGB: 0.15,
  kind: "one_time",
});
const unknownTraffic = makePlanView({
  id: "b-m1",
  name: "轻量",
  brandId: "beta",
  price: 25,
  trafficGB: null,
  monthlyEquivalent: 25,
  monthlyTrafficGB: null,
  totalTrafficGB: null,
  costPerGB: null,
});
const quarterlyCycle = makePlanView({
  id: "b-q1",
  name: "季度包",
  brandId: "beta",
  billingCycle: "quarterly",
  billingLabel: "季付",
  price: 60,
  trafficGB: 600,
  trafficPeriod: "per_cycle",
  months: 3,
  monthlyEquivalent: 20,
  monthlyTrafficGB: 200,
  totalTrafficGB: 600,
  costPerGB: 0.1,
  kind: "quarterly",
});

/* ---------- 品牌 ---------- */

const alpha = makeBrandSummary({
  id: "alpha",
  name: "甲云",
  summary: "以专线为主的机场，覆盖 5 个地区。",
  positioning: "专线线路，全节点 1x 倍率",
  founded: "2024-03",
  dataStatus: "verified",
  verifiedAt: "2026-11-01",
  protocols: ["Shadowsocks", "Trojan"],
  lineTypes: ["IEPL"],
  regions: ["HK", "JP", "SG", "KR", "MY"],
  nodeCount: 60,
  nodeCountPlus: true,
  deviceLimit: "unlimited",
  clientPlatforms: ["windows", "macos", "ios", "android", "router"],
  subscriptionLabel: "Clash、Shadowrocket",
  supportChannels: ["工单", "Telegram"],
  refundNote: "退款需联系客服",
  paymentMethods: ["支付宝"],
  claimedStreaming: ["Netflix", "Disney+"],
  claimedAi: ["ChatGPT"],
  promoCode: "ALPHA10",
  card: { line: "IEPL 专线", advantage: "不限设备", usage: "多设备共用", caution: "无免费试用；退款需联系客服" },
  plans: [monthlyTop, annualBig, monthlyEntry, nonExpiring, annualLite],
  lowestMonthly: { value: 8.25, planId: "a-y1", planName: "年付小包", billingLabel: "年付", price: 99, months: 12 },
  lowestCostPerGB: { value: 0.0819, planId: "a-y2", planName: "年付标准" },
  maxMonthlyTrafficGB: 500,
  billingCycles: ["monthly", "annual", "one_time"],
  sourceCount: 3,
  verifiedPlanCount: 4,
  planCount: 5,
  lowestMonthlyPlan: { price: 20, planId: "a-m1", planName: "入门", trafficGB: 100 },
  monthlyTrafficRange: { min: 40, max: 500 },
  planKinds: ["monthly", "annual", "non_expiring"],
  fieldTests: { site: 0, external: 2, latestExternalAt: "2026-10-20" },
  statuses: makeStatuses({ profile: { state: "partial", filled: 11, total: 13, missing: ["试用说明", "官网入口"] } }),
  tags: ["dedicated_line", "non_expiring_pack", "router"],
  review: {
    title: "甲云套餐与线路整理",
    verdict: null,
    updatedAt: "2026-11-02",
    charCount: 3200,
    fit: ["设备多、想共用一个周期套餐的人", "想买不过期流量备用的人"],
    notFit: ["想先免费试用再付款的人"],
  },
});

const beta = makeBrandSummary({
  id: "beta",
  name: "乙云",
  summary: "以 BGP 线路为主的机场。",
  founded: "2023-09",
  dataStatus: "pending",
  protocols: ["Trojan"],
  lineTypes: ["BGP"],
  regions: ["HK", "JP", "SG", "US"],
  nodeCount: 40,
  deviceLimit: 3,
  clientPlatforms: ["windows", "macos", "android", "linux"],
  subscriptionLabel: "官方不提供订阅链接（仅官方客户端）",
  supportChannels: ["工单"],
  paymentMethods: ["支付宝"],
  plans: [quarterlyCycle, unknownTraffic, fixedTerm],
  lowestMonthly: { value: 20, planId: "b-q1", planName: "季度包", billingLabel: "季付", price: 60, months: 3 },
  lowestCostPerGB: { value: 0.1, planId: "b-q1", planName: "季度包" },
  maxMonthlyTrafficGB: 200,
  billingCycles: ["monthly", "quarterly", "one_time"],
  sourceCount: 1,
  verifiedPlanCount: 3,
  planCount: 3,
  lowestMonthlyPlan: { price: 25, planId: "b-m1", planName: "轻量", trafficGB: null },
  monthlyTrafficRange: { min: 200, max: 200 },
  planKinds: ["monthly", "quarterly", "one_time"],
  tags: ["bgp", "official_client_only", "linux"],
});

/** 只有名字，其余字段全部缺失 */
const blank = makeBrandSummary({ id: "blank", name: "丙云" });

/** 与甲云资料相同、只换了名字：用来验证“相同” */
const alphaTwin: BrandSummary = { ...alpha, id: "alpha-twin", slug: "alpha-twin", name: "甲云二号" };

/** 有套餐但没有月付：只有年付和不限时流量包 */
const annualOnly = makeBrandSummary({
  id: "annual-only",
  name: "丁云",
  plans: [annualLite, nonExpiring],
  planCount: 2,
  verifiedPlanCount: 2,
  planKinds: ["annual", "non_expiring"],
  lowestMonthly: { value: 8.25, planId: "a-y1", planName: "年付小包", billingLabel: "年付", price: 99, months: 12 },
  monthlyTrafficRange: { min: 40, max: 40 },
});

const BANNED_IN_DIFFS = ["更快", "更稳", "更好", "推荐", "最"];
const BANNED_IN_GUIDE = ["更快", "更稳", "更好", "推荐", "首选", "最好", "最快"];

const byId = (items: DiffItem[], id: DiffItem["id"]): DiffItem => {
  const found = items.find((d) => d.id === id);
  assert.ok(found, `缺少差异项 ${id}`);
  return found;
};

const section = (sections: GuideSection[], id: GuideSection["id"]): GuideSection => {
  const found = sections.find((s) => s.id === id);
  assert.ok(found, `缺少小节 ${id}`);
  return found;
};

const field = (fields: ComparedField[], id: string): ComparedField => {
  const found = fields.find((f) => f.id === id);
  assert.ok(found, `缺少对照项 ${id}`);
  return found;
};

describe("breakdownPlan", () => {
  it("月付：每月实际付款等于标价，算式不带月数", () => {
    const r = breakdownPlan(monthlyEntry);
    assert.equal(r.payOnce, 20);
    assert.equal(r.monthlyActual, 20);
    assert.equal(r.monthlyEquivalent, 20);
    assert.equal(r.months, 1);
    assert.equal(r.kindLabel, "月付");
    assert.equal(r.cycleLabel, "月付");
    assert.equal(r.trafficRule, "monthly_reset");
    assert.equal(r.costPerGB, 0.2);
    assert.equal(r.costPerGBFormula, "¥20 ÷ 100 GB");
    assert.equal(r.sentence, "月付，每月付款 ¥20");
  });

  it("年付 ¥99：折算 ¥8.25/月，写明不能按月单买", () => {
    const r = breakdownPlan(annualLite);
    assert.equal(r.payOnce, 99);
    assert.equal(r.monthlyActual, null);
    assert.equal(r.monthlyEquivalent, 8.25);
    assert.equal(r.months, 12);
    assert.equal(r.monthlyTrafficGB, 40);
    assert.equal(r.totalTrafficGB, 480);
    assert.equal(r.costPerGBFormula, "¥99 ÷（40 GB × 12 个月）");
    assert.equal(r.sentence, "年付，一次付款 ¥99，折算 ¥8.25/月，不能按月单买");
  });

  it("年付 ¥295、每月 300 GB：算式写出月流量乘以月数", () => {
    const r = breakdownPlan(annualBig);
    assert.equal(r.costPerGBFormula, "¥295 ÷（300 GB × 12 个月）");
    assert.equal(r.sentence, "年付，一次付款 ¥295，折算 ¥24.58/月，不能按月单买");
  });

  it("整个周期共用一份流量的套餐按一次性总量处理", () => {
    const r = breakdownPlan(quarterlyCycle);
    assert.equal(r.trafficRule, "one_off_total");
    assert.equal(r.monthlyActual, null);
    assert.equal(r.costPerGBFormula, "¥60 ÷ 600 GB");
    assert.equal(r.sentence, "季付，一次付款 ¥60，折算 ¥20/月，不能按月单买");
  });

  it("不限时流量包：没有月均价，写明官方说明流量不过期", () => {
    const r = breakdownPlan(nonExpiring);
    assert.equal(r.monthlyActual, null);
    assert.equal(r.monthlyEquivalent, null);
    assert.equal(r.months, null);
    assert.equal(r.trafficRule, "one_off_total");
    assert.equal(r.totalTrafficGB, 100);
    assert.equal(r.costPerGBFormula, "¥50 ÷ 100 GB");
    assert.equal(r.sentence, "一次付款 ¥50，流量 100 GB，官方说明流量不过期");
  });

  it("有有效期的一次性套餐：写出有效天数", () => {
    const r = breakdownPlan(fixedTerm);
    assert.equal(r.monthlyEquivalent, null);
    assert.equal(r.costPerGBFormula, "¥30 ÷ 200 GB");
    assert.equal(r.sentence, "一次付款 ¥30，流量 200 GB，有效期 30 天");
  });

  it("一次性套餐缺少有效期时写暂无可核实数据，不猜天数", () => {
    const r = breakdownPlan({ ...fixedTerm, validityDays: null });
    assert.equal(r.sentence, `一次付款 ¥30，流量 200 GB，有效期${NO_DATA_LABEL}`);
  });

  it("流量缺失：规则为 unknown，每 GB 成本与算式都是 null", () => {
    const r = breakdownPlan(unknownTraffic);
    assert.equal(r.trafficRule, "unknown");
    assert.equal(r.monthlyTrafficGB, null);
    assert.equal(r.totalTrafficGB, null);
    assert.equal(r.costPerGB, null);
    assert.equal(r.costPerGBFormula, null);
    assert.equal(r.sentence, "月付，每月付款 ¥25");
  });

  it("金额不带多余的尾零，美元套餐用美元符号", () => {
    const r = breakdownPlan({ ...monthlyEntry, price: 9.5, currency: "USD", monthlyEquivalent: 9.5, costPerGB: 0.095 });
    assert.equal(r.sentence, "月付，每月付款 US$9.5");
    assert.equal(r.costPerGBFormula, "US$9.5 ÷ 100 GB");
  });
});

describe("comparePlansByKind", () => {
  const rows = comparePlansByKind(alpha, beta);

  it("两家至少一家有的类别各占一项，顺序同 PLAN_KIND_ORDER", () => {
    assert.deepEqual(
      rows.map((r) => r.kind),
      ["monthly", "quarterly", "annual", "one_time", "non_expiring"],
    );
    const order = rows.map((r) => PLAN_KIND_ORDER.indexOf(r.kind));
    assert.deepEqual(order, [...order].sort((x, y) => x - y));
  });

  it("不同类别从不合并：每一项里只有该类别的套餐", () => {
    for (const row of rows) {
      for (const item of [...row.a, ...row.b]) assert.equal(item.kind, row.kind);
    }
    const total = rows.reduce((n, r) => n + r.a.length + r.b.length, 0);
    assert.equal(total, alpha.plans.length + beta.plans.length);
  });

  it("每个类别内按一次付款金额从低到高，最低项是第一项", () => {
    const monthly = rows.find((r) => r.kind === "monthly");
    assert.ok(monthly);
    assert.deepEqual(
      monthly.a.map((x) => x.payOnce),
      [20, 50],
    );
    assert.equal(monthly.aLowest?.planId, "a-m1");
    assert.equal(monthly.bLowest?.planId, "b-m1");

    const annual = rows.find((r) => r.kind === "annual");
    assert.ok(annual);
    assert.deepEqual(
      annual.a.map((x) => x.planName),
      ["年付小包", "年付标准"],
    );
    assert.deepEqual(annual.b, []);
    assert.equal(annual.bLowest, null);
  });

  it("两家都没有套餐时返回空数组；不改动传入的套餐顺序", () => {
    assert.deepEqual(comparePlansByKind(blank, blank), []);
    assert.deepEqual(
      alpha.plans.map((p) => p.id),
      ["a-m2", "a-y2", "a-m1", "a-n1", "a-y1"],
    );
  });
});

describe("sortBreakdowns", () => {
  const list = [monthlyTop, unknownTraffic, monthlyEntry].map(breakdownPlan);

  it("按实际付款排序", () => {
    assert.deepEqual(
      sortBreakdowns(list, "price-asc").map((x) => x.payOnce),
      [20, 25, 50],
    );
    assert.deepEqual(
      sortBreakdowns(list, "price-desc").map((x) => x.payOnce),
      [50, 25, 20],
    );
  });

  it("流量缺失的套餐在两个方向上都排最后", () => {
    assert.deepEqual(
      sortBreakdowns(list, "traffic-desc").map((x) => x.planId),
      ["a-m2", "a-m1", "b-m1"],
    );
    assert.deepEqual(
      sortBreakdowns(list, "traffic-asc").map((x) => x.planId),
      ["a-m1", "a-m2", "b-m1"],
    );
  });

  it("一次性类别按总流量排序", () => {
    const packs = [nonExpiring, fixedTerm].map(breakdownPlan);
    assert.deepEqual(
      sortBreakdowns(packs, "traffic-desc").map((x) => x.planId),
      ["b-o1", "a-n1"],
    );
  });

  it("不改动传入的数组", () => {
    const before = list.map((x) => x.planId);
    const sorted = sortBreakdowns(list, "price-asc");
    assert.notEqual(sorted, list);
    assert.deepEqual(
      list.map((x) => x.planId),
      before,
    );
  });
});

describe("buildKeyDifferences", () => {
  const diffs = buildKeyDifferences(alpha, beta);

  it("固定六项、固定顺序", () => {
    assert.deepEqual(
      diffs.map((d) => d.id),
      ["price", "traffic", "devices", "regions", "plan_kinds", "clients"],
    );
    assert.deepEqual(
      diffs.map((d) => d.label),
      ["价格差异", "月流量差异", "设备数量差异", "线路覆盖差异", "套餐类型差异", "客户端兼容差异"],
    );
    assert.equal(buildKeyDifferences(blank, blank).length, 6);
  });

  it("价格：比较实际月付价格，不用折算月均", () => {
    const price = byId(diffs, "price");
    assert.equal(price.state, "different");
    assert.equal(price.a, "月付 ¥20 起（入门）");
    assert.equal(price.b, "月付 ¥25 起（轻量）");
    assert.equal(price.note, "月付起步价相差 ¥5");
  });

  it("月流量：写出两边的范围和上下限差距", () => {
    const traffic = byId(diffs, "traffic");
    assert.equal(traffic.state, "different");
    assert.equal(traffic.a, "40 GB – 500 GB");
    assert.equal(traffic.b, "200 GB");
    assert.match(traffic.note, /上限相差 300 GB，下限相差 160 GB/);
  });

  it("设备数量：不限与具体台数", () => {
    const devices = byId(diffs, "devices");
    assert.equal(devices.state, "different");
    assert.equal(devices.a, "官方说明不限");
    assert.equal(devices.b, "3 台");
    assert.equal(devices.note, "甲云官方说明不限设备数量，乙云为 3 台");

    const numeric = byId(buildKeyDifferences({ ...alpha, deviceLimit: 5 }, beta), "devices");
    assert.equal(numeric.note, "同时连接设备数量相差 2 台");
  });

  it("线路覆盖：列出只有一方有的地区，并带上线路类型", () => {
    const regions = byId(diffs, "regions");
    assert.equal(regions.state, "different");
    assert.equal(regions.a, "5 个地区：香港、日本、新加坡、韩国、马来西亚；线路类型：IEPL");
    assert.equal(regions.b, "4 个地区：香港、日本、新加坡、美国；线路类型：BGP");
    assert.match(regions.note, /甲云 另有：韩国、马来西亚/);
    assert.match(regions.note, /乙云 另有：美国/);
    assert.match(regions.note, /分别为 5 个与 4 个/);
  });

  it("套餐类型：列出只有一方有的类别", () => {
    const kinds = byId(diffs, "plan_kinds");
    assert.equal(kinds.state, "different");
    assert.equal(kinds.a, "月付、年付、不限时流量包");
    assert.match(kinds.note, /甲云 另有：年付、不限时流量包/);
    assert.match(kinds.note, /乙云 另有：季付、一次性（有有效期）/);
  });

  it("客户端：列出只有一方支持的系统，并说明订阅链接政策是否不同", () => {
    const clients = byId(diffs, "clients");
    assert.equal(clients.state, "different");
    assert.match(clients.a, /支持的系统：Windows、macOS、iOS、Android、路由器；订阅链接：Clash、Shadowrocket/);
    assert.match(clients.note, /甲云 另有：iOS、路由器/);
    assert.match(clients.note, /乙云 另有：Linux/);
    assert.match(clients.note, /订阅链接政策不同/);
  });

  it("两家资料相同时六项都是 same", () => {
    const same = buildKeyDifferences(alpha, alphaTwin);
    assert.deepEqual(
      same.map((d) => d.state),
      ["same", "same", "same", "same", "same", "same"],
    );
    assert.equal(byId(same, "price").note, "月付起步价相同");
    for (const d of same) assert.equal(d.a, d.b);
  });

  it("任何一方缺数据时为 insufficient，缺失的一方显示暂无可核实数据", () => {
    const mixed = buildKeyDifferences(alpha, blank);
    assert.deepEqual(
      mixed.map((d) => d.state),
      ["insufficient", "insufficient", "insufficient", "insufficient", "insufficient", "insufficient"],
    );
    for (const d of mixed) {
      assert.equal(d.b, NO_DATA_LABEL);
      assert.notEqual(d.a, NO_DATA_LABEL);
      // 价格一项用固定说明，其余各项点名缺数据的一方
      if (d.id !== "price") assert.match(d.note, /丙云/);
    }
    for (const d of buildKeyDifferences(blank, blank)) {
      assert.equal(d.a, NO_DATA_LABEL);
      assert.equal(d.b, NO_DATA_LABEL);
      assert.equal(d.state, "insufficient");
    }
  });

  it("只缺一半资料时保留已有的部分，缺的部分写暂无可核实数据", () => {
    const partial = byId(buildKeyDifferences(alpha, { ...beta, lineTypes: null }), "regions");
    assert.equal(partial.state, "insufficient");
    assert.equal(partial.b, `4 个地区：香港、日本、新加坡、美国；线路类型：${NO_DATA_LABEL}`);
    assert.match(partial.note, /甲云 另有：韩国、马来西亚/);
    assert.match(partial.note, new RegExp(`乙云的线路类型${NO_DATA_LABEL}`));
  });

  it("有一方没有月付套餐：不比较月付价格，并标明折算月均只是换算值", () => {
    const price = byId(buildKeyDifferences(alpha, annualOnly), "price");
    assert.equal(price.state, "insufficient");
    assert.equal(price.a, "月付 ¥20 起（入门）");
    assert.equal(price.b, "暂无月付套餐");
    assert.match(price.note, /^有一方没有月付套餐，不能直接比较月付价格/);
    assert.match(price.note, /¥8\.25（年付）与 ¥8\.25（年付）/);
    assert.match(price.note, /换算值/);

    // 另一方没有可折算的套餐时，不追加折算月均的说明
    const noConverted = byId(buildKeyDifferences(alpha, { ...annualOnly, lowestMonthly: null }), "price");
    assert.equal(noConverted.note, "有一方没有月付套餐，不能直接比较月付价格");

    // 没有任何套餐资料的一方显示暂无可核实数据，而不是“暂无月付套餐”
    assert.equal(byId(buildKeyDifferences(alpha, blank), "price").b, NO_DATA_LABEL);

    const neither = byId(buildKeyDifferences(annualOnly, annualOnly), "price");
    assert.match(neither.note, /^两家都没有月付套餐/);
  });

  it("缺失的月流量不当成 0 参与比较", () => {
    const traffic = byId(buildKeyDifferences(alpha, blank), "traffic");
    assert.equal(traffic.state, "insufficient");
    assert.doesNotMatch(traffic.note, /相差/);
    assert.doesNotMatch(`${traffic.a}${traffic.b}${traffic.note}`, /(^|[^\d])0 GB/);
  });

  it("不出现判断优劣的字眼", () => {
    const all = [
      ...diffs,
      ...buildKeyDifferences(alpha, alphaTwin),
      ...buildKeyDifferences(alpha, blank),
      ...buildKeyDifferences(blank, beta),
      ...buildKeyDifferences(alpha, annualOnly),
      ...buildKeyDifferences(annualOnly, beta),
    ];
    for (const d of all) {
      const text = `${d.label}${d.a}${d.b}${d.note}`;
      for (const word of BANNED_IN_DIFFS) assert.ok(!text.includes(word), `“${text}”里出现了“${word}”`);
    }
  });
});

describe("buildSelectionGuide", () => {
  const guide = buildSelectionGuide(alpha, beta);

  it("固定六节、固定标题，每节至少一段", () => {
    assert.deepEqual(
      guide.map((s) => s.id),
      ["positioning", "plan_structure", "cycles", "lines_devices", "scenarios", "gaps"],
    );
    assert.deepEqual(
      guide.map((s) => s.title),
      ["两家的核心定位", "套餐结构差异", "付款周期差异", "线路与设备支持差异", "适合考虑的使用场景", "信息不足的项目与注意事项"],
    );
    for (const pair of [
      [alpha, beta],
      [blank, blank],
      [alpha, blank],
    ] as const) {
      for (const s of buildSelectionGuide(pair[0], pair[1])) {
        assert.ok(s.paragraphs.length > 0, `${s.id} 没有内容`);
        for (const p of s.paragraphs) assert.ok(p.trim().length > 0);
      }
    }
  });

  it("核心定位：平台简介原文，品牌自述带标注", () => {
    const paragraphs = section(guide, "positioning").paragraphs;
    assert.deepEqual(paragraphs, [
      "甲云：以专线为主的机场，覆盖 5 个地区。",
      "品牌自述：甲云称“专线线路，全节点 1x 倍率”。",
      "乙云：以 BGP 线路为主的机场。",
    ]);
    assert.deepEqual(section(buildSelectionGuide(blank, blank), "positioning").paragraphs, [
      `丙云的平台简介${NO_DATA_LABEL}。`,
      `丙云的平台简介${NO_DATA_LABEL}。`,
    ]);
  });

  it("套餐结构：数量、月付价格两端、一次性流量包、每 GB 成本", () => {
    const [a, b, contrast] = section(guide, "plan_structure").paragraphs;
    assert.match(a, /甲云收录 5 个套餐，其中 4 个已核验/);
    assert.match(a, /月付套餐共 2 档，价格从 ¥20（每月 100 GB）到 ¥50（每月 500 GB）/);
    assert.match(a, /有 1 个官方说明流量不过期的流量包/);
    assert.match(a, /每 GB 成本最低的套餐是年付标准（年付），¥0\.082\/GB/);
    assert.match(b, /月付套餐有一档，¥25，流量暂无可核实数据/);
    assert.match(b, /有 1 个带有效期的一次性套餐/);
    assert.match(contrast, /起步价分别为 ¥20 与 ¥25/);

    const empty = section(buildSelectionGuide(alpha, blank), "plan_structure").paragraphs;
    assert.equal(empty[1], `丙云的套餐资料${NO_DATA_LABEL}。`);
    assert.match(empty[2], /无法对照套餐结构/);
  });

  it("付款周期：各自的类别、独有的类别、折算月均的提醒", () => {
    const paragraphs = section(guide, "cycles").paragraphs;
    assert.equal(paragraphs[0], "甲云的套餐类型有：月付、年付、不限时流量包。");
    assert.ok(paragraphs.some((p) => p.includes("甲云 另有：年付、不限时流量包")));
    assert.ok(paragraphs.includes(CONVERTED_MONTHLY_REMINDER));
    assert.match(CONVERTED_MONTHLY_REMINDER, /一次付清整个周期/);
    assert.ok(section(buildSelectionGuide(blank, blank), "cycles").paragraphs.includes(CONVERTED_MONTHLY_REMINDER));
  });

  it("线路与设备：缺失的字段写暂无可核实数据", () => {
    const paragraphs = section(guide, "lines_devices").paragraphs;
    assert.match(paragraphs[0], /甲云的资料：线路类型为 IEPL；列出 5 个节点地区/);
    assert.match(paragraphs[0], /协议为 Shadowsocks、Trojan/);
    const empty = section(buildSelectionGuide(blank, blank), "lines_devices").paragraphs[0];
    assert.match(empty, new RegExp(`线路类型${NO_DATA_LABEL}；节点地区${NO_DATA_LABEL}`));
  });

  it("使用场景只来自品牌档案文章，没有文章的品牌不给场景说明", () => {
    const paragraphs = section(guide, "scenarios").paragraphs;
    assert.equal(paragraphs[0], SCENARIO_INTRO);
    assert.match(SCENARIO_INTRO, /以下依据套餐与资料条件整理，不是实测结论/);
    assert.ok(paragraphs.includes("甲云的资料更贴合：设备多、想共用一个周期套餐的人；想买不过期流量备用的人。"));
    assert.ok(paragraphs.includes("甲云需要先确认：想先免费试用再付款的人。"));
    assert.ok(paragraphs.includes("乙云的品牌档案文章尚未发布，这里不给出使用场景的说明。"));
    assert.ok(!paragraphs.some((p) => p.startsWith("乙云的资料更贴合") || p.startsWith("乙云需要先确认")));

    const none = section(buildSelectionGuide(blank, beta), "scenarios").paragraphs;
    assert.deepEqual(none, [
      "丙云的品牌档案文章尚未发布，这里不给出使用场景的说明。",
      "乙云的品牌档案文章尚未发布，这里不给出使用场景的说明。",
    ]);
  });

  it("缺项：没有本站测速时一定写明，不对速度和稳定性下结论", () => {
    const paragraphs = section(guide, "gaps").paragraphs;
    assert.ok(paragraphs.includes("本站还没有公开甲云的实测记录，不对速度和稳定性下结论。"));
    assert.ok(paragraphs.includes("本站还没有公开乙云的实测记录，不对速度和稳定性下结论。"));

    const tested: BrandSummary = { ...alpha, speed: { ...alpha.speed, count: 8 } };
    const withTests = section(buildSelectionGuide(tested, beta), "gaps").paragraphs;
    assert.ok(!withTests.some((p) => p.includes("本站还没有公开甲云")));
    assert.ok(withTests.some((p) => p.includes("本站还没有公开乙云")));
  });

  it("缺项：站点暂停公开实测时写明口径，不写成这家「还没有公开」实测或「评分没达标」", () => {
    const paused = (x: BrandSummary): BrandSummary => ({
      ...x,
      statuses: { ...x.statuses, speed: { ...x.statuses.speed, paused: true }, score: { ...x.statuses.score, pausedDimensions: 2 } },
    });
    const paragraphs = section(buildSelectionGuide(paused(alpha), beta), "gaps").paragraphs;
    assert.ok(paragraphs.includes(`${FIELD_TEST_POLICY.statement}，这里不对甲云的速度和稳定性下结论。`));
    assert.ok(paragraphs.includes("实测维度暂不计分，甲云的综合分暂不计算。"));
    assert.ok(!paragraphs.some((p) => p.includes("本站还没有公开甲云")));
    assert.ok(!paragraphs.some((p) => p.startsWith("甲云的综合评分还没有达到出分条件")));
    // 没有暂停的一方仍用原来的说法
    assert.ok(paragraphs.includes("本站还没有公开乙云的实测记录，不对速度和稳定性下结论。"));
  });

  it("缺项：资料缺口、未核验套餐、评分未达标、只有一方有品牌方数据、注意事项", () => {
    const paragraphs = section(guide, "gaps").paragraphs;
    assert.ok(paragraphs.includes("甲云的品牌资料还缺这些项目：试用说明、官网入口。"));
    assert.ok(paragraphs.includes("甲云有 1 个套餐尚未核验，价格与流量以官网当前页面为准。"));
    assert.ok(!paragraphs.some((p) => p.startsWith("乙云有") && p.includes("尚未核验")));
    assert.ok(paragraphs.some((p) => p.startsWith("甲云的综合评分还没有达到出分条件")));
    assert.ok(paragraphs.some((p) => p.startsWith("只有甲云有品牌方提供的测速数据，这不代表另一方表现更差")));
    assert.ok(paragraphs.includes("注意：甲云方面，无免费试用；退款需联系客服。"));
    assert.ok(!paragraphs.some((p) => p.startsWith("注意：乙云")));

    const neither = section(buildSelectionGuide(beta, blank), "gaps").paragraphs;
    assert.ok(!neither.some((p) => p.includes("品牌方提供")));
    assert.ok(neither.includes("丙云没有已收录的套餐资料。"));
  });

  it("不出现判断优劣或推荐的字眼", () => {
    for (const pair of [
      [alpha, beta],
      [beta, alpha],
      [alpha, blank],
      [blank, blank],
      [alpha, annualOnly],
    ] as const) {
      for (const s of buildSelectionGuide(pair[0], pair[1])) {
        for (const p of s.paragraphs) {
          for (const word of BANNED_IN_GUIDE) assert.ok(!p.includes(word), `“${p}”里出现了“${word}”`);
          assert.ok(!p.includes("**") && !p.startsWith("#") && !p.startsWith("- "), "段落应为纯文本");
        }
      }
    }
  });
});

describe("buildComparedFields", () => {
  const fields = buildComparedFields(alpha, beta);

  it("每一项都属于已定义的分组，并按分组顺序排列，id 不重复", () => {
    assert.deepEqual(
      COMPARE_GROUPS.map((g) => g.label),
      ["基础资料", "套餐与价格", "节点地区与线路", "设备与客户端", "AI与流媒体", "测速与性能", "服务支持", "数据来源"],
    );
    const groupOrder = COMPARE_GROUPS.map((g) => g.id);
    const positions = fields.map((f) => groupOrder.indexOf(f.group));
    assert.ok(positions.every((p) => p >= 0));
    assert.deepEqual(positions, [...positions].sort((x, y) => x - y));
    for (const g of groupOrder) assert.ok(fields.some((f) => f.group === g), `分组 ${g} 没有项目`);
    assert.equal(new Set(fields.map((f) => f.id)).size, fields.length);
  });

  it("基础资料与价格的文字", () => {
    assert.equal(field(fields, "founded").a, "品牌资料记载：2024-03");
    assert.equal(field(fields, "verification").a, `已核实，核实日期 ${formatDate("2026-11-01")}`);
    assert.equal(field(fields, "verification").b, "待核实");
    assert.equal(field(fields, "tags").a, "IEPL / IPLC 专线、有不限时流量包、支持路由器");
    assert.equal(field(fields, "monthly_price").a, "¥20/月（入门，100 GB）");
    assert.equal(field(fields, "monthly_price").b, "¥25/月（轻量）");
    assert.equal(field(fields, "monthly_equivalent").a, "¥8.25/月（年付，一次付款 ¥99，年付小包）");
    assert.match(field(fields, "monthly_equivalent").note ?? "", /换算值/);
    // 最低单价来自年付：写出付款方式和一次要付的钱，格式同折算月均那一行
    assert.equal(field(fields, "cost_per_gb").a, "¥0.082/GB（年付，一次付款 ¥295，年付标准）");
    assert.equal(field(fields, "cost_per_gb").b, "¥0.100/GB（季付，一次付款 ¥60，季度包）");
    assert.equal(field(fields, "monthly_traffic").a, "40 GB – 500 GB");
    assert.equal(field(fields, "plan_count").a, "5 个套餐，4 个已核验");
    assert.equal(field(fields, "node_count").a, "60+");
    assert.equal(field(fields, "node_count").b, "40");
    assert.equal(field(fields, "regions").b, "4 个：香港、日本、新加坡、美国");
    assert.equal(field(fields, "devices").a, "官方说明不限");
  });

  it("品牌自述带前缀；本站没有检测时写未测试", () => {
    assert.equal(field(fields, "claimed_streaming").a, "品牌自述：Netflix、Disney+");
    assert.equal(field(fields, "claimed_ai").a, "品牌自述：ChatGPT");
    assert.equal(field(fields, "claimed_streaming").b, null);
    assert.equal(field(fields, "claimed_streaming").state, "insufficient");
    const verification = field(fields, "site_verification");
    assert.equal(verification.a, "未测试");
    assert.equal(verification.b, "未测试");
    assert.equal(verification.state, "same");

    const tested: BrandSummary = { ...alpha, fieldTests: { ...alpha.fieldTests, site: 1 } };
    assert.equal(field(buildComparedFields(tested, beta), "site_verification").a, "见品牌页的检测记录");
  });

  it("本站没有测速时各项读数为 null，不显示 0", () => {
    for (const id of ["avg_latency", "avg_download", "avg_packet_loss", "peak_retention"]) {
      const f = field(fields, id);
      assert.equal(f.a, null);
      assert.equal(f.b, null);
      assert.equal(f.state, "insufficient");
    }
    assert.equal(field(fields, "site_tests").a, "没有公开记录");
    for (const f of fields.filter((x) => x.group === "performance")) {
      for (const v of [f.a, f.b]) assert.ok(v === null || !/^0(\s|$|%)/.test(v), `${f.id} 显示了 0`);
    }
  });

  it("站点暂停公开实测时：实测项目写明原因，记录数写「实测暂不提供」，不写成这家「没有记录」", () => {
    const paused = (x: BrandSummary): BrandSummary => ({ ...x, statuses: { ...x.statuses, speed: { ...x.statuses.speed, paused: true } } });
    const note = `${FIELD_TEST_POLICY.statement}，这一项暂不比较`;
    // 一方暂停就要说明；两方都暂停也一样
    for (const [a, b] of [
      [paused(alpha), beta],
      [alpha, paused(beta)],
      [paused(alpha), paused(beta)],
    ] as const) {
      const f = buildComparedFields(a, b);
      for (const id of ["avg_latency", "avg_download", "avg_packet_loss", "peak_retention"]) {
        assert.equal(field(f, id).note, note, id);
        assert.equal(field(f, id).a, null, id);
      }
    }
    const both = buildComparedFields(paused(alpha), paused(beta));
    assert.equal(field(both, "site_tests").a, "实测暂不提供");
    assert.equal(field(both, "site_tests").b, "实测暂不提供");
    assert.doesNotMatch(JSON.stringify(both.filter((x) => x.group === "performance")), /没有公开记录/);
  });

  it("两方都没有暂停（有本站记录或口径恢复）时，实测项目不加暂停说明", () => {
    for (const id of ["avg_latency", "avg_download", "avg_packet_loss", "peak_retention"]) assert.equal(field(fields, id).note, undefined, id);
  });

  it("有本站测速时带单位显示", () => {
    const tested: BrandSummary = {
      ...alpha,
      speed: { ...alpha.speed, count: 8, avgLatencyMs: 52.5, avgDownloadMbps: 180, avgPacketLossPct: 0.4, peakRetentionPct: 85 },
    };
    const f = buildComparedFields(tested, beta);
    assert.equal(field(f, "site_tests").a, "测速 8 条");
    assert.equal(field(f, "avg_latency").a, "52.5 ms");
    assert.equal(field(f, "avg_download").a, "180 Mbps");
    assert.equal(field(f, "avg_packet_loss").a, "0.4%");
    assert.equal(field(f, "peak_retention").a, "85%");
    assert.equal(field(f, "avg_latency").state, "insufficient");
  });

  it("品牌方提供的数据带标签，不写进本站实测项", () => {
    const external = field(fields, "external_tests");
    assert.equal(external.a, `2 份，${TEST_CONDUCTOR_LABEL.brand}`);
    assert.equal(external.b, "没有");
    assert.equal(external.state, "different");
    assert.match(external.note ?? "", /本站未复测/);
    assert.equal(field(fields, "site_tests").a, "没有公开记录");
  });

  it("服务支持与数据来源", () => {
    assert.equal(field(fields, "support_channels").a, "工单、Telegram");
    assert.equal(field(fields, "refund").b, null);
    assert.equal(field(fields, "payment").state, "same");
    assert.equal(field(fields, "promo").a, "推广信息：ALPHA10");
    assert.equal(field(fields, "promo").b, "没有收录优惠码");
    assert.equal(field(fields, "source_count").a, "3 条");
    assert.equal(field(fields, "review").a, "甲云套餐与线路整理");
    assert.equal(field(fields, "review").b, null);
  });

  it("状态：任何一方为 null 是 insufficient，文字相同是 same，否则 different", () => {
    for (const f of [...fields, ...buildComparedFields(alpha, blank), ...buildComparedFields(blank, blank)]) {
      const expected = f.a === null || f.b === null ? "insufficient" : f.a === f.b ? "same" : "different";
      assert.equal(f.state, expected, f.id);
      for (const v of [f.a, f.b]) assert.ok(v === null || v.trim().length > 0, `${f.id} 是空字符串`);
    }
    const twin = buildComparedFields(alpha, alphaTwin);
    assert.ok(twin.every((f) => f.state !== "different"));
    assert.equal(field(twin, "monthly_price").state, "same");
  });

  it("全部缺失的品牌：没有套餐时价格项为 null，不写成没有月付套餐", () => {
    const empty = buildComparedFields(blank, blank);
    for (const id of ["founded", "tags", "monthly_price", "monthly_equivalent", "cost_per_gb", "monthly_traffic", "plan_count", "plan_kinds", "regions", "node_count", "devices", "platforms", "subscription", "source_count", "review"]) {
      assert.equal(field(empty, id).a, null, id);
      assert.equal(field(empty, id).state, "insufficient", id);
    }
    assert.equal(field(buildComparedFields(annualOnly, blank), "monthly_price").a, "没有月付套餐");
  });

  it("切换筛选与计数", () => {
    const counts = countFieldStates(fields);
    assert.equal(counts.same + counts.different + counts.insufficient, fields.length);
    assert.equal(filterComparedFields(fields, "all").length, fields.length);
    assert.notEqual(filterComparedFields(fields, "all"), fields);
    assert.equal(filterComparedFields(fields, "different").length, counts.different);
    assert.ok(filterComparedFields(fields, "insufficient").every((f) => f.state === "insufficient"));
  });
});
