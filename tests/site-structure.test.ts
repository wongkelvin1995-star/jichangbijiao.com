/**
 * 站点结构（审计 KW-02、KW-09、KW-10，站长 2026-11-26 决定 5）：
 *  - 主导航有「对比文章」，放在「品牌百科」之后，「资料统计」仍在；页脚 FOOTER_NAV 各组之间没有重复地址；
 *  - 「精选指南」固定为各主题的代表文章，不随更新日期轮换，不与 FOOTER_NAV 重复；
 *  - /guides/ 的主题分组：每篇已发布的指南恰好落在一组，标签不会同时命中两组，代表文章属于本组并排第一；
 *  - 替换跨页同名 H2 的两个常量（lib/hub-headings.ts）不再与其他页面的 H1 同名；
 *  - /updates/ 的受影响页面用页面名称作链接文字，名称取自页面已有的叫法；打不开的地址（与 lib/static-params.ts 的合法地址对照）没有名称、不做成链接。
 * 第二部分检查页面与组件实际用上了这些规则（阶段 B）：
 *  - 页脚的站内链接只来自 FOOTER_NAV 与「精选指南」，每个地址只出现一次，底栏不再重复；layout 不再写 icons（审计 BG-10）；
 *  - /guides/ 按主题分组、/compare/ 与 /ranking/ 用常量标题、/updates/ 用页面名称；
 *  - 六个枢纽页的 WebPage dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）；
 *  - 首页与 /ranking/ 只放节点性能实验室的摘要，完整的地区面板只在 /speedtests/（站长 2026-11-26 决定 9）；
 *  - 通用按钮的链接在可见文字后紧跟 sr-only 的对象名，渲染出来的读屏名称两两不同（审计 KW-09）；
 *  - 首页的小标题不跳级、/compare/ 的 Title 空格（审计 TS-06），首页与问答的几处文字（审计 UI-10、SC-04、KW-06）。
 * 期望值都按数据与 frontmatter 现算，不写死篇数与标题。
 * 运行：npx tsx --test tests/site-structure.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ComparisonCardModule from "../components/article/ComparisonCard";
import type * as BrandCardModule from "../components/brand/BrandCard";
import type * as CompatEvidenceListModule from "../components/compat/CompatEvidenceList";
import type * as PricingValueModule from "../components/home/PricingValue";
import type * as FooterModule from "../components/layout/Footer";
import type * as ArticlesModule from "../lib/articles";
import type * as ComparisonsModule from "../lib/comparisons";
import type * as DataModule from "../lib/data";
import type * as FaqModule from "../lib/faq";
import type * as FeedbackDisplayModule from "../lib/feedback-display";
import type * as FieldTestsModule from "../lib/field-tests";
import type * as GlossaryModule from "../lib/glossary";
import type * as GuideTopicsModule from "../lib/guide-topics";
import { COMPARE_EDITORIAL_HEADING, RANKING_METHOD_HEADING } from "../lib/hub-headings";
import type * as PageLabelsModule from "../lib/page-labels";
import type * as SiteModule from "../lib/site";
import type * as StaticParamsModule from "../lib/static-params";
import type { Article } from "../lib/types";
import type * as ViewModelsModule from "../lib/view-models";

// 按正式环境加载：不带草稿、不带演示数据（INCLUDE_EXAMPLE_DATA 在 lib/site.ts 加载时读取，必须在加载前设好；与 tests/static-params.test.ts 相同）
const savedPreview = process.env.CONTENT_PREVIEW;
delete process.env.CONTENT_PREVIEW;
process.env.INCLUDE_EXAMPLE_DATA = "false";
if (process.env.NODE_ENV === "development") (process.env as Record<string, string>).NODE_ENV = "test";

// lib/articles.ts、lib/data.ts 与 lib/page-labels.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载（与 tests/region-guides.test.ts 相同）；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { FOOTER_NAV, MAIN_NAV } = localRequire("../lib/site") as typeof SiteModule;
const { featuredGuideLinks, groupGuidesByTopic, GUIDE_TOPICS, guideTopicOf, tagTopicsOf } = localRequire("../lib/guide-topics") as typeof GuideTopicsModule;
const { articleUrl, getGuideBySlug, getGuides, getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getComparisonEntryBySlug, getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const { getBrandById, getBrandBySlug, getChangeLog, getFieldTestsByBrand, getRealFieldTests } = localRequire("../lib/data") as typeof DataModule;
const { fieldTestName, fieldTestPageTitle, fieldTestSlug } = localRequire("../lib/field-tests") as typeof FieldTestsModule;
const { createPageLabeler } = localRequire("../lib/page-labels") as typeof PageLabelsModule;
const { brandStaticParams, comparisonStaticParams, guideStaticParams, recordStaticParams } = localRequire("../lib/static-params") as typeof StaticParamsModule;
const { COMPARE_FAQ, homeFaq, homeFaqGroups } = localRequire("../lib/faq") as typeof FaqModule;
/** 首页 FAQ 用的数字是首页现算后传进去的；这里用一组示例数字，只检查文字与条数 */
const FAQ_FACTS = { brandCount: 19, planCount: 352, periodicPlanCount: 283, periodicUnlimitedCount: 283, limitedPackRange: { min: 1, max: 3 }, guideCount: 21, comparisonCount: 6 };
const HOME_FAQ = homeFaq(FAQ_FACTS);
const { REVIEW_TARGETS_SHOWN_PUBLICLY } = localRequire("../lib/feedback-display") as typeof FeedbackDisplayModule;
const { GLOSSARY } = localRequire("../lib/glossary") as typeof GlossaryModule;
const { getBrandSummaries, getCompatRows } = localRequire("../lib/view-models") as typeof ViewModelsModule;
// 组件也在环境变量设好之后加载：它们经由 lib/site.ts 读取 INCLUDE_EXAMPLE_DATA
const { Footer } = localRequire("../components/layout/Footer") as typeof FooterModule;
const { ComparisonCard } = localRequire("../components/article/ComparisonCard") as typeof ComparisonCardModule;
const { BrandCard } = localRequire("../components/brand/BrandCard") as typeof BrandCardModule;
const { CompatEvidenceList } = localRequire("../components/compat/CompatEvidenceList") as typeof CompatEvidenceListModule;
const { PricingValue } = localRequire("../components/home/PricingValue") as typeof PricingValueModule;

