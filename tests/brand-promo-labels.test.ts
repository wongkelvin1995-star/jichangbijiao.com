/**
 * 优惠码的推广标注（2026-11-18 审计 CD-03，别名 CE-03；2026-11-24 复核 R2-01、R2-05、R2-06、R2-07、R2-08）。
 * 商业推广声明（/disclosure/）写的是：优惠码属于推广信息，放在标注“推广信息”的独立区块中。所以：
 *   - 品牌档案文章与已发布的对比文章：标题、摘要、一句话结论、主要特点、适合 / 需要先确认的情况、标签不提优惠码；
 *     正文里的优惠码只出现在 <Callout type="warning" title="推广信息：优惠码"> 框里，框里链接 /disclosure/；
 *   - FAQ：提到优惠码的问答，问题以“推广信息：”开头，答案用 PROMO_FAQ_DISCLOSURE 收尾。
 *     FAQ 答案在页面上是纯文字，所以不写“详见商业推广声明”，只说规则在哪一页、从页脚进入；
 *   - FAQPage 结构化数据：品牌页与对比文章页都先用 editorialFaqForJsonLd 去掉优惠码问答，输出里找不到任何优惠码
 *     （直接调用两个页面函数，把它们交给 JsonLd 的数据渲染出来再查）；
 *   - 品牌卡四行（data/brand-cards.json）：卡片上没有推广标注，不写优惠码；
 *   - 套餐名称与备注（data/plans.json）：可以写“不适用优惠码”这样的套餐事实，但不写码本身。
 * 输出检查不只靠 lib/brand-articles.ts 的判断函数：rawPromoHits 直接拿 data/brands.json 里的优惠码原文和推广用语去查
 * （不分大小写）。与品牌名相同的几个码（白名单）单独出现时是在说品牌，只查“码 + 折扣”“填 + 码”的写法。
 * 这样判断函数漏判时（例如审计时大小写不同的“填 Firefly 为 8 折”），测试不会跟着漏。
 * 资料来源的说明（sources.note，例如“支付方式与优惠码”）只交代那份资料包含哪些内容，不是推广，不检查。
 * 运行：npx tsx --test tests/brand-promo-labels.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ArticlePageModule from "../app/articles/[slug]/page";
import type * as BrandPageModule from "../app/brands/[slug]/page";
import { BrandCardNotes } from "../components/brand/BrandCardNotes";
import { JsonLd } from "../components/seo/JsonLd";
import { FaqList } from "../components/ui/FaqList";
import brandCardsJson from "../data/brand-cards.json";
import brandsJson from "../data/brands.json";
import changelogJson from "../data/changelog.json";
import plansJson from "../data/plans.json";
import type * as BrandArticlesModule from "../lib/brand-articles";
import type * as ComparisonsModule from "../lib/comparisons";
import { faqJsonLd } from "../lib/seo";
import { FOOTER_NAV } from "../lib/site";
import type { Article, ArticleFaq, Brand, BrandArticle, BrandCardNotes as BrandCardRow, Plan } from "../lib/types";

// lib/brand-articles.ts、lib/comparisons.ts 和两个页面经由的 lib/data.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。这里要用页面同一套读取与过滤函数，所以先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
// 两个页面的正文用 next-mdx-remote 渲染，它只能在 RSC 环境里加载。这里只取页面交给 JsonLd 的数据，正文换成空组件
const articleBodyFile = localRequire.resolve("../components/article/ArticleBody");
localRequire.cache[articleBodyFile] = { id: articleBodyFile, filename: articleBodyFile, loaded: true, exports: { ArticleBody: () => null } } as unknown as NodeModule;
const { PROMO_CALLOUT_TITLE, PROMO_FAQ_DISCLOSURE, PROMO_LABEL, editorialFaqForJsonLd, getPublishedBrandArticles, isPromoFaq, mentionsPromoCode } = localRequire(
  "../lib/brand-articles",
) as typeof BrandArticlesModule;
const { getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
// 品牌页经由 PlanTables → PricingTable → PricingTableClient 引入价格表的 CSS Module（components/home/pricing-table.module.css），
// Node 没有 CSS 加载器，直接加载会报语法错误。这里只取页面交给 JsonLd 的数据，用不到样式，把 .css 换成空对象
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const BrandPage = (localRequire("../app/brands/[slug]/page") as typeof BrandPageModule).default;
const ComparisonArticlePage = (localRequire("../app/articles/[slug]/page") as typeof ArticlePageModule).default;

type PromoBrand = BrandArticlesModule.PromoBrand;
type PromoBrands = BrandArticlesModule.PromoBrands;

const BRANDS = brandsJson as unknown as Brand[];
const PLANS = plansJson as unknown as Plan[];
const CARDS = brandCardsJson as unknown as BrandCardRow[];
const PUBLISHED = BRANDS.filter((b) => b.status === "published" && !b.isExample);
const FOOTER_FILE = path.join(process.cwd(), "components", "layout", "Footer.tsx");

/* ---------- 独立的输出检查：直接用 data/brands.json 的优惠码原文 ---------- */

