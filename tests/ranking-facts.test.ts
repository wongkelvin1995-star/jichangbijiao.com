import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildBrandFacts,
  buildFieldTestRows,
  coverageLabel,
  dimensionCoverage,
  fieldTestsPausedFor,
  unscoredEditorialDimensions,
  type BrandFactInput,
} from "../lib/ranking-facts";
import type { FieldTestPolicy } from "../lib/scoring";
import type { ScoreView } from "../lib/view-models";

type FactPlan = BrandFactInput["plans"][number];
function factPlan(over: Partial<FactPlan> & Pick<FactPlan, "id">): FactPlan {
  return { billingLabel: "月付", name: over.id, price: 20, kind: "monthly", tier: "period", notes: null, trafficGB: 100, ...over };
}

/** 一个资料齐全的品牌；各用例在它上面改字段 */
function input(over: Partial<BrandFactInput> = {}): BrandFactInput {
  return {
    planCount: 3,
    verifiedPlanCount: 3,
    lowestMonthlyPlan: { price: 20, planId: "m", planName: "入门", trafficGB: 100 },
    lowestCostPerGB: { value: 0.102, planId: "y", planName: "顶档" },
    plans: [factPlan({ id: "m", name: "入门" }), factPlan({ id: "y", billingLabel: "年付", name: "顶档", price: 500, kind: "annual", trafficGB: 400 })],
    lineTypes: ["IEPL 专线"],
    protocols: ["VLESS"],
    regions: ["HK", "JP", "US"],
    nodeCount: 60,
    nodeCountPlus: false,
    deviceLimit: "unlimited",
    clientPlatforms: ["windows", "macos", "android", "ios"],
    subscriptionLabel: "官方不提供订阅链接（仅官方客户端）",
    supportChannels: ["工单", "在线客服"],
    refundNote: "需联系客服",
    card: { line: "IEPL 专线", advantage: "x", usage: "y", caution: "没有半年付" },
    ...over,
  };
}

const text = (facts: ReturnType<typeof buildBrandFacts>, key: string) => facts.find((f) => f.key === key)?.text ?? null;