after(() => {
  if (savedPreview === undefined) delete process.env.CONTENT_PREVIEW;
  else process.env.CONTENT_PREVIEW = savedPreview;
});

const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), "utf8");
const published = getPublishedGuides();
const footerHrefs = FOOTER_NAV.flatMap((g) => g.items.map((i) => i.href));
const navLabels = [...MAIN_NAV, ...FOOTER_NAV.flatMap((g) => g.items)].map((i) => i.label);
/** 已发布指南与对比文章的标题（含单独指定的 seoTitle）：新的区块标题不能与它们同名（审计 KW-02） */
const pageTitles = [
  ...published.flatMap((a) => [a.frontmatter.title, a.frontmatter.seoTitle ?? null]),
  ...getPublishedComparisonEntries().flatMap((e) => [e.title, e.article?.frontmatter.seoTitle ?? null]),
].filter((t): t is string => !!t);

/** 某个主题的代表文章（已发布时） */
function pillarOf(slug: string | null): Article | undefined {
  return slug ? published.find((a) => a.frontmatter.slug === slug) : undefined;
}

describe("主导航与页脚导航（审计 KW-10）", () => {
  it("「对比文章」指向 /articles/，紧跟在「品牌百科」之后；「资料统计」仍在；共十项，地址不重复", () => {
    const brands = MAIN_NAV.findIndex((i) => i.href === "/brands/");
    assert.ok(brands >= 0, "主导航里找不到「品牌百科」");
    assert.deepEqual(
      { label: MAIN_NAV[brands + 1]?.label, href: MAIN_NAV[brands + 1]?.href },
      { label: "对比文章", href: "/articles/" },
    );
    assert.ok(MAIN_NAV[brands + 1]?.description, "「对比文章」缺少移动端菜单用的说明");
    assert.ok(MAIN_NAV.some((i) => i.href === "/statistics/"), "「资料统计」不应被替换掉");
    // 页头在 1024–1279px 的排布按十项测量过（components/layout/Header.tsx）；增减导航项要重新测量
    assert.equal(MAIN_NAV.length, 10);
    const hrefs = MAIN_NAV.map((i) => i.href);
    assert.equal(new Set(hrefs).size, hrefs.length);
  });

  it("FOOTER_NAV 各组之间没有重复地址", () => {
    assert.equal(new Set(footerHrefs).size, footerHrefs.length);
  });
});

