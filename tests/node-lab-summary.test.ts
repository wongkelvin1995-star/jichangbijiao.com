/**
 * 节点性能实验室的摘要（components/speed/NodeLabSummary.tsx；站长 2026-11-26 决定，审计 TS-11）：
 * 首页与 /ranking/ 只放这段摘要并链接到 /speedtests/。核对数字都按数据现算（与这里独立算出的一致）、
 * 外部记录标「品牌方提供 · 本站未复测」、没有客户端脚本与隐藏内容。
 * 运行：npx tsx --test tests/node-lab-summary.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as NodeLabSummaryModule from "../components/speed/NodeLabSummary";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import speedTestsJson from "../data/speedtests.json";
import { FIELD_TEST_KIND_LABEL, TEST_CONDUCTOR_LABEL } from "../lib/format";
import { REGIONS, regionLabel } from "../lib/regions";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import type { Brand, FieldTest, RegionCode, SpeedTest } from "../lib/types";

// 组件经由 lib/data.ts 取数，那里第一行是 import "server-only"：在 Node 里直接加载会抛错，先换成空模块（与 tests/brand-promo-labels.test.ts 相同）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { NodeLabSummary, buildNodeLabSummary, siteRecordsSentence } = localRequire("../components/speed/NodeLabSummary") as typeof NodeLabSummaryModule;

const BRANDS = brandsJson as unknown as Brand[];
const LIVE = new Set(BRANDS.filter((b) => b.status === "published" && !b.isExample).map((b) => b.id));
/** 与 /speedtests/ 同一个范围：已公开品牌的已公开记录 */
const RECORDS = (fieldTestsJson as unknown as FieldTest[]).filter((t) => t.status === "published" && !t.isExample && LIVE.has(t.brandId));
const EXTERNAL = RECORDS.filter((t) => t.conductedBy === "brand");
/** 本站已公开的测速记录（同样只算已公开品牌） */
const SITE_SPEED = (speedTestsJson as unknown as SpeedTest[]).filter((t) => t.status === "published" && !t.isExample && LIVE.has(t.brandId));

const SOURCE = fs.readFileSync(path.join(process.cwd(), "components", "speed", "NodeLabSummary.tsx"), "utf8");

/** 标签之间的纯文字 */
function text(html: string): string {
  return html
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .trim();
}

const base = { testTool: "工具", testNetwork: "测试网络", evidence: [], status: "published" as const };

describe("buildNodeLabSummary：数字都由记录现算", () => {
  const data = buildNodeLabSummary(RECORDS, SITE_SPEED);

  it("品牌方提供的记录：份数、按类型的份数与品牌数", () => {
    assert.ok(EXTERNAL.length > 0, "data/field-tests.json 里没有已公开的品牌方记录");
    const group = data.external.find((g) => g.conductedBy === "brand");
    assert.ok(group);
    assert.equal(group.records, EXTERNAL.length);
    assert.equal(group.brands, new Set(EXTERNAL.map((t) => t.brandId)).size);
    const kinds = [...new Set(EXTERNAL.map((t) => t.kind))];
    assert.deepEqual(group.kinds.map((k) => k.kind).sort(), kinds.sort());
    for (const k of group.kinds) {
      const ofKind = EXTERNAL.filter((t) => t.kind === k.kind);
      assert.equal(k.records, ofKind.length, k.kind);
      assert.equal(k.brands, new Set(ofKind.map((t) => t.brandId)).size, k.kind);
    }
    assert.equal(
      group.kinds.reduce((n, k) => n + k.records, 0),
      group.records,
    );
  });

  it("地区是记录里出现过的节点地区，按站内统一顺序；日期是测试日期的首尾", () => {
    const group = data.external.find((g) => g.conductedBy === "brand");
    assert.ok(group);
    const seen = new Set(EXTERNAL.flatMap((t) => ("nodes" in t ? t.nodes.map((n) => n.region) : [])));
    assert.deepEqual(
      group.regions,
      REGIONS.map((r) => r.code).filter((c) => seen.has(c)),
    );
    const dates = EXTERNAL.map((t) => t.testedAt?.slice(0, 10)).filter((d): d is string => !!d).sort();
    assert.equal(group.firstDate, dates[0]);
    assert.equal(group.lastDate, dates.at(-1));
  });

  it("没有第三方记录时不出现第三方这一组；本站记录数按实际数", () => {
    assert.equal(data.external.some((g) => g.conductedBy === "third_party"), RECORDS.some((t) => t.conductedBy === "third_party"));
    assert.equal(data.siteRecords, SITE_SPEED.length + RECORDS.filter((t) => t.conductedBy === "site").length);
  });

  it("手写的记录：草稿不算，第三方单独一组，本站测速与本站其他实测合计，出口 IP 检测按检测地区", () => {
    const records: FieldTest[] = [
      { ...base, id: "a", brandId: "x", conductedBy: "third_party", kind: "node_latency", testedAt: "2026-07-01T10:00:00+08:00", nodes: [{ region: "KR", name: "韩国01", latencyMs: 40 }] },
      { ...base, id: "b", brandId: "x", conductedBy: "brand", kind: "node_batch", speedUnit: "MB/s", testedAt: null, nodes: [] },
      { ...base, id: "c", brandId: "y", conductedBy: "site", kind: "exit_ip", testedAt: "2026-07-02T10:00:00+08:00", region: "TW", asn: null, org: null, location: null },
      { ...base, id: "d", brandId: "y", conductedBy: "brand", kind: "node_batch", speedUnit: "MB/s", testedAt: null, nodes: [], status: "draft" },
    ];
    const d = buildNodeLabSummary(records, [{ region: "HK" }]);
    assert.equal(d.siteRecords, 2);
    assert.deepEqual(d.siteRegions, ["HK", "TW"]);
    assert.deepEqual(
      d.external.map((g) => [g.conductedBy, g.records, g.regions.join(",")]),
      [
        ["brand", 1, ""],
        ["third_party", 1, "KR"],
      ],
    );
    assert.equal(d.external[0].firstDate, null);
  });
});

