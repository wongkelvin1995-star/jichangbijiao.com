/**
 * sitemap 的 lastmod 与页面日期（审计 TS-05 / BG-06 / BG-07 / CC-09 / TS-10，审计复核 R1-02）。
 *  - 测速与检测记录页：本站收录日期 publishedAt（本站自己的速度测试没有这个字段，用测试日期）与更新记录里最近点名这一页的日期取较晚；
 *    WebPage 的 datePublished 是收录日期，dateModified 等于 lastmod；页面上的「测试时间」仍是测试日期，收录日期写在 <time> 里。
 *  - 指南与对比文章：正文 updatedAt 与点名日期取较晚；generateMetadata 的 article:modified_time 也是这个日期。
 *  - 固定页：页面显示的数据的最新日期与点名日期取较晚，没有条目点名时用最近一条更新记录；/updates/ 总是最近一条更新记录。
 *  - sitemap 里每个页面的 lastmod 都不早于点名它的更新记录，按 lastmod 增量提交（indexnow --sitemap --since）不会漏页。
 * 期望值在这里按原始数据（data/*.json 与文章 frontmatter）现算，不调用被测的日期函数。
 * 另外检查 lib/page-dates.ts 的各个日期函数，sitemap 与各页面的结构化数据用的就是它们。
 * 运行：npx tsx --test tests/sitemap-lastmod.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ComparisonPageModule from "../app/articles/[slug]/page";
import type * as GuidePageModule from "../app/guides/[slug]/page";
import type * as RecordPageModule from "../app/speedtests/[slug]/page";
import type * as SitemapModule from "../app/sitemap";
import type * as ArticleLayoutModule from "../components/article/ArticleLayout";
import type * as ComparisonLayoutModule from "../components/article/ComparisonArticleLayout";
import brandsJson from "../data/brands.json";
import changelogJson from "../data/changelog.json";
import fieldTestsJson from "../data/field-tests.json";
import plansJson from "../data/plans.json";
import speedTestsJson from "../data/speedtests.json";
import type * as ArticlesModule from "../lib/articles";
import { AUTHOR } from "../lib/author";
import type * as ComparisonsModule from "../lib/comparisons";
import { fieldTestPageTitle, fieldTestSlug } from "../lib/field-tests";
import { formatDateTime } from "../lib/format";
import { filterSitemapSince } from "../lib/indexnow";
import type * as PageDatesModule from "../lib/page-dates";
import { fieldTestSchema } from "../lib/schemas";
import { documentTitle } from "../lib/seo";
import type { FieldTest } from "../lib/types";

// app/sitemap.ts 与各页面都经由 lib/data.ts 读数据，它第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
// 指南与对比文章页的正文用 next-mdx-remote 渲染，它只能在 RSC 环境里加载；这里只取 generateMetadata，正文换成空组件
const articleBodyFile = localRequire.resolve("../components/article/ArticleBody");
localRequire.cache[articleBodyFile] = { id: articleBodyFile, filename: articleBodyFile, loaded: true, exports: { ArticleBody: () => null } } as unknown as NodeModule;
// 页面经由的组件可能引入 CSS Module，Node 没有 CSS 加载器；这里用不到样式，把 .css 换成空对象
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const sitemap = (localRequire("../app/sitemap") as typeof SitemapModule).default;
const { default: RecordPage, generateMetadata } = localRequire("../app/speedtests/[slug]/page") as typeof RecordPageModule;
const pageDates = localRequire("../lib/page-dates") as typeof PageDatesModule;
const { getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const { ArticleLayout } = localRequire("../components/article/ArticleLayout") as typeof ArticleLayoutModule;
const { ComparisonArticleLayout } = localRequire("../components/article/ComparisonArticleLayout") as typeof ComparisonLayoutModule;

const changelog = changelogJson as { id: string; date: string; affectedPaths: string[] }[];
const brandNames = new Map((brandsJson as { id: string; name: string }[]).map((b) => [b.id, b.name]));
/** 最近一条更新记录的日期：没有条目点名的固定页退到它 */
const newestLogDate = changelog.map((e) => e.date).sort().at(-1) as string;

/** 已公开的真实其他实测记录（含没有测试时间的） */
const realFieldTests = (fieldTestsJson as unknown[]).map((row): FieldTest => fieldTestSchema.parse(row)).filter((t) => t.status === "published" && !t.isExample);
/** 其中有测试时间的：页面上要显示测试时间 */
const fieldTests = realFieldTests.filter((t) => t.testedAt);
const realSpeedTests = (speedTestsJson as { slug: string; testedAt: string; status: string; isExample?: boolean }[]).filter((t) => t.status === "published" && !t.isExample);

