import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { summarizeBatchByRegion, toMbps } from "../lib/field-tests";
import { MAJOR_REGIONS } from "../lib/regions";
import {
  brandsWithSiteTests,
  buildExternalBatchSummaries,
  buildRegionOverview,
  buildTrend,
  isPeakHourBeijing,
  type RegionOverview,
} from "../lib/speed-center";
import type { FieldTest, NodeBatchReading, NodeBatchTest, RegionCode } from "../lib/types";
import type { SpeedTestView } from "../lib/view-models";

const ALPHA = { id: "alpha", name: "测试品牌甲", slug: "alpha" };
const BETA = { id: "beta", name: "测试品牌乙", slug: "beta-slug" };

/** 品牌 beta 在测速记录视图里的三个字段 */
const OF_BETA = { brandId: "beta", brandName: "测试品牌乙", brandSlug: "beta-slug" };

/** 默认是品牌 alpha 在香港的一条晚高峰记录，各项读数都为空 */
function view(over: Partial<SpeedTestView> & Pick<SpeedTestView, "id">): SpeedTestView {
  return {
    slug: over.id,
    brandId: "alpha",
    brandName: "测试品牌甲",
    brandSlug: "alpha",
    region: "HK",
    nodeName: null,
    testedAt: "2026-11-10T21:00:00+08:00",
    timeOfDay: "peak",
    latencyMs: null,
    jitterMs: null,
    downloadMbps: null,
    uploadMbps: null,
    packetLossPct: null,
    testNetwork: "测试网络",
    testTool: "测试工具",
    clientApp: null,
    protocol: null,
    testLocation: null,
    isp: null,
    sampleCount: null,
    evidenceCount: 1,
    isExample: false,
    ...over,
  };
}

function reading(region: RegionCode, name: string, avgSpeed: number | null, over: Partial<NodeBatchReading> = {}): NodeBatchReading {
  return { region, name, tlsRttMs: null, httpsMs: null, avgSpeed, maxSpeed: avgSpeed, ...over };
}

/** 默认是品牌 alpha 的一条已公开、品牌方提供的批量测速，速度单位 MB/s */
function batch(over: Partial<NodeBatchTest> & Pick<NodeBatchTest, "id">): NodeBatchTest {
  return {
    brandId: "alpha",
    kind: "node_batch",
    conductedBy: "brand",
    testedAt: "2026-07-18T21:40:48+08:00",
    testTool: "测试工具",
    testNetwork: "测试线路",
    evidence: [{ type: "screenshot" }],
    status: "published",
    speedUnit: "MB/s",
    nodes: [reading("HK", "香港 01", 10)],
    ...over,
  };
}

function overviewOf(rows: RegionOverview[], region: RegionCode): RegionOverview {
  const found = rows.find((r) => r.region === region);
  if (!found) throw new Error(`缺少地区 ${region}`);
  return found;
}

const EMPTY_STATS = {
  tests: 0,
  brands: 0,
  peakTests: 0,
  latestAt: null,
  medianLatencyMs: null,
  medianJitterMs: null,
  medianPacketLossPct: null,
  medianDownloadMbps: null,
  medianUploadMbps: null,
};