describe("siteRecordsSentence：本站实测的一句话", () => {
  it("没有本站记录时按实测口径写，不写 0 条", () => {
    const s = siteRecordsSentence({ siteRecords: 0, siteRegions: [] });
    assert.ok(FIELD_TEST_POLICY.paused ? s.startsWith(FIELD_TEST_POLICY.statement) : s.startsWith("本站还没有公开"), s);
    assert.doesNotMatch(s, /\b0 条/);
  });

  it("有本站记录时写条数与地区数", () => {
    assert.equal(siteRecordsSentence({ siteRecords: 3, siteRegions: ["HK", "JP"] }), "本站已公开 3 条自己实测的记录，涉及 2 个地区。");
  });
});

describe("NodeLabSummary 的输出", () => {
  const html = renderToStaticMarkup(createElement(NodeLabSummary));
  const plain = text(html);

  it("标出「品牌方提供 · 本站未复测」，写出按类型的份数", () => {
    assert.ok(plain.includes(TEST_CONDUCTOR_LABEL.brand));
    const kinds = [...new Set(EXTERNAL.map((t) => t.kind))];
    for (const kind of kinds) {
      const n = EXTERNAL.filter((t) => t.kind === kind).length;
      assert.ok(plain.includes(`${n}份${FIELD_TEST_KIND_LABEL[kind]}记录`), `${kind}：${plain}`);
    }
    assert.ok(plain.includes("不计入本站记录，也不参与评分"));
  });

  it("写出本站实测的口径与记录涉及的地区", () => {
    const data = buildNodeLabSummary(RECORDS, SITE_SPEED);
    assert.ok(plain.includes(siteRecordsSentence(data)));
    const regions = data.external.find((g) => g.conductedBy === "brand")?.regions ?? [];
    assert.ok(plain.includes(`记录里的节点分布在 ${regions.length} 个地区：${regions.map((r: RegionCode) => regionLabel(r)).join("、")}。`), plain);
  });

  it("链接到 /speedtests/；实验室有面板的地区链接到 #region-xx，没有面板的地区只写名称", () => {
    assert.match(html, /<a(?=[^>]*class="btn-secondary")(?=[^>]*href="\/speedtests\/?")[^>]*>/);
    assert.match(html, /href="\/speedtests\/?#region-hk"/);
    const regions = buildNodeLabSummary(RECORDS, SITE_SPEED).external.flatMap((g) => g.regions);
    if (regions.includes("MY")) assert.doesNotMatch(html, /#region-my/);
  });

  it("日期写在 <time> 里", () => {
    const dates = EXTERNAL.map((t) => t.testedAt?.slice(0, 10)).filter((d): d is string => !!d).sort();
    assert.match(html, new RegExp(`<time dateTime="${dates[0]}"`));
  });

  it("服务端组件：没有 use client、没有 hidden 属性、不出标题、不读当前日期", () => {
    assert.doesNotMatch(SOURCE, /^["']use client["']/m);
    assert.doesNotMatch(html, /\shidden(=|\s|>)/);
    assert.doesNotMatch(html, /<h[1-6]/);
    assert.doesNotMatch(SOURCE, /Date\.now\(|new Date\(\)/);
    assert.doesNotMatch(html, /<script/);
  });
});