/** 已公开的真实记录页：其他实测记录与本站速度测试（目前没有已公开的速度测试，有了以后同样检查） */
const records: { kind: "field" | "speed"; path: string; slug: string; testedAt: string; publishedAt: string }[] = [
  ...fieldTests.map((t) => ({
    kind: "field" as const,
    path: `/speedtests/${fieldTestSlug(t.id)}/`,
    slug: fieldTestSlug(t.id),
    testedAt: t.testedAt as string,
    // 收录日期来自数据；缺了由下面「公开的真实记录都有本站收录日期」报错，这里先按页面规则退到测试日期
    publishedAt: t.publishedAt ?? (t.testedAt as string).slice(0, 10),
  })),
  ...realSpeedTests.map((t) => ({ kind: "speed" as const, path: `/speedtests/${t.slug}/`, slug: t.slug, testedAt: t.testedAt, publishedAt: t.testedAt.slice(0, 10) })),
];

/** /speedtests/<记录>/，不含 /speedtests/ 列表页 */
const isRecordPath = (p: string) => /^\/speedtests\/[^/]+\/$/.test(p);

/** 更新记录里最近一次点名这一页的日期；没有条目点名时为 null */
function namedDate(path: string): string | null {
  return (
    changelog
      .filter((e) => e.affectedPaths.includes(path))
      .map((e) => e.date)
      .sort()
      .at(-1) ?? null
  );
}

/** 两个日期取较晚；第二个可以为空 */
const later = (a: string, b: string | null | undefined): string => (b && b > a ? b : a);

const entries = sitemap();
const lastmodByPath = new Map(entries.map((e) => [new URL(e.url).pathname, String(e.lastModified)]));

function lastmodOf(path: string): string {
  const lastmod = lastmodByPath.get(path);
  assert.ok(lastmod, `sitemap 里没有 ${path}`);
  return lastmod;
}

/** 去掉标签与 React 插入的注释后的文字 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
}

/** 页面里指定 @type 的 JSON-LD */
function jsonLd(html: string, type: string): Record<string, unknown> | undefined {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]) as Record<string, unknown>)
    .find((d) => d["@type"] === type);
}

/** sitemap 里的指南（不含 noindex 的）与对比文章：路径与正文 updatedAt */
const articlePages = [
  ...getPublishedGuides()
    .filter((a) => !a.frontmatter.noindex)
    .map((a) => ({ kind: "guide" as const, slug: a.frontmatter.slug, path: `/guides/${a.frontmatter.slug}/`, updatedAt: a.frontmatter.updatedAt })),
  ...getPublishedComparisonEntries().map((e) => ({ kind: "comparison" as const, slug: e.slug, path: e.path, updatedAt: e.updatedAt })),
];

describe("sitemap 的 lastmod", () => {
  it("记录页：本站收录日期与更新记录里最近点名这一页的日期取较晚；没有条目点名时就是收录日期，不跟着最近一条更新记录走", () => {
    assert.ok(records.length > 0);
    for (const r of records) assert.equal(lastmodOf(r.path), later(r.publishedAt, namedDate(r.path)), r.path);
  });

  it("指南与对比文章：正文 updatedAt 与更新记录里最近点名这一页的日期取较晚", () => {
    assert.ok(articlePages.length > 20);
    for (const p of articlePages) assert.equal(lastmodOf(p.path), later(p.updatedAt, namedDate(p.path)), p.path);
  });

  it("sitemap 里每个页面（含指南与对比文章）的 lastmod 都不早于点名它的更新记录", () => {
    let checked = 0;
    for (const [path, lastmod] of lastmodByPath) {
      const fromLog = namedDate(path);
      if (!fromLog) continue;
      checked += 1;
      assert.ok(lastmod >= fromLog, `${path} 的 lastmod ${lastmod} 早于点名它的更新记录 ${fromLog}`);
    }
    assert.ok(checked > 0);
  });

  it("按 lastmod 增量提交（indexnow --sitemap --since <日期>）不会漏掉更新记录点名过的页面", () => {
    const sitemapEntries = entries.map((e) => ({ loc: e.url, lastmod: String(e.lastModified) }));
    let checked = 0;
    for (const entry of changelog) {
      const named = entry.affectedPaths.filter((p) => lastmodByPath.has(p));
      if (!named.length) continue;
      const kept = new Set(filterSitemapSince(sitemapEntries, entry.date).kept.map((e) => new URL(e.loc).pathname));
      for (const p of named) {
        assert.ok(kept.has(p), `更新记录 ${entry.id} 点名了 ${p}，但 --sitemap --since ${entry.date} 会漏掉它（lastmod ${lastmodOf(p)}）`);
        checked += 1;
      }
    }
    assert.ok(checked > 0, "更新记录里没有点名任何 sitemap 里的页面，这一组检查没有对象");
    assert.ok(
      changelog.some((e) => e.affectedPaths.some(isRecordPath)),
      "更新记录里没有点名任何记录页，记录页的增量提交没有被检查到",
    );
  });
});