/** 与品牌的 slug、名称、英文名或别名相同的优惠码（小写）。白名单要与 data/brands.json 一致，见下面的测试 */
const BRAND_NAME_CODES = ["firefly", "kuajie", "lingmao", "shanyue", "u1s1"];

/** 已发布品牌的优惠码原文 */
const RAW_CODES = PUBLISHED.flatMap((b) => (b.promo?.code.trim() ? [b.promo.code.trim()] : []));

/** 推广用语：出现在推广框外、品牌卡或 FAQPage 里都算没有标注（不分大小写） */
const PROMO_WORDS = ["优惠码", "折扣码", "优惠券", "推广码", "促销码", "coupon", "promo code", "推广信息"];

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** text 里写出的已发布品牌优惠码（按 data/brands.json 的原文返回），不调用 lib/brand-articles.ts 的判断函数 */
function rawCodeHits(text: string): string[] {
  const lower = text.toLowerCase();
  return RAW_CODES.filter((code) => {
    const c = escapeRegExp(code.toLowerCase());
    if (!BRAND_NAME_CODES.includes(code.toLowerCase())) return new RegExp(`(?<![a-z0-9])${c}(?![a-z0-9])`).test(lower);
    // 白名单里的码：后面几个字之内跟着折扣（“为 8 折”“的 9 折”“可享八折”），或者前面写着填 / 输入
    return new RegExp(`${c}[^。；，,\\n]{0,4}?(?:\\d+(?:\\.\\d+)?|[一二三四五六七八九]{1,2})\\s*折|(?:填|输入)[^。；，,\\n]{0,3}?${c}`).test(lower);
  });
}

/** 推广用语与优惠码一起查：返回命中的用语和码，没有命中返回空数组 */
function rawPromoHits(text: string): string[] {
  const lower = text.toLowerCase();
  return [...PROMO_WORDS.filter((w) => lower.includes(w)), ...(text.includes("折码") ? ["折码"] : []), ...rawCodeHits(text)];
}

/** 与页面一样先过滤再交给 faqJsonLd，再用 JsonLd 组件渲染成 HTML（手写问答的测试用） */
function renderedFaqJsonLd(faq: ArticleFaq[], brands: PromoBrands): string {
  return renderToStaticMarkup(createElement(JsonLd, { data: faqJsonLd(editorialFaqForJsonLd(faq, brands)) }));
}

/**
 * 页面真正输出的结构化数据：调用页面函数，从它返回的元素树里取出交给 JsonLd 的那个元素渲染成 HTML，
 * 再解析出其中 FAQPage 的问题。页面没有 FAQPage 时问题列表为空。
 */
async function pageStructuredData(page: Promise<ReactElement>): Promise<{ html: string; faqQuestions: string[] }> {
  const tree = await page;
  const element = Children.toArray((tree.props as { children?: ReactNode }).children).find(
    (child): child is ReactElement => isValidElement(child) && child.type === JsonLd,
  );
  assert.ok(element, "页面没有输出 JsonLd");
  const html = renderToStaticMarkup(element);
  const faqPage = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]) as { "@type"?: string; mainEntity?: { name: string }[] })
    .find((d) => d["@type"] === "FAQPage");
  return { html, faqQuestions: faqPage?.mainEntity?.map((q) => q.name) ?? [] };
}

/** 编辑问答的问题：用独立检查判断，提到优惠码、写出码或带推广标注的都不算 */
const editorialQuestions = (faq: ArticleFaq[]) => faq.filter((f) => !rawPromoHits(`${f.q}\n${f.a}`).length).map((f) => f.q);

/* ---------- 按规则逐项检查一篇文章 ---------- */

/** 正文里的推广框：整段，第 1 组是框里的文字 */
const PROMO_CALLOUT = new RegExp(`<Callout type="warning" title="${PROMO_CALLOUT_TITLE}">([\\s\\S]*?)</Callout>`, "g");
/** 推广框里固定的说明：与品牌页的推广框同一句，并链接商业推广声明 */
const CALLOUT_DISCLOSURE = "优惠码属于商业推广内容，不影响本站的数据与评分，详见[商业推广声明](/disclosure/)。";

/** 概括性的文字不提优惠码，结论也就不会以优惠码为条件 */
function summaryProblems(fields: [string, (string | null | undefined)[]][], brands: PromoBrands): string[] {
  const problems: string[] = [];
  for (const [field, texts] of fields) {
    for (const text of texts) {
      if (text && (mentionsPromoCode(text, brands) || rawPromoHits(text).length)) problems.push(`${field} 提到了优惠码：${text}`);
    }
  }
  return problems;
}

