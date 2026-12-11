/**
 * 对比文章的数据对照表（components/brand/BrandCompareTable.tsx）与它用的记录链接（lib/record-links.ts；审计 CC-12、CD-12、CD-13，复核 KW-09）。
 *  - externalRecordLinks 只给出品牌方或第三方提供、已公开、非演示的记录，本站实测不在里面；
 *  - 地址是 /speedtests/<去掉 ft- 的 ID>/，链接文字带品牌名与日期，不同记录的链接文字互不相同；
 *  - 唯兔云 VS 灵猫用到的三份记录都在；没有外部记录的品牌返回空数组；
 *  - 对照表：「本站测速记录」与「晚高峰保留率（本站实测）」只算本站实测，暂停期间写口径；品牌方提供的记录单列一行，
 *    写明份数与「本站未复测」；设备限制按套餐类别分开写；流量换算待确认的最大月流量带标注。
 * 运行：npx tsx --test tests/brand-compare-table.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as BrandCompareTableModule from "../components/brand/BrandCompareTable";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import { fieldTestPageTitle } from "../lib/field-tests";
import { NO_DATA_LABEL } from "../lib/format";
import type * as DataModule from "../lib/data";
import type * as RecordLinksModule from "../lib/record-links";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import type { Brand, FieldTest } from "../lib/types";
import type * as ViewModelsModule from "../lib/view-models";

// lib/record-links.ts 与 lib/data.ts 第一行是 import "server-only"：先换成空模块再加载
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { externalRecordLinks } = localRequire("../lib/record-links") as typeof RecordLinksModule;
const { BrandCompareTable } = localRequire("../components/brand/BrandCompareTable") as typeof BrandCompareTableModule;
const { buildBrandSummary } = localRequire("../lib/view-models") as typeof ViewModelsModule;
const { getBrandById } = localRequire("../lib/data") as typeof DataModule;

const BRANDS = (brandsJson as unknown as Brand[]).filter((b) => b.status === "published" && !b.isExample);
const TESTS = fieldTestsJson as unknown as FieldTest[];
/** 某品牌已公开、非演示、不是本站实测的记录 */
const external = (brandId: string) => TESTS.filter((t) => t.brandId === brandId && t.status === "published" && !t.isExample && t.conductedBy !== "site");

describe("externalRecordLinks（lib/record-links.ts）", () => {
  it("唯兔云与灵猫：对比文章引用的三份记录都在，地址去掉 ft- 前缀", () => {
    assert.ok(externalRecordLinks("weituyun").some((r) => r.href === "/speedtests/weituyun-node-batch-2026-05-02/"));
    const lingmao = externalRecordLinks("lingmao").map((r) => r.href);
    assert.ok(lingmao.includes("/speedtests/lingmao-node-batch-2026-07-19/"), lingmao.join("、"));
    assert.ok(lingmao.includes("/speedtests/lingmao-node-unlock-2026-07-19/"), lingmao.join("、"));
  });

  it("每个品牌：只有品牌方或第三方提供、已公开、非演示的记录，与数据一一对应", () => {
    for (const b of BRANDS) {
      const links = externalRecordLinks(b.id);
      assert.deepEqual(
        links.map((r) => r.id).sort(),
        external(b.id)
          .map((t) => t.id)
          .sort(),
        b.id,
      );
      for (const r of links) {
        assert.equal(r.href, `/speedtests/${r.id.replace(/^ft-/, "")}/`);
        const t = external(b.id).find((x) => x.id === r.id) as FieldTest;
        assert.equal(r.kind, t.kind);
        assert.equal(r.conductedBy, t.conductedBy, r.id);
        assert.equal(r.title, fieldTestPageTitle(t, b.name, external(b.id)), r.id);
      }
    }
  });

  it("链接文字带品牌名与日期；全站范围内同一段链接文字只指向一个记录页（复核 KW-09）", () => {
    const targets = new Map<string, Set<string>>();
    for (const b of BRANDS) {
      for (const r of externalRecordLinks(b.id)) {
        assert.ok(r.name.startsWith(b.name), `${r.id}：名称要以品牌名开头（${r.name}）`);
        assert.ok(r.when, `${r.id} 没有测试时间`);
        assert.equal(r.linkText, `${r.name}（${r.when}）`);
        // 只知道日期范围的记录写成「2026-11-29 至 12-05」（2026-12-11 起）
        assert.match(r.when, /^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}| 至 (?:\d{4}-)?\d{2}-\d{2})?$/);
        targets.set(r.linkText, (targets.get(r.linkText) ?? new Set()).add(r.href));
      }
    }
    assert.ok(targets.size > 0, "数据里应有品牌方提供的记录，否则这条检查没有对象");
    for (const [text, hrefs] of targets) assert.equal(hrefs.size, 1, `链接文字「${text}」指向了多个页面：${[...hrefs].join("、")}`);
  });

  it("解锁检测带上检测范围；其他类型的记录 scope 为 null", () => {
    for (const b of BRANDS) {
      for (const r of externalRecordLinks(b.id)) {
        if (r.kind === "node_unlock") assert.ok(r.scope === null || ["streaming", "ai", "mixed"].includes(r.scope), r.id);
        else assert.equal(r.scope, null, r.id);
      }
    }
  });

  it("没有外部记录的品牌、不存在的品牌都返回空数组", () => {
    const none = BRANDS.filter((b) => external(b.id).length === 0);
    assert.ok(none.length > 0, "按现有数据，应有品牌没有品牌方提供的记录");
    for (const b of none) assert.deepEqual(externalRecordLinks(b.id), [], b.id);
    assert.deepEqual(externalRecordLinks("no-such-brand"), []);
  });
});