describe("页脚「精选指南」（审计 KW-10）", () => {
  const links = featuredGuideLinks(published);

  it("每个主题的代表文章各一篇，按分组顺序，标题与地址取自文章本身", () => {
    const expected = GUIDE_TOPICS.flatMap((t) => {
      const a = pillarOf(t.pillar);
      return a && !footerHrefs.includes(articleUrl(a)) ? [{ title: a.frontmatter.title, href: articleUrl(a) }] : [];
    });
    assert.ok(links.length > 0);
    assert.deepEqual(links, expected);
  });

  it("与传入顺序无关（不随文章的更新日期轮换）", () => {
    assert.deepEqual(featuredGuideLinks([...published].reverse()), links);
  });

  it("不与 FOOTER_NAV 已有的地址重复，自身也不重复", () => {
    for (const l of links) assert.ok(!footerHrefs.includes(l.href), l.href);
    assert.equal(new Set(links.map((l) => l.href)).size, links.length);
  });

  it("代表文章没有发布时跳过，不链到打不开的页面", () => {
    const pillar = GUIDE_TOPICS.map((t) => pillarOf(t.pillar)).find((a): a is Article => !!a);
    assert.ok(pillar, "没有任何已发布的代表文章");
    const withDraft = published.map((a) => (a === pillar ? { ...a, frontmatter: { ...a.frontmatter, status: "draft" as const } } : a));
    assert.ok(!featuredGuideLinks(withDraft).some((l) => l.href === articleUrl(pillar)));
    assert.equal(featuredGuideLinks(withDraft).length, links.length - 1);
  });
});

describe("/guides/ 的主题分组（审计 KW-10）", () => {
  const groups = groupGuidesByTopic(published);

  it("每篇已发布的指南恰好落在一组，每组都有文章", () => {
    const grouped = groups.flatMap((g) => g.guides.map((a) => a.frontmatter.slug));
    assert.deepEqual([...grouped].sort(), published.map((a) => a.frontmatter.slug).sort());
    assert.equal(groups.length, GUIDE_TOPICS.length, "有主题分组没有任何文章");
  });

  it("category 为 guide 的指南，标签最多命中一组", () => {
    for (const a of published.filter((x) => x.frontmatter.category === "guide")) {
      assert.ok(tagTopicsOf(a.frontmatter).length <= 1, `${a.frontmatter.slug}：${tagTopicsOf(a.frontmatter).join("、")}`);
    }
  });

  it("各组的代表文章已发布、归在本组，并排在本组第一", () => {
    for (const t of GUIDE_TOPICS) {
      if (!t.pillar) continue;
      const a = pillarOf(t.pillar);
      assert.ok(a, `${t.key} 的代表文章 ${t.pillar} 没有发布`);
      assert.equal(guideTopicOf(a.frontmatter), t.key, t.pillar);
      assert.equal(groups.find((g) => g.topic.key === t.key)?.guides[0]?.frontmatter.slug, t.pillar);
    }
  });

  it("代表文章之外的文章保持传入的顺序", () => {
    const input = getGuides();
    for (const g of groupGuidesByTopic(input)) {
      const order = g.guides.filter((a) => a.frontmatter.slug !== g.topic.pillar).map((a) => input.indexOf(a));
      assert.deepEqual(order, [...order].sort((x, y) => x - y), g.topic.key);
    }
  });

  it("归组只看 frontmatter：category 优先，其次标签，都不命中归入 fallback 组", () => {
    const fallback = GUIDE_TOPICS.find((t) => t.fallback);
    assert.ok(fallback, "缺少 fallback 分组");
    for (const t of GUIDE_TOPICS) {
      for (const category of t.categories ?? []) assert.equal(guideTopicOf({ category, tags: ["Clash", "价格"] }), t.key);
      for (const tag of t.tags ?? []) assert.equal(guideTopicOf({ category: "guide", tags: [tag] }), t.key, tag);
    }
    assert.equal(guideTopicOf({ category: "guide", tags: ["没有对应分组的标签"] }), fallback.key);
  });

  it("分组的键、名称与 H2 都不重复；H2 不与任何指南、对比文章的标题或导航名称同名（审计 KW-02）", () => {
    for (const field of ["key", "name", "heading"] as const) {
      const values = GUIDE_TOPICS.map((t) => t[field]);
      assert.equal(new Set(values).size, values.length, field);
    }
    for (const t of GUIDE_TOPICS) {
      assert.ok(!pageTitles.includes(t.heading), t.heading);
      assert.ok(!navLabels.includes(t.heading), t.heading);
    }
  });

  it("导语末尾的链接指向站内已有的栏目页；首页筛选的锚点存在", () => {
    const navHrefs = new Set([...MAIN_NAV.map((i) => i.href), ...footerHrefs]);
    for (const { key, hub } of GUIDE_TOPICS) {
      assert.ok(hub.before && hub.label, key);
      const hash = /^\/#([\w-]+)$/.exec(hub.href);
      if (hash) assert.match(read("app", "page.tsx"), new RegExp(`id="${hash[1]}"`), `${key}：首页没有 #${hash[1]}`);
      else assert.ok(navHrefs.has(hub.href), `${key}：${hub.href} 不是导航里的栏目页`);
    }
  });
});

