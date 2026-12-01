/**
 * 页面文字里的数量写法（lib/zh-numerals.ts，审计 X-02）：
 *  - 一到十用中文数字（「两」「七」……），其余写阿拉伯数字并在后面空一格；
 *  - 首页品牌价格对照表的表格标题由行数现算：7 行时与原来写死的「七个机场品牌……」一字不差，行数变了标题跟着变；
 *  - app/page.tsx 与 BrandPriceBoard 用同一个 countWord，不再各写一份，也不再写死「七个」。
 * 运行：npx tsx --test tests/zh-numerals.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BrandPriceBoard } from "../components/home/BrandPriceBoard";
import { buildBrandBoard, type BrandBoardRow } from "../lib/home-brand-board";
import type * as ViewModelsModule from "../lib/view-models";
import { countWord } from "../lib/zh-numerals";

// lib/view-models.ts 第一行是 import "server-only"：先换成空模块再加载（与 tests/home-compare-views.test.ts 相同）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { getBrandSummaries } = localRequire("../lib/view-models") as typeof ViewModelsModule;

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

describe("countWord", () => {
  it("一到十用中文数字，二写作「两」", () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(countWord),
      ["一", "两", "三", "四", "五", "六", "七", "八", "九", "十"],
    );
  });

  it("0、十以上、负数与非整数写阿拉伯数字，后面空一格", () => {
    assert.equal(countWord(0), "0 ");
    assert.equal(countWord(11), "11 ");
    assert.equal(countWord(18), "18 ");
    assert.equal(countWord(-1), "-1 ");
    assert.equal(countWord(2.5), "2.5 ");
  });
});

describe("首页品牌价格对照表的表格标题（审计 X-02）", () => {
  const TAIL = "个机场品牌的最低月付价格、月付每 GB 成本、年付实付金额、一次性流量包与线路类型对照";
  const rows = buildBrandBoard(getBrandSummaries().filter((b) => !b.isExample));
  const caption = (list: BrandBoardRow[]) =>
    /<caption class="sr-only">([^<]*)<\/caption>/.exec(renderToStaticMarkup(createElement(BrandPriceBoard, { rows: list, latestVerifiedAt: null })))?.[1];
  /** 测试用：把第一行复制成 n 行（slug 不同），只用来看标题怎么写 */
  const times = (n: number) => Array.from({ length: n }, (_, i) => ({ ...rows[0], slug: `${rows[0].slug}-${i}` }));

  it("品牌数由对照表的行数现算", () => {
    assert.ok(rows.length > 0);
    assert.equal(caption(rows), `${countWord(rows.length)}${TAIL}`);
  });

  it("7 行时与原来的文字一字不差；6 行、2 行、11 行时跟着变", () => {
    assert.equal(caption(times(7)), "七个机场品牌的最低月付价格、月付每 GB 成本、年付实付金额、一次性流量包与线路类型对照");
    assert.equal(caption(times(6)), `六${TAIL}`);
    assert.equal(caption(times(2)), `两${TAIL}`);
    assert.equal(caption(times(11)), `11 ${TAIL}`);
  });

  it("app/page.tsx 与 BrandPriceBoard 用 lib/zh-numerals 的 countWord，不再写死「七个」", () => {
    const page = read("app", "page.tsx");
    const board = read("components", "home", "BrandPriceBoard.tsx");
    for (const src of [page, board]) assert.match(src, /import \{ countWord \} from "@\/lib\/zh-numerals";/);
    assert.doesNotMatch(page, /CN_COUNT|function countWord/);
    assert.doesNotMatch(board, /七个机场品牌/);
  });
});
