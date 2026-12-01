import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatSpeed,
  isUnlocked,
  roundHalfUp,
  stat,
  summarizeBatchByRegion,
  summarizeLatencyByRegion,
  summarizeUnlockByRegion,
  toMbps,
} from "../lib/field-tests";
import { fieldTestSchema } from "../lib/schemas";

describe("stat", () => {
  it("奇数个读数取中间值，偶数个取中间两个的平均", () => {
    assert.deepEqual(stat([203, 391, 152, 193, 189]), { count: 5, median: 193, min: 152, max: 391 });
    assert.deepEqual(stat([10, 20, 30, 40]), { count: 4, median: 25, min: 10, max: 40 });
  });

  it("忽略空读数；一个读数都没有时返回 null", () => {
    assert.deepEqual(stat([null, 5, undefined]), { count: 1, median: 5, min: 5, max: 5 });
    assert.equal(stat([null, undefined]), null);
    assert.equal(stat([]), null);
  });
});

describe("summarizeBatchByRegion", () => {
  const nodes = [
    { region: "US" as const, name: "美国 01", tlsRttMs: 245, httpsMs: 1000, avgSpeed: 13.89, maxSpeed: 32 },
    { region: "HK" as const, name: "香港 01", tlsRttMs: 100, httpsMs: 500, avgSpeed: 500, maxSpeed: 600 },
    { region: "HK" as const, name: "香港 02", tlsRttMs: 120, httpsMs: 520, avgSpeed: 540, maxSpeed: 610 },
    { region: "JP" as const, name: "日本 01", tlsRttMs: null, httpsMs: null, avgSpeed: 0, maxSpeed: 0 },
    { region: "JP" as const, name: "日本 02", tlsRttMs: 140, httpsMs: 700, avgSpeed: 0.008, maxSpeed: 0.08 },
  ];

  it("按站内统一的地区顺序输出：香港、日本、美国", () => {
    assert.deepEqual(
      summarizeBatchByRegion({ nodes }).map((r) => r.region),
      ["HK", "JP", "US"],
    );
  });

  it("中位数与范围只统计有读数的节点，并单独数出速度为 0 的节点", () => {
    const [hk, jp] = summarizeBatchByRegion({ nodes });
    assert.equal(hk.nodes, 2);
    assert.deepEqual(hk.avgSpeed, { count: 2, median: 520, min: 500, max: 540 });
    assert.deepEqual(hk.tlsRtt, { count: 2, median: 110, min: 100, max: 120 });
    assert.equal(hk.noSpeed, 0);
    assert.equal(jp.noSpeed, 1);
    assert.deepEqual(jp.tlsRtt, { count: 1, median: 140, min: 140, max: 140 });
    // 速度为 0 的节点不进入速度统计；KB 级的读数不被四舍五入抹掉
    assert.deepEqual(jp.avgSpeed, { count: 1, median: 0.008, min: 0.008, max: 0.008 });
  });
});

describe("summarizeLatencyByRegion", () => {
  it("超时节点不进入中位数，单独计数", () => {
    const rows = summarizeLatencyByRegion({
      nodes: [
        { region: "HK", name: "香港01", latencyMs: 62 },
        { region: "HK", name: "香港02", latencyMs: null },
        { region: "HK", name: "香港03", latencyMs: 80 },
      ],
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].nodes, 3);
    assert.equal(rows[0].noReading, 1);
    assert.deepEqual(rows[0].latency, { count: 2, median: 71, min: 62, max: 80 });
  });
});

describe("解锁检测汇总", () => {
  it("只有以“解锁”开头的结果算解锁", () => {
    assert.equal(isUnlocked("解锁(HK)"), true);
    assert.equal(isUnlocked("解锁"), true);
    assert.equal(isUnlocked("失败"), false);
    assert.equal(isUnlocked("N/A"), false);
    assert.equal(isUnlocked("仅应用(GB)"), false);
  });

  it("按地区数出每项服务的解锁节点数", () => {
    const rows = summarizeUnlockByRegion({
      services: ["YouTube", "Netflix"],
      nodes: [
        { region: "HK", name: "香港01", results: ["解锁(DE)", "N/A"] },
        { region: "HK", name: "香港02", results: ["解锁(DE)", "解锁(DE)"] },
        { region: "TW", name: "台湾01", results: ["解锁(TW)", "失败"] },
      ],
    });
    assert.deepEqual(rows, [
      { region: "HK", nodes: 2, unlocked: [2, 1] },
      { region: "TW", nodes: 1, unlocked: [1, 0] },
    ]);
  });
});