/** 提到优惠码的 FAQ 带推广标注、答案不暗示链接；FAQPage 输出里没有优惠码 */
function faqProblems(faq: ArticleFaq[], brands: PromoBrands): string[] {
  const problems: string[] = [];
  for (const item of faq) {
    if (!isPromoFaq(item, brands) && !rawPromoHits(`${item.q}\n${item.a}`).length) continue;
    if (!item.q.startsWith(`${PROMO_LABEL}：`)) problems.push(`FAQ 问题没有以“${PROMO_LABEL}：”开头：${item.q}`);
    if (!item.a.endsWith(PROMO_FAQ_DISCLOSURE)) problems.push(`FAQ 答案没有用商业推广声明的说明收尾：${item.q}`);
    if (item.a.includes("详见")) problems.push(`FAQ 答案写了“详见”，可答案是纯文字、点不了：${item.q}`);
  }
  const hits = rawPromoHits(renderedFaqJsonLd(faq, brands));
  if (hits.length) problems.push(`FAQPage 结构化数据里有优惠码或推广用语：${hits.join("、")}`);
  return problems;
}

/** 正文：优惠码只能出现在推广框里，每个框都链接商业推广声明 */
function bodyProblems(slots: Record<string, string | undefined>, brands: PromoBrands): string[] {
  const problems: string[] = [];
  for (const [slot, text] of Object.entries(slots)) {
    if (!text) continue;
    for (const [block, inner] of text.matchAll(PROMO_CALLOUT)) {
      if (!inner.includes(CALLOUT_DISCLOSURE)) problems.push(`正文“${slot}”的推广框没有链接商业推广声明：${block}`);
    }
    const outside = text.replace(PROMO_CALLOUT, "");
    if (mentionsPromoCode(outside, brands) || rawPromoHits(outside).length) {
      const sentences = outside.split(/\n+|(?<=[。！？])/).filter((s) => mentionsPromoCode(s, brands) || rawPromoHits(s).length);
      problems.push(`正文“${slot}”在推广框外提到了优惠码：${sentences.join(" / ") || "（见这一节）"}`);
    }
  }
  return problems;
}

/** 参与检查的档案文章字段，与 BrandArticle 同形，测试里也可以手写一篇 */
interface ArticleUnderTest {
  fm: Pick<BrandArticle["frontmatter"], "title" | "description" | "verdict" | "highlights" | "fit" | "notFit" | "faq">;
  slots: BrandArticle["slots"];
}

/** 一篇品牌档案文章里没按规则标注的优惠码，逐条写出位置和原文；没有问题时返回空数组 */
function promoLabelProblems(article: ArticleUnderTest, brand: PromoBrand): string[] {
  const { fm } = article;
  return [
    ...summaryProblems(
      [
        ["title", [fm.title]],
        ["description", [fm.description]],
        ["verdict", [fm.verdict]],
        ["highlights", fm.highlights],
        ["fit", fm.fit],
        ["notFit", fm.notFit],
      ],
      brand,
    ),
    ...faqProblems(fm.faq, brand),
    ...bodyProblems(article.slots, brand),
  ];
}

/** 参与检查的对比文章字段，与 Article 同形 */
interface ComparisonUnderTest {
  frontmatter: Pick<Article["frontmatter"], "title" | "seoTitle" | "description" | "tags" | "faq">;
  body: string;
}

/** 一篇对比文章（涉及两个品牌）里没按规则标注的优惠码 */
function comparisonPromoProblems(article: ComparisonUnderTest, brands: readonly PromoBrand[]): string[] {
  const fm = article.frontmatter;
  return [
    ...summaryProblems(
      [
        ["title", [fm.title]],
        ["seoTitle", [fm.seoTitle]],
        ["description", [fm.description]],
        ["tags", fm.tags],
      ],
      brands,
    ),
    ...faqProblems(fm.faq, brands),
    ...bodyProblems({ body: article.body }, brands),
  ];
}

// 测试用品牌：名称与优惠码取自 data/brands.json
const LINGDONGYUN: PromoBrand = { slug: "lingdongyun", name: "灵动云", nameEn: "LingDongYun", aliases: ["LingDong Cloud"], promo: { code: "ld888", discount: "8 折" } };
const FEIMAOYUN: PromoBrand = { slug: "feimaoyun", name: "飞猫云", nameEn: "FlyCat Cloud", aliases: ["飞猫", "FlyCat"], promo: { code: "flycat888", discount: "8 折" } };
const WEITUYUN: PromoBrand = { slug: "weituyun", name: "唯兔云", nameEn: "OnlyRabbit", aliases: ["V2云", "OnlyRabbit"], promo: { code: "rabbit", discount: "9 折" } };
const LINGMAO: PromoBrand = { slug: "lingmao", name: "灵猫", nameEn: null, aliases: ["灵猫网络", "CivetNet"], promo: { code: "lingmao", discount: "9 折" } };
const U1S1: PromoBrand = { slug: "u1s1", name: "有一说一", nameEn: "U1S1", aliases: ["U1S1"], promo: { code: "U1S1", discount: "8 折" } };
const FIREFLY: PromoBrand = { slug: "firefly", name: "Firefly", nameEn: "Firefly", aliases: ["飞为"], promo: { code: "firefly", discount: "8 折" } };
const NO_PROMO: PromoBrand = { slug: "tiziyun", name: "梯子云", nameEn: null, aliases: [], promo: null };

/* ---------- 判断函数 ---------- */