describe("buildRegionOverview", () => {
  it("没有任何记录时仍返回七个主要地区：数量为 0，时间与各项读数是 null，不是 0", () => {
    const rows = buildRegionOverview([]);
    assert.deepEqual(
      rows.map((r) => [r.region, r.label]),
      [
        ["HK", "香港"],
        ["JP", "日本"],
        ["SG", "新加坡"],
        ["TW", "台湾"],
        ["US", "美国"],
        ["KR", "韩国"],
        ["EU", "欧洲"],
      ],
    );
    assert.deepEqual(
      rows.map((r) => r.region),
      MAJOR_REGIONS.map((r) => r.code),
    );
    for (const r of rows) {
      assert.deepEqual(r, { region: r.region, label: r.label, ...EMPTY_STATS });
      for (const v of [r.latestAt, r.medianLatencyMs, r.medianJitterMs, r.medianPacketLossPct, r.medianDownloadMbps, r.medianUploadMbps]) {
        assert.strictEqual(v, null);
      }
    }
  });

  it("只有部分地区有记录时，其余地区保持空白，行数与顺序不变", () => {
    const rows = buildRegionOverview([view({ id: "sg-1", region: "SG", latencyMs: 70, downloadMbps: 50 })]);
    assert.equal(rows.length, 7);
    assert.deepEqual(overviewOf(rows, "SG"), {
      region: "SG",
      label: "新加坡",
      tests: 1,
      brands: 1,
      peakTests: 1,
      latestAt: "2026-11-10T21:00:00+08:00",
      medianLatencyMs: 70,
      medianJitterMs: null,
      medianPacketLossPct: null,
      medianDownloadMbps: 50,
      medianUploadMbps: null,
    });
    for (const r of rows.filter((x) => x.region !== "SG")) {
      assert.deepEqual(r, { region: r.region, label: r.label, ...EMPTY_STATS });
    }
  });

  it("中位数只统计有读数的记录；某一项全部缺失时该项为 null", () => {
    const rows = buildRegionOverview([
      view({ id: "hk-1", latencyMs: 60, jitterMs: 4, packetLossPct: 0, downloadMbps: 80, uploadMbps: 20 }),
      view({ id: "hk-2", latencyMs: 100, downloadMbps: 40 }),
      view({ id: "hk-3", jitterMs: 10, packetLossPct: 0 }),
      view({ id: "hk-4", latencyMs: 80, packetLossPct: 1, downloadMbps: 60 }),
      view({ id: "jp-1", region: "JP" }),
    ]);
    const hk = overviewOf(rows, "HK");
    assert.equal(hk.tests, 4);
    assert.equal(hk.medianLatencyMs, 80); // 60、80、100，缺失的那条不参与
    assert.equal(hk.medianJitterMs, 7); // 4 与 10 的平均
    assert.equal(hk.medianDownloadMbps, 60); // 40、60、80
    assert.equal(hk.medianUploadMbps, 20); // 只有一条有读数
    // 有记录但没有任何读数：数量照实算，读数仍是 null
    assert.deepEqual(overviewOf(rows, "JP"), { region: "JP", label: "日本", ...EMPTY_STATS, tests: 1, brands: 1, peakTests: 1, latestAt: "2026-11-10T21:00:00+08:00" });
  });

  it("实测到的 0 是读数，照常参与；缺失才是 null", () => {
    const rows = buildRegionOverview([
      view({ id: "hk-1", packetLossPct: 0 }),
      view({ id: "hk-2", packetLossPct: 0 }),
      view({ id: "hk-3", packetLossPct: 1 }),
      view({ id: "tw-1", region: "TW", packetLossPct: null }),
    ]);
    assert.strictEqual(overviewOf(rows, "HK").medianPacketLossPct, 0);
    assert.strictEqual(overviewOf(rows, "TW").medianPacketLossPct, null);
  });

  it("统计品牌数与晚高峰记录数", () => {
    const rows = buildRegionOverview([
      view({ id: "a-1", timeOfDay: "peak" }),
      view({ id: "a-2", timeOfDay: "off_peak" }),
      view({ id: "b-1", ...OF_BETA, timeOfDay: "peak" }),
      view({ id: "b-2", ...OF_BETA, timeOfDay: "other" }),
      view({ id: "a-us", region: "US", timeOfDay: "off_peak" }),
    ]);
    const hk = overviewOf(rows, "HK");
    assert.deepEqual([hk.tests, hk.brands, hk.peakTests], [4, 2, 2]);
    const us = overviewOf(rows, "US");
    assert.deepEqual([us.tests, us.brands, us.peakTests], [1, 1, 0]);
  });

  it("最近一次测试按实际时刻比较，返回记录里原样的时间", () => {
    const rows = buildRegionOverview([
      view({ id: "hk-1", testedAt: "2026-11-09T23:00:00+08:00" }),
      view({ id: "hk-2", testedAt: "2026-11-10T21:00:00+08:00" }),
      // 13:30 UTC 是北京时间 21:30，比上一条晚；按字符串比较会选错
      view({ id: "hk-3", testedAt: "2026-11-10T13:30:00Z" }),
    ]);
    assert.equal(overviewOf(rows, "HK").latestAt, "2026-11-10T13:30:00Z");
  });

  it("没写时区的时间按北京时间比较；时间无法识别的记录不参与比较，但照常计数", () => {
    const rows = buildRegionOverview([
      view({ id: "hk-1", testedAt: "2026-11-10T21:00" }),
      view({ id: "hk-2", testedAt: "2026-11-10T13:30:00Z" }),
      view({ id: "hk-3", testedAt: "时间待补充", latencyMs: 90 }),
      view({ id: "kr-1", region: "KR", testedAt: "时间待补充" }),
    ]);
    const hk = overviewOf(rows, "HK");
    assert.equal(hk.latestAt, "2026-11-10T13:30:00Z");
    assert.equal(hk.tests, 3);
    assert.equal(hk.medianLatencyMs, 90);
    assert.deepEqual([overviewOf(rows, "KR").tests, overviewOf(rows, "KR").latestAt], [1, null]);
  });

  it("主要地区以外的记录不计入任何一行", () => {
    const rows = buildRegionOverview([view({ id: "my-1", region: "MY", latencyMs: 90 }), view({ id: "tr-1", region: "TR", downloadMbps: 30 })]);
    assert.equal(rows.length, 7);
    for (const r of rows) assert.deepEqual(r, { region: r.region, label: r.label, ...EMPTY_STATS });
  });
});

