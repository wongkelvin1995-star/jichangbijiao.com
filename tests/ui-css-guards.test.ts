/**
 * 几处样式约定（纯文本检查，不加载样式，审计 PF-05、UI-04、UI-05、UI-06、UI-12）：
 *  - 首页 Hero 的连线是静态虚线，没有 stroke-dashoffset 流动动画（站长 2026-11-26 决定 2）；
 *  - .reveal 的滚动淡入从 0.75 的不透明度开始（站长 2026-11-26 决定 2：原定 0.6，改为 0.75）；
 *  - 手机上长列表先显示前几张卡片：CSS 的 nth-child 与 lib/mobile-list.ts 的 MOBILE_INITIAL_CARDS 一致；
 *  - 输入框、下拉框在小屏用 16px（iOS 聚焦不放大），640px 起恢复 14px；
 *  - 兼容性矩阵与品牌页卡片里的披露文字不小于 12px（没有 text-[9px] / text-[10px] / text-[11px]）。
 * 运行：npx tsx --test tests/ui-css-guards.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { COMPAT_CELL_SKIN, COMPAT_CLAIM_TAG_CLASS, COMPAT_EXTERNAL_LINE_CLASS } from "../components/compat/CompatCellView";
import { MOBILE_INITIAL_CARDS } from "../lib/mobile-list";

const ROOT = path.resolve(__dirname, "..");
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const GLOBALS = read("app", "globals.css");
const MATRIX_CSS = read("components", "compat", "compat-matrix.module.css");

/** 某个选择器后面第一对花括号里的内容 */
function ruleBody(css: string, selector: RegExp): string {
  const m = selector.exec(css);
  assert.ok(m, `globals.css 里找不到 ${selector}`);
  const start = css.indexOf("{", m.index);
  const end = css.indexOf("}", start);
  return css.slice(start + 1, end);
}

const TOO_SMALL = /text-\[(?:9|10|11)px\]/;

describe("首页 Hero 连线（审计 PF-05）", () => {
  it(".hero-link 只保留虚线，没有动画", () => {
    const body = ruleBody(GLOBALS, /\.hero-link\s*\{/);
    assert.match(body, /stroke-dasharray/);
    assert.doesNotMatch(body, /animation/);
  });

  it("流动动画的关键帧已删除，减少动态效果的列表里也不再有 .hero-link", () => {
    assert.ok(!GLOBALS.includes("link-flow"));
    const reduced = GLOBALS.slice(GLOBALS.indexOf("@media (prefers-reduced-motion: reduce)"));
    assert.ok(!/\.hero-link/.test(reduced.slice(0, reduced.indexOf("/* 小屏或低性能"))));
  });
});

describe("滚动淡入（审计 UI-06）", () => {
  it(".reveal 用 reveal-up 关键帧，从 0.75 的不透明度开始", () => {
    assert.match(GLOBALS, /@keyframes reveal-up\s*\{\s*from\s*\{\s*opacity:\s*0\.75;/);
    assert.match(GLOBALS, /\.reveal\s*\{\s*animation:\s*reveal-up linear both;/);
  });

  it("@theme 里给 .fade-up 用的 fade-up 关键帧不变（从 0 开始）", () => {
    assert.match(GLOBALS, /@keyframes fade-up\s*\{\s*from\s*\{\s*opacity:\s*0;/);
  });
});

describe("手机上长列表先显示前几张（审计 UI-12）", () => {
  it("CSS 隐藏第 MOBILE_INITIAL_CARDS + 1 张起的卡片，只在 48rem 以下生效", () => {
    const rule = `[data-mobile-collapsed] > li:nth-child(n + ${MOBILE_INITIAL_CARDS + 1})`;
    const at = GLOBALS.indexOf(rule);
    assert.ok(at >= 0, `globals.css 缺少 ${rule}`);
    assert.match(GLOBALS.slice(GLOBALS.lastIndexOf("@media", at), at), /@media \(width < 48rem\)/);
  });

  it("这条规则不在任何 @layer 里（要盖过卡片上 flex 之类的工具类）", () => {
    const at = GLOBALS.indexOf("[data-mobile-collapsed]");
    const before = GLOBALS.slice(0, at);
    // 规则之前每个 @layer 块都已经闭合：花括号的开合数相等时，规则在最外层
    const depth = (before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);
    assert.equal(depth, 1, "规则应当只在 @media 一层里");
  });
});

describe("输入框字号（审计 UI-05）", () => {
  it(".input / .select / .textarea 小屏 16px，640px 起 14px", () => {
    const body = ruleBody(GLOBALS, /\.input,\s*\.select,\s*\.textarea\s*\{/);
    assert.match(body, /\btext-base\b/);
    assert.match(body, /\bsm:text-sm\b/);
  });
});

describe("披露文字不小于 12px（审计 UI-04）", () => {
  it("兼容性卡片的品牌自述、品牌方数据与本站检测三种文字", () => {
    for (const cls of [COMPAT_CLAIM_TAG_CLASS, COMPAT_EXTERNAL_LINE_CLASS, COMPAT_CELL_SKIN.site]) assert.doesNotMatch(cls, TOO_SMALL, cls);
  });

  it("兼容性矩阵的 CSS Module", () => {
    assert.doesNotMatch(MATRIX_CSS, TOO_SMALL);
  });

  it("蓝青色小标签 .kicker-lab", () => {
    assert.doesNotMatch(ruleBody(GLOBALS, /\.kicker-lab\s*\{/), TOO_SMALL);
  });
});