describe("mentionsPromoCode：怎样算提到了优惠码", () => {
  it("出现“优惠码”三个字就算，写没写出码都一样", () => {
    assert.ok(mentionsPromoCode("只能用官方客户端，优惠码限新用户首单。", LINGDONGYUN));
    assert.ok(mentionsPromoCode("新用户首次下单，可以填 8 折优惠码", NO_PROMO));
  });

  it("同义说法也算：折扣码、优惠券、推广码、coupon、“八折码”", () => {
    assert.ok(mentionsPromoCode("折扣码 8 折，结算页填写。", NO_PROMO));
    assert.ok(mentionsPromoCode("新用户可以领优惠券。", NO_PROMO));
    assert.ok(mentionsPromoCode("推广码只限首单。", NO_PROMO));
    assert.ok(mentionsPromoCode("Enter the COUPON at checkout.", NO_PROMO));
    assert.ok(mentionsPromoCode("两档独享定制都用不了八折码。", NO_PROMO));
    assert.ok(mentionsPromoCode("用 8 折码以后月付 ¥16。", NO_PROMO));
  });

  it("写出优惠码本身也算，不分大小写", () => {
    assert.ok(mentionsPromoCode("不能。ld888 续费用不上。", LINGDONGYUN));
    assert.ok(mentionsPromoCode("结算时填 LD888", LINGDONGYUN));
  });

  it("更长的单词里、链接路径里出现同样的字母不算", () => {
    assert.equal(mentionsPromoCode("英文名是 OnlyRabbit，别名有 V2 云。", WEITUYUN), false);
    assert.equal(mentionsPromoCode("见[灵动云 VS 飞猫云](/articles/lingdongyun-vs-feimaoyun/)", LINGDONGYUN), false);
  });

  it("优惠码与品牌名相同时，单独出现的品牌名不算，紧跟折扣或写明填写才算", () => {
    assert.equal(mentionsPromoCode("有一说一 U1S1 的资料整理：线路类型为 BGP 三网智能优化加 IEPL 专线出口。", U1S1), false);
    assert.ok(mentionsPromoCode("不能。U1S1 为 8 折，资料注明不适用于就是好用包。", U1S1));
    assert.equal(mentionsPromoCode("Firefly 飞为资料档案：IPLC 专线。", FIREFLY), false);
    assert.equal(mentionsPromoCode("Firefly 四档年付总价都是按月付 12 个月的 80%。", FIREFLY), false);
    assert.ok(mentionsPromoCode("资料写明 firefly 是 8 折。", FIREFLY));
    assert.ok(mentionsPromoCode("lingmao 可享九折。", LINGMAO));
    assert.ok(mentionsPromoCode("在结算页填写 firefly 即可。", FIREFLY));
  });

  it("与品牌名相同的码也不分大小写（复核 R2-06）", () => {
    assert.ok(mentionsPromoCode("结算时填 Firefly 为 8 折，限新用户。", FIREFLY));
    assert.ok(mentionsPromoCode("填 u1s1 为 8 折。", U1S1));
    assert.ok(mentionsPromoCode("灵猫没有限时档，但 LingMao 的 9 折标「新用户专享」。", LINGMAO));
  });

  it("对比文章一次查两个品牌的码", () => {
    assert.ok(mentionsPromoCode("rabbit 也只给新用户。", [LINGMAO, WEITUYUN]));
    assert.equal(mentionsPromoCode("rabbit 也只给新用户。", [LINGMAO]), false);
    assert.equal(mentionsPromoCode("唯兔云和灵猫都只能用官方客户端。", [LINGMAO, WEITUYUN]), false);
  });

  it("没有优惠码资料的品牌只认推广用语", () => {
    assert.equal(mentionsPromoCode("梯子云的资料还在核对。", NO_PROMO), false);
    assert.equal(mentionsPromoCode("年付约为月价八折，两年付 7 折。", NO_PROMO), false);
  });
});

describe("rawPromoHits：测试自己的输出检查，不经过判断函数", () => {
  it("白名单正好是 data/brands.json 里与品牌名相同的那几个码", () => {
    const sameAsName = PUBLISHED.filter((b) => {
      const code = b.promo?.code.trim().toLowerCase();
      return !!code && [b.slug, b.name, b.nameEn, ...(b.aliases ?? [])].some((n) => n?.toLowerCase() === code);
    }).map((b) => b.promo!.code.trim().toLowerCase());
    assert.deepEqual(sameAsName.sort(), [...BRAND_NAME_CODES].sort());
  });

  it("找得到审计时判断函数漏掉的写法", () => {
    assert.deepEqual(rawPromoHits("结算时填 Firefly 为 8 折，限新用户。"), ["firefly"]);
    assert.deepEqual(rawPromoHits("填 u1s1 为 8 折。"), ["U1S1"]);
    assert.deepEqual(rawPromoHits("折扣码 8 折，结算页填写。"), ["折扣码"]);
    assert.deepEqual(rawPromoHits("不适用优惠码 LW888"), ["优惠码", "lw888"]);
    assert.deepEqual(rawPromoHits("都用不了八折码。"), ["折码"]);
  });

  it("单独出现的品牌名、更长的单词、链接路径都不算", () => {
    assert.deepEqual(rawPromoHits("Firefly 飞为资料档案：IPLC 专线。"), []);
    assert.deepEqual(rawPromoHits("英文名是 OnlyRabbit。"), []);
    assert.deepEqual(rawPromoHits("见[灵猫](/brands/lingmao/)与[闪跃](/brands/shanyue/)"), []);
    assert.deepEqual(rawPromoHits("有一说一 U1S1 的资料整理：季付、半年付、年付依次为月付的 9 折、85 折、8 折"), []);
  });
});

