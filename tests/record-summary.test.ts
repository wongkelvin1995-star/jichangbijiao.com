/**
 * 记录页的「记录摘要」（审计 TS-12；站长 2026-11-26 决定：每个记录页一段只由这条记录的数据生成的摘要，页面保留索引）。
 * 核对：每页的摘要互不相同、数字与表格同一套舍入、时段按 /methodology/#timing 的三类、meta description 用的短句够短，
 * 以及同一条记录每次得到同样的文字。
 * 运行：npx tsx --test tests/record-summary.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { FieldTestDetail, fieldTestPageDescription, RECORD_DESCRIPTION_MAX_CHARS } from "../components/speed/FieldTestDetail";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import { fieldTestName } from "../lib/field-tests";
import { RECORD_TIME_SLOT_TEXT, recordStaleFrom } from "../lib/record-context";
import { buildRecordSummary } from "../lib/record-summary";
import { fieldTestSchema } from "../lib/schemas";
import type { Brand, ConnectivityTest, ExitIpTest, FieldTest, NodeLatencyTest } from "../lib/types";

const PUBLISHED: FieldTest[] = (fieldTestsJson as unknown[])
  .map((row): FieldTest => fieldTestSchema.parse(row))
  .filter((t) => t.status === "published" && !t.isExample);

function summaryOf(id: string): string {
  const t = PUBLISHED.find((x) => x.id === id);
  assert.ok(t, `data/field-tests.json 里找不到已公开的记录 ${id}`);
  return buildRecordSummary(t).sentences.join("");
}

describe("已公开记录的摘要（data/field-tests.json）", () => {
  it("每条记录的摘要都不一样", () => {
    assert.ok(PUBLISHED.length > 0);
    const texts = PUBLISHED.map((t) => buildRecordSummary(t).sentences.join(""));
    assert.equal(new Set(texts).size, texts.length);
  });

  it("同一条记录每次得到同样的摘要与短句", () => {
    for (const t of PUBLISHED) assert.deepEqual(buildRecordSummary(t), buildRecordSummary(t), t.id);
  });

  it("有一说一：节点数、速度为 0 的节点名、KB/s 读数与非高峰时段", () => {
    const s = summaryOf("ft-u1s1-node-batch-2026-04-04");
    for (const piece of ["共 58 个节点", "分布在 7 个地区", "「美国-10」", "「马来西亚-02」1.84 KB/s", "测于 2026-04-04 12:55（北京时间）", "属于非高峰（09:00–17:00）"]) {
      assert.ok(s.includes(piece), piece);
    }
    assert.ok(!s.includes("属于晚高峰"));
  });

  it("闪跃批量测速：晚高峰时段", () => {
    assert.ok(summaryOf("ft-shanyue-node-batch-2026-07-18").includes("属于晚高峰（20:00–23:00）"));
  });

  it("微风网络批量测速：18:38 既不在晚高峰也不在非高峰，写成其他时段", () => {
    assert.ok(summaryOf("ft-breezenet-node-batch-2026-07-19").includes("属于其他时段（不在晚高峰 20:00–23:00，也不在非高峰 09:00–17:00）"));
  });

  it("速度与表格同一套十进制舍入：Firefly 香港中位数 541.925 写成 541.93", () => {
    const s = summaryOf("ft-firefly-node-batch-2026-07-16");
    assert.ok(s.includes("最高是香港 541.93 MB/s"), s);
    assert.ok(!s.includes("541.92 MB/s"));
  });

  it("Firefly AI 解锁检测：全部失败的服务合成一句，工具识别的地区与节点地区不同的结果单独列出", () => {
    const s = summaryOf("ft-firefly-ai-unlock-2026-07-17");
    assert.ok(s.includes("Copilot 在全部 49 个节点上为「失败」"), s);
    assert.ok(s.includes("OpenAI 在台湾 2 个节点上识别为 US"), s);
  });

  it("全部节点都显示解锁时写一句，不逐项列 50/50", () => {
    assert.ok(summaryOf("ft-kuajie-node-unlock-2026-07-19").includes("3 项服务在全部 50 个节点上都显示「解锁」。"));
  });

  it("meta description 用的短句不超过 110 字，以测试日期开头", () => {
    for (const t of PUBLISHED) {
      const { brief } = buildRecordSummary(t);
      assert.ok([...brief].length <= 110, `${t.id}：${[...brief].length} 字`);
      assert.ok(t.testedAt && brief.startsWith(t.testedAt.slice(0, 10)), `${t.id}：${brief}`);
    }
  });

  it("批量测速的短句给出节点数、地区数与速度区间", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-u1s1-node-batch-2026-04-04");
    assert.ok(t);
    assert.equal(buildRecordSummary(t).brief, "2026-04-04 测 58 个节点、7 个地区，地区平均速度中位数 5.32 MB/s 至 52.55 MB/s，1 个节点速度为 0");
  });
});

describe("其他类型的记录：只写数据本身", () => {
  const base = { brandId: "brand", conductedBy: "site" as const, testTool: "工具", testNetwork: "测试网络", evidence: [], status: "published" as const };

  it("节点延迟快照：有读数的范围与中位数、超时节点数、时段", () => {
    const t: NodeLatencyTest = {
      ...base,
      id: "ft-a",
      kind: "node_latency",
      testedAt: "2026-07-18T21:00:00+08:00",
      nodes: [
        { region: "HK", name: "香港01", latencyMs: 62 },
        { region: "HK", name: "香港02", latencyMs: null },
        { region: "JP", name: "日本01", latencyMs: 80.25 },
      ],
    };
    const { sentences, brief } = buildRecordSummary(t);
    assert.deepEqual(sentences, [
      "这份记录共 3 个节点，分布在 2 个地区：香港 2、日本 1。",
      "有读数的 2 个节点延迟在 62 ms 到 80.3 ms 之间，中位数 71.1 ms。",
      "超时或没有读数的节点 1 个。",
      "测于 2026-07-18 21:00（北京时间），按本站的时段划分属于晚高峰（20:00–23:00）。",
    ]);
    assert.equal(brief, "2026-07-18 测 3 个节点的延迟");
  });

  it("连通性检测：能打开与打不开的网站", () => {
    const t: ConnectivityTest = {
      ...base,
      id: "ft-b",
      kind: "connectivity",
      testedAt: "2026-07-18",
      services: [
        { name: "OpenAI", category: "ai", reachable: true, latencyMs: 120 },
        { name: "Netflix", category: "streaming", reachable: false, latencyMs: null },
      ],
    };
    assert.deepEqual(buildRecordSummary(t).sentences, ["这份记录检测 2 个网站，1 个可以打开，打不开的是「Netflix」。", "测于 2026-07-18，记录里没有具体时刻。"]);
  });

  it("出口 IP 检测：没有读数的项不写", () => {
    const t: ExitIpTest = { ...base, id: "ft-c", kind: "exit_ip", testedAt: null, region: "TW", asn: "AS1", org: null, location: null };
    assert.deepEqual(buildRecordSummary(t).sentences, ["这份记录检测台湾节点的出口 IP：ASN 为 AS1。", "测试时间未公开。"]);
    assert.equal(buildRecordSummary(t).brief, "日期未公开 检测台湾节点的出口 IP");
  });
});

describe("记录页（FieldTestDetail）：meta description 与页面上的「记录摘要」（审计 TS-12、TS-06、CC-11、CC-20、KW-09）", () => {
  const BRANDS = brandsJson as unknown as Brand[];
  const brandOf = (t: FieldTest): Brand => {
    const b = BRANDS.find((x) => x.id === t.brandId);
    assert.ok(b, `data/brands.json 里找不到品牌 ${t.brandId}`);
    return b;
  };
  const render = (t: FieldTest, modifiedAt: string | null = "2026-11-26") => {
    const b = brandOf(t);
    return renderToStaticMarkup(
      createElement(FieldTestDetail, {
        test: t,
        brand: { name: b.name, slug: b.slug, regions: b.regions ?? null },
        publishedAt: t.publishedAt ?? null,
        modifiedAt,
        others: PUBLISHED.filter((x) => x.brandId === t.brandId && x.id !== t.id),
      }),
    );
  };

  it("meta description：以「品牌名 + 记录名称」开头，品牌方记录写明本站未复测，不超过 120 字、以句号结尾，16 页各不相同", () => {
    const all = PUBLISHED.map((t) => fieldTestPageDescription(t, brandOf(t).name));
    PUBLISHED.forEach((t, i) => {
      const d = all[i];
      assert.ok(d.startsWith(fieldTestName(t, brandOf(t).name)), d);
      if (t.conductedBy !== "site") assert.ok(d.includes("本站未复测"), d);
      assert.ok([...d].length <= RECORD_DESCRIPTION_MAX_CHARS, `${t.id}：${[...d].length} 字`);
      assert.ok(d.endsWith("。") && !d.includes("…"), d);
      assert.ok(d.includes(buildRecordSummary(t).brief), d);
    });
    assert.equal(new Set(all).size, all.length);
  });

  it("太长时从短句末尾按逗号整段去掉，不在半句中间截断", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-u1s1-node-batch-2026-04-04");
    assert.ok(t);
    const d = fieldTestPageDescription(t, "很长的品牌名".repeat(12));
    assert.ok([...d].length <= RECORD_DESCRIPTION_MAX_CHARS, d);
    assert.ok(d.endsWith("。"), d);
    assert.ok(!d.includes("1 个节点速度为 0"), d);
  });

  it("每页有「记录摘要」，没有原来的「怎么读这份数据」；读数说明链接方法页时用它的 H1", () => {
    for (const t of PUBLISHED) {
      const html = render(t);
      assert.match(html, /<h2 id="record-summary"[^>]*>记录摘要<\/h2>/, t.id);
      assert.match(html, /<h2 id="summary"[^>]*>测试条件<\/h2>/, t.id);
      assert.match(html, /<h2 id="how-to-read"[^>]*>读数说明<\/h2>/, t.id);
      assert.ok(!html.includes("怎么读这份数据"), t.id);
      assert.ok(html.includes(buildRecordSummary(t).sentences.join("")), t.id);
      assert.match(html, /href="\/methodology\/?"[^>]*>评分方法与数据透明度<\/a>/, t.id);
      assert.ok(!html.includes("本站的测试与核验方法"), t.id);
    }
  });

  it("测试时段只在记录摘要里写一次", () => {
    for (const t of PUBLISHED) {
      const html = render(t);
      const hits = Object.values(RECORD_TIME_SLOT_TEXT).reduce((n, s) => n + (html.split(s).length - 1), 0);
      // 只有日期、没有具体时刻的记录无从判断时段，摘要里不写（例如品牌方只给了日期的延迟记录）
      const hasTime = /T\d{2}:\d{2}/.test(t.testedAt ?? "");
      assert.equal(hits, hasTime ? 1 : 0, t.id);
    }
  });

  it("时效说明只取决于测试日期与页面更新日期：给出起算较旧数据的日期，不读构建当天", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-dalaoyun-node-batch-2026-09-23");
    assert.ok(t);
    const from = recordStaleFrom(t.testedAt);
    assert.equal(from, "2026-12-22");
    assert.ok(render(t, "2026-11-26").includes(`<time dateTime="${from}" class="tnum">${from}</time>`));
    assert.ok(!render(t, "2026-11-26").includes("本页最近一次更新时已是较旧数据"));
    assert.ok(render(t, "2026-12-22").includes("本页最近一次更新时已是较旧数据"));
    assert.equal(render(t, "2026-11-26"), render(t, "2026-11-26"));
  });

  it("地区对照：唯兔云的记录里有巴西，资料列出的菲律宾、泰国、印度在记录里没有", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-weituyun-node-batch-2026-05-02");
    assert.ok(t);
    const html = render(t);
    assert.ok(html.includes("记录与品牌资料的地区对照"), html);
    assert.ok(html.includes("记录里有、品牌资料地区列表里没有：巴西"), html);
    assert.ok(html.includes("资料列出、记录里没有节点：菲律宾、泰国、印度"), html);
  });

  it("地区对照：有一说一的品牌资料按 7 个地区更新（2026-12-09）后，记录页写两边一致", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-u1s1-node-batch-2026-04-04");
    assert.ok(t);
    const html = render(t);
    assert.ok(html.includes("记录里的地区与品牌资料列出的地区一致。"), html);
    assert.ok(!html.includes("记录与品牌资料的地区对照"), html);
  });

  it("批量测速的表下说明：平均速度不算速度为 0 的节点，TLS RTT 照常计入（审计 CC-20）", () => {
    const t = PUBLISHED.find((x) => x.kind === "node_batch");
    assert.ok(t);
    assert.ok(render(t).includes("不计入平均速度的中位数与范围；TLS RTT 的中位数与范围包含这些节点有读数的部分"));
  });

  it("相关记录用「品牌名 + 记录名称」，底部链接按中英文混排规则留空格（复核 R1-04）", () => {
    const t = PUBLISHED.find((x) => x.id === "ft-breezenet-node-batch-2026-07-19");
    assert.ok(t);
    const html = render(t);
    assert.ok(html.includes(">微风网络节点流媒体解锁检测</span>"), html);
    assert.ok(html.includes(">查看微风网络的完整资料与测速区块</a>"), html);
    const firefly = PUBLISHED.find((x) => x.id === "ft-firefly-node-batch-2026-07-16");
    assert.ok(firefly);
    assert.ok(render(firefly).includes(">查看 Firefly 的完整资料与测速区块</a>"));
  });
});