describe("buildBrandFacts：综合资料卡的内容只来自已有字段", () => {
  it("资料齐全时输出五行，顺序固定", () => {
    const facts = buildBrandFacts(input());
    assert.deepEqual(
      facts.map((f) => f.key),
      ["plans", "network", "clients", "support", "caution"],
    );
    assert.ok(facts.every((f) => f.text));
  });

  it("套餐一行：全部已核验、实际月付价与流量、每 GB 最低及其档位和周期", () => {
    const t = text(buildBrandFacts(input()), "plans")!;
    assert.match(t, /3 个套餐全部已核验/);
    assert.match(t, /月付 ¥20\.00 起（入门，每月 100 GB）/);
    assert.match(t, /最低 ¥0\.102\/GB（顶档，年付）/);
  });

  it("月付起价带档位名", () => {
    const t = text(buildBrandFacts(input({ lowestMonthlyPlan: { price: 14.9, planId: "m", planName: "节日档", trafficGB: 100 } })), "plans")!;
    assert.match(t, /月付 ¥14\.90 起（节日档，每月 100 GB）/);
  });

  it("最便宜的月付档是限时档：注明不计入资料分，并给出计分用的常规月付起价", () => {
    const facts = buildBrandFacts(
      input({
        lowestMonthlyPlan: { price: 14.9, planId: "lim", planName: "节假日限时", trafficGB: 100 },
        plans: [
          factPlan({ id: "lim", name: "节假日限时", price: 14.9, notes: "限时开放；流量每月重置" }),
          factPlan({ id: "reg", name: "普通版", price: 19.9, trafficGB: 150 }),
          factPlan({ id: "big", name: "专业版", price: 59.9, trafficGB: 500 }),
          factPlan({ id: "y", billingLabel: "年付", name: "顶档", price: 500, kind: "annual", trafficGB: 400 }),
        ],
      }),
    );
    const t = text(facts, "plans")!;
    assert.match(t, /月付 ¥14\.90 起（节假日限时，每月 100 GB；限时开放，不计入资料分）/);
    assert.match(t, /常规月付 ¥19\.90 起（普通版，每月 150 GB）/);
  });

  it("常规月付起价只看按月付款的常规档，不拿年付或定制档充数", () => {
    const t = text(
      buildBrandFacts(
        input({
          lowestMonthlyPlan: { price: 9, planId: "lim", planName: "限时", trafficGB: 50 },
          plans: [
            factPlan({ id: "lim", name: "限时", price: 9, notes: "限时开放" }),
            factPlan({ id: "cus", name: "定制", price: 10, tier: "custom" }),
            factPlan({ id: "ann", name: "年付", price: 11, kind: "annual" }),
          ],
        }),
      ),
      "plans",
    )!;
    assert.match(t, /不计入资料分/);
    assert.doesNotMatch(t, /常规月付/);
  });

  it("每 GB 的单位不重复：不出现「每 GB … /GB」", () => {
    const t = text(buildBrandFacts(input()), "plans")!;
    assert.doesNotMatch(t, /每 GB[^·]*\/GB/);
  });

  it("只有部分套餐核验过时写明其中几个，不写成全部", () => {
    const t = text(buildBrandFacts(input({ planCount: 5, verifiedPlanCount: 2 })), "plans")!;
    assert.match(t, /5 个套餐，其中 2 个已核验/);
    assert.doesNotMatch(t, /全部已核验/);
  });

  it("没有套餐时这一行是 null，不写 0 个套餐", () => {
    const facts = buildBrandFacts(input({ planCount: 0, verifiedPlanCount: 0, lowestMonthlyPlan: null, lowestCostPerGB: null, plans: [] }));
    assert.equal(text(facts, "plans"), null);
  });

  it("没有月付套餐时不编月付价，其余照写", () => {
    const t = text(buildBrandFacts(input({ lowestMonthlyPlan: null })), "plans")!;
    assert.doesNotMatch(t, /月付/);
    assert.match(t, /最低 ¥0\.102\/GB/);
  });

  it("月付套餐没有流量值时只写价格", () => {
    const t = text(buildBrandFacts(input({ lowestMonthlyPlan: { price: 600, planId: "m", planName: "定制", trafficGB: null } })), "plans")!;
    assert.match(t, /月付 ¥600\.00 起（定制）/);
    assert.doesNotMatch(t, /每月/);
  });

  it("找不到对应套餐的周期时只写档位名", () => {
    const t = text(buildBrandFacts(input({ plans: [] })), "plans")!;
    assert.match(t, /最低 ¥0\.102\/GB（顶档）/);
  });

  it("线路与节点：线路、协议、地区数、节点数；N+ 保留加号", () => {
    assert.equal(text(buildBrandFacts(input()), "network"), "IEPL 专线 · 协议 VLESS · 3 个地区 · 60 个节点");
    assert.match(text(buildBrandFacts(input({ nodeCount: 50, nodeCountPlus: true })), "network")!, /50\+ 个节点/);
  });

  it("线路类别与协议分开写，不混成一项", () => {
    const t = text(buildBrandFacts(input({ lineTypes: ["IEPL 专线", "BGP 优化"], protocols: ["Shadowsocks", "VLESS"] })), "network")!;
    assert.match(t, /^IEPL 专线、BGP 优化 · 协议 Shadowsocks、VLESS · /);
  });

  it("线路、协议、地区、节点都没有时这一行是 null", () => {
    assert.equal(text(buildBrandFacts(input({ lineTypes: null, protocols: null, regions: null, nodeCount: null })), "network"), null);
  });

  it("缺其中一项时只写有的，不补占位", () => {
    assert.equal(text(buildBrandFacts(input({ regions: null })), "network"), "IEPL 专线 · 协议 VLESS · 60 个节点");
    assert.equal(text(buildBrandFacts(input({ protocols: null })), "network"), "IEPL 专线 · 3 个地区 · 60 个节点");
  });

  it("设备与客户端：不限设备、平台中文名、订阅政策", () => {
    const t = text(buildBrandFacts(input()), "clients")!;
    assert.equal(t, "官方说明不限设备 · Windows、macOS、Android、iOS · 官方不提供订阅链接（仅官方客户端）");
  });

  it("有限设备数写成限几台", () => {
    assert.match(text(buildBrandFacts(input({ deviceLimit: 3 })), "clients")!, /限 3 台设备/);
  });

  it("客服与退款：两项各自标明", () => {
    assert.equal(text(buildBrandFacts(input()), "support"), "客服：工单、在线客服 · 退款：需联系客服");
    assert.equal(text(buildBrandFacts(input({ refundNote: null })), "support"), "客服：工单、在线客服");
    assert.equal(text(buildBrandFacts(input({ supportChannels: null, refundNote: null })), "support"), null);
  });

  it("没有品牌卡说明时不出现「购买前留意」这一行", () => {
    const facts = buildBrandFacts(input({ card: null }));
    assert.equal(facts.some((f) => f.key === "caution"), false);
    assert.equal(facts.length, 4);
  });

  it("不产生分数或名次：输出里只有 key / label / text", () => {
    for (const f of buildBrandFacts(input())) assert.deepEqual(Object.keys(f).sort(), ["key", "label", "text"]);
  });
});

