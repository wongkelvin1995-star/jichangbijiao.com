/**
 * 测速记录导入适配器的单元测试（纯转换逻辑，不碰任何数据文件）。
 * 运行：npx tsx --test tests/speedtests-import.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildSpeedTests,
  CSV_COLUMNS,
  checkColumns,
  mergeById,
  METHODOLOGY_VERSION,
  normaliseRecord,
  parseCsv,
  parseTestDate,
  toSpeedTest,
} from "../scripts/imports/lib/speedtest-records.mjs";

const BRAND_IDS = ["lingmao", "wuyou"];

/** 一行完整的原始记录；传入的字段会覆盖默认值（CSV 里的值都是字符串） */
function row(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    brandId: "lingmao",
    region: "HK",
    nodeName: "香港 01",
    testDate: "2026-11-14 21:10",
    testLocation: "上海",
    isp: "中国电信",
    tool: "speedtest-cli 2.1.3",
    latencyMs: "48",
    jitterMs: "6",
    packetLossPercent: "0.4",
    downloadMbps: "212",
    uploadMbps: "38",
    sampleCount: "3",
    evidenceUrl: "/evidence/lingmao-hk-2026-11-14.png",
    verificationStatus: "verified",
    ...over,
  };
}

function build(over: Record<string, unknown> = {}) {
  return toSpeedTest(normaliseRecord(row(over), { brandIds: BRAND_IDS }));
}

describe("parseCsv", () => {
  it("双引号里的逗号、换行与两个连写的双引号都按原文保留", () => {
    const csv = ['brandId,nodeName,notes', 'lingmao,"香港 01, 深港专线","他说 ""很稳""', '第二行"'].join("\n");
    const rows = parseCsv(csv);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].nodeName, "香港 01, 深港专线");
    assert.equal(rows[0].notes, '他说 "很稳"\n第二行');
  });

  it("空单元格转成 null，没有引号的单元格去掉首尾空白", () => {
    const rows = parseCsv("brandId,latencyMs,notes\n  lingmao ,,\n");
    assert.deepEqual(rows, [{ brandId: "lingmao", latencyMs: null, notes: null }]);
  });

  it("带 BOM、CRLF 与末尾空行都能解析", () => {
    const rows = parseCsv("﻿brandId,region\r\nlingmao,HK\r\n\r\n");
    assert.deepEqual(rows, [{ brandId: "lingmao", region: "HK" }]);
  });

  it("单元格数量与表头不一致时报错，并指出行号", () => {
    assert.throws(() => parseCsv("brandId,region\nlingmao,HK,extra\n"), /第 2 行有 3 个单元格/);
  });

  it("引号没有闭合、内容为空、列名重复都报错", () => {
    assert.throws(() => parseCsv('brandId\n"lingmao\n'), /没有闭合的双引号/);
    assert.throws(() => parseCsv("\n\n"), /内容为空/);
    assert.throws(() => parseCsv("brandId,brandId\nlingmao,lingmao\n"), /出现了两次/);
  });

  it("模板表头的必填列齐全", () => {
    assert.deepEqual(checkColumns(CSV_COLUMNS), { missing: [], unknown: [] });
    assert.deepEqual(checkColumns(["brandId", "foo"]).unknown, ["foo"]);
    assert.ok(checkColumns(["brandId"]).missing.includes("region"));
  });
});

describe("normaliseRecord 缺失值", () => {
  it("空单元格一律是 null，不是 0", () => {
    const t = build({ latencyMs: "", jitterMs: null, packetLossPercent: "", uploadMbps: "", sampleCount: "", nodeName: "", notes: "" });
    assert.equal(t.latencyMs, null);
    assert.equal(t.jitterMs, null);
    assert.equal(t.packetLossPct, null);
    assert.equal(t.uploadMbps, null);
    assert.equal(t.sampleCount, null);
    assert.equal(t.nodeName, null);
    assert.equal(t.notes, null);
    assert.equal(t.downloadMbps, 212);
  });

  it("丢包率与抖动的 0 是真实读数，保留", () => {
    const t = build({ jitterMs: "0", packetLossPercent: "0" });
    assert.equal(t.jitterMs, 0);
    assert.equal(t.packetLossPct, 0);
  });

  it("测试网络由测试地点与运营商拼成，只填一项也可以", () => {
    assert.equal(build().testNetwork, "上海 · 中国电信");
    assert.equal(build({ isp: "" }).testNetwork, "上海");
    assert.throws(() => build({ testLocation: "", isp: "" }), /至少要填一项/);
  });

  it("没有核验状态时不写 verificationStatus 字段", () => {
    const t = build({ verificationStatus: "" });
    assert.equal("verificationStatus" in t, false);
    assert.equal(build().verificationStatus, "verified");
  });
});

