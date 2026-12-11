/**
 * 记录页的背景说明（审计 CC-11、CC-20；复核：结果必须确定，不随构建日期变化）：
 * 测试时段的三类划分、记录满 90 天的日期、记录与品牌资料的地区对照，以及 components/speed/RecordContextNotes.tsx 的输出。
 * 运行：npx tsx --test tests/record-context.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RecordRegionDiffNote, RecordTimingNote } from "../components/speed/RecordContextNotes";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import { COMPAT_MAX_AGE_DAYS } from "../lib/compat";
import { regionsPresent } from "../lib/field-tests";
import { TIME_OF_DAY_LABEL } from "../lib/format";
import {
  isRecordStale,
  RECORD_STALE_AFTER_DAYS,
  RECORD_TIME_SLOT_TEXT,
  recordBeijingTime,
  recordRegionDiff,
  recordStaleFrom,
  recordTimeSlot,
} from "../lib/record-context";
import { SCORE_REQUIREMENTS } from "../lib/scoring";
import { isPeakHourBeijing } from "../lib/speed-center";
import type { Brand, FieldTest, RegionCode } from "../lib/types";

const BRANDS = brandsJson as unknown as Brand[];
const TESTS = (fieldTestsJson as unknown as FieldTest[]).filter((t) => t.status === "published" && !t.isExample);
const at = (hm: string) => `2026-07-18T${hm}:00+08:00`;

function nodesOf(id: string): { region: RegionCode }[] {
  const t = TESTS.find((x) => x.id === id);
  assert.ok(t && "nodes" in t, `data/field-tests.json 里找不到已公开的逐节点记录 ${id}`);
  return t.nodes;
}

function regionsOfBrand(id: string): RegionCode[] {
  const b = BRANDS.find((x) => x.id === id);
  assert.ok(b?.regions, `data/brands.json 里 ${id} 没有地区资料`);
  return b.regions;
}

describe("recordTimeSlot：与 /methodology/#timing 同一套三类时段（北京时间）", () => {
  it("边界：20:00–22:59 晚高峰，09:00–16:59 非高峰，其余其他时段", () => {
    const cases: [string, string][] = [
      ["19:59", "other"],
      ["20:00", "peak"],
      ["22:59", "peak"],
      ["23:00", "other"],
      ["08:59", "other"],
      ["09:00", "off_peak"],
      ["16:59", "off_peak"],
      ["17:00", "other"],
      ["00:30", "other"],
    ];
    for (const [hm, slot] of cases) assert.equal(recordTimeSlot(at(hm)), slot, hm);
  });

  it("只有日期、没有测试时间、无法识别时不猜时段", () => {
    assert.equal(recordTimeSlot("2026-07-18"), null);
    assert.equal(recordTimeSlot(null), null);
    assert.equal(recordTimeSlot(undefined), null);
    assert.equal(recordTimeSlot("七月十八日"), null);
  });

  it("写了别的时区的先换成北京时间：12:30Z 是北京时间 20:30，算晚高峰", () => {
    assert.deepEqual(recordBeijingTime("2026-07-18T12:30:00Z"), { date: "2026-07-18", time: "20:30" });
    assert.equal(recordTimeSlot("2026-07-18T12:30:00Z"), "peak");
    assert.deepEqual(recordBeijingTime("2026-07-18T23:30:00-02:00"), { date: "2026-07-19", time: "09:30" });
    // 没写时区按北京时间理解（与 lib/speed-center.ts 一致）
    assert.deepEqual(recordBeijingTime("2026-07-18T21:18"), { date: "2026-07-18", time: "21:18" });
  });

  it("真实记录：晚高峰的判断与 isPeakHourBeijing 一致", () => {
    assert.ok(TESTS.length > 0);
    for (const t of TESTS) {
      if (!t.testedAt) continue;
      assert.equal(recordTimeSlot(t.testedAt) === "peak", isPeakHourBeijing(t.testedAt), t.id);
    }
  });

  it("时段写法用站内统一的名称：晚高峰、非高峰、其他时段", () => {
    assert.ok(RECORD_TIME_SLOT_TEXT.peak.startsWith(TIME_OF_DAY_LABEL.peak));
    assert.ok(RECORD_TIME_SLOT_TEXT.off_peak.startsWith(TIME_OF_DAY_LABEL.off_peak));
    assert.ok(RECORD_TIME_SLOT_TEXT.other.startsWith(TIME_OF_DAY_LABEL.other));
    assert.match(RECORD_TIME_SLOT_TEXT.peak, /20:00–23:00/);
    assert.match(RECORD_TIME_SLOT_TEXT.off_peak, /09:00–17:00/);
  });
});

describe("时效：记录满 90 天的日期，只和传入的日期比较", () => {
  it("天数与评分窗口、兼容性状态的有效期一致", () => {
    assert.equal(RECORD_STALE_AFTER_DAYS, 90);
    assert.equal(RECORD_STALE_AFTER_DAYS, SCORE_REQUIREMENTS.speed.windowDays);
    assert.equal(RECORD_STALE_AFTER_DAYS, SCORE_REQUIREMENTS.stability.windowDays);
    assert.equal(RECORD_STALE_AFTER_DAYS, COMPAT_MAX_AGE_DAYS);
  });

  it("测试日期（北京时间）加 90 天，跨月跨年都按日历算", () => {
    assert.equal(recordStaleFrom("2026-09-23T15:13:41+08:00"), "2026-12-22");
    assert.equal(recordStaleFrom("2026-04-04T12:55:02+08:00"), "2026-07-03");
    assert.equal(recordStaleFrom("2026-11-30T23:59:00+08:00"), "2027-02-28");
    assert.equal(recordStaleFrom("2026-07-18T21:18:08+08:00", 10), "2026-07-28");
    assert.equal(recordStaleFrom(null), null);
  });

  it("isRecordStale：当天起算较旧，前一天不算；没有比较日期时一律 false", () => {
    const t = "2026-09-23T15:13:41+08:00";
    assert.equal(isRecordStale(t, "2026-12-21"), false);
    assert.equal(isRecordStale(t, "2026-12-22"), true);
    assert.equal(isRecordStale(t, "2027-01-01"), true);
    assert.equal(isRecordStale(t, null), false);
    assert.equal(isRecordStale(null, "2027-01-01"), false);
  });

  it("模块里不读当前日期：record-context 与 RecordContextNotes 都不调用 Date.now() 或无参数的 new Date()", () => {
    for (const file of ["lib/record-context.ts", "components/speed/RecordContextNotes.tsx", "lib/record-summary.ts"]) {
      const src = fs.readFileSync(path.join(process.cwd(), file), "utf8");
      assert.doesNotMatch(src, /Date\.now\(|new Date\(\)/, file);
    }
  });
});

describe("recordRegionDiff：记录里的地区与品牌资料列出的地区", () => {
  it("有一说一：资料 2026-12-11 补上马来西亚、俄罗斯后，只剩资料列出的欧洲在记录里没有节点", () => {
    const diff = recordRegionDiff(regionsPresent(nodesOf("ft-u1s1-node-batch-2026-04-04")), regionsOfBrand("u1s1"));
    assert.deepEqual(diff, { onlyInRecord: [], onlyInProfile: ["EU"] });
  });

  it("唯兔云：记录里有巴西，资料列出的泰国、菲律宾、印度在记录里没有节点（按站内地区顺序）", () => {
    const diff = recordRegionDiff(regionsPresent(nodesOf("ft-weituyun-node-batch-2026-05-02")), regionsOfBrand("weituyun"));
    assert.deepEqual(diff, { onlyInRecord: ["BR"], onlyInProfile: ["PH", "TH", "IN"] });
  });

  it("两边一致时两个列表都为空；资料没有列出地区时不对照", () => {
    assert.deepEqual(recordRegionDiff(["HK", "JP"], ["JP", "HK"]), { onlyInRecord: [], onlyInProfile: [] });
    assert.equal(recordRegionDiff(["HK"], null), null);
    assert.equal(recordRegionDiff(["HK"], undefined), null);
    assert.equal(recordRegionDiff(["HK"], []), null);
  });
});

describe("RecordContextNotes 的输出", () => {
  const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

  it("RecordTimingNote：写出满 90 天的日期（<time>），页面更新日期不早于它时补一句", () => {
    const testedAt = "2026-09-23T15:13:41+08:00";
    const fresh = render(createElement(RecordTimingNote, { testedAt, modifiedAt: "2026-11-26" }));
    assert.match(fresh, /<time dateTime="2026-12-22"[^>]*>2026-12-22<\/time>/);
    assert.doesNotMatch(fresh, /已是较旧数据/);
    const old = render(createElement(RecordTimingNote, { testedAt, modifiedAt: "2026-12-22" }));
    assert.match(old, /本页最近一次更新时已是较旧数据/);
    // 没有页面更新日期：只写日期，不判断
    assert.doesNotMatch(render(createElement(RecordTimingNote, { testedAt })), /已是较旧数据/);
  });

  it("RecordTimingNote：同样的输入每次输出同样的文字；没有测试时间时不输出", () => {
    const props = { testedAt: "2026-07-18T21:18:08+08:00", modifiedAt: "2026-11-26" };
    assert.equal(render(createElement(RecordTimingNote, props)), render(createElement(RecordTimingNote, props)));
    assert.equal(render(createElement(RecordTimingNote, { testedAt: null })), "");
  });

  it("RecordTimingNote 不重复测试时段（时段只在记录摘要里写一次）", () => {
    const html = render(createElement(RecordTimingNote, { testedAt: "2026-07-18T21:18:08+08:00", modifiedAt: "2026-11-26" }));
    for (const label of Object.values(TIME_OF_DAY_LABEL)) assert.ok(!html.includes(label), label);
  });

  it("RecordRegionDiffNote：两边都有差别时都列出（用有一说一的记录与一份固定的地区清单）", () => {
    const html = render(createElement(RecordRegionDiffNote, { nodes: nodesOf("ft-u1s1-node-batch-2026-04-04"), profileRegions: ["HK", "TW", "JP", "SG", "US", "EU"] }));
    assert.match(html, /记录里有、品牌资料地区列表里没有：马来西亚、俄罗斯；/);
    assert.match(html, /资料列出、记录里没有节点：欧洲；/);
    assert.match(html, /差别的原因待核实/);
  });

  it("RecordRegionDiffNote：一致时写一句「一致」，资料没有地区时不输出", () => {
    const same = render(createElement(RecordRegionDiffNote, { nodes: nodesOf("ft-shanyue-node-batch-2026-07-18"), profileRegions: regionsOfBrand("shanyue") }));
    assert.match(same, /记录里的地区与品牌资料列出的地区一致。/);
    assert.equal(render(createElement(RecordRegionDiffNote, { nodes: [{ region: "HK" }], profileRegions: null })), "");
  });
});