/* ---------- 对照表的渲染 ---------- */

/** 去掉标签、还原实体后的文字 */
function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
}

interface Cell {
  html: string;
  text: string;
  noData: boolean;
}

/** 行名 → 两个品牌的格子 */
function tableRows(html: string): Map<string, Cell[]> {
  const out = new Map<string, Cell[]>();
  for (const m of html.matchAll(/<tr><th scope="row"[^>]*>(.*?)<\/th>(.*?)<\/tr>/g)) {
    const cells = [...m[2].matchAll(/<td class="([^"]*)">(.*?)<\/td>/g)].map((c) => ({ html: c[2], text: text(c[2]), noData: c[1] === "no-data" }));
    out.set(text(m[1]), cells);
  }
  return out;
}

function summary(id: string) {
  const brand = getBrandById(id);
  assert.ok(brand, `data/brands.json 里找不到品牌 ${id}`);
  return buildBrandSummary(brand);
}

function render(a: string, b: string, withRecords = true): Map<string, Cell[]> {
  const records = withRecords ? { a: externalRecordLinks(a), b: externalRecordLinks(b) } : undefined;
  return tableRows(renderToStaticMarkup(createElement(BrandCompareTable, { a: summary(a), b: summary(b), records })));
}

function row(rows: Map<string, Cell[]>, label: string): Cell[] {
  const cells = rows.get(label);
  assert.ok(cells, `对照表里没有「${label}」这一行；现有的行：${[...rows.keys()].join("、")}`);
  assert.equal(cells.length, 2, label);
  return cells;
}