describe("替换跨页同名 H2 的常量（审计 KW-02）", () => {
  it("/compare/ 与 /ranking/ 的新区块标题不再与 /articles/、/methodology/ 的 H1 同名", () => {
    assert.notEqual(COMPARE_EDITORIAL_HEADING, "机场品牌深度对比与原创分析");
    assert.notEqual(RANKING_METHOD_HEADING, "评分方法与数据透明度");
  });

  it("也不与任何指南、对比文章的标题或导航名称同名", () => {
    for (const heading of [COMPARE_EDITORIAL_HEADING, RANKING_METHOD_HEADING]) {
      assert.ok(heading.trim().length > 0);
      assert.ok(!pageTitles.includes(heading), heading);
      assert.ok(!navLabels.includes(heading), heading);
    }
  });
});

describe("/updates/ 受影响页面的名称（审计 KW-09、KW-10）", () => {
  const labelOf = createPageLabeler();
  const paths = [...new Set(getChangeLog().flatMap((e) => e.affectedPaths))];

  it("更新记录里能打开的页面都有名称，不再是路径", () => {
    assert.ok(paths.length > 0);
    for (const p of paths) {
      const label = labelOf(p);
      if (label !== null) assert.ok(label.trim() && !label.startsWith("/"), `${p} 的名称仍是路径`);
    }
  });

  it("栏目页用导航里的名称：主导航优先，其次页脚导航", () => {
    assert.equal(labelOf("/articles/"), "对比文章");
    assert.equal(labelOf("/methodology/"), "评分方法与数据透明度");
    for (const href of new Set([...MAIN_NAV.map((i) => i.href), ...footerHrefs])) {
      if (/^\/(brands|guides|articles|speedtests)\/[^/]+\/$/.test(href)) continue;
      const first = [...MAIN_NAV, ...FOOTER_NAV.flatMap((g) => g.items)].find((i) => i.href === href);
      assert.equal(labelOf(href), first?.label, href);
    }
  });

  it("品牌页用品牌名，指南与对比文章用标题，记录用记录页 Title 的写法", () => {
    for (const p of paths) {
      const label = labelOf(p);
      const brand = /^\/brands\/([^/]+)\/$/.exec(p);
      const guide = /^\/guides\/([^/]+)\/$/.exec(p);
      const article = /^\/articles\/([^/]+)\/$/.exec(p);
      const record = /^\/speedtests\/([^/]+)\/$/.exec(p);
      if (brand) assert.equal(label, getBrandBySlug(brand[1])?.name ?? null, p);
      if (guide) assert.equal(label, getGuideBySlug(guide[1])?.frontmatter.title ?? null, p);
      if (article) assert.equal(label, getComparisonEntryBySlug(article[1])?.title ?? null, p);
      if (record) {
        const t = getRealFieldTests().find((x) => fieldTestSlug(x.id) === record[1]);
        const b = t ? getBrandById(t.brandId) : undefined;
        if (t && b) assert.equal(label, fieldTestPageTitle(t, b.name, getFieldTestsByBrand(b.id)), p);
      }
    }
  });

  it("有没有名称与页面能不能打开一致（lib/static-params.ts 的合法地址）：已下线品牌的旧地址不做成链接", () => {
    const live = new Set([
      ...brandStaticParams().map((s) => `/brands/${s.slug}/`),
      ...guideStaticParams().map((s) => `/guides/${s.slug}/`),
      ...comparisonStaticParams().map((s) => `/articles/${s.slug}/`),
      ...recordStaticParams().map((s) => `/speedtests/${s.slug}/`),
    ]);
    const dynamic = /^\/(brands|guides|articles|speedtests)\/[^/]+\/$/;
    for (const p of new Set([...paths, ...live])) {
      if (!dynamic.test(p)) continue;
      assert.equal(labelOf(p) !== null, live.has(p), p);
    }
    assert.equal(labelOf("/brands/not-a-brand/"), null);
    assert.equal(labelOf("/guides/no-such-guide/"), null);
    assert.equal(labelOf("/speedtests/no-such-record/"), null);
  });

  it("每条记录的名称互不相同（读屏软件的链接列表分得清）", () => {
    const names = getRealFieldTests().map((t) => labelOf(`/speedtests/${fieldTestSlug(t.id)}/`));
    assert.ok(names.every((n) => n !== null));
    assert.equal(new Set(names).size, names.length);
  });

  it("不属于以上几类的路径原样返回，仍然做成链接（与改动前一致）", () => {
    assert.equal(labelOf("/feed.xml"), "/feed.xml");
  });
});