type Dim = ScoreView["dimensions"][number];
function dims(over: Partial<Record<string, Partial<Dim>>> = {}): Dim[] {
  const base: Dim[] = [
    { key: "stability", label: "实测稳定性", weight: 0.25, score: null, sufficient: false, paused: true, completeness: "口径" },
    { key: "speed", label: "实测速度和延迟", weight: 0.25, score: null, sufficient: false, paused: true, completeness: "口径" },
    { key: "value", label: "套餐性价比", weight: 0.2, score: 88, sufficient: true, paused: false, completeness: "已核实套餐 3/1 个" },
    { key: "clients", label: "客户端兼容与易用性", weight: 0.15, score: null, sufficient: false, paused: false, completeness: "尚无编辑评估" },
    { key: "support", label: "服务与支持", weight: 0.15, score: null, sufficient: false, paused: false, completeness: "尚无编辑评估" },
  ];
  return base.map((d) => ({ ...d, ...(over[d.key] ?? {}) }));
}

const POLICY: FieldTestPolicy = { paused: true, since: "2026-11-17", statement: "本站暂不提供实测截图", completeness: "口径" };

describe("buildFieldTestRows：卡片上的实测一栏", () => {
  it("两个实测维度都因口径不计分时合成一行口径说明", () => {
    const rows = buildFieldTestRows(dims(), POLICY);
    assert.deepEqual(rows, [{ label: "实测数据", text: "本站暂不提供实测截图，暂不计分", state: "paused" }]);
  });

  it("口径行里不出现 0/6 这类进度", () => {
    assert.doesNotMatch(buildFieldTestRows(dims(), POLICY)[0].text, /\d\/\d/);
  });

  it("有品牌已有测速记录时分两行写各自的进度与状态", () => {
    const rows = buildFieldTestRows(
      dims({
        stability: { paused: false, completeness: "晚高峰测速 2/6 条" },
        speed: { paused: false, sufficient: true, score: 70, completeness: "测速 6/6 条" },
      }),
      POLICY,
    );
    assert.deepEqual(
      rows.map((r) => [r.label, r.state]),
      [
        ["实测稳定性", "insufficient"],
        ["实测速度和延迟", "sufficient"],
      ],
    );
    assert.equal(rows[0].text, "晚高峰测速 2/6 条");
  });

  it("只返回实测维度，不混入性价比或编辑评估", () => {
    const rows = buildFieldTestRows(dims({ stability: { paused: false }, speed: { paused: false } }), POLICY);
    assert.equal(rows.length, 2);
  });

  it("没有实测维度时返回空数组", () => {
    assert.deepEqual(buildFieldTestRows(dims().filter((d) => d.key === "value"), POLICY), []);
  });
});