describe("isPeakHourBeijing", () => {
  it("北京时间 20、21、22 点算晚高峰", () => {
    assert.equal(isPeakHourBeijing("2026-07-18T21:40:48+08:00"), true);
    assert.equal(isPeakHourBeijing("2026-04-04T12:55:02+08:00"), false);
    assert.equal(isPeakHourBeijing("2026-07-18T19:59:59+08:00"), false);
    assert.equal(isPeakHourBeijing("2026-07-18T20:00:00+08:00"), true);
    assert.equal(isPeakHourBeijing("2026-07-18T22:59:59+08:00"), true);
    assert.equal(isPeakHourBeijing("2026-07-18T23:00:00+08:00"), false);
    assert.equal(isPeakHourBeijing("2026-07-18T01:14:26+08:00"), false);
  });

  it("按 UTC 或其他时区写的时间先换成北京时间", () => {
    assert.equal(isPeakHourBeijing("2026-07-18T13:10:00Z"), true); // 北京时间 21:10
    assert.equal(isPeakHourBeijing("2026-07-18T12:00Z"), true); // 20:00
    assert.equal(isPeakHourBeijing("2026-07-18T11:59:59.999Z"), false); // 19:59
    assert.equal(isPeakHourBeijing("2026-07-18T14:59:59Z"), true); // 22:59
    assert.equal(isPeakHourBeijing("2026-07-18T15:00:00Z"), false); // 23:00
    assert.equal(isPeakHourBeijing("2026-07-18T21:10:00Z"), false); // 次日 05:10
    assert.equal(isPeakHourBeijing("2026-07-18T08:30:00-04:00"), true); // 20:30
    assert.equal(isPeakHourBeijing("2026-07-18T21:30:00+09:00"), true); // 20:30
    assert.equal(isPeakHourBeijing("2026-07-18T20:30:00+09:00"), false); // 19:30
    assert.equal(isPeakHourBeijing("2026-07-18T18:00:00+05:30"), true); // 20:30
  });

  it("没写时区的时间按北京时间理解", () => {
    assert.equal(isPeakHourBeijing("2026-07-18T21:40"), true);
    assert.equal(isPeakHourBeijing("2026-07-18T21:40:48"), true);
    assert.equal(isPeakHourBeijing("2026-07-18T12:55"), false);
    assert.equal(isPeakHourBeijing("2026-07-18T23:00:00"), false);
  });

  it("只有日期、没有时间，或时间无法识别的，都不算晚高峰", () => {
    assert.equal(isPeakHourBeijing("2026-07-18"), false);
    assert.equal(isPeakHourBeijing(""), false);
    assert.equal(isPeakHourBeijing("时间待补充"), false);
    assert.equal(isPeakHourBeijing("2026-07-18T25:00:00+08:00"), false);
  });
});