/* ---------- 第二部分：页面与组件实际用上了上面的规则（阶段 B） ---------- */

/** 页面文件依赖 Next 的运行环境（元数据、服务端数据），测试里不直接渲染，只检查写法 */
const src = {
  home: read("app", "page.tsx"),
  layout: read("app", "layout.tsx"),
  compare: read("app", "compare", "page.tsx"),
  ranking: read("app", "ranking", "page.tsx"),
  guides: read("app", "guides", "page.tsx"),
  updates: read("app", "updates", "page.tsx"),
  speedtests: read("app", "speedtests", "page.tsx"),
  footer: read("components", "layout", "Footer.tsx"),
};

/** 去掉标签后的文字 */
const textOf = (html: string) => html.replace(/<[^>]+>/g, "").trim();
/** 渲染结果里的全部链接：地址、完整文字与 sr-only 部分（没有时为 null） */
function linksIn(html: string): { href: string; text: string; srOnly: string | null }[] {
  return [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1],
    text: textOf(m[2]),
    srOnly: m[2].match(/<span class="sr-only">([\s\S]*?)<\/span>/)?.[1] ?? null,
  }));
}
/** 测试里直接加载的 next/link 不知道构建时的 trailingSlash 配置，会去掉结尾斜杠（见 tests/link-prefetch.test.ts）：比较地址前统一去掉 */
const noSlash = (href: string) => (href.length > 1 ? href.replace(/\/$/, "") : href);

