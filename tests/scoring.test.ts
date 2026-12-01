import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeBrandScore, FIELD_TEST_DIMENSIONS, FIELD_TEST_POLICY, SCORE_REQUIREMENTS, SCORE_WEIGHTS, type FieldTestPolicy } from "../lib/scoring";
import type { Brand, Plan, SpeedTest } from "../lib/types";

const NOW = new Date("2026-11-12T12:00:00+08:00");

function brand(over: Partial<Brand> = {}): Brand {
  return {
    id: "b",
    slug: "b",
    name: "品牌",
    status: "published",
    dataStatus: "verified",
    summary: "s",
    sourceIds: ["s"],
    verifiedAt: "2026-11-01",
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
    ...over,
  };
}

function test(id: string, region: SpeedTest["region"], timeOfDay: SpeedTest["timeOfDay"], down: number, loss = 0, jitter = 5, latency = 50): SpeedTest {
  return {
    id,
    slug: id,
    brandId: "b",
    region,
    testedAt: "2026-11-05T21:00:00+08:00",
    timeOfDay,
    latencyMs: latency,
    jitterMs: jitter,
    downloadMbps: down,
    uploadMbps: 30,
    packetLossPct: loss,
    testNetwork: "n",
    testTool: "t",
    evidence: [{ type: "log" }],
    methodologyVersion: "v1.0",
    status: "published",
  };
}

const plan: Plan = {
  id: "p",
  brandId: "b",
  name: "p",
  billingCycle: "monthly",
  price: 10,
  currency: "CNY",
  trafficGB: 100,
  trafficPeriod: "monthly",
  dataStatus: "verified",
  sourceIds: ["s"],
  updatedAt: "2026-11-01",
};

const assessments = {
  clients: { score: 80, summary: "x", sourceIds: ["s"], assessedAt: "2026-11-01" },
  support: { score: 70, summary: "x", sourceIds: ["s"], assessedAt: "2026-11-01" },
};

const fullTests: SpeedTest[] = [
  test("1", "HK", "peak", 200),
  test("2", "HK", "off_peak", 250),
  test("3", "JP", "peak", 180),
  test("4", "JP", "off_peak", 220),
  test("5", "SG", "peak", 150),
  test("6", "SG", "off_peak", 200),
  test("7", "HK", "peak", 210),
  test("8", "JP", "peak", 170),
  test("9", "SG", "peak", 160),
];

describe("权重", () => {
  it("五个维度权重之和为 1", () => {
    const sum = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
  });
});

describe("computeBrandScore", () => {
  it("没有任何数据时不输出综合分，所有维度标记数据不足", () => {
    const s = computeBrandScore(brand({ dataStatus: "pending", sourceIds: [], verifiedAt: null }), [], [], [], NOW);
    assert.equal(s.overall, null);
    assert.ok(s.dimensions.every((d) => !d.sufficient && d.score === null));
  });

  it("晚高峰测速不足 6 条时稳定性维度不计分，综合分为 null", () => {
    const few = fullTests.slice(0, 4); // 2 peak
    const s = computeBrandScore(brand({ assessments }), [plan], few, [plan], NOW);
    assert.equal(s.overall, null);
    const stability = s.dimensions.find((d) => d.dimension === "stability")!;
    assert.equal(stability.sufficient, false);
  });

  it("数据完整时输出 0–100 的综合分，且等于加权和", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW);
    assert.notEqual(s.overall, null);
    const weighted = Math.round(s.dimensions.reduce((sum, d) => sum + (d.score ?? 0) * d.weight, 0));
    assert.equal(s.overall, weighted);
    assert.ok((s.overall as number) >= 0 && (s.overall as number) <= 100);
  });

  it("性价比：等于市场中位数得 60 分", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW);
    const value = s.dimensions.find((d) => d.dimension === "value")!;
    assert.equal(value.score, 60);
  });

  it("性价比：每 GB 成本为中位数一半得 100 分", () => {
    const cheaper: Plan = { ...plan, id: "cheap", price: 5 };
    const s = computeBrandScore(brand({ assessments }), [cheaper], fullTests, [plan, plan, plan], NOW);
    const value = s.dimensions.find((d) => d.dimension === "value")!;
    assert.equal(value.score, 100);
  });

  it("商业字段（赞助、推广链接）不影响评分", () => {
    const plain = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW);
    const sponsored = computeBrandScore(
      brand({ assessments, sponsored: true, purchaseUrl: "https://example.com/aff", purchaseLinkType: "affiliate" }),
      [plan],
      fullTests,
      [plan],
      NOW,
    );
    assert.equal(plain.overall, sponsored.overall);
    assert.deepEqual(
      plain.dimensions.map((d) => d.score),
      sponsored.dimensions.map((d) => d.score),
    );
  });

  it("超过 90 天的测速不参与稳定性与速度评分", () => {
    const old = fullTests.map((t) => ({ ...t, testedAt: "2026-06-01T21:00:00+08:00" }));
    const s = computeBrandScore(brand({ assessments }), [plan], old, [plan], NOW);
    assert.equal(s.overall, null);
    assert.equal(s.dimensions.find((d) => d.dimension === "speed")!.sufficient, false);
  });

  it("高丢包与高抖动降低稳定性分", () => {
    const good = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW);
    const bad = computeBrandScore(
      brand({ assessments }),
      [plan],
      fullTests.map((t) => (t.timeOfDay === "peak" ? { ...t, packetLossPct: 4, jitterMs: 40, downloadMbps: 40 } : t)),
      [plan],
      NOW,
    );
    const g = good.dimensions.find((d) => d.dimension === "stability")!.score!;
    const b = bad.dimensions.find((d) => d.dimension === "stability")!.score!;
    assert.ok(b < g);
  });
});