describe("buildExternalBatchSummaries", () => {
  it("带出记录与品牌的基本信息，URL 片段是去掉 ft- 前缀的记录 ID", () => {
    const test = batch({
      id: "ft-alpha-node-batch-2026-07-18",
      protocol: "VLESS",
      threads: 32,
      nodes: [reading("HK", "香港 01", 10), reading("HK", "香港 02", 20), reading("JP", "日本 01", 30)],
    });
    const summaries = buildExternalBatchSummaries([test], [ALPHA]);
    assert.equal(summaries.length, 1);
    const { regions, ...meta } = summaries[0];
    assert.deepEqual(meta, {
      testId: "ft-alpha-node-batch-2026-07-18",
      slug: "alpha-node-batch-2026-07-18",
      brandId: "alpha",
      brandName: "测试品牌甲",
      brandSlug: "alpha",
      conductedBy: "brand",
      testedAt: "2026-07-18T21:40:48+08:00",
      testNetwork: "测试线路",
      testTool: "测试工具",
      protocol: "VLESS",
      nodeCount: 3,
      speedUnit: "MB/s",
      threads: 32,
      isPeakHour: true,
    });
    assert.deepEqual(
      regions.map((r) => r.region),
      ["HK", "JP"],
    );
  });

  it("协议与线程数没写时为 null", () => {
    const summaries = buildExternalBatchSummaries([batch({ id: "ft-omitted" }), batch({ id: "ft-nulls", protocol: null, threads: null })], [ALPHA]);
    assert.deepEqual(
      summaries.map((s) => [s.testId, s.protocol, s.threads]),
      [
        ["ft-omitted", null, null],
        ["ft-nulls", null, null],
      ],
    );
  });

  it("MB/s 换算成 Mbps；速度为 0 或没有读数的节点单独计数，不进入中位数与范围", () => {
    const test = batch({
      id: "ft-stats",
      nodes: [
        reading("US", "美国 01", 5, { tlsRttMs: 240, httpsMs: 900 }),
        reading("HK", "香港 01", 10, { tlsRttMs: 100, httpsMs: 400 }),
        reading("HK", "香港 02", 30, { tlsRttMs: 120, httpsMs: 500 }),
        reading("HK", "香港 03", 0, { tlsRttMs: 140 }),
        reading("HK", "香港 04", null),
        reading("JP", "日本 01", 0),
        reading("JP", "日本 02", null),
      ],
    });
    const [summary] = buildExternalBatchSummaries([test], [ALPHA]);
    assert.equal(summary.nodeCount, 7);
    assert.equal(summary.speedUnit, "MB/s");
    assert.deepEqual(summary.regions, [
      // 测出速度的是 10 与 30 MB/s：中位数 20 MB/s，即 160 Mbps；延迟统计该地区全部有读数的节点
      { region: "HK", label: "香港", nodes: 4, noSpeed: 2, medianDownMbps: 160, minDownMbps: 80, maxDownMbps: 240, medianTlsRttMs: 120, medianHttpsMs: 450 },
      // 一个测出速度的节点都没有：速度统计是 null，不是 0
      { region: "JP", label: "日本", nodes: 2, noSpeed: 2, medianDownMbps: null, minDownMbps: null, maxDownMbps: null, medianTlsRttMs: null, medianHttpsMs: null },
      { region: "US", label: "美国", nodes: 1, noSpeed: 0, medianDownMbps: 40, minDownMbps: 40, maxDownMbps: 40, medianTlsRttMs: 240, medianHttpsMs: 900 },
    ]);
  });

  it("很小但不为 0 的读数算测出了速度", () => {
    const [summary] = buildExternalBatchSummaries([batch({ id: "ft-tiny", nodes: [reading("HK", "香港 01", 0.008), reading("HK", "香港 02", 0)] })], [ALPHA]);
    assert.deepEqual([summary.regions[0].noSpeed, summary.regions[0].medianDownMbps], [1, 0.06]);
  });

  it("已经是 Mbps 的读数原样使用", () => {
    const test = batch({ id: "ft-mbps", speedUnit: "Mbps", nodes: [reading("SG", "新加坡 01", 115.27), reading("SG", "新加坡 02", 84.5), reading("SG", "新加坡 03", 300)] });
    const [summary] = buildExternalBatchSummaries([test], [ALPHA]);
    assert.equal(summary.speedUnit, "Mbps");
    assert.deepEqual(
      [summary.regions[0].medianDownMbps, summary.regions[0].minDownMbps, summary.regions[0].maxDownMbps],
      [115.27, 84.5, 300],
    );
  });

  it("与品牌页上同一条记录的换算结果一致：先按原单位取中位数，再换算", () => {
    const test = batch({ id: "ft-decimals", nodes: [reading("HK", "香港 01", 1.111), reading("HK", "香港 02", 2.222), reading("TW", "台湾 01", 540.28)] });
    const [summary] = buildExternalBatchSummaries([test], [ALPHA]);
    const byRegion = summarizeBatchByRegion(test);
    summary.regions.forEach((r, i) => {
      const speed = byRegion[i].avgSpeed;
      assert.ok(speed);
      assert.equal(r.region, byRegion[i].region);
      assert.equal(r.medianDownMbps, toMbps(speed.median, "MB/s"));
      assert.equal(r.minDownMbps, toMbps(speed.min, "MB/s"));
      assert.equal(r.maxDownMbps, toMbps(speed.max, "MB/s"));
    });
    assert.deepEqual([summary.regions[0].medianDownMbps, summary.regions[0].minDownMbps, summary.regions[0].maxDownMbps], [13.33, 8.89, 17.78]);
    assert.equal(summary.regions[1].medianDownMbps, 4322.24);
  });

  it("地区按站内统一的顺序排列，只含这次测试里出现的地区", () => {
    const test = batch({ id: "ft-order", nodes: [reading("MY", "马来西亚 01", 5), reading("EU", "德国 01", 6), reading("TW", "台湾 01", 7), reading("HK", "香港 01", 8)] });
    const [summary] = buildExternalBatchSummaries([test], [ALPHA]);
    assert.deepEqual(
      summary.regions.map((r) => [r.region, r.label]),
      [
        ["HK", "香港"],
        ["TW", "台湾"],
        ["EU", "欧洲"],
        ["MY", "马来西亚"],
      ],
    );
  });

  it("本站实测、草稿、已归档、缺测试时间或测试网络的记录，以及其他类型的记录都不进入摘要", () => {
    const shared = { brandId: "alpha", conductedBy: "brand" as const, testedAt: "2026-07-18T21:40:48+08:00", testTool: "测试工具", testNetwork: "测试线路", evidence: [{ type: "screenshot" as const }], status: "published" as const };
    const skipped: FieldTest[] = [
      batch({ id: "ft-site", conductedBy: "site" }),
      batch({ id: "ft-draft", status: "draft" }),
      batch({ id: "ft-archived", status: "archived" }),
      batch({ id: "ft-no-time", testedAt: null }),
      batch({ id: "ft-no-network", testNetwork: null }),
      batch({ id: "ft-blank-network", testNetwork: " " }),
      batch({ id: "ft-site-draft", conductedBy: "site", status: "draft", testedAt: null, testNetwork: null }),
      { ...shared, id: "ft-unlock", kind: "node_unlock", services: ["Netflix"], nodes: [{ region: "HK", name: "香港 01", results: ["解锁(HK)"] }] },
      { ...shared, id: "ft-latency", kind: "node_latency", nodes: [{ region: "HK", name: "香港 01", latencyMs: 50 }] },
      { ...shared, id: "ft-connectivity", kind: "connectivity", services: [{ name: "ChatGPT", category: "ai", reachable: true, latencyMs: 80 }] },
    ];
    assert.deepEqual(buildExternalBatchSummaries(skipped, [ALPHA]), []);
    // 混在其中的一条有效记录照常带出
    assert.deepEqual(
      buildExternalBatchSummaries([...skipped, batch({ id: "ft-valid" })], [ALPHA]).map((s) => s.testId),
      ["ft-valid"],
    );
  });

  it("第三方提供的记录也进入摘要，并保留测试方", () => {
    const summaries = buildExternalBatchSummaries([batch({ id: "ft-third", conductedBy: "third_party" }), batch({ id: "ft-brand" })], [ALPHA]);
    assert.deepEqual(
      summaries.map((s) => [s.testId, s.conductedBy]),
      [
        ["ft-third", "third_party"],
        ["ft-brand", "brand"],
      ],
    );
  });

  it("品牌不在名单里的记录不进入摘要；名单为空时没有摘要", () => {
    const tests = [batch({ id: "ft-alpha" }), batch({ id: "ft-gamma", brandId: "gamma" })];
    assert.deepEqual(
      buildExternalBatchSummaries(tests, [ALPHA, BETA]).map((s) => s.testId),
      ["ft-alpha"],
    );
    assert.deepEqual(buildExternalBatchSummaries(tests, []), []);
    assert.deepEqual(buildExternalBatchSummaries([], [ALPHA, BETA]), []);
  });

  it("先按品牌名单的顺序，同一品牌内从新到旧，先后按实际时刻比较", () => {
    const tests = [
      batch({ id: "ft-alpha-oldest", testedAt: "2026-07-16T01:14:26+08:00" }),
      batch({ id: "ft-beta-only", brandId: "beta", testedAt: "2026-09-23T15:13:41+08:00" }),
      batch({ id: "ft-alpha-middle", testedAt: "2026-07-18T23:30:00+08:00" }),
      // 16:00 UTC 是北京时间 7 月 19 日 00:00，比 23:30 那条晚；按字符串比较会排错
      batch({ id: "ft-alpha-newest", testedAt: "2026-07-18T16:00:00Z" }),
    ];
    assert.deepEqual(
      buildExternalBatchSummaries(tests, [BETA, ALPHA]).map((s) => [s.testId, s.brandName, s.brandSlug]),
      [
        ["ft-beta-only", "测试品牌乙", "beta-slug"],
        ["ft-alpha-newest", "测试品牌甲", "alpha"],
        ["ft-alpha-middle", "测试品牌甲", "alpha"],
        ["ft-alpha-oldest", "测试品牌甲", "alpha"],
      ],
    );
    assert.deepEqual(
      buildExternalBatchSummaries(tests, [ALPHA, BETA]).map((s) => s.testId),
      ["ft-alpha-newest", "ft-alpha-middle", "ft-alpha-oldest", "ft-beta-only"],
    );
  });

  it("名单里重复出现的品牌不会让记录列出两遍", () => {
    assert.equal(buildExternalBatchSummaries([batch({ id: "ft-once" })], [ALPHA, BETA, ALPHA]).length, 1);
  });

  it("isPeakHour 按北京时间判断", () => {
    const tests = [
      batch({ id: "ft-peak", testedAt: "2026-07-18T21:40:48+08:00" }),
      batch({ id: "ft-noon", testedAt: "2026-04-04T12:55:02+08:00" }),
      batch({ id: "ft-utc-peak", testedAt: "2026-07-18T13:10:00Z" }),
    ];
    const peak = new Map(buildExternalBatchSummaries(tests, [ALPHA]).map((s) => [s.testId, s.isPeakHour]));
    assert.deepEqual([peak.get("ft-peak"), peak.get("ft-noon"), peak.get("ft-utc-peak")], [true, false, true]);
  });

  it("不修改传入的记录", () => {
    const tests = [batch({ id: "ft-b", testedAt: "2026-07-16T01:14:26+08:00" }), batch({ id: "ft-a", testedAt: "2026-07-19T18:38:20+08:00" })];
    const snapshot = structuredClone(tests);
    buildExternalBatchSummaries(tests, [ALPHA]);
    assert.deepEqual(tests, snapshot);
  });
});

