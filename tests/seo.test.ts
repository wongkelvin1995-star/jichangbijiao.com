/**
 * lib/seo.ts：页面 Metadata 与 JSON-LD。
 *  - Title 的站名后缀按显示宽度决定（审计 TS-06）；
 *  - 默认分享图带最终地址、宽高、类型与中文 alt，每页都有指向 Atom 订阅源的 alternate 链接（审计 TS-09、BG-10）；
 *  - website 类型不输出 Open Graph 日期；Organization 用 PNG logo、邮箱与编辑部联系方式，不写 sameAs（审计 TS-10、SC-06）；
 *  - Dataset 不写 license；品牌页整页只有一个 datePublished；Article 的 dateModified 用传入的页面更新日期（审计 BG-07、TS-05）。
 * 运行：npx tsx --test tests/seo.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Article } from "../lib/types";
import {
  articleJsonLd,
  brandPageJsonLd,
  breadcrumbJsonLd,
  buildMetadata,
  datasetJsonLd,
  DEFAULT_OG_IMAGE,
  displayWidth,
  documentTitle,
  faqJsonLd,
  FEED_PATH,
  FEED_TITLE,
  OG_IMAGE_ALT,
  organizationJsonLd,
  SITE_TITLE_SUFFIX,
  TITLE_MAX_WIDTH,
} from "../lib/seo";
import { absoluteUrl, CONTACT_EMAIL, IS_PRODUCTION_SITE, SITE_NAME, SITE_URL } from "../lib/site";

describe("buildMetadata", () => {
  it("canonical 为绝对 URL 且以 / 结尾", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/guides/foo/" });
    assert.equal(m.alternates?.canonical, absoluteUrl("/guides/foo/"));
    assert.ok(String(m.alternates?.canonical).endsWith("/"));
  });

  it("非生产环境或 noindex 页面输出 noindex", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/x/", noindex: true });
    const robots = m.robots as { index: boolean; follow: boolean };
    assert.equal(robots.index, false);
    const m2 = buildMetadata({ title: "t", description: "d", path: "/x/" });
    const robots2 = m2.robots as { index: boolean };
    assert.equal(robots2.index, IS_PRODUCTION_SITE);
  });

  it("Open Graph 包含 url、siteName 与 locale", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/x/", type: "article", publishedTime: "2026-11-12", modifiedTime: "2026-11-12" });
    const og = m.openGraph as Record<string, unknown>;
    assert.equal(og.url, absoluteUrl("/x/"));
    assert.equal(og.locale, "zh_CN");
    assert.equal(og.type, "article");
    assert.equal(og.modifiedTime, "2026-11-12");
  });

  it("website 类型即使传了日期也不输出 Open Graph 的发布与修改时间", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/x/", publishedTime: "2026-11-12", modifiedTime: "2026-11-20" });
    const og = m.openGraph as Record<string, unknown>;
    assert.equal(og.type, "website");
    assert.equal("modifiedTime" in og, false);
    assert.equal("publishedTime" in og, false);
  });

  it("默认分享图：最终地址带斜杠，1200×630、PNG，alt 与 Twitter 的 alt 都是中文说明（审计 TS-09）", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/x/" });
    const og = m.openGraph as { images: Record<string, unknown>[] };
    assert.deepEqual(og.images, [{ url: `${SITE_URL}/opengraph-image/`, width: 1200, height: 630, alt: OG_IMAGE_ALT, type: "image/png" }]);
    const tw = m.twitter as { images: Record<string, unknown>[] };
    assert.deepEqual(tw.images, [{ url: `${SITE_URL}/opengraph-image/`, alt: OG_IMAGE_ALT }]);
    assert.equal(DEFAULT_OG_IMAGE.url, `${SITE_URL}/opengraph-image/`);
    assert.match(OG_IMAGE_ALT, /[一-鿿]/);
  });

  it("每页都有指向 Atom 订阅源的 alternate 链接（审计 BG-10）", () => {
    const m = buildMetadata({ title: "t", description: "d", path: "/guides/foo/" });
    const types = (m.alternates as { types?: Record<string, unknown> }).types;
    assert.deepEqual(types?.["application/atom+xml"], [{ url: absoluteUrl("/feed.xml"), title: FEED_TITLE }]);
    assert.equal(FEED_PATH, "/feed.xml");
  });
});

describe("Title 的站名后缀（审计 TS-06）", () => {
  it("显示宽度：汉字与全角标点计 2，半角字母、数字、空格计 1", () => {
    assert.equal(displayWidth(""), 0);
    assert.equal(displayWidth("abc 123"), 7);
    assert.equal(displayWidth("机场比较"), 8);
    assert.equal(displayWidth("｜？：、「」（）"), 16);
    assert.equal(displayWidth("2026 机场对比工具"), 5 + 12);
    assert.equal(displayWidth(SITE_TITLE_SUFFIX), 10);
    assert.equal(SITE_TITLE_SUFFIX, `｜${SITE_NAME}`);
  });

  it("标题里没有站名、加后缀后不超过 64 时加「｜机场比较」", () => {
    assert.equal(documentTitle("2026 机场对比工具"), `2026 机场对比工具${SITE_TITLE_SUFFIX}`);
    // 正好 64：54 宽度的标题加 10 宽度的后缀
    const fits = "测".repeat(27);
    assert.equal(displayWidth(fits) + displayWidth(SITE_TITLE_SUFFIX), TITLE_MAX_WIDTH);
    assert.equal(documentTitle(fits), `${fits}${SITE_TITLE_SUFFIX}`);
  });

  it("加后缀后超过 64 时不加，只用标题本身；标题里已有站名时也不加", () => {
    const tooLong = `${"测".repeat(27)}a`;
    assert.equal(documentTitle(tooLong), tooLong);
    const home = "机场比较：18 家机场套餐价格、每 GB 成本与线路对比";
    assert.equal(documentTitle(home), home);
    assert.equal(documentTitle("2026 机场比较与推荐指南"), "2026 机场比较与推荐指南");
  });

  it("buildMetadata 一律输出 absolute 标题，absoluteTitle 不再影响后缀；Open Graph 与 Twitter 的标题不加后缀", () => {
    for (const absoluteTitle of [undefined, true, false]) {
      const m = buildMetadata({ title: "灵动云和飞猫云机场哪个好？", description: "d", path: "/x/", absoluteTitle });
      assert.deepEqual(m.title, { absolute: `灵动云和飞猫云机场哪个好？${SITE_TITLE_SUFFIX}` });
      assert.equal((m.openGraph as { title: string }).title, "灵动云和飞猫云机场哪个好？");
      assert.equal((m.twitter as { title: string }).title, "灵动云和飞猫云机场哪个好？");
    }
  });
});

describe("JSON-LD", () => {
  it("面包屑按顺序编号并使用绝对 URL", () => {
    const ld = breadcrumbJsonLd([
      { name: "首页", path: "/" },
      { name: "指南", path: "/guides/" },
    ]);
    assert.equal(ld.itemListElement[1].position, 2);
    assert.equal(ld.itemListElement[1].item, absoluteUrl("/guides/"));
  });
  it("空 FAQ 不生成 FAQPage", () => {
    assert.equal(faqJsonLd([]), null);
    const ld = faqJsonLd([{ q: "q", a: "a" }]);
    assert.equal(ld?.["@type"], "FAQPage");
  });

  it("Organization：PNG logo（ImageObject 512×512）、邮箱与编辑部联系方式，不写 sameAs（审计 TS-10、SC-06）", () => {
    const org = organizationJsonLd();
    assert.equal(org.logo["@type"], "ImageObject");
    assert.ok(org.logo.url.endsWith("/logo.png"), org.logo.url);
    assert.equal(org.logo.width, 512);
    assert.equal(org.logo.height, 512);
    assert.equal(org.email, CONTACT_EMAIL);
    assert.equal(org.contactPoint.contactType, "editorial");
    assert.equal(org.contactPoint.email, CONTACT_EMAIL);
    assert.equal(org.contactPoint.url, `${SITE_URL}/contact/`);
    assert.equal("sameAs" in org, false);
  });

  it("Dataset：不写 license，isAccessibleForFree 为 true；时间范围与测量项只在传入时输出（审计 TS-10）", () => {
    const base = { name: "n", description: "d", path: "/statistics/", dateModified: "2026-11-26" };
    const plain = datasetJsonLd(base) as Record<string, unknown>;
    assert.equal("license" in plain, false);
    assert.equal(plain.isAccessibleForFree, true);
    assert.equal("temporalCoverage" in plain, false);
    assert.equal("variableMeasured" in plain, false);
    const full = datasetJsonLd({ ...base, temporalCoverage: "2026-11-12/..", variableMeasured: ["收录品牌数", "套餐条数"] }) as Record<string, unknown>;
    assert.equal(full.temporalCoverage, "2026-11-12/..");
    assert.deepEqual(full.variableMeasured, ["收录品牌数", "套餐条数"]);
  });

  it("Article：dateModified 用传入的页面更新日期，image 是默认分享图的最终地址（审计 TS-05、TS-09）", () => {
    const article = {
      frontmatter: { title: "t", description: "d", publishedAt: "2026-11-12", updatedAt: "2026-11-20", author: "机场比较编辑部", tags: ["a", "b"] },
    } as unknown as Article;
    const ld = articleJsonLd(article, "/guides/x/", { dateModified: "2026-11-26" });
    assert.equal(ld.dateModified, "2026-11-26");
    assert.equal(ld.datePublished, "2026-11-12");
    assert.deepEqual(ld.image, [DEFAULT_OG_IMAGE.url]);
    assert.equal(ld.url, absoluteUrl("/guides/x/"));
  });

  describe("品牌页 brandPageJsonLd（审计 BG-07、KW-03）", () => {
    const common = {
      path: "/brands/demo/",
      brandName: "示例云",
      publishedAt: "2026-11-12",
      modifiedAt: "2026-11-26",
      webPage: { title: "示例云机场档案", description: "描述" },
    };
    const datePublishedCount = (nodes: Record<string, unknown>[]) => nodes.filter((n) => "datePublished" in n).length;

    it("有档案文章：整页只有 Article 一个 datePublished，WebPage 只有 dateModified", () => {
      const nodes = brandPageJsonLd({ ...common, article: { headline: "h", description: "d", author: "机场比较编辑部" } });
      assert.equal(nodes.length, 2);
      assert.equal(datePublishedCount(nodes), 1);
      const [webPage, article] = nodes;
      assert.equal(webPage["@type"], "WebPage");
      assert.equal("datePublished" in webPage, false);
      assert.equal(webPage.dateModified, "2026-11-26");
      assert.equal(article["@type"], "Article");
      assert.equal(article.datePublished, "2026-11-12");
      assert.equal(article.dateModified, "2026-11-26");
      assert.deepEqual(article.image, [DEFAULT_OG_IMAGE.url]);
      assert.equal(article.url, absoluteUrl("/brands/demo/"));
    });

    it("没有档案文章：只有 WebPage，datePublished 写在 WebPage 上", () => {
      const nodes = brandPageJsonLd({ ...common, article: null });
      assert.equal(nodes.length, 1);
      assert.equal(nodes[0]["@type"], "WebPage");
      assert.equal(nodes[0].datePublished, "2026-11-12");
      assert.equal(nodes[0].dateModified, "2026-11-26");
    });

    it("about 是这个品牌（Organization），英文名与别名去重、去掉与品牌名相同的后写进 alternateName；一个都没有时不写", () => {
      const article = { headline: "h", description: "d", author: "机场比较编辑部" };
      const withNames = brandPageJsonLd({ ...common, article, alternateNames: ["Demo Cloud", "示例云", "示例", "Demo Cloud", ""] })[1];
      assert.deepEqual(withNames.about, { "@type": "Organization", name: "示例云", alternateName: ["Demo Cloud", "示例"] });
      const without = brandPageJsonLd({ ...common, article, alternateNames: ["示例云"] })[1];
      assert.deepEqual(without.about, { "@type": "Organization", name: "示例云" });
      assert.deepEqual(brandPageJsonLd({ ...common, article })[1].about, { "@type": "Organization", name: "示例云" });
    });
  });
});
