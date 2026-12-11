/**
 * 2026-12-11 收录的品牌方测速汇总图：日期范围与时间段的写法、地区延迟汇总与测速网站测试的摘要、记录页图片。
 * 运行：npx tsx --test tests/brand-speed-records.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { fieldTestWhen, testedDateText, testedPeriodText } from "../lib/field-tests";
import { buildRecordSummary } from "../lib/record-summary";
import { fieldTestSchema } from "../lib/schemas";
import type { FieldTest } from "../lib/types";

const ROOT = path.join(__dirname, "..");
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, "data/field-tests.json"), "utf8")) as FieldTest[];
const byId = (id: string) => ALL.find((t) => t.id === id)!;

describe("日期范围与时间段的写法", () => {
  it("只知道范围：写「至 … 之间」并注明具体日期未提供，不写成某一天", () => {
    const t = { testedAt: "2026-11-29T01:00:00+08:00", testedDateTo: "2026-12-05", testedTimeTo: "02:00" };
    assert.equal(testedDateText(t), "2026-11-29 至 12-05 之间");
    assert.equal(testedPeriodText(t), "2026-11-29 至 12-05 之间（具体日期未提供），北京时间 01:00–02:00");
    assert.equal(fieldTestWhen({ ...t, id: "x", brandId: "b", kind: "region_latency" }), "2026-11-29 至 12-05");
  });

  it("只有一天加时间段；只有一个时间点时返回 null，沿用原来的写法", () => {
    assert.equal(testedPeriodText({ testedAt: "2026-11-29T20:00:00+08:00", testedTimeTo: "21:00" }), "2026-11-29，北京时间 20:00–21:00");
    assert.equal(testedPeriodText({ testedAt: "2026-11-30T10:40:00+08:00" }), null);
  });
});

describe("这次收录的记录", () => {
  const ids = ["muguang-jiasu", "yinxingren", "feimaoyun", "tiziyun", "flyv"].map((b) => `ft-${b}-region-latency-2026-11-29-12-05`);

  it("五份地区延迟汇总都是品牌方提供、日期范围 11-29 至 12-05，摘要写明时段且不写成某一天", () => {
    for (const id of ids) {
      const t = byId(id);
      assert.equal(t.conductedBy, "brand", id);
      assert.equal(t.testedDateTo, "2026-12-05", id);
      const text = buildRecordSummary(t).sentences.join("");
      assert.ok(text.includes("2026-11-29 至 12-05 之间的某一天（具体日期未提供）"), `${id}：${text}`);
      assert.ok(text.includes("按本站的时段划分属于"), id);
    }
  });

  it("地区延迟汇总的超时节点数与各地区相加一致；校验能拦住不自洽的读数", () => {
    for (const id of ids) {
      const t = byId(id);
      assert.equal(t.kind, "region_latency");
      if (t.kind !== "region_latency") continue;
      assert.equal(t.timeoutNodes.length, t.regions.reduce((n, r) => n + r.nodes - r.responded, 0), id);
    }
    const bad = structuredClone(byId(ids[0])) as Extract<FieldTest, { kind: "region_latency" }>;
    bad.regions[0] = { ...bad.regions[0], avgMs: 999 };
    assert.equal(fieldTestSchema.safeParse(bad).success, false);
  });

  it("灵动云 11-29 延迟记录补上了 20:00–21:00，摘要写晚高峰", () => {
    const t = byId("ft-lingdongyun-node-latency-2026-11-29");
    assert.equal(t.testedAt, "2026-11-29T20:00:00+08:00");
    assert.equal(t.testedTimeTo, "21:00");
    assert.ok(buildRecordSummary(t).sentences.join("").includes("20:00–21:00（北京时间），按本站的时段划分属于晚高峰"));
  });

  it("Cloudflare 测速：4 个服务器，香港丢包未测出写成「没有测出」，不写 0", () => {
    const t = byId("ft-lingdongyun-speed-test-2026-11-30");
    assert.equal(t.kind, "speed_test");
    const text = buildRecordSummary(t).sentences.join("");
    assert.ok(text.includes("香港没有测出"), text);
    assert.ok(text.includes("下载速度最高是新加坡 104 Mbps"), text);
  });

  it("记录页引用的图片都在 public/ 里，并写了宽高", () => {
    const withImages = ALL.filter((t) => t.status === "published" && t.evidence.some((e) => e.path?.startsWith("/evidence/")));
    assert.ok(withImages.length >= 7);
    for (const t of withImages) {
      for (const e of t.evidence.filter((x) => x.path?.startsWith("/evidence/"))) {
        assert.ok(fs.existsSync(path.join(ROOT, "public", e.path!)), `${t.id}：${e.path} 不存在`);
        assert.ok(e.width && e.height, `${t.id}：图片没有宽高`);
      }
    }
  });
});