describe("实测口径（暂不提供实测截图）", () => {
  const PAUSED: FieldTestPolicy = { paused: true, since: "2026-11-17", statement: "本站暂不提供实测截图", completeness: "口径说明" };
  const ACTIVE: FieldTestPolicy = { ...PAUSED, paused: false };
  const dim = (s: ReturnType<typeof computeBrandScore>, key: string) => s.dimensions.find((d) => d.dimension === key)!;

  it("口径暂停且没有任何本站公开测速：两个实测维度标为 paused，说明写口径而不是 0/6 进度", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW, PAUSED);
    for (const key of FIELD_TEST_DIMENSIONS) {
      assert.equal(dim(s, key).paused, true);
      assert.equal(dim(s, key).completeness, "口径说明");
      assert.doesNotMatch(dim(s, key).completeness, /\d\/\d/);
    }
  });

  it("口径暂停不会变出分数：实测维度仍是 null、仍算数据不足，综合分仍是 null", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW, PAUSED);
    for (const key of FIELD_TEST_DIMENSIONS) {
      assert.equal(dim(s, key).score, null);
      assert.equal(dim(s, key).sufficient, false);
    }
    assert.equal(s.overall, null);
  });

  it("口径暂停但品牌已有本站测速（没到门槛）：照旧写门槛进度，不标 paused", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], fullTests.slice(0, 4), [plan], NOW, PAUSED);
    assert.equal(dim(s, "stability").paused, false);
    assert.match(dim(s, "stability").completeness, /2\/6/);
    assert.equal(dim(s, "speed").paused, false);
    assert.match(dim(s, "speed").completeness, /4\/6/);
  });

  it("口径暂停但只有超出统计窗口的旧记录：写门槛进度，不拿口径盖住已有过的记录", () => {
    const old = fullTests.map((t) => ({ ...t, testedAt: "2026-06-01T21:00:00+08:00" }));
    const s = computeBrandScore(brand({ assessments }), [plan], old, [plan], NOW, PAUSED);
    assert.equal(dim(s, "speed").paused, false);
    assert.match(dim(s, "speed").completeness, /0\/6/);
  });

  it("草稿状态的测速不算公开记录：口径暂停时仍写口径", () => {
    const drafts = fullTests.map((t) => ({ ...t, status: "draft" as const }));
    const s = computeBrandScore(brand({ assessments }), [plan], drafts, [plan], NOW, PAUSED);
    assert.equal(dim(s, "stability").paused, true);
    assert.equal(dim(s, "speed").paused, true);
  });

  it("口径不改变计分：数据完整时两种口径算出的分数完全相同", () => {
    const a = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW, PAUSED);
    const b = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW, ACTIVE);
    assert.notEqual(a.overall, null);
    assert.equal(a.overall, b.overall);
    assert.deepEqual(
      a.dimensions.map((d) => [d.score, d.sufficient, d.paused]),
      b.dimensions.map((d) => [d.score, d.sufficient, d.paused]),
    );
    assert.ok(a.dimensions.every((d) => !d.paused));
  });

  it("口径未暂停：没有记录时写门槛进度，不标 paused", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW, ACTIVE);
    assert.equal(dim(s, "stability").paused, false);
    assert.match(dim(s, "stability").completeness, /0\/6/);
  });

  it("性价比与编辑评估维度永远不标 paused", () => {
    const s = computeBrandScore(brand(), [], [], [], NOW, PAUSED);
    for (const key of ["value", "clients", "support"]) assert.equal(dim(s, key).paused, false);
  });

  it("不传口径时使用 lib/scoring.ts 里的 FIELD_TEST_POLICY", () => {
    const s = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW);
    assert.equal(dim(s, "stability").paused, FIELD_TEST_POLICY.paused);
    if (FIELD_TEST_POLICY.paused) assert.equal(dim(s, "stability").completeness, FIELD_TEST_POLICY.completeness);
  });

  it("口径文案与两个实测维度的定义自洽", () => {
    assert.deepEqual([...FIELD_TEST_DIMENSIONS], ["stability", "speed"]);
    assert.ok(FIELD_TEST_POLICY.completeness.startsWith(FIELD_TEST_POLICY.statement));
  });

  it("本站只要为这个品牌做过别的实测，就不写口径、照旧写门槛进度（与状态行同一个条件）", () => {
    const none = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW, PAUSED, 0);
    const some = computeBrandScore(brand({ assessments }), [plan], [], [plan], NOW, PAUSED, 1);
    assert.equal(dim(none, "stability").paused, true);
    assert.equal(dim(some, "stability").paused, false);
    assert.match(dim(some, "stability").completeness, /0\/6/);
    // 这个计数只影响说法，不产生分数
    assert.equal(dim(some, "stability").score, null);
    assert.equal(some.overall, null);
  });
});

