/**
 * 全站作者署名（站长 2026-12-01 决定）。
 *  - 指南与对比文章：页头写「作者：凯文 Kevin · 所属平台：Airport Compare Lab」，作者名链接到关于页的作者档案 /about/#author；
 *    发布与更新日期仍是页面上真实的首发、页面更新日期（<time>）；文章底部有作者介绍与「更多文章」入口；
 *  - 结构化数据：Article.author 是作者 Person（与关于页的 Person 同一个 @id），不再是 Organization；
 *  - 品牌档案页不变：仍署「机场比较编辑部」，链接到 /about/，Article.author 仍是 Organization；
 *  - 署名由内容类型决定（lib/author.ts），不读 frontmatter：文章 frontmatter 的 author 字段没有改动，
 *    导入脚本重跑也不会把署名改回去。
 * 运行：npx tsx --test tests/author-byline.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ArticleDatesModule from "../components/article/ArticleDates";
import type * as ArticleLayoutModule from "../components/article/ArticleLayout";
import type * as ComparisonLayoutModule from "../components/article/ComparisonArticleLayout";
import type * as ArticlesModule from "../lib/articles";
import { AUTHOR, AUTHOR_PATH, bylineNameFor, EDITORIAL_TEAM_NAME } from "../lib/author";
import type * as ComparisonsModule from "../lib/comparisons";
import { articleJsonLd, authorPersonJsonLd, authorRefJsonLd, AUTHOR_PERSON_ID, brandPageJsonLd } from "../lib/seo";
import { SITE_URL } from "../lib/site";

// 模板经由 lib/data.ts 等加载 import "server-only"，在 Node 里直接加载会抛错，先换成空模块；
// 正文用 next-mdx-remote 渲染，只能在 RSC 环境里加载，这里换成空组件；.css 换成空对象（与 tests/sitemap-lastmod.test.ts 相同）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const articleBodyFile = localRequire.resolve("../components/article/ArticleBody");
localRequire.cache[articleBodyFile] = { id: articleBodyFile, filename: articleBodyFile, loaded: true, exports: { ArticleBody: () => null } } as unknown as NodeModule;
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const { getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const { ArticleLayout } = localRequire("../components/article/ArticleLayout") as typeof ArticleLayoutModule;
const { ComparisonArticleLayout } = localRequire("../components/article/ComparisonArticleLayout") as typeof ComparisonLayoutModule;
const { AuthorByline, AuthorBox } = localRequire("../components/article/ArticleDates") as typeof ArticleDatesModule;

const ROOT = path.resolve(__dirname, "..");
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const text = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
const BYLINE = "作者：凯文 Kevin · 所属平台：Airport Compare Lab";
/** Node 里直接加载的 next/link 不知道 trailingSlash 配置，会去掉结尾斜杠，两种写法都认 */
const AUTHOR_LINK = /作者：<a [^>]*href="\/about\/?#author"[^>]*>凯文 Kevin<\/a>/;
const LATER = "2026-12-31";

describe("作者资料只有一处（lib/author.ts）", () => {
  it("署名、平台与链接目标", () => {
    assert.equal(AUTHOR.displayName, "凯文 Kevin");
    assert.equal(AUTHOR.platform, "Airport Compare Lab");
    assert.equal(AUTHOR_PATH, "/about/#author");
    assert.equal(bylineNameFor("guide"), "凯文 Kevin");
    assert.equal(bylineNameFor("comparison"), "凯文 Kevin");
    assert.equal(bylineNameFor("brand"), "机场比较编辑部");
    assert.equal(EDITORIAL_TEAM_NAME, "机场比较编辑部");
  });

  it("AuthorByline：作者名紧跟在「作者：」后面，是指向作者档案的链接", () => {
    const html = renderToStaticMarkup(createElement(AuthorByline));
    assert.match(html, AUTHOR_LINK);
    assert.equal(text(html), BYLINE);
  });

  it("AuthorBox：头像是 SVG，姓名链接到作者档案，简介是站长原文，「更多文章」指向传入的列表页", () => {
    const html = renderToStaticMarkup(createElement(AuthorBox, { moreHref: "/guides/", moreLabel: "全部选购指南" }));
    assert.match(html, /<aside aria-label="关于作者"/);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.doesNotMatch(html, /<img\b/);
    assert.match(html, /<a [^>]*href="\/about\/?#author"[^>]*>凯文 Kevin<\/a>/);
    assert.ok(html.includes(AUTHOR.bio[1]));
    assert.match(html, /<a [^>]*href="\/guides\/?"[^>]*>更多文章/);
    assert.doesNotMatch(text(html), /学历|认证|获奖|邮箱|微信/);
  });
});