describe("isPromoFaq 与 editorialFaqForJsonLd：FAQPage 只放编辑问答", () => {
  const faq: ArticleFaq[] = [
    { q: "灵动云可以用 Clash 吗？", a: "资料显示订阅链接需要向客服申请。" },
    { q: "推广信息：优惠码 ld888 能用在哪些套餐上？", a: `资料写明 ld888 是 8 折。${PROMO_FAQ_DISCLOSURE}` },
    { q: "穿云的 ¥8.25 是每月付款吗？", a: "不是，¥8.25 是折算月价，优惠码不适用于这个套餐。" },
    { q: "ld888 续费能用吗？", a: "不能。" },
    { q: "灵动云三年付要一次付多少钱？", a: "三年付是一次付清 36 个月的费用。" },
  ];

  it("提到优惠码、写出优惠码、带推广标注的问答都算优惠码问答", () => {
    assert.deepEqual(
      faq.map((item) => isPromoFaq(item, LINGDONGYUN)),
      [false, true, true, true, false],
    );
  });

  it("结构化数据只留编辑问答，顺序不变", () => {
    assert.deepEqual(
      editorialFaqForJsonLd(faq, LINGDONGYUN).map((item) => item.q),
      ["灵动云可以用 Clash 吗？", "灵动云三年付要一次付多少钱？"],
    );
  });

  it("只剩优惠码问答时不输出 FAQPage", () => {
    assert.equal(faqJsonLd(editorialFaqForJsonLd([faq[1], faq[3]], LINGDONGYUN)), null);
  });

  it("审计时漏判的问答（大小写不同、同义说法）现在进不了 FAQPage", () => {
    const missed: ArticleFaq[] = [
      { q: "Firefly 有没有半年付？", a: "资料没有列出半年付。" },
      { q: "Firefly 怎么买更划算？", a: "结算时填 Firefly 为 8 折，限新用户。" },
      { q: "有折扣吗？", a: "折扣码 8 折，结算页填写。" },
    ];
    const html = renderedFaqJsonLd(missed, FIREFLY);
    assert.deepEqual(rawPromoHits(html), []);
    assert.match(html, /Firefly 有没有半年付/);
  });

  it("对比文章按两个品牌过滤：任何一家的码都会被拦下", () => {
    const pair: ArticleFaq[] = [
      { q: "两家都能导入 Clash 吗？", a: "政策不一样。" },
      { q: "flycat888 月付能用吗？", a: "不能，月付不适用。" },
    ];
    assert.deepEqual(
      editorialFaqForJsonLd(pair, [LINGDONGYUN, FEIMAOYUN]).map((item) => item.q),
      ["两家都能导入 Clash 吗？"],
    );
    assert.deepEqual(rawPromoHits(renderedFaqJsonLd(pair, [LINGDONGYUN, FEIMAOYUN])), []);
  });
});

describe("优惠码问答的答案：不暗示链接，说的入口真实存在（复核 R2-05）", () => {
  it("FaqList 把答案原样输出成文字，收尾说明里没有“详见”", () => {
    const html = renderToStaticMarkup(createElement(FaqList, { items: [{ q: "推广信息：优惠码能用在哪些套餐上？", a: `资料写明 8 折。${PROMO_FAQ_DISCLOSURE}` }] }));
    assert.ok(html.includes(PROMO_FAQ_DISCLOSURE));
    assert.ok(!PROMO_FAQ_DISCLOSURE.includes("详见"));
  });

  it("答案说的“页脚可进入”成立：页脚有商业推广声明的链接", () => {
    assert.ok(FOOTER_NAV.some((group) => group.items.some((item) => item.href === "/disclosure/" && item.label === "商业推广声明")));
    const footer = fs.readFileSync(FOOTER_FILE, "utf8");
    assert.match(footer, /FOOTER_NAV\.map/);
  });
});

/* ---------- 规则本身：审计时的写法会被拦下 ---------- */

