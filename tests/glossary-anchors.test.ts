/**
 * 机场知识库的锚点（lib/glossary.ts、content/guides/glossary.mdx、components/home/KnowledgeBase.tsx；审计 TS-08、KW-06）。
 *  - 词条 id 用 github-slugger 按词条名算出，与 rehype-slug 给标题生成 id 的算法相同，互不重复；
 *  - 第一个词条是「机场」（先说明“机场”指什么）；
 *  - glossary.mdx 里分组是二级标题、每个词条一个三级标题，标题文字与 term 一字不差，词条 id 在页面上都找得到；
 *  - 首页知识库模块的链接只指向这些 id。
 * 运行：npx tsx --test tests/glossary-anchors.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import GithubSlugger, { slug } from "github-slugger";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { KnowledgeBase } from "../components/home/KnowledgeBase";
import { GLOSSARY } from "../lib/glossary";

/**
 * glossary.mdx 正文里的二、三级标题与它们在页面上的 id：与 lib/articles.ts 的 extractToc 相同的写法
 * （跳过代码块，去掉 * _ ` 强调符号，用同一个 GithubSlugger 依次生成，重复的标题会带 -1 这样的后缀）
 */
function glossaryHeadings(): { depth: 2 | 3; text: string; id: string }[] {
  const raw = fs.readFileSync(path.join(process.cwd(), "content", "guides", "glossary.mdx"), "utf8").replace(/\r\n/g, "\n");
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, "");
  const slugger = new GithubSlugger();
  const out: { depth: 2 | 3; text: string; id: string }[] = [];
  let inFence = false;
  for (const rawLine of body.split("\n")) {
    const line = rawLine.trimEnd();
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const text = m[2].replace(/[*_`]/g, "").trim();
    out.push({ depth: m[1].length as 2 | 3, text, id: slugger.slug(text) });
  }
  return out;
}

/** 首页知识库模块里每个链接的地址与锚点（next/link 在测试里会去掉结尾斜杠，锚点可能被转义） */
function knowledgeBaseLinks(): { path: string; hash: string }[] {
  const html = renderToStaticMarkup(createElement(KnowledgeBase));
  return [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => {
    const href = decodeURIComponent(m[1].replace(/&amp;/g, "&"));
    const i = href.indexOf("#");
    return { path: i < 0 ? href : href.slice(0, i), hash: i < 0 ? "" : href.slice(i + 1) };
  });
}

describe("词条 id（lib/glossary.ts）", () => {
  it("id 等于 github-slugger 按词条名算出的结果（与 rehype-slug 相同），互不重复", () => {
    for (const t of GLOSSARY) {
      assert.equal(t.id, slug(t.term), t.term);
      assert.equal(t.id, new GithubSlugger().slug(t.term), t.term);
    }
    assert.equal(new Set(GLOSSARY.map((t) => t.id)).size, GLOSSARY.length);
    assert.equal(new Set(GLOSSARY.map((t) => t.term)).size, GLOSSARY.length);
  });

  it("第一个词条是「机场」，属于「基本概念」；分组按第一次出现的顺序，「基本概念」在最前", () => {
    assert.equal(GLOSSARY[0].term, "机场");
    assert.equal(GLOSSARY[0].id, "机场");
    assert.equal(GLOSSARY[0].group, "基本概念");
    assert.deepEqual([...new Set(GLOSSARY.map((t) => t.group))], ["基本概念", "线路", "客户端", "分流与模式", "网络基础", "套餐"]);
  });

  it("词条摘要不提 VPN 与「科学上网」，每 GB 成本按同一计费类别比较", () => {
    for (const t of GLOSSARY) assert.doesNotMatch(`${t.term}${t.short}`, /VPN|科学上网/i, t.term);
    assert.match(GLOSSARY.find((t) => t.term === "每 GB 成本")?.short ?? "", /同一计费类别内/);
  });
});

describe("glossary.mdx 的标题与词条一一对应", () => {
  it("每个词条都有同名的三级标题", () => {
    const h3 = new Set(glossaryHeadings().filter((h) => h.depth === 3).map((h) => h.text));
    for (const t of GLOSSARY) assert.ok(h3.has(t.term), `glossary.mdx 没有三级标题「${t.term}」`);
  });

  it("每个分组都是二级标题；词条 id 在页面上都找得到，标题 id 互不重复", () => {
    const headings = glossaryHeadings();
    const h2 = new Set(headings.filter((h) => h.depth === 2).map((h) => h.text));
    for (const g of new Set(GLOSSARY.map((t) => t.group))) assert.ok(h2.has(g), `glossary.mdx 没有二级标题「${g}」`);
    const ids = headings.map((h) => h.id);
    assert.equal(new Set(ids).size, ids.length, "标题重复时 rehype-slug 会给后一个加 -1 后缀，词条链接就对不上了");
    for (const t of GLOSSARY) assert.ok(ids.includes(t.id), `页面上没有 id 为 ${t.id} 的标题（词条「${t.term}」）`);
  });
});

describe("首页知识库模块（components/home/KnowledgeBase.tsx）", () => {
  it("每个词条一个链接，都指向 /guides/glossary/ 的词条锚点", () => {
    const links = knowledgeBaseLinks();
    assert.equal(links.length, GLOSSARY.length);
    for (const l of links) assert.match(l.path, /^\/guides\/glossary\/?$/);
    assert.deepEqual(
      links.map((l) => l.hash),
      // 首页按分组输出，组内保持词条顺序
      [...new Set(GLOSSARY.map((t) => t.group))].flatMap((g) => GLOSSARY.filter((t) => t.group === g).map((t) => t.id)),
    );
  });

  it("链接的锚点在词条页上都存在", () => {
    const ids = new Set(glossaryHeadings().map((h) => h.id));
    for (const l of knowledgeBaseLinks()) assert.ok(ids.has(l.hash), `首页链接 #${l.hash} 在 glossary.mdx 里没有对应的标题`);
  });
});