describe("buildTrend", () => {
  const tests = [
    view({ id: "a3", testedAt: "2026-11-12T21:00:00+08:00", downloadMbps: 70 }),
    view({ id: "a1", testedAt: "2026-11-01T21:00:00+08:00", latencyMs: 60, timeOfDay: "off_peak" }),
    view({ id: "b1", ...OF_BETA, testedAt: "2026-11-02T21:00:00+08:00" }),
    view({ id: "a2", testedAt: "2026-11-05T13:30:00Z", region: "JP" }),
    // 14:00 UTC 是北京时间 22:00，比 a3 晚；按字符串比较会排到 a3 前面
    view({ id: "a4", testedAt: "2026-11-12T14:00:00Z" }),
  ];

  it("只取这个品牌的记录，按时间从旧到新", () => {
    assert.deepEqual(
      buildTrend(tests, "alpha").map((p) => p.id),
      ["a1", "a2", "a3", "a4"],
    );
    assert.deepEqual(
      buildTrend(tests, "beta").map((p) => p.id),
      ["b1"],
    );
    assert.deepEqual(buildTrend(tests, "gamma"), []);
    assert.deepEqual(buildTrend([], "alpha"), []);
  });

  it("可以只看一个地区", () => {
    assert.deepEqual(
      buildTrend(tests, "alpha", "HK").map((p) => p.id),
      ["a1", "a3", "a4"],
    );
    assert.deepEqual(
      buildTrend(tests, "alpha", "JP").map((p) => p.id),
      ["a2"],
    );
    assert.deepEqual(buildTrend(tests, "alpha", "US"), []);
  });

  it("每个点带出记录原样的读数，缺失的保持 null，不补成 0", () => {
    const [first, , third] = buildTrend(tests, "alpha");
    assert.deepEqual(first, {
      id: "a1",
      slug: "a1",
      testedAt: "2026-11-01T21:00:00+08:00",
      region: "HK",
      timeOfDay: "off_peak",
      latencyMs: 60,
      jitterMs: null,
      packetLossPct: null,
      downloadMbps: null,
      uploadMbps: null,
    });
    assert.deepEqual(
      [third.id, third.timeOfDay, third.latencyMs, third.downloadMbps],
      ["a3", "peak", null, 70],
    );
  });

  it("时间相同的保持传入顺序；时间无法识别的记录不进入序列", () => {
    const same = [
      view({ id: "x2", testedAt: "2026-11-10T21:00:00+08:00" }),
      view({ id: "x-bad", testedAt: "时间待补充" }),
      view({ id: "x3", testedAt: "2026-11-10T13:00:00Z" }),
      view({ id: "x1", testedAt: "2026-11-09T21:00:00+08:00" }),
    ];
    assert.deepEqual(
      buildTrend(same, "alpha").map((p) => p.id),
      ["x1", "x2", "x3"],
    );
  });

  it("不修改传入的数组", () => {
    const snapshot = structuredClone(tests);
    buildTrend(tests, "alpha");
    assert.deepEqual(tests, snapshot);
  });
});

describe("brandsWithSiteTests", () => {
  it("按第一次出现的顺序列出品牌，带出记录数与涉及的地区", () => {
    const tests = [
      view({ id: "b1", ...OF_BETA, region: "HK" }),
      view({ id: "a1", region: "US" }),
      view({ id: "a2", region: "HK" }),
      view({ id: "b2", ...OF_BETA, region: "HK" }),
      view({ id: "a3", region: "JP" }),
      view({ id: "a4", region: "US" }),
    ];
    assert.deepEqual(brandsWithSiteTests(tests), [
      { brandId: "beta", brandName: "测试品牌乙", brandSlug: "beta-slug", count: 2, regions: ["HK"] },
      // 地区按站内统一的顺序，不按出现顺序
      { brandId: "alpha", brandName: "测试品牌甲", brandSlug: "alpha", count: 4, regions: ["HK", "JP", "US"] },
    ]);
  });

  it("没有记录时返回空数组", () => {
    assert.deepEqual(brandsWithSiteTests([]), []);
  });
});
