import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeBrandStatuses, PROFILE_FIELDS } from "../lib/statuses";
import type { Brand, FieldTest, Plan, SpeedTest } from "../lib/types";

const NOW = new Date("2026-11-14T12:00:00+08:00");

function brand(over: Partial<Brand> = {}): Brand {
  return {
    id: "b",
    slug: "b",
    name: "品牌",
    status: "published",
    dataStatus: "verified",
    summary: "",
    officialUrl: "https://example.com/",
    founded: "2024",
    protocols: ["VLESS"],
    lineTypes: ["IPLC 专线"],
    regions: ["HK", "JP"],
    nodeCount: 20,
    deviceLimit: "unlimited",
    clients: { platforms: { windows: true }, subscriptionFormats: [], subscriptionPolicy: "not_provided" },
    support: { channels: ["工单"], refundNote: "不支持退款", trialNote: "有 1 天试用" },
    paymentMethods: ["支付宝"],
    sourceIds: [],
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
    ...over,
  };
}

function plan(id: string, dataStatus: Plan["dataStatus"] = "verified"): Plan {
  return {
    id,
    brandId: "b",
    name: id,
    billingCycle: "monthly",
    price: 20,
    currency: "CNY",
    trafficGB: 100,
    trafficPeriod: "monthly",
    dataStatus,
    sourceIds: [],
    updatedAt: "2026-11-01",
  };
}

function speedTest(id: string, region: SpeedTest["region"], testedAt: string): SpeedTest {
  return {
    id,
    slug: id,
    brandId: "b",
    region,
    testedAt,
    timeOfDay: "peak",
    latencyMs: 60,
    jitterMs: 5,
    downloadMbps: 80,
    uploadMbps: 20,
    packetLossPct: 0,
    testNetwork: "上海电信 500M",
    testTool: "speedtest-cli",
    evidence: [{ type: "screenshot" }],
    methodologyVersion: "v1",
    status: "published",
  };
}

function fieldTest(id: string, conductedBy: FieldTest["conductedBy"]): FieldTest {
  return {
    id,
    brandId: "b",
    kind: "node_latency",
    conductedBy,
    testedAt: "2026-11-01T21:00:00+08:00",
    testTool: "工具",
    testNetwork: "线路",
    evidence: [{ type: "screenshot" }],
    status: "published",
    nodes: [{ region: "HK", name: "香港 01", latencyMs: 50 }],
  };
}

const noScore = { overall: null, dimensions: [] };

describe("computeBrandStatuses：四种状态互不替代", () => {
  it("套餐核验：全部、部分、没有核验与没有套餐分别判断", () => {
    assert.equal(computeBrandStatuses(brand(), [plan("a"), plan("c")], [], [], noScore, NOW).plans.state, "all_verified");
    assert.deepEqual(computeBrandStatuses(brand(), [plan("a"), plan("c", "pending")], [], [], noScore, NOW).plans, {
      state: "partly_verified",
      verified: 1,
      total: 2,
    });
    assert.equal(computeBrandStatuses(brand(), [plan("a", "pending")], [], [], noScore, NOW).plans.state, "none_verified");
    assert.equal(computeBrandStatuses(brand(), [], [], [], noScore, NOW).plans.state, "no_plans");
  });

  it("资料完整：所有基础字段都有值才算完整，缺的字段按名称列出", () => {
    const full = computeBrandStatuses(brand(), [], [], [], noScore, NOW).profile;
    assert.equal(full.state, "complete");
    assert.equal(full.filled, PROFILE_FIELDS.length);
    assert.deepEqual(full.missing, []);

    const partial = computeBrandStatuses(
      brand({ founded: null, support: { channels: ["工单"], refundNote: "不支持退款", trialNote: null } }),
      [],
      [],
      [],
      noScore,
      NOW,
    ).profile;
    assert.equal(partial.state, "partial");
    assert.deepEqual(partial.missing, ["成立时间", "试用说明"]);
    assert.equal(partial.filled, PROFILE_FIELDS.length - 2);
  });

  it("套餐已核验不会让测速或评分变成已完成", () => {
    const s = computeBrandStatuses(brand(), [plan("a")], [], [], noScore, NOW);
    assert.equal(s.plans.state, "all_verified");
    assert.equal(s.speed.state, "not_tested");
    assert.equal(s.score.state, "not_qualified");
  });

  it("测速：只算本站记录，达到条数与地区门槛才算完成", () => {
    const few = computeBrandStatuses(brand(), [], [speedTest("t1", "HK", "2026-11-01T21:00:00+08:00")], [], noScore, NOW).speed;
    assert.equal(few.state, "in_progress");
    assert.equal(few.siteTests, 1);
    assert.equal(few.recentTests, 1);

    const enough = Array.from({ length: 6 }, (_, i) => speedTest(`t${i}`, i % 2 ? "HK" : "JP", "2026-11-01T21:00:00+08:00"));
    assert.equal(computeBrandStatuses(brand(), [], enough, [], noScore, NOW).speed.state, "done");

    // 条数够但只有一个地区：不算完成
    const oneRegion = Array.from({ length: 6 }, (_, i) => speedTest(`t${i}`, "HK", "2026-11-01T21:00:00+08:00"));
    assert.equal(computeBrandStatuses(brand(), [], oneRegion, [], noScore, NOW).speed.state, "in_progress");

    // 超出 90 天窗口的记录不计入近期条数
    const old = Array.from({ length: 6 }, (_, i) => speedTest(`t${i}`, i % 2 ? "HK" : "JP", "2026-05-01T21:00:00+08:00"));
    const stale = computeBrandStatuses(brand(), [], old, [], noScore, NOW).speed;
    assert.equal(stale.state, "in_progress");
    assert.equal(stale.recentTests, 0);
    assert.equal(stale.siteTests, 6);
  });

  it("品牌方提供的数据只计入 externalRecords，不改变测速状态", () => {
    const s = computeBrandStatuses(brand(), [], [], [fieldTest("f1", "brand"), fieldTest("f2", "third_party")], noScore, NOW).speed;
    assert.equal(s.state, "not_tested");
    assert.equal(s.externalRecords, 2);

    // 本站做过的其他实测记录算“进行中”，但不算完成
    const site = computeBrandStatuses(brand(), [], [], [fieldTest("f1", "site")], noScore, NOW).speed;
    assert.equal(site.state, "in_progress");
    assert.equal(site.externalRecords, 0);
  });

  it("评分：有综合分才算达标，并统计达到门槛的维度数", () => {
    const dims = [
      { sufficient: true },
      { sufficient: false },
      { sufficient: true },
      { sufficient: false },
      { sufficient: false },
    ] as Parameters<typeof computeBrandStatuses>[4]["dimensions"];
    assert.deepEqual(computeBrandStatuses(brand(), [], [], [], { overall: null, dimensions: dims }, NOW).score, {
      state: "not_qualified",
      sufficient: 2,
      total: 5,
      pausedDimensions: 0,
    });
    assert.equal(computeBrandStatuses(brand(), [], [], [], { overall: 78, dimensions: dims }, NOW).score.state, "qualified");
  });
});

