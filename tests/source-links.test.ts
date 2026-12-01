/**
 * 文章底部「资料来源」的链接（components/article/SourcesList.tsx，审计 TS-07）。
 *  - 站内来源（以单个 / 开头）是普通站内链接：不带 rel、不开新窗口；
 *  - 站外编辑引用维持原来的新窗口与 rel="noopener noreferrer nofollow"；以 // 开头的协议相对地址算站外；
 *  - 没有地址的来源只显示标题；查阅日期与备注的写法不变，备注前的分隔符由模板决定；
 *  - 所有已发布的指南与对比文章，站内来源渲染出来都没有 nofollow；
 *  - 两个文章模板（指南 ArticleLayout、对比文章 ComparisonArticleLayout）都用 SourcesList，整页渲染后站内链接没有 nofollow。
 * 运行：npx tsx --test tests/source-links.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ArticleLayoutModule from "../components/article/ArticleLayout";
import type * as ComparisonLayoutModule from "../components/article/ComparisonArticleLayout";
import { isInternalSourceUrl, SourcesList } from "../components/article/SourcesList";
import type * as ArticlesModule from "../lib/articles";
import type * as ComparisonsModule from "../lib/comparisons";
import type { ArticleSource } from "../lib/types";

// lib/articles.ts 第一行是 import "server-only"：先换成空模块再加载（每个测试文件在单独的进程里运行）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
// 文章正文用 next-mdx-remote 渲染，它只能在 RSC 环境里加载；这里只看模板本身，正文换成空组件
const articleBodyFile = localRequire.resolve("../components/article/ArticleBody");
localRequire.cache[articleBodyFile] = { id: articleBodyFile, filename: articleBodyFile, loaded: true, exports: { ArticleBody: () => null } } as unknown as NodeModule;
// 模板经由的组件可能引入 CSS Module，Node 没有 CSS 加载器；这里用不到样式，把 .css 换成空对象
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const { getComparisonArticles, getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const { ArticleLayout } = localRequire("../components/article/ArticleLayout") as typeof ArticleLayoutModule;
const { ComparisonArticleLayout } = localRequire("../components/article/ComparisonArticleLayout") as typeof ComparisonLayoutModule;

const render = (sources: ArticleSource[], noteSeparator: " — " | "：" = " — ") => renderToStaticMarkup(createElement(SourcesList, { sources, noteSeparator }));

/** 每个 <a …> 开始标签，按出现顺序 */
const anchors = (html: string) => [...html.matchAll(/<a\s[^>]*>/g)].map((m) => m[0]);

describe("isInternalSourceUrl", () => {
  it("以单个 / 开头的是站内；// 开头、http(s) 与相对路径都不是", () => {
    assert.equal(isInternalSourceUrl("/pricing/"), true);
    assert.equal(isInternalSourceUrl("/methodology/#sources"), true);
    assert.equal(isInternalSourceUrl("//x"), false);
    assert.equal(isInternalSourceUrl("//example.com/a/"), false);
    assert.equal(isInternalSourceUrl("https://example.com/"), false);
    assert.equal(isInternalSourceUrl("pricing/"), false);
  });
});

describe("SourcesList 的输出", () => {
  it("站内来源：普通链接，没有 rel、没有 target", () => {
    const html = render([{ title: "价格总表", url: "/pricing/" }]);
    const [a] = anchors(html);
    // 测试里直接加载的 next/link 不知道构建时的 trailingSlash 配置，会去掉结尾斜杠，所以只比较路径前缀
    assert.match(a, /href="\/pricing\/?"/);
    assert.doesNotMatch(a, /\srel=/);
    assert.doesNotMatch(a, /\starget=/);
    assert.match(a, /class="link-inline"/);
  });

  it("站外来源：新窗口打开，rel 维持 noopener noreferrer nofollow；// 开头的也按站外处理", () => {
    const html = render([
      { title: "官网", url: "https://example.com/plans" },
      { title: "协议相对", url: "//example.com/x" },
    ]);
    const list = anchors(html);
    assert.equal(list.length, 2);
    for (const a of list) {
      assert.match(a, /target="_blank"/);
      assert.match(a, /rel="noopener noreferrer nofollow"/);
    }
  });

  it("没有地址只显示标题；查阅日期与备注照旧，备注前的分隔符由模板决定", () => {
    const sources: ArticleSource[] = [{ title: "编辑整理", url: null, accessedAt: "2026-11-24", note: "按已核实套餐计算" }];
    const guide = render(sources, " — ");
    assert.equal(anchors(guide).length, 0);
    const text = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
    assert.equal(text(guide), "编辑整理（查阅于 2026-11-24） — 按已核实套餐计算");
    assert.equal(text(render(sources, "：")), "编辑整理（查阅于 2026-11-24）：按已核实套餐计算");
    assert.match(guide, /^<ol class="mt-4 space-y-2 text-sm text-slate-300" style="list-style:decimal;padding-left:1.25rem">/);
  });
});

