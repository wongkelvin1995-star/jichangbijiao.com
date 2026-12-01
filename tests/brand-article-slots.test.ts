import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { countArticleChars, splitBrandArticle } from "../lib/brand-article-slots";
import { BRAND_ARTICLE_SLOTS } from "../lib/schemas";

const FULL = BRAND_ARTICLE_SLOTS.map((s) => `## ${s.heading}\n\n${s.key} 的正文。\n`).join("\n");

describe("splitBrandArticle", () => {
  it("按固定的二级标题把正文拆到对应分节", () => {
    const r = splitBrandArticle(FULL);
    assert.deepEqual(Object.keys(r.slots), BRAND_ARTICLE_SLOTS.map((s) => s.key));
    assert.equal(r.slots.intro, "intro 的正文。");
    assert.deepEqual(r.unknownHeadings, []);
    assert.deepEqual(r.missingRequired, []);
    assert.equal(r.hasPreamble, false);
  });

  it("三级标题留在所属分节里，不会被当成新的分节", () => {
    const r = splitBrandArticle("## 品牌介绍与定位\n\n第一段。\n\n### 小标题\n\n第二段。\n");
    assert.match(r.slots.intro ?? "", /### 小标题/);
    assert.match(r.slots.intro ?? "", /第二段。/);
  });

  it("不在列表里的二级标题会被报出来，内容不进入任何分节", () => {
    const r = splitBrandArticle("## 品牌介绍与定位\n\n正文。\n\n## 品牌发展史\n\n编出来的故事。\n");
    assert.deepEqual(r.unknownHeadings, ["品牌发展史"]);
    assert.equal(r.slots.intro, "正文。");
    assert.ok(!JSON.stringify(r.slots).includes("编出来的故事"));
  });

  it("缺少必填分节、重复标题、标题前有正文都会被标出", () => {
    const r = splitBrandArticle("开头多写了一句。\n\n## 品牌介绍与定位\n\n正文。\n\n## 品牌介绍与定位\n\n又一段。\n");
    assert.equal(r.hasPreamble, true);
    assert.deepEqual(r.duplicateHeadings, ["品牌介绍与定位"]);
    assert.deepEqual(
      r.missingRequired,
      BRAND_ARTICLE_SLOTS.filter((s) => s.required && s.key !== "intro").map((s) => s.heading),
    );
  });

  it("只有标题没有内容的必填分节算缺失", () => {
    const r = splitBrandArticle("## 品牌介绍与定位\n\n## 核心特色与线路优势\n\n有内容。\n");
    assert.ok(r.missingRequired.includes("品牌介绍与定位"));
    assert.ok(!r.missingRequired.includes("核心特色与线路优势"));
  });

  it("代码块里的 ## 不算标题", () => {
    const r = splitBrandArticle("## 品牌介绍与定位\n\n```\n## 不是标题\n```\n\n正文。\n");
    assert.deepEqual(r.unknownHeadings, []);
    assert.match(r.slots.intro ?? "", /## 不是标题/);
  });
});

describe("countArticleChars", () => {
  it("不计入 Markdown 符号、空白与代码块", () => {
    assert.equal(countArticleChars("## 标题\n\n正文 **加粗** 内容。\n\n```\ncode here\n```\n"), "标题正文加粗内容。".length);
  });
});