describe("文章页的 article:modified_time", () => {
  it("指南与对比文章的 generateMetadata 输出的修改时间等于 lastmod，发布时间是 frontmatter 的首发日期", async () => {
    // 在用例里才加载两个页面：页面引入的组件加载失败时只影响这一条，不连累整个文件
    const guidePage = localRequire("../app/guides/[slug]/page") as typeof GuidePageModule;
    const comparisonPage = localRequire("../app/articles/[slug]/page") as typeof ComparisonPageModule;
    for (const p of articlePages) {
      const meta = p.kind === "guide" ? await guidePage.generateMetadata({ params: Promise.resolve({ slug: p.slug }) }) : await comparisonPage.generateMetadata({ params: Promise.resolve({ slug: p.slug }) });
      const og = meta.openGraph as { modifiedTime?: string; publishedTime?: string } | undefined;
      assert.equal(og?.modifiedTime, lastmodOf(p.path), p.path);
      assert.ok(og?.publishedTime, `${p.path} 没有发布时间`);
    }
  });
});

describe("文章模板上的日期与署名（审计 BG-07、SC-06、CA-08）", () => {
  /** 比任何正文日期都晚的页面更新日期：模拟只改了数据表或卡片、在更新记录里点名的情形 */
  const LATER = "2026-12-31";
  /** 所有 <time dateTime="…"> 的值 */
  const times = (html: string) => [...html.matchAll(/<time dateTime="([^"]+)"/g)].map((m) => m[1]);

  it("指南：页头的首发、页面更新、资料核验都是 <time>；作者链接到关于页；不显示搜索意图", () => {
    const guide = getPublishedGuides().find((a) => a.frontmatter.reviewedAt) ?? getPublishedGuides()[0];
    const fm = guide.frontmatter;
    const html = renderToStaticMarkup(createElement(ArticleLayout, { article: guide, path: `/guides/${fm.slug}/`, pageModified: LATER, breadcrumbs: [], related: [] }));
    const t = text(html);
    for (const d of [fm.publishedAt, LATER, fm.updatedAt, ...(fm.reviewedAt ? [fm.reviewedAt] : [])]) assert.ok(times(html).includes(d), `${fm.slug} 缺少 <time dateTime="${d}">`);
    assert.ok(t.includes(`首发 ${fm.publishedAt}`) && t.includes(`页面更新 ${LATER}`), t.slice(0, 300));
    if (fm.reviewedAt) assert.ok(t.includes(`资料核验 ${fm.reviewedAt}`));
    // 2026-12-01 起指南署作者本人，链接到关于页的作者档案；详细检查在 tests/author-byline.test.ts
    assert.match(html, /作者：<a [^>]*href="\/about\/?#author"/);
    assert.ok(t.includes(`作者：${AUTHOR.displayName} · 所属平台：${AUTHOR.platform}`));
    assert.ok(!t.includes("搜索意图"), "页头不再显示搜索意图（审计 CA-08）");
    assert.ok(!t.includes("读者反馈与纠错·"), "反馈表单的标题不再重复文章标题（审计 CA-08）");
  });

  it("指南页脚：正文最近修改与页面更新分开写；两者相同时不重复，不同时链接到更新记录", () => {
    const guide = getPublishedGuides()[0];
    const fm = guide.frontmatter;
    const render = (pageModified: string) =>
      text(renderToStaticMarkup(createElement(ArticleLayout, { article: guide, path: `/guides/${fm.slug}/`, pageModified, breadcrumbs: [], related: [] })));
    const later = render(LATER);
    assert.ok(later.includes(`首次发布 ${fm.publishedAt} · 正文最近修改 ${fm.updatedAt} · 页面更新 ${LATER}（页面其他部分的改动见更新记录）`), later);
    const same = render(fm.updatedAt);
    assert.ok(same.includes(`首次发布 ${fm.publishedAt} · 正文最近修改 ${fm.updatedAt}`), same);
    assert.ok(!same.includes("页面其他部分的改动见"));
  });

  it("对比文章：页头写「作者 · 首发 · 页面更新」，页脚在资料整理后补页面更新，日期都是 <time>", () => {
    const entry = getPublishedComparisonEntries()[0];
    const article = entry.article;
    assert.ok(article);
    const fm = article.frontmatter;
    const render = (pageModified: string) =>
      renderToStaticMarkup(
        createElement(ComparisonArticleLayout, { entry, article, pageModified, breadcrumbs: [], compareHref: "/compare/", relatedGuides: [], relatedComparisons: [], next: null }),
      );
    const html = render(LATER);
    const t = text(html);
    assert.ok(t.includes(`作者：${AUTHOR.displayName} · 所属平台：${AUTHOR.platform} · 首发 ${fm.publishedAt} · 页面更新 ${LATER}`), t.slice(0, 400));
    assert.match(html, /作者：<a [^>]*href="\/about\/?#author"/);
    assert.ok(t.includes(`首次发布 ${fm.publishedAt}，资料整理 ${fm.updatedAt}，页面更新 ${LATER}`));
    for (const d of [fm.publishedAt, LATER, fm.updatedAt, ...(fm.reviewedAt ? [fm.reviewedAt] : [])]) assert.ok(times(html).includes(d), `${entry.slug} 缺少 <time dateTime="${d}">`);
    const same = text(render(fm.updatedAt));
    assert.ok(same.includes(`首次发布 ${fm.publishedAt}，资料整理 ${fm.updatedAt}`));
    assert.ok(!same.includes(`资料整理 ${fm.updatedAt}，页面更新`), "页面更新与资料整理相同时不重复");
  });
});