describe("BrandCompareTable：本站测速与品牌方记录分开两行（审计 CC-12）", () => {
  const rows = render("weituyun", "lingmao");

  it("「本站测速记录」与「晚高峰保留率（本站实测）」：两家都没有本站记录，暂停期间写口径，不显示成资料缺失", () => {
    assert.ok(FIELD_TEST_POLICY.paused, "这条检查针对实测口径暂停期间；恢复公开实测后改为检查条数与平均下载");
    for (const label of ["本站测速记录", "晚高峰保留率（本站实测）"]) {
      for (const cell of row(rows, label)) {
        assert.equal(cell.text, FIELD_TEST_POLICY.statement, label);
        assert.equal(cell.noData, false, `${label}：口径说明不套「暂无可核实数据」的样式`);
      }
    }
    assert.ok(!rows.has("测速记录") && !rows.has("晚高峰保留率"), "旧的行名不应再出现");
  });

  it("品牌方提供的记录单列一行：写明份数与「本站未复测」，链接到记录页，链接文字带品牌名与日期（复核 KW-09）", () => {
    const [v2, lm] = row(rows, "品牌方提供的测速与检测");
    assert.match(v2.text, /^1 份（本站未复测）：/);
    assert.match(lm.text, /^2 份（本站未复测）：/);
    assert.match(v2.html, /href="\/speedtests\/weituyun-node-batch-2026-05-02\/?"/);
    assert.match(lm.html, /href="\/speedtests\/lingmao-node-batch-2026-07-19\/?"/);
    assert.match(lm.html, /href="\/speedtests\/lingmao-node-unlock-2026-07-19\/?"/);
    for (const [cell, id] of [
      [v2, "weituyun"],
      [lm, "lingmao"],
    ] as const) {
      for (const r of externalRecordLinks(id)) {
        assert.ok(r.linkText.startsWith(getBrandById(id)?.name ?? "?"), r.linkText);
        assert.ok(cell.text.includes(r.linkText), `${id}：格子里没有链接文字「${r.linkText}」`);
      }
    }
  });

  it("没有品牌方记录的品牌写「0 份」；页面没有传记录时整行显示「暂无可核实数据」", () => {
    // FLYV、隐形人 2026-12-11 起有品牌方记录，换成仍没有品牌方记录的两家
    const none = render("wavenet", "quanqiuyun");
    for (const cell of row(none, "品牌方提供的测速与检测")) assert.equal(cell.text, "0 份");
    for (const cell of row(render("weituyun", "lingmao", false), "品牌方提供的测速与检测")) {
      assert.equal(cell.text, NO_DATA_LABEL);
      assert.equal(cell.noData, true);
    }
  });

  it("行名按记录的提供方写：有第三方记录时写「第三方」或「品牌方或第三方」", () => {
    const base = externalRecordLinks("lingmao");
    assert.ok(base.length > 0);
    const asThirdParty = base.map((r) => ({ ...r, conductedBy: "third_party" as const }));
    const html = (records: { a: typeof base; b: typeof base }) => renderToStaticMarkup(createElement(BrandCompareTable, { a: summary("weituyun"), b: summary("lingmao"), records }));
    assert.ok(tableRows(html({ a: [], b: asThirdParty })).has("第三方提供的测速与检测"));
    assert.ok(tableRows(html({ a: base, b: asThirdParty })).has("品牌方或第三方提供的测速与检测"));
  });
});

describe("BrandCompareTable：设备限制与流量换算（审计 CD-12、CD-13）", () => {
  it("设备限制按套餐类别分开写：隐形人的一次性流量包限 1–3 台，其余套餐官方说明不限", () => {
    const [flyv, yxr] = row(render("flyv", "yinxingren"), "设备限制");
    assert.equal(yxr.text, "不限时流量包限 1–3 台，其余套餐官方说明不限");
    assert.doesNotMatch(flyv.text, /限 \d/);
  });

  it("最大月流量是换算待确认的那一档时，数值照常显示，下面标「流量换算待确认」", () => {
    const [flyv] = row(render("flyv", "yinxingren"), "最大月流量");
    assert.match(flyv.text, /官方标注 1\.8 TB，流量换算待确认/);
    const [, wavenet] = row(render("dalaoyun", "wavenet"), "最大月流量");
    assert.match(wavenet.text, /官方标注 2 TB，流量换算待确认/);
    const [dalaoyun] = row(render("dalaoyun", "wavenet"), "最大月流量");
    assert.doesNotMatch(dalaoyun.text, /待确认/);
  });

  it("节点地区下面写明有几个地区给出节点数（只列出部分地区节点数时）", () => {
    const fm = (brandsJson as unknown as Brand[]).find((b) => b.id === "feimaoyun") as Brand;
    const regions = fm.regions ?? [];
    const counted = regions.filter((r) => typeof fm.nodesByRegion?.[r] === "number").length;
    assert.ok(counted > 0 && counted < regions.length, "按现有数据，飞猫云只有一部分地区给出节点数，否则这条检查没有对象");
    const [, feimaoyun] = row(render("lingdongyun", "feimaoyun"), "节点地区");
    assert.ok(feimaoyun.text.includes(`共 ${regions.length} 个地区，其中 ${counted} 个给出节点数`), feimaoyun.text);
  });
});