describe("promoLabelProblems：品牌档案文章审计时的写法会被拦下", () => {
  /** 改写后的一篇最简文章；传入的字段覆盖默认值 */
  function article(over: { fm?: Partial<ArticleUnderTest["fm"]>; slots?: ArticleUnderTest["slots"] } = {}): ArticleUnderTest {
    return {
      fm: {
        title: "灵动云机场档案",
        description: "灵动云资料档案：线路为 IEPL 专线，四档周期套餐月付 ¥20 到 ¥180。",
        verdict: "四档周期套餐都能选月付到三年付六种周期；订阅链接要向客服申请，没有免费试用。",
        highlights: ["四档周期套餐，月付 ¥20 到 ¥180"],
        fit: ["多台设备同时在线，不想受设备数限制"],
        notFit: ["一定要先免费试用再付费"],
        faq: [
          { q: "灵动云可以用 Clash 吗？", a: "资料显示订阅链接需要向客服申请。" },
          { q: "推广信息：优惠码 ld888 能用在哪些套餐上？", a: `资料写明 ld888 是 8 折。${PROMO_FAQ_DISCLOSURE}` },
        ],
        ...over.fm,
      },
      slots: over.slots ?? {
        plans: [
          "穿云是年付小包，一次付 ¥99。",
          "",
          `<Callout type="warning" title="${PROMO_CALLOUT_TITLE}">`,
          `优惠码 ld888 为 8 折，只适用于四档周期套餐。${CALLOUT_DISCLOSURE}`,
          "</Callout>",
        ].join("\n"),
        advice: "如果你用量很小，可以比较两个年付。",
      },
    };
  }

  it("改写后的写法没有问题", () => {
    assert.deepEqual(promoLabelProblems(article(), LINGDONGYUN), []);
  });

  it("结论、摘要、适合与否里以优惠码为条件", () => {
    const problems = promoLabelProblems(
      article({ fm: { verdict: "只能用官方客户端，优惠码限新用户首单。", description: "灵动云资料档案：优惠码限新用户。", notFit: ["续费时还想用优惠码的老用户"] } }),
      LINGDONGYUN,
    );
    assert.equal(problems.length, 3);
    assert.match(problems.join("\n"), /^verdict 提到了优惠码/m);
    assert.match(problems.join("\n"), /^description 提到了优惠码/m);
    assert.match(problems.join("\n"), /^notFit 提到了优惠码/m);
  });

  it("FAQ 直接拿优惠码提问、没有推广标注", () => {
    const problems = promoLabelProblems(article({ fm: { faq: [{ q: "优惠码 ld888 能用在哪些套餐上？", a: "资料写明 ld888 是 8 折，折后看结算页。" }] } }), LINGDONGYUN);
    assert.deepEqual(problems, [
      "FAQ 问题没有以“推广信息：”开头：优惠码 ld888 能用在哪些套餐上？",
      "FAQ 答案没有用商业推广声明的说明收尾：优惠码 ld888 能用在哪些套餐上？",
    ]);
  });

  it("FAQ 答案写“详见商业推广声明”：页面上点不了，算问题", () => {
    const problems = promoLabelProblems(
      article({ fm: { faq: [{ q: "推广信息：优惠码 ld888 能用在哪些套餐上？", a: "资料写明 ld888 是 8 折。优惠码属于商业推广内容，不影响本站的数据与评分，详见商业推广声明。" }] } }),
      LINGDONGYUN,
    );
    assert.deepEqual(problems, [
      "FAQ 答案没有用商业推广声明的说明收尾：推广信息：优惠码 ld888 能用在哪些套餐上？",
      "FAQ 答案写了“详见”，可答案是纯文字、点不了：推广信息：优惠码 ld888 能用在哪些套餐上？",
    ]);
  });

  it("正文在推广框外写优惠码，或推广框没有链接商业推广声明", () => {
    const outside = promoLabelProblems(article({ slots: { plans: "穿云一次付 ¥99。优惠码 ld888 为 8 折，只适用于四档周期套餐。" } }), LINGDONGYUN);
    assert.deepEqual(outside, ["正文“plans”在推广框外提到了优惠码：优惠码 ld888 为 8 折，只适用于四档周期套餐。"]);

    const noLink = promoLabelProblems(
      article({ slots: { plans: `<Callout type="warning" title="${PROMO_CALLOUT_TITLE}">\n优惠码 ld888 为 8 折。\n</Callout>` } }),
      LINGDONGYUN,
    );
    assert.equal(noLink.length, 1);
    assert.match(noLink[0], /^正文“plans”的推广框没有链接商业推广声明/);
  });

  it("写成别的框（例如普通的“注意”框）也算推广框外", () => {
    const problems = promoLabelProblems(article({ slots: { plans: '<Callout type="warning">\n优惠码 ld888 为 8 折。\n</Callout>' } }), LINGDONGYUN);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /在推广框外提到了优惠码/);
  });
});