describe("指南模板的署名", () => {
  const guides = getPublishedGuides();

  it("每篇已发布的指南：页头署凯文并链接到作者档案，底部有作者介绍与「更多文章」→ /guides/", () => {
    assert.ok(guides.length > 0);
    for (const guide of guides) {
      const fm = guide.frontmatter;
      const html = renderToStaticMarkup(createElement(ArticleLayout, { article: guide, path: `/guides/${fm.slug}/`, pageModified: LATER, breadcrumbs: [], related: [] }));
      const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
      assert.match(header, AUTHOR_LINK, fm.slug);
      assert.ok(text(header).includes(BYLINE), fm.slug);
      // 发布与更新日期是页面上真实的日期
      assert.ok(header.includes(`<time dateTime="${fm.publishedAt}">`) && header.includes(`<time dateTime="${LATER}">`), fm.slug);
      assert.ok(!text(html).includes(`作者：${EDITORIAL_TEAM_NAME}`), `${fm.slug} 还写着编辑部署名`);
      const box = html.slice(html.indexOf('<aside aria-label="关于作者"'));
      assert.ok(html.includes('<aside aria-label="关于作者"'), `${fm.slug} 底部没有作者介绍`);
      assert.match(box.slice(0, box.indexOf("</aside>")), /<a [^>]*href="\/guides\/?"[^>]*>更多文章/, fm.slug);
    }
  });
});

describe("对比文章模板的署名", () => {
  const entries = getPublishedComparisonEntries();

  it("每篇已发布的对比文章：页头「作者 · 所属平台 · 首发 · 页面更新」，底部「更多文章」→ /articles/", () => {
    assert.ok(entries.length > 0);
    for (const entry of entries) {
      const article = entry.article;
      assert.ok(article, entry.slug);
      const fm = article.frontmatter;
      const html = renderToStaticMarkup(
        createElement(ComparisonArticleLayout, { entry, article, pageModified: LATER, breadcrumbs: [], compareHref: "/compare/", relatedGuides: [], relatedComparisons: [], next: null }),
      );
      assert.match(html, AUTHOR_LINK, entry.slug);
      assert.ok(text(html).includes(`${BYLINE} · 首发 ${fm.publishedAt} · 页面更新 ${LATER}`), entry.slug);
      assert.ok(!text(html).includes(`作者：${EDITORIAL_TEAM_NAME}`), `${entry.slug} 还写着编辑部署名`);
      const start = html.indexOf('<aside aria-label="关于作者"');
      assert.ok(start >= 0, `${entry.slug} 底部没有作者介绍`);
      assert.match(html.slice(start, html.indexOf("</aside>", start)), /<a [^>]*href="\/articles\/?"[^>]*>更多文章/, entry.slug);
    }
  });
});

describe("结构化数据里的作者", () => {
  it("指南与对比文章的 Article.author 是作者 Person，与关于页的 Person 同一个 @id；没有 sameAs 与邮箱", () => {
    const guide = getPublishedGuides()[0];
    const ld = articleJsonLd(guide, `/guides/${guide.frontmatter.slug}/`, { dateModified: LATER });
    assert.deepEqual(ld.author, { "@type": "Person", "@id": `${SITE_URL}/about/#author`, name: "凯文", alternateName: "Kevin", url: `${SITE_URL}/about/#author` });
    assert.deepEqual(ld.author, authorRefJsonLd());
    assert.equal(AUTHOR_PERSON_ID, `${SITE_URL}/about/#author`);
    assert.equal((authorPersonJsonLd() as Record<string, unknown>)["@id"], ld.author["@id"]);
    assert.deepEqual(ld.publisher, { "@id": `${SITE_URL}/#organization` });
    assert.equal("sameAs" in ld.author, false);
    assert.equal("email" in ld.author, false);
    const entry = getPublishedComparisonEntries()[0];
    assert.ok(entry.article);
    assert.deepEqual(articleJsonLd(entry.article, entry.path, { dateModified: LATER }).author, authorRefJsonLd());
  });

  it("品牌页不变：Article.author 仍是 Organization「机场比较编辑部」", () => {
    const nodes = brandPageJsonLd({
      path: "/brands/demo/",
      brandName: "示例云",
      publishedAt: "2026-11-12",
      modifiedAt: "2026-11-26",
      webPage: { title: "t", description: "d" },
      article: { headline: "h", description: "d", author: EDITORIAL_TEAM_NAME },
    });
    assert.deepEqual(nodes[1].author, { "@type": "Organization", name: "机场比较编辑部", url: `${SITE_URL}/about/` });
  });
});

describe("品牌档案页与文章 frontmatter 不动", () => {
  it("BrandHero 仍用「机场比较编辑部」作默认署名，不引用文章的作者署名组件", () => {
    const hero = read("components", "brand", "detail", "BrandHero.tsx");
    assert.match(hero, /const DEFAULT_AUTHOR = "机场比较编辑部"/);
    assert.doesNotMatch(hero, /AuthorByline|AuthorBox|lib\/author/);
  });

  it("两个文章模板不再把 frontmatter 的 author 交给署名组件", () => {
    for (const file of ["ArticleLayout.tsx", "ComparisonArticleLayout.tsx"]) {
      const src = read("components", "article", file);
      assert.doesNotMatch(src, /fm\.author/, file);
      assert.match(src, /<AuthorByline \/>/, file);
      assert.match(src, /<AuthorBox /, file);
    }
  });

  it("品牌档案文章（content/brands）的 frontmatter 署名都还是编辑部", () => {
    const dir = path.join(ROOT, "content", "brands");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mdx"));
    assert.ok(files.length > 0);
    for (const f of files) assert.match(fs.readFileSync(path.join(dir, f), "utf8"), /^author: "?机场比较编辑部"?\s*$/m, f);
  });
});