describe("页脚与根布局（审计 KW-09、KW-10、BG-10）", () => {
  it("Footer.tsx 不写死站内链接，也没有「测试方法」「最新文章」；站内链接只来自 FOOTER_NAV 与「精选指南」", () => {
    assert.doesNotMatch(src.footer, /href="\//, "Footer.tsx 写死了站内链接");
    assert.doesNotMatch(src.footer, /测试方法|最新文章|文章导航/, "Footer.tsx 还有旧的叫法");
    assert.match(src.footer, /FOOTER_NAV\.map/, "Footer.tsx 没有按 FOOTER_NAV 输出");
    assert.match(src.footer, /aria-label="精选指南"/, "Footer.tsx 没有「精选指南」");
  });

  it("渲染出来的页脚：每个站内地址只出现一次，正好是 FOOTER_NAV 加精选指南；底栏只剩版权与数据更新日期", () => {
    const featured = featuredGuideLinks(published);
    const html = renderToStaticMarkup(createElement(Footer, { lastUpdated: "2026-11-26", articleLinks: featured }));
    const hrefs = linksIn(html)
      .map((l) => l.href)
      .filter((h) => !h.startsWith("mailto:"));
    assert.equal(new Set(hrefs.map(noSlash)).size, hrefs.length, "页脚有重复的站内地址");
    assert.deepEqual(hrefs.map(noSlash).sort(), [...footerHrefs, ...featured.map((l) => l.href)].map(noSlash).sort());
    assert.match(html, /<h2[^>]*>精选指南<\/h2>/);
    assert.ok(html.includes("数据最近更新：2026-11-26"));
    // 没有已发布的代表文章时照实写，不留空栏
    assert.ok(renderToStaticMarkup(createElement(Footer, { lastUpdated: null, articleLinks: [] })).includes("暂无已发布指南"));
  });

  it("app/layout.tsx 把精选指南交给页脚，不再取最近更新的几篇", () => {
    assert.match(src.layout, /featuredGuideLinks\(getPublishedGuides\(\)\)/, "layout 没有用 featuredGuideLinks");
    assert.match(src.layout, /articleLinks=\{featuredGuides\}/, "layout 没有把精选指南交给页脚");
    assert.doesNotMatch(src.layout, /getPublishedGuides\(\)\s*\.slice\(/, "layout 还在取最近更新的几篇");
  });

  it("图标走文件约定：layout 的 metadata 不再写 icons，三个图标文件都在", () => {
    assert.doesNotMatch(src.layout, /^\s*icons\s*:/m, "layout 的 metadata 还写着 icons");
    for (const file of ["favicon.ico", "icon.svg", "apple-icon.png"]) assert.ok(fs.existsSync(path.join(process.cwd(), "app", file)), `缺少 app/${file}`);
  });
});

describe("枢纽页用上分组、常量标题与页面名称（审计 KW-02、KW-09、KW-10、CA-10）", () => {
  it("/guides/ 按 lib/guide-topics.ts 分组，H2 取分组的标题；导语不再说每篇都附资料来源", () => {
    assert.match(src.guides, /groupGuidesByTopic\(/, "/guides/ 没有按主题分组");
    assert.match(src.guides, /\{topic\.heading\}/, "/guides/ 的 H2 没有取分组标题");
    assert.doesNotMatch(src.guides, /选购指南与分析|使用场景专题|均附资料来源|拥有独立搜索意图/, "/guides/ 还有旧的分组或导语");
  });

  it("/compare/ 的对比文章区块用常量标题，问答里提到的区块名称与它一致", () => {
    assert.match(src.compare, /\{COMPARE_EDITORIAL_HEADING\}/, "/compare/ 没有用 COMPARE_EDITORIAL_HEADING");
    assert.doesNotMatch(src.compare, /机场品牌深度对比与原创分析/, "/compare/ 还有旧的区块标题");
    assert.ok(COMPARE_FAQ.some((f) => f.a.includes(`“${COMPARE_EDITORIAL_HEADING}”`)));
    assert.ok(!COMPARE_FAQ.some((f) => f.a.includes("机场品牌深度对比与原创分析")));
  });

  it("/ranking/ 的方法摘要模块用常量标题", () => {
    assert.match(src.ranking, /title=\{RANKING_METHOD_HEADING\}/, "/ranking/ 没有用 RANKING_METHOD_HEADING");
    assert.doesNotMatch(src.ranking, /title="评分方法与数据透明度"/, "/ranking/ 还有旧的模块标题");
  });

  it("/updates/ 用 createPageLabeler 的名称作链接文字，名称较长时允许换行", () => {
    assert.match(src.updates, /createPageLabeler\(\)/, "/updates/ 没有用 createPageLabeler");
    assert.doesNotMatch(src.updates, /livePathChecker/, "/updates/ 还有 livePathChecker");
    assert.match(src.updates, /whitespace-normal/, "/updates/ 的名称不能换行");
  });
});

describe("枢纽页的 WebPage dateModified（审计 TS-05、TS-10）", () => {
  const pages: [string, string][] = [
    ["app/page.tsx", src.home],
    ["app/compare/page.tsx", src.compare],
    ["app/ranking/page.tsx", src.ranking],
    ["app/guides/page.tsx", src.guides],
    ["app/updates/page.tsx", src.updates],
    ["app/speedtests/page.tsx", src.speedtests],
  ];
  for (const [file, source] of pages) {
    it(`${file}：与 sitemap lastmod 用同一个函数 getStaticPageLastModified`, () => {
      assert.match(source, /modifiedTime(?::|\s*=)\s*getStaticPageLastModified\((?:SEO\.path|"\/")\)/, file);
      assert.doesNotMatch(source, /modifiedTime: (?:stats\.lastDataUpdate|log\[0\]|latest)|getLastModifiedForPath/, file);
    });
  }
});

describe("节点性能实验室的摘要（站长 2026-11-26 决定 9）", () => {
  it("首页与 /ranking/ 放 NodeLabSummary，完整的地区面板只在 /speedtests/", () => {
    for (const [file, source] of [
      ["app/page.tsx", src.home],
      ["app/ranking/page.tsx", src.ranking],
    ]) {
      assert.match(source, /<NodeLabSummary \/>/, `${file} 没有放 NodeLabSummary`);
      assert.doesNotMatch(source, /NodePerformanceLab/, `${file} 还在放完整的地区面板`);
    }
    assert.match(src.speedtests, /<NodePerformanceLab /, "/speedtests/ 应保留完整的地区面板");
  });

  it("说明文字不重复摘要里的内容：/ranking/ 不再写「显示待测」，首页标题旁不再放第二个去实验室的按钮", () => {
    assert.doesNotMatch(src.ranking, /显示待测|speedSentence|externalSentence/, "/ranking/ 的说明还在写待测");
    assert.doesNotMatch(src.home, /进入节点性能实验室/, "首页还有第二个去实验室的按钮");
  });
});

describe("通用按钮的链接带上对象名（审计 KW-09）", () => {
  // 可见文字后面紧跟 sr-only 的对象名，中间不插注释（与 app/brands/page.tsx 已有的写法相同）
  const cases: [string[], string][] = [
    [["components", "article", "ComparisonCard.tsx"], "阅读全文"],
    [["components", "brand", "BrandCard.tsx"], "查看品牌档案"],
    [["components", "brand", "BrandCard.tsx"], "阅读深度评测"],
    [["components", "compare", "CompareLab.tsx"], "查看品牌档案"],
    [["components", "statistics", "BrandDataTable.tsx"], "查看资料"],
    [["components", "compat", "CompatEvidenceList.tsx"], "查看这条检测记录"],
  ];
  for (const [file, label] of cases) {
    it(`${file.at(-1)}：「${label}」后面紧跟 sr-only 的对象名`, () => {
      assert.match(read(...file), new RegExp(`${label}\\s*<span className="sr-only">`), file.join("/"));
    });
  }

  it("/speedtests/ 的记录索引用 fieldTestName 带上品牌名（与记录页 H1 同一个函数）", () => {
    assert.match(src.speedtests, /\{fieldTestName\(t, brand\.name\)\}/, "/speedtests/ 的记录索引没有带品牌名");
    assert.doesNotMatch(src.speedtests, /\{fieldTestLabel\(t\)\}/, "/speedtests/ 的记录索引还在用不带品牌名的名称");
  });

  it("对比文章卡片：「阅读全文」的读屏名称写明是哪两家的对比，各篇互不相同", () => {
    const names = getPublishedComparisonEntries().map((entry) => {
      const link = linksIn(renderToStaticMarkup(createElement(ComparisonCard, { entry }))).find((l) => l.text.startsWith("阅读全文"));
      assert.ok(link, entry.slug);
      assert.equal(link.srOnly, `：${entry.brands[0].name} 与 ${entry.brands[1].name} 对比文章`, entry.slug);
      return link.text;
    });
    assert.ok(names.length > 0);
    assert.equal(new Set(names).size, names.length);
  });

  it("品牌卡片：「查看品牌档案」「阅读深度评测」的读屏名称带品牌名", () => {
    const summaries = getBrandSummaries();
    assert.ok(summaries.length > 0);
    assert.ok(summaries.some((b) => b.review), "没有任何品牌有深度评测，「阅读深度评测」没有测到");
    for (const brand of summaries) {
      const links = linksIn(renderToStaticMarkup(createElement(BrandCard, { brand })));
      assert.equal(links.find((l) => l.text.startsWith("查看品牌档案"))?.srOnly, `：${brand.name}`, brand.id);
      if (brand.review) assert.equal(links.find((l) => l.text.startsWith("阅读深度评测"))?.srOnly, `：${brand.name}`, brand.id);
    }
  });

  it("检测时间与环境：「查看这条检测记录」的读屏名称是品牌名、记录名称加测试日期，不显示品牌名时也带上，两两不同", () => {
    const rows = getCompatRows();
    const records = new Map(getRealFieldTests().map((t) => [fieldTestSlug(t.id), t] as const));
    for (const showBrand of [true, false]) {
      const links = linksIn(renderToStaticMarkup(createElement(CompatEvidenceList, { rows, showBrand }))).filter((l) => l.text.startsWith("查看这条检测记录"));
      assert.ok(links.length > 0);
      for (const l of links) {
        const record = records.get(l.href.replace(/^\/speedtests\//, "").replace(/\/$/, ""));
        const brand = record ? getBrandById(record.brandId) : undefined;
        assert.ok(record && brand, l.href);
        assert.equal(l.srOnly, `：${fieldTestName(record, brand.name)}（${record.testedAt?.slice(0, 10)}）`, l.href);
      }
      assert.equal(new Set(links.map((l) => l.text)).size, links.length, `showBrand=${showBrand}`);
    }
  });
});

describe("标题层级、Title 写法与几处说明文字（审计 TS-06、UI-10、SC-04、KW-06）", () => {
  it("首页「套餐价格总表」区块的两个小标题是 H3（区块标题是 H2），不跳级", () => {
    const html = renderToStaticMarkup(createElement(PricingValue));
    assert.doesNotMatch(html, /<h4/);
    assert.match(html, /<h3 id="pricing-modes"/);
    assert.match(html, /<h3 id="pricing-budget"/);
  });

  it("/compare/ 的 Title 与描述里「2026」与「机场」之间留空格；首页与 /compare/ 不再传已失效的 absoluteTitle", () => {
    assert.doesNotMatch(src.compare, /2026机场/, "/compare/ 还有「2026机场」");
    assert.match(src.compare, /title: "2026 机场对比工具｜/, "/compare/ 的 Title 写法变了");
    assert.doesNotMatch(src.home, /absoluteTitle/, "app/page.tsx 还在传 absoluteTitle");
    assert.doesNotMatch(src.compare, /absoluteTitle/, "app/compare/page.tsx 还在传 absoluteTitle");
  });

  it("首页不再写「完整输出在 HTML 中」这类说明，改成写给读者的话", () => {
    assert.doesNotMatch(src.home, /输出在(?:页面 )?HTML 中/, "首页还有写给搜索引擎的说明");
    assert.ok(src.home.includes("按读者最常遇到的问题整理，每篇都标注最近更新日期。"));
    assert.ok(src.home.includes("关于机场推荐、价格、流量、线路、客户端、测速与纠错的 ${faqItems.length} 个常见问题，全部展开。"));
  });

  it("首页知识库模块的说明以「机场是什么」开头，与知识库的第一个术语一致", () => {
    assert.match(src.home, /description="机场是什么、IEPL、/, "首页知识库模块的说明变了");
    assert.equal(GLOSSARY[0]?.term, "机场");
  });

  it("首页问答的反馈说明与纯静态站点一致：用邮件发送、默认不公开（2026-12-01 起）", () => {
    const answer = HOME_FAQ.find((f) => f.q === "我可以提交纠错或反馈吗？")?.a ?? "";
    assert.ok(answer.includes("在你的邮件程序里生成一封邮件"), answer);
    assert.ok(answer.includes("默认不公开展示"), answer);
    assert.ok(!answer.includes("审核通过后会在该品牌页"), "首页问答还在说提交后会公开展示");
    assert.deepEqual([...REVIEW_TARGETS_SHOWN_PUBLICLY], ["brand"]);
  });

  it("首页 FAQ 共 58 条、问题不重复，首页全部展开（2026-12-05 站长要求）", () => {
    assert.equal(HOME_FAQ.length, 58);
    assert.equal(new Set(HOME_FAQ.map((f) => f.q)).size, 58, "有重复的问题");
    assert.equal(homeFaqGroups(FAQ_FACTS).reduce((n, g) => n + g.items.length, 0), 58);
    assert.ok(src.home.includes("openAll"), "首页 FAQ 没有全部展开");
    // 回答里的数字来自传入的数据，不写死
    assert.ok(HOME_FAQ.some((f) => f.a.includes("收录 19 家机场品牌、352 个已核实的套餐")));
  });

  it("/speedtests/ 导语的外部记录按提供方与类型现算，不再笼统写「品牌方或第三方提供的测速数据」", () => {
    assert.doesNotMatch(src.speedtests, /由品牌方或第三方提供的测速数据/, "/speedtests/ 导语还是旧写法");
    assert.match(src.speedtests, /另有\$\{EXTERNAL\.desc\}的 \$\{externalRecordCounts\(EXTERNAL_TESTS\)\}/, "/speedtests/ 导语没有按提供方与类型现算");
  });
});