describe("记录页渲染出的日期与标题", () => {
  it("WebPage 的 datePublished 是本站收录日期、dateModified 等于 lastmod；页面上仍显示测试时间，收录日期写在 <time> 里", async () => {
    for (const r of records) {
      const html = renderToStaticMarkup(await RecordPage({ params: Promise.resolve({ slug: r.slug }) }));
      const webPage = jsonLd(html, "WebPage");
      assert.equal(webPage?.dateModified, lastmodOf(r.path), r.path);
      assert.equal(webPage?.datePublished, r.publishedAt, r.path);
      // 有时间段或日期范围的记录写日期加时段（2026-12-11 起），页面上至少要有测试日期
      assert.ok(text(html).includes(formatDateTime(r.testedAt)) || text(html).includes(r.testedAt.slice(0, 10)), `${r.path} 页面上没有显示测试时间`);
      // 本站自己的速度测试没有单独的收录日期，不显示这一行
      if (r.kind === "field") assert.ok(html.includes(`<time dateTime="${r.publishedAt}"`), `${r.path} 页面上没有用 <time> 写出本站收录日期`);
    }
  });

  it("generateMetadata 的 Title 与记录页、面包屑同一套名称（fieldTestPageTitle），站名后缀按显示宽度决定（审计 TS-06）", async () => {
    for (const t of fieldTests) {
      const brandName = brandNames.get(t.brandId);
      assert.ok(brandName, t.id);
      const siblings = fieldTests.filter((s) => s.brandId === t.brandId);
      const meta = await generateMetadata({ params: Promise.resolve({ slug: fieldTestSlug(t.id) }) });
      assert.deepEqual(meta.title, { absolute: documentTitle(fieldTestPageTitle(t, brandName, siblings)) }, t.id);
    }
  });
});