describe("normaliseRecord 拒收", () => {
  it("延迟、下载、上传写 0 直接报错", () => {
    assert.throws(() => build({ latencyMs: "0" }), /latencyMs 写成了 0/);
    assert.throws(() => build({ downloadMbps: "0" }), /downloadMbps 写成了 0/);
    assert.throws(() => build({ uploadMbps: "0" }), /uploadMbps 写成了 0/);
  });

  it("负数、非数字、超范围的丢包率、非整数采样次数都报错", () => {
    assert.throws(() => build({ latencyMs: "-1" }), /是负数/);
    assert.throws(() => build({ downloadMbps: "很快" }), /不是数字/);
    assert.throws(() => build({ packetLossPercent: "120" }), /只能在 0 到 100 之间/);
    assert.throws(() => build({ sampleCount: "2.5" }), /大于 0 的整数/);
    assert.throws(() => build({ sampleCount: "0" }), /大于 0 的整数/);
  });

  it("品牌 id 不在 data/brands.json 里、地区代码不认识都报错，并带上这一行的说明", () => {
    assert.throws(() => build({ brandId: "example-brand" }), /没有品牌 example-brand/);
    assert.throws(() => build({ brandId: "example-brand" }), /brandId=example-brand/);
    assert.throws(() => build({ region: "ZZ" }), /不认识的地区代码 ZZ/);
  });

  it("缺少测试时间、测试工具报错；时间无法解析报错", () => {
    assert.throws(() => build({ testDate: "" }), /testDate 是空的/);
    assert.throws(() => build({ tool: "" }), /tool 是空的/);
    assert.throws(() => build({ testDate: "14/11/2026" }), /无法识别的测试时间/);
    assert.throws(() => build({ testDate: "2026-02-30 21:10" }), /不存在/);
  });

  it("不认识的时段与核验状态报错", () => {
    assert.throws(() => build({ timeOfDay: "evening" }), /timeOfDay 的值 evening/);
    assert.throws(() => build({ verificationStatus: "ok" }), /verificationStatus 的值 ok/);
  });
});

describe("测试时间与时段", () => {
  it("没有写时区按北京时间处理，补上 +08:00", () => {
    assert.equal(build().testedAt, "2026-11-14T21:10:00+08:00");
    assert.equal(build({ testDate: "2026-11-14" }).testedAt, "2026-11-14T00:00:00+08:00");
    assert.equal(parseTestDate("2026-11-14T21:10:00+0800").iso, "2026-11-14T21:10:00+08:00");
  });

  it("没有写 timeOfDay 时按北京时间的整点推导：20、21、22 点是晚高峰", () => {
    assert.equal(build({ testDate: "2026-11-14 20:00" }).timeOfDay, "peak");
    assert.equal(build({ testDate: "2026-11-14 22:59" }).timeOfDay, "peak");
    assert.equal(build({ testDate: "2026-11-14 23:00" }).timeOfDay, "off_peak");
    assert.equal(build({ testDate: "2026-11-14 14:00" }).timeOfDay, "off_peak");
    // 写了 Z 时区的记录也换算成北京时间再判断：13:10Z = 北京 21:10
    assert.equal(build({ testDate: "2026-11-14T13:10:00Z" }).timeOfDay, "peak");
  });

  it("写了 timeOfDay 就按写的来", () => {
    assert.equal(build({ testDate: "2026-11-14 21:10", timeOfDay: "other" }).timeOfDay, "other");
  });
});

describe("toSpeedTest", () => {
  it("id 用品牌、小写地区、北京时间的日期与时分；slug 去掉 st- 前缀", () => {
    const t = build();
    assert.equal(t.id, "st-lingmao-hk-2026-11-14-2110");
    assert.equal(t.slug, "lingmao-hk-2026-11-14-2110");
    // 地区写成小写也能导入，id 与 region 的大小写保持站内写法
    const lower = build({ region: "hk" });
    assert.equal(lower.region, "HK");
    assert.equal(lower.id, t.id);
  });

  it("凭证类型按扩展名判断，没有凭证时是空数组", () => {
    assert.deepEqual(build().evidence, [{ type: "screenshot", path: "/evidence/lingmao-hk-2026-11-14.png", note: null }]);
    assert.equal(build({ evidenceUrl: "/evidence/a.csv" }).evidence[0].type, "csv");
    assert.equal(build({ evidenceUrl: "/evidence/a.log" }).evidence[0].type, "log");
    assert.deepEqual(build({ evidenceUrl: "" }).evidence, []);
  });

  it("方法版本固定写入", () => {
    assert.equal(build().methodologyVersion, METHODOLOGY_VERSION);
  });
});

describe("公开与草稿", () => {
  it("核验状态 verified、有凭证、延迟与下载不同时为空时才公开", () => {
    assert.equal(build().status, "published");
    assert.equal(build({ latencyMs: "" }).status, "published");
    assert.equal(build({ downloadMbps: "" }).status, "published");
  });

  it("核验状态不是 verified、没有凭证、或者延迟与下载都为空时只能是草稿", () => {
    assert.equal(build({ verificationStatus: "pending" }).status, "draft");
    assert.equal(build({ verificationStatus: "" }).status, "draft");
    assert.equal(build({ evidenceUrl: "" }).status, "draft");
    assert.equal(build({ latencyMs: "", downloadMbps: "" }).status, "draft");
  });
});

describe("buildSpeedTests 与 mergeById", () => {
  it("同一品牌、同一地区、同一分钟出现两条记录时报错", () => {
    assert.throws(() => buildSpeedTests([row(), row({ nodeName: "香港 02" })], { brandIds: BRAND_IDS }), /相同的 id/);
  });

  it("不同地区的记录各自生成一条", () => {
    const built = buildSpeedTests([row(), row({ region: "JP" })], { brandIds: BRAND_IDS });
    assert.deepEqual(
      built.map((t) => t.id),
      ["st-lingmao-hk-2026-11-14-2110", "st-lingmao-jp-2026-11-14-2110"],
    );
  });

  it("按 id 合并：同 id 原位替换，新 id 追加在末尾，不删除已有记录", () => {
    const existing = [{ id: "st-a", keep: true }, { id: "st-lingmao-hk-2026-11-14-2110", keep: false }];
    const incoming = [build(), { id: "st-new" }];
    const { merged, added, replaced } = mergeById(existing, incoming);
    assert.deepEqual(
      merged.map((r) => r.id),
      ["st-a", "st-lingmao-hk-2026-11-14-2110", "st-new"],
    );
    assert.deepEqual(added, ["st-new"]);
    assert.deepEqual(replaced, ["st-lingmao-hk-2026-11-14-2110"]);
    assert.equal(merged[0], existing[0]);
    assert.equal(existing.length, 2);
  });
});