describe("计分公式、权重与门槛没有因为口径而改动（固定值对照）", () => {
  it("权重与门槛逐项等于评分模型 v1 公布的数值", () => {
    assert.deepEqual({ ...SCORE_WEIGHTS }, { stability: 0.25, speed: 0.25, value: 0.2, clients: 0.15, support: 0.15 });
    assert.deepEqual(JSON.parse(JSON.stringify(SCORE_REQUIREMENTS)), {
      stability: { minPeakTests: 6, minRegions: 2, windowDays: 90 },
      speed: { minTests: 6, minRegions: 2, windowDays: 90 },
      value: { minVerifiedPlans: 1 },
      clients: { requiresAssessment: true },
      support: { requiresAssessment: true },
    });
  });

  it("同一组固定输入算出的各维度分与综合分不变", () => {
    // 6 条晚高峰 + 3 条非高峰；丢包 0、抖动 5 ms、延迟 50 ms；评估 80 / 70；套餐等于市场中位数
    const s = computeBrandScore(brand({ assessments }), [plan], fullTests, [plan], NOW);
    const score = (key: string) => s.dimensions.find((d) => d.dimension === key)!.score;
    // 稳定性：丢包分 100、抖动分 90、晚高峰保留率 (178.33 ÷ 223.33) ÷ 0.9 ≈ 88.7 → 平均 93
    assert.equal(score("stability"), 93);
    // 速度：下载 (193.33 ÷ 300) ≈ 64.4、延迟 100 − (50 − 40) ÷ 260 × 100 ≈ 96.2 → 平均 80
    assert.equal(score("speed"), 80);
    assert.equal(score("value"), 60);
    assert.equal(score("clients"), 80);
    assert.equal(score("support"), 70);
    // 93×0.25 + 80×0.25 + 60×0.2 + 80×0.15 + 70×0.15 = 77.75 → 78
    assert.equal(s.overall, 78);
  });
});