describe("页面日期函数（lib/page-dates.ts，审计 TS-05、BG-07、TS-10）", () => {
  /** 原始数据里最早的更新记录日期：网站首版上线日 */
  const launch = changelog.map((e) => e.date).sort()[0];

  it("首版上线日取最早一条更新记录的日期", () => {
    assert.equal(pageDates.getSiteLaunchDate(), launch);
  });

  it("公开的真实记录都有本站收录日期 publishedAt，不早于首版上线日，也不早于测试日期", () => {
    assert.ok(realFieldTests.length > 0);
    for (const t of realFieldTests) {
      assert.ok(t.publishedAt, `${t.id} 没有 publishedAt`);
      assert.ok(t.publishedAt >= launch, `${t.id} 的收录日期 ${t.publishedAt} 早于首版上线日 ${launch}`);
      if (t.testedAt) assert.ok(t.publishedAt >= t.testedAt.slice(0, 10), `${t.id} 的收录日期早于测试日期`);
    }
  });

  it("记录页：发布日期是收录日期；页面更新日期是收录日期与点名日期取较晚，没有条目点名时就是收录日期", () => {
    for (const t of fieldTests) {
      const path = `/speedtests/${fieldTestSlug(t.id)}/`;
      const dates = pageDates.getRecordPageDates(path, t);
      assert.equal(dates.publishedAt, t.publishedAt, path);
      assert.equal(dates.modifiedAt, later(t.publishedAt as string, namedDate(path)), path);
    }
    // 用一个不会被点名的路径检查「没有条目点名」这一支，不依赖现有数据里恰好有没被点名的记录
    assert.deepEqual(pageDates.getRecordPageDates("/speedtests/__never-named__/", { publishedAt: "2026-11-13", testedAt: "2026-07-01T00:00:00+08:00" }), {
      publishedAt: "2026-11-13",
      modifiedAt: "2026-11-13",
    });
    // 本站自己的速度测试没有收录日期，用测试日期（北京时间）
    assert.deepEqual(pageDates.getRecordPageDates("/speedtests/__never-named__/", { testedAt: "2026-07-01T21:30:00+08:00" }), {
      publishedAt: "2026-07-01",
      modifiedAt: "2026-07-01",
    });
    assert.deepEqual(pageDates.getRecordPageDates("/speedtests/__never-named__/", { testedAt: null }), { publishedAt: null, modifiedAt: null });
  });

  it("指南与对比文章：页面更新日期是正文 updatedAt 与点名日期取较晚", () => {
    const pages = [
      ...getPublishedGuides().map((a) => ({ path: `/guides/${a.frontmatter.slug}/`, updatedAt: a.frontmatter.updatedAt })),
      ...getPublishedComparisonEntries().map((e) => ({ path: e.path, updatedAt: e.updatedAt })),
    ];
    assert.ok(pages.length > 20);
    for (const p of pages) assert.equal(pageDates.getArticlePageLastModified(p.path, p.updatedAt), later(p.updatedAt, namedDate(p.path)), p.path);
  });

  it("固定页：页面显示的数据的最新日期与点名日期取较晚；没有条目点名时用最近一条更新记录；sitemap 与页面用同一个日期", () => {
    const realBrands = (brandsJson as { id: string; status: string; isExample?: boolean; updatedAt: string }[]).filter((b) => b.status === "published" && !b.isExample);
    const realIds = new Set(realBrands.map((b) => b.id));
    const brandsDate = realBrands.map((b) => b.updatedAt).sort().at(-1) as string;
    const plansDate = (plansJson as { brandId: string; updatedAt: string }[])
      .filter((p) => realIds.has(p.brandId))
      .map((p) => p.updatedAt)
      .sort()
      .at(-1) as string;
    const dataDate: Record<string, string | undefined> = {
      "/guides/": getPublishedGuides()
        .map((a) => a.frontmatter.updatedAt)
        .sort()
        .at(-1),
      "/pricing/": plansDate,
      "/brands/": brandsDate,
      "/statistics/": later(brandsDate, plansDate),
      "/speedtests/": [...realSpeedTests.map((t) => t.testedAt.slice(0, 10)), ...realFieldTests.map((t) => t.publishedAt ?? "")]
        .filter(Boolean)
        .sort()
        .at(-1),
    };
    const staticPaths = [...lastmodByPath.keys()].filter((p) => !/^\/(brands|guides|articles|speedtests)\/[^/]+\/$/.test(p) && p !== "/articles/");
    assert.ok(staticPaths.length >= 14, staticPaths.join(" "));
    for (const p of staticPaths) {
      // 更新记录页显示的就是这份记录：每加一条它就变了，总是取最近一条
      const fromLog = p === "/updates/" ? newestLogDate : (namedDate(p) ?? newestLogDate);
      const expected = later(fromLog, dataDate[p]);
      assert.equal(pageDates.getStaticPageLastModified(p), expected, p);
      assert.equal(lastmodOf(p), expected, p);
    }
  });

  it("对比文章列表：列表里文章的最新 updatedAt 与点名日期取较晚，与 sitemap 相同", () => {
    const newest = getPublishedComparisonEntries()
      .map((e) => e.updatedAt)
      .sort()
      .at(-1) as string;
    const expected = later(namedDate("/articles/") ?? newestLogDate, newest);
    assert.equal(pageDates.getArticlesIndexLastModified(), expected);
    assert.equal(lastmodOf("/articles/"), expected);
  });

  it("资料统计的数据起点是最早收录的真实品牌的日期", () => {
    const start = (brandsJson as { createdAt: string; status: string; isExample?: boolean }[])
      .filter((b) => b.status === "published" && !b.isExample)
      .map((b) => b.createdAt)
      .sort()[0];
    assert.equal(pageDates.getBrandDataStartDate(), start);
  });
});