describe("速度单位", () => {
  it("1 MB/s 等于 8 Mbps；Mbps 原样返回", () => {
    assert.equal(toMbps(540.28, "MB/s"), 4322.24);
    assert.equal(toMbps(115.27, "Mbps"), 115.27);
  });

  it("很小的 MB/s 读数用 KB/s 显示，0 与空读数各有说明", () => {
    assert.equal(formatSpeed(550.88, "MB/s"), "550.88 MB/s");
    assert.equal(formatSpeed(0.0096, "MB/s"), "9.60 KB/s");
    assert.equal(formatSpeed(0, "MB/s"), "0.00 MB/s");
    assert.equal(formatSpeed(null, "MB/s"), "无读数");
    assert.equal(formatSpeed(115.27, "Mbps"), "115.27 Mbps");
  });

  it("按十进制写法四舍五入：两个读数的中位数正好落在 5 上时进位（审计 CE-05，toFixed 会舍掉）", () => {
    // 这几个数都是 data/field-tests.json 里真实出现过的地区中位数
    assert.equal(formatSpeed(11.135, "MB/s"), "11.14 MB/s");
    assert.equal(formatSpeed(49.805, "MB/s"), "49.81 MB/s");
    assert.equal(formatSpeed(541.925, "MB/s"), "541.93 MB/s");
    assert.equal(formatSpeed(205.085, "MB/s"), "205.09 MB/s");
    assert.equal(formatSpeed(13.045, "MB/s"), "13.05 MB/s");
    // KB/s 换算后同样按十进制舍入
    assert.equal(formatSpeed(0.00184, "MB/s"), "1.84 KB/s");
    assert.equal(roundHalfUp(0.00184 * 1000, 2), 1.84);
  });

  it("roundHalfUp：整数、很小的数与已经够短的数不变形", () => {
    assert.equal(roundHalfUp(12, 2), 12);
    assert.equal(roundHalfUp(0.1, 2), 0.1);
    assert.equal(roundHalfUp(1e-7, 2), 0);
    assert.equal(roundHalfUp(246.5, 1), 246.5);
    assert.equal(roundHalfUp(5.3209, 2), 5.32);
    assert.equal(roundHalfUp(1.005, 2), 1.01);
  });
});

describe("fieldTestSchema", () => {
  const base = {
    id: "ft-test",
    brandId: "brand",
    kind: "node_latency",
    conductedBy: "site",
    testedAt: "2026-11-13T21:00:00+08:00",
    testTool: "客户端内置延迟测试",
    testNetwork: "测试网络",
    evidence: [{ type: "screenshot", path: null, note: null }],
    nodes: [{ region: "HK", name: "香港01", latencyMs: 62 }],
    status: "published",
  };

  it("信息齐全的公开记录通过校验", () => {
    assert.equal(fieldTestSchema.safeParse(base).success, true);
  });

  it("公开记录缺少测试时间、测试网络或凭证时不通过；草稿可以缺", () => {
    assert.equal(fieldTestSchema.safeParse({ ...base, testedAt: null }).success, false);
    assert.equal(fieldTestSchema.safeParse({ ...base, testNetwork: null }).success, false);
    assert.equal(fieldTestSchema.safeParse({ ...base, evidence: [] }).success, false);
    assert.equal(fieldTestSchema.safeParse({ ...base, testedAt: null, testNetwork: null, evidence: [], status: "draft" }).success, true);
  });

  it("必须写明测试方", () => {
    const rest: Record<string, unknown> = { ...base };
    delete rest.conductedBy;
    assert.equal(fieldTestSchema.safeParse(rest).success, false);
  });

  it("解锁检测每个节点的结果数量要与服务数量一致", () => {
    const unlock = {
      ...base,
      kind: "node_unlock",
      services: ["YouTube", "Netflix"],
      nodes: [{ region: "HK", name: "香港01", results: ["解锁(HK)"] }],
    };
    assert.equal(fieldTestSchema.safeParse(unlock).success, false);
    unlock.nodes[0].results.push("解锁(HK)");
    assert.equal(fieldTestSchema.safeParse(unlock).success, true);
  });
});