describe("已发布的指南与对比文章", () => {
  it("站内来源都没有 nofollow、不开新窗口；站外来源维持原 rel", () => {
    const articles = [...getPublishedGuides(), ...getComparisonArticles().filter((a) => a.frontmatter.status === "published")];
    let internal = 0;
    for (const article of articles) {
      const sources = article.frontmatter.sources;
      const html = render(sources);
      const list = anchors(html);
      const withUrl = sources.filter((s) => !!s.url);
      assert.equal(list.length, withUrl.length, article.frontmatter.slug);
      withUrl.forEach((s, i) => {
        const a = list[i];
        if (isInternalSourceUrl(s.url as string)) {
          internal += 1;
          assert.doesNotMatch(a, /nofollow/, `${article.frontmatter.slug}：${s.url}`);
          assert.doesNotMatch(a, /\starget=/, `${article.frontmatter.slug}：${s.url}`);
        } else {
          assert.match(a, /rel="noopener noreferrer nofollow"/, `${article.frontmatter.slug}：${s.url}`);
        }
      });
    }
    assert.ok(internal > 0, "已发布文章里没有站内来源，这一组检查没有对象");
  });
});

describe("两个文章模板都用 SourcesList", () => {
  /** 「资料来源」一节里的有序列表 */
  const sourcesOl = (html: string) => /<section[^>]*aria-labelledby="sources-heading"[\s\S]*?(<ol[\s\S]*?<\/ol>)/.exec(html)?.[1] ?? "";
  /** 指向站内（以单个 / 开头）却带 nofollow 或新窗口的链接 */
  const badInternal = (html: string) => anchors(html).filter((a) => /href="\/(?!\/)/.test(a) && (/nofollow/.test(a) || /\starget=/.test(a)));

  it("指南页整页渲染：资料来源与 SourcesList 的输出相同，站内链接都没有 nofollow、不开新窗口", () => {
    const guides = getPublishedGuides().filter((a) => a.frontmatter.sources.length);
    assert.ok(guides.length > 0);
    for (const article of guides) {
      const fm = article.frontmatter;
      const html = renderToStaticMarkup(
        createElement(ArticleLayout, { article, path: `/guides/${fm.slug}/`, pageModified: fm.updatedAt, breadcrumbs: [], related: [] }),
      );
      assert.equal(sourcesOl(html), render(fm.sources, " — "), fm.slug);
      assert.deepEqual(badInternal(html), [], fm.slug);
    }
  });

  it("对比文章页整页渲染：资料来源与 SourcesList 的输出相同（备注前用「：」），站内链接都没有 nofollow、不开新窗口", () => {
    const entries = getPublishedComparisonEntries();
    assert.ok(entries.length > 0);
    for (const entry of entries) {
      const article = entry.article;
      assert.ok(article, entry.slug);
      const html = renderToStaticMarkup(
        createElement(ComparisonArticleLayout, {
          entry,
          article,
          pageModified: article.frontmatter.updatedAt,
          breadcrumbs: [],
          compareHref: "/compare/",
          relatedGuides: [],
          relatedComparisons: [],
          next: null,
        }),
      );
      if (article.frontmatter.sources.length) assert.equal(sourcesOl(html), render(article.frontmatter.sources, "："), entry.slug);
      assert.deepEqual(badInternal(html), [], entry.slug);
    }
  });
});