describe("comparisonPromoProblems：对比文章审计时的写法会被拦下（复核 R2-08）", () => {
  const PAIR = [LINGDONGYUN, FEIMAOYUN] as const;

  /** 改写后的一篇最简对比文章；传入的字段覆盖默认值 */
  function comparison(over: { fm?: Partial<ComparisonUnderTest["frontmatter"]>; body?: string } = {}): ComparisonUnderTest {
    return {
      frontmatter: {
        title: "灵动云 VS 飞猫云：套餐价格、线路与流量怎么选？",
        seoTitle: "灵动云 VS 飞猫云对比 2026",
        description: "两家的套餐档位、每 GB 成本、线路与客户端政策逐项对照，飞猫云年付约为月价八折。",
        tags: ["灵动云", "飞猫云", "机场对比"],
        faq: [
          { q: "两家都能导入 Clash 吗？", a: "政策不一样。" },
          { q: "推广信息：优惠码能把两家的差价拉平吗？", a: `ld888 含月付，flycat888 不含月付。${PROMO_FAQ_DISCLOSURE}` },
        ],
        ...over.fm,
      },
      body:
        over.body ??
        [
          "<KeyTakeaway>",
          "灵动云四档从 ¥20/100 GB 排到 ¥180/1500 GB；飞猫云月付 ¥25/150 GB 起，年付约月价八折。",
          "</KeyTakeaway>",
          "",
          "| 项目 | 灵动云 | 飞猫云 |",
          "| --- | --- | --- |",
          "| 月付最低档 | ¥20，100 GB | ¥25，150 GB |",
          "",
          `<Callout type="warning" title="${PROMO_CALLOUT_TITLE}">`,
          `灵动云 ld888 八折，含月付；飞猫云 flycat888 八折，限新用户、季付及以上。${CALLOUT_DISCLOSURE}`,
          "</Callout>",
        ].join("\n"),
    };
  }

  it("改写后的写法没有问题", () => {
    assert.deepEqual(comparisonPromoProblems(comparison(), PAIR), []);
  });

  it("表格里的优惠码行、直接回答里的“八折码”、建议里的码都在推广框外", () => {
    const problems = comparisonPromoProblems(
      comparison({
        body: [
          "<KeyTakeaway>",
          "灵动云四档从 ¥20 排到 ¥180，八折码连月付适用。",
          "</KeyTakeaway>",
          "",
          "| 优惠码 | ld888 八折，含月付 | flycat888 八折，新用户季付起 |",
          "",
          "- **新手**：用 ld888 后拂风 ¥16 是 ¥0.160/GB。",
        ].join("\n"),
      }),
      PAIR,
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^正文“body”在推广框外提到了优惠码/);
    for (const piece of ["八折码连月付适用", "| 优惠码 | ld888", "用 ld888 后拂风"]) assert.ok(problems[0].includes(piece), piece);
  });

  it("优惠码问答没有推广标注时，会进 FAQPage 之前就被拦下", () => {
    const problems = comparisonPromoProblems(
      comparison({ fm: { faq: [{ q: "优惠码能把两家的差价拉平吗？", a: "灵动云 ld888 八折适用四档周期套餐；飞猫云 flycat888 八折限新用户。" }] } }),
      PAIR,
    );
    assert.deepEqual(problems, [
      "FAQ 问题没有以“推广信息：”开头：优惠码能把两家的差价拉平吗？",
      "FAQ 答案没有用商业推广声明的说明收尾：优惠码能把两家的差价拉平吗？",
    ]);
  });

  it("摘要里提到优惠码", () => {
    const problems = comparisonPromoProblems(comparison({ fm: { description: "比较两家的每 GB 成本、客户端限制、优惠码与退款条款。" } }), PAIR);
    assert.deepEqual(problems, ["description 提到了优惠码：比较两家的每 GB 成本、客户端限制、优惠码与退款条款。"]);
  });
});

/* ---------- 站内现有内容 ---------- */

describe("已发布的品牌档案文章", () => {
  const articles = getPublishedBrandArticles();

  it("读到了已发布的档案文章", () => {
    assert.ok(articles.length > 0);
  });

  for (const a of articles) {
    const slug = a.frontmatter.slug;
    const brand = BRANDS.find((b) => b.id === a.frontmatter.brandId);

    it(`${slug}：优惠码都在带推广标注的位置，FAQPage 里没有优惠码`, () => {
      assert.ok(brand, `${slug} 的 brandId 不在 data/brands.json 里`);
      assert.deepEqual(promoLabelProblems({ fm: a.frontmatter, slots: a.slots }, brand), []);
    });

    it(`${slug}：档案文章更新日期不早于 2026-11-19 推广标注改写（复核 R2-04）`, () => {
      // 那次改写了结论、FAQ 与推广框（更新记录 2026-11-19-brand-promo-labels）；页面「档案文章更新」显示的就是 updatedAt
      const rewrite = (changelogJson as { id: string; date: string; affectedPaths: string[] }[]).find((e) => e.id === "2026-11-19-brand-promo-labels");
      assert.ok(rewrite, "更新记录里找不到 2026-11-19-brand-promo-labels");
      if (!rewrite.affectedPaths.includes(`/brands/${slug}/`)) return;
      assert.ok(a.frontmatter.updatedAt >= rewrite.date, `${slug} 的 updatedAt 是 ${a.frontmatter.updatedAt}，早于 ${rewrite.date} 的改写`);
    });

    it(`${slug}：文章写出的优惠码与 data/brands.json 一致`, () => {
      assert.ok(brand, `${slug} 的 brandId 不在 data/brands.json 里`);
      const text = [...Object.values(a.slots), ...a.frontmatter.faq.flatMap((f) => [f.q, f.a])].join("\n");
      const written = [...new Set([...text.matchAll(/优惠码\s*([A-Za-z0-9]{2,})/g)].map((m) => m[1]))];
      for (const code of written) assert.equal(code, brand.promo?.code, `${slug} 写的优惠码 ${code} 与资料里的 ${brand.promo?.code ?? "（无）"} 不一致`);
      const others = rawCodeHits(text).filter((code) => code !== brand.promo?.code);
      assert.deepEqual(others, [], `${slug} 写出了别的品牌的优惠码`);
    });
  }
});