describe("dimensionCoverage / coverageLabel：权重图例旁的状态", () => {
  const brands = (list: Dim[][]) => list.map((d) => ({ score: { overall: null, modelVersion: "v", dimensions: d } }));

  it("所有品牌都因口径不计分 → 暂不计分", () => {
    const c = dimensionCoverage(brands([dims(), dims()]), "stability");
    assert.deepEqual(c, { total: 2, scored: 0, paused: true });
    assert.equal(coverageLabel(c), "暂不计分");
  });

  it("没有品牌有分数、也不是口径原因 → 尚未评分", () => {
    const c = dimensionCoverage(brands([dims(), dims()]), "clients");
    assert.deepEqual(c, { total: 2, scored: 0, paused: false });
    assert.equal(coverageLabel(c), "尚未评分");
  });

  it("全部品牌都有分数 → N 个品牌均已计分", () => {
    assert.equal(coverageLabel(dimensionCoverage(brands([dims(), dims(), dims()]), "value")), "3 个品牌均已计分");
  });

  it("部分品牌有分数 → 写成几分之几", () => {
    const c = dimensionCoverage(brands([dims(), dims({ value: { score: null, sufficient: false } })]), "value");
    assert.equal(coverageLabel(c), "1/2 个品牌已计分");
  });

  it("只要有一个品牌不是口径原因，就不算整体暂停", () => {
    const c = dimensionCoverage(brands([dims(), dims({ stability: { paused: false } })]), "stability");
    assert.equal(c.paused, false);
  });

  it("没有品牌时不报暂停", () => {
    const c = dimensionCoverage([], "stability");
    assert.deepEqual(c, { total: 0, scored: 0, paused: false });
    assert.equal(coverageLabel(c), "暂无品牌");
  });
});

describe("fieldTestsPausedFor / unscoredEditorialDimensions：页面统一用的两个判断", () => {
  const brand = (d: Dim[], isExample = false) => ({ isExample, score: { overall: null, modelVersion: "v", dimensions: d } });

  it("真实品牌的两个实测维度都因口径不计分 → 暂停", () => {
    assert.equal(fieldTestsPausedFor([brand(dims()), brand(dims())]), true);
  });

  it("只要有一个真实品牌的实测维度不是口径原因，就不算整体暂停", () => {
    assert.equal(fieldTestsPausedFor([brand(dims()), brand(dims({ speed: { paused: false } }))]), false);
  });

  it("演示品牌不参与判断；只有演示品牌时不算暂停", () => {
    assert.equal(fieldTestsPausedFor([brand(dims()), brand(dims({ stability: { paused: false }, speed: { paused: false } }), true)]), true);
    assert.equal(fieldTestsPausedFor([brand(dims(), true)]), false);
    assert.equal(fieldTestsPausedFor([]), false);
  });

  it("列出不依赖实测、但没有任何真实品牌有分数的维度", () => {
    assert.deepEqual(unscoredEditorialDimensions([brand(dims()), brand(dims())]), ["客户端兼容与易用性", "服务与支持"]);
  });

  it("有一个品牌已有编辑评估，这个维度就不算「没人有分数」；实测维度永远不列在这里", () => {
    const one = dims({ clients: { score: 70, sufficient: true } });
    assert.deepEqual(unscoredEditorialDimensions([brand(dims()), brand(one)]), ["服务与支持"]);
    assert.ok(!unscoredEditorialDimensions([brand(dims())]).includes("实测稳定性"));
  });

  it("演示品牌的分数不算数", () => {
    const scoredDemo = dims({ clients: { score: 70, sufficient: true }, support: { score: 70, sufficient: true } });
    assert.deepEqual(unscoredEditorialDimensions([brand(dims()), brand(scoredDemo, true)]), ["客户端兼容与易用性", "服务与支持"]);
  });
});