describe("computeBrandStatuses：实测口径（暂不提供实测截图）", () => {
  const PAUSED = { paused: true, since: "2026-11-17", statement: "本站暂不提供实测截图", completeness: "口径" };
  const ACTIVE = { ...PAUSED, paused: false };

  it("口径暂停且没有任何本站记录：speed.paused 为 true，但 state 仍是 not_tested", () => {
    const s = computeBrandStatuses(brand(), [plan("a")], [], [], noScore, NOW, PAUSED).speed;
    assert.equal(s.paused, true);
    assert.equal(s.state, "not_tested");
    assert.equal(s.siteTests, 0);
  });

  it("口径暂停但品牌有本站测速或本站其他实测：不算 paused，照旧显示进度", () => {
    const withSpeed = computeBrandStatuses(brand(), [], [speedTest("t1", "HK", "2026-11-01T21:00:00+08:00")], [], noScore, NOW, PAUSED).speed;
    assert.equal(withSpeed.paused, false);
    assert.equal(withSpeed.state, "in_progress");
    const withField = computeBrandStatuses(brand(), [], [], [fieldTest("f1", "site")], noScore, NOW, PAUSED).speed;
    assert.equal(withField.paused, false);
  });

  it("品牌方提供的记录不会让口径状态改变，也不算本站测速", () => {
    const s = computeBrandStatuses(brand(), [], [], [fieldTest("f1", "brand")], noScore, NOW, PAUSED).speed;
    assert.equal(s.paused, true);
    assert.equal(s.state, "not_tested");
    assert.equal(s.externalRecords, 1);
  });

  it("口径未暂停：没有记录时 paused 为 false", () => {
    assert.equal(computeBrandStatuses(brand(), [], [], [], noScore, NOW, ACTIVE).speed.paused, false);
  });

  it("评分：统计因口径不计分的维度数，口径不会让评分变成已达标", () => {
    const dims = [
      { sufficient: false, paused: true },
      { sufficient: false, paused: true },
      { sufficient: true, paused: false },
      { sufficient: false, paused: false },
      { sufficient: false, paused: false },
    ] as Parameters<typeof computeBrandStatuses>[4]["dimensions"];
    const s = computeBrandStatuses(brand(), [], [], [], { overall: null, dimensions: dims }, NOW, PAUSED).score;
    assert.equal(s.pausedDimensions, 2);
    assert.equal(s.state, "not_qualified");
    assert.equal(s.sufficient, 1);
  });
});