describe("已发布的对比文章（复核 R2-08）", () => {
  const entries = getPublishedComparisonEntries();

  it("读到了已发布的对比文章", () => {
    assert.ok(entries.length > 0);
  });

  for (const entry of entries) {
    const brands = entry.brands.map((b) => BRANDS.find((x) => x.id === b.id)).filter((b): b is Brand => !!b);

    it(`${entry.slug}：优惠码都在带推广标注的位置，FAQPage 里没有优惠码`, () => {
      assert.equal(brands.length, 2, `${entry.slug} 的品牌不在 data/brands.json 里`);
      assert.ok(entry.article, `${entry.slug} 没有正文`);
      assert.deepEqual(comparisonPromoProblems(entry.article, brands), []);
    });

    it(`${entry.slug}：文章写出的优惠码都属于这两个品牌，并与 data/brands.json 一致`, () => {
      assert.ok(entry.article, `${entry.slug} 没有正文`);
      const text = [entry.article.body, ...entry.article.frontmatter.faq.flatMap((f) => [f.q, f.a])].join("\n");
      const own = new Set(brands.map((b) => b.promo?.code.trim()).filter((c): c is string => !!c));
      assert.deepEqual(
        rawCodeHits(text).filter((code) => !own.has(code)),
        [],
        `${entry.slug} 写出了这两个品牌以外的优惠码`,
      );
      // 写成小写或大写都算同一个码，但必须是资料里的码
      const written = [...new Set([...text.matchAll(/(?<![A-Za-z0-9/_.-])([A-Za-z]+\d+[A-Za-z0-9]*)(?=\s*(?:为|是)?\s*(?:\d+(?:\.\d+)?|[一二三四五六七八九]{1,2})\s*折)/g)].map((m) => m[1]))];
      for (const code of written) assert.ok([...own].some((c) => c.toLowerCase() === code.toLowerCase()), `${entry.slug} 写的 ${code} 不是这两个品牌的优惠码`);
    });
  }
});

describe("品牌卡四行（data/brand-cards.json）不写优惠码（复核 R2-01）", () => {
  it("每个已发布品牌都有品牌卡可查", () => {
    assert.ok(PUBLISHED.filter((b) => CARDS.some((c) => c.brandId === b.id)).length > 0);
  });

  for (const brand of PUBLISHED) {
    const card = CARDS.find((c) => c.brandId === brand.id);
    if (!card) continue;
    it(`${brand.id}：首页、/brands/ 与品牌页渲染出来的四行里没有优惠码`, () => {
      const html = renderToStaticMarkup(createElement(BrandCardNotes, { card: { line: card.line, advantage: card.advantage, usage: card.usage, caution: card.caution } }));
      const text = html.replace(/<[^>]+>/g, " ");
      assert.ok(text.includes(card.caution), "品牌卡没有渲染“注意”一行");
      assert.deepEqual(rawPromoHits(text), [], `${brand.id} 的品牌卡：${text.trim()}`);
      assert.equal(mentionsPromoCode(text, brand), false);
    });
  }
});

describe("套餐名称与备注（data/plans.json）不写优惠码本身（复核 R2-07）", () => {
  it("已发布品牌的套餐名称与备注里找不到任何优惠码", () => {
    const published = new Set(PUBLISHED.map((b) => b.id));
    const problems = PLANS.filter((p) => published.has(p.brandId)).flatMap((p) =>
      [p.name, p.notes ?? ""].flatMap((text) => rawCodeHits(text).map((code) => `${p.id} 写着 ${code}：${text}`)),
    );
    assert.deepEqual(problems, []);
  });
});

describe("页面真正输出的结构化数据（调用页面函数，渲染它交给 JsonLd 的数据）", () => {
  for (const a of getPublishedBrandArticles()) {
    const slug = a.frontmatter.slug;
    it(`/brands/${slug}/：FAQPage 只有编辑问答，整段结构化数据里找不到优惠码`, async () => {
      const { html, faqQuestions } = await pageStructuredData(BrandPage({ params: Promise.resolve({ slug }) }));
      assert.deepEqual(rawPromoHits(html), []);
      assert.deepEqual(faqQuestions, editorialQuestions(a.frontmatter.faq));
    });
  }

  for (const entry of getPublishedComparisonEntries()) {
    it(`${entry.path}：FAQPage 只有编辑问答，整段结构化数据里找不到优惠码（复核 R2-08）`, async () => {
      assert.ok(entry.article, `${entry.slug} 没有正文`);
      const { html, faqQuestions } = await pageStructuredData(ComparisonArticlePage({ params: Promise.resolve({ slug: entry.slug }) }));
      assert.deepEqual(rawPromoHits(html), []);
      assert.deepEqual(faqQuestions, editorialQuestions(entry.article.frontmatter.faq));
    });
  }
});
