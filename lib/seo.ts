import type { Metadata } from "next";

import { AUTHOR, AUTHOR_PATH, RESEARCH_DIRECTIONS } from "./author";
import { absoluteUrl, CONTACT_EMAIL, IS_PRODUCTION_SITE, SITE_NAME, SITE_NAME_EN, SITE_URL } from "./site";
import type { Article, ArticleFaq } from "./types";

/** 默认分享图：最终地址带斜杠（不经 308 跳转），并带尺寸、类型与 alt（审计 TS-09）。图里是英文，因为构建环境没有可用的中文字体 */
export const OG_IMAGE_ALT = "机场比较（Airport Compare Lab）分享图：站点标志、英文标语与网址 jichangbijiao.com";

export interface OgImage {
  url: string;
  width: number;
  height: number;
  alt: string;
  type?: string;
}

export const DEFAULT_OG_IMAGE: OgImage = { url: `${SITE_URL}/opengraph-image/`, width: 1200, height: 630, alt: OG_IMAGE_ALT, type: "image/png" };

/** Atom 订阅源（app/feed.xml/route.ts，审计 BG-10） */
export const FEED_PATH = "/feed.xml";
export const FEED_TITLE = "机场比较：选购指南与品牌对比文章";
export const FEED_SUBTITLE =
  "机场比较（jichangbijiao.com）发布的机场选购指南、知识库与品牌深度对比文章；每篇注明首发与更新日期，套餐价格与流量以品牌档案页的已核验数据为准。";

// ---------- Title 的站名后缀（审计 TS-06） ----------

/** 加在页面 Title 后面的站名 */
export const SITE_TITLE_SUFFIX = `｜${SITE_NAME}`;

/**
 * Title 的显示宽度上限（全角字符计 2、半角计 1）。
 * 加上站名后缀超过这个宽度时不加后缀，只用标题本身；scripts/seo-check.ts 对超过它的 Title 报错。
 */
export const TITLE_MAX_WIDTH = 64;

/** 东亚全角字符的码点范围：韩文字母、中日韩部首到彝文（含汉字与中文标点）、韩文音节、兼容汉字、竖排与兼容形式、全角字符、全角符号、扩展汉字 */
const WIDE_RANGES: [number, number][] = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x20000, 0x3fffd],
];

/** 文字的显示宽度：全角字符（汉字、中文标点、全角字母等）计 2，其余计 1；按码点计算 */
export function displayWidth(s: string): number {
  let width = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0) as number;
    width += WIDE_RANGES.some(([lo, hi]) => code >= lo && code <= hi) ? 2 : 1;
  }
  return width;
}

/**
 * 页面最终的 <title>：标题里没有站名、加上「｜机场比较」后显示宽度不超过 TITLE_MAX_WIDTH 时加后缀，否则用标题本身。
 * 首页这类以站名开头的标题不重复加；对比文章、指南的 seoTitle 与普通标题用同一条规则（审计 TS-06）。
 */
export function documentTitle(title: string): string {
  if (title.includes(SITE_NAME)) return title;
  const withSuffix = `${title}${SITE_TITLE_SUFFIX}`;
  return displayWidth(withSuffix) <= TITLE_MAX_WIDTH ? withSuffix : title;
}

export interface PageSeo {
  title: string;
  description: string;
  /** 站内路径，以 / 开头、以 / 结尾 */
  path: string;
  /** 为 true 时页面不索引（草稿、演示数据等） */
  noindex?: boolean;
  type?: "website" | "article";
  /**
   * 只在 type 为 article 时写进 Open Graph（article:published_time）。
   * website 类型的页面 Open Graph 协议没有对应字段，日期由 WebPage 结构化数据的 datePublished/dateModified 与 sitemap lastmod 表达（两者用 lib/page-dates.ts 的同一个函数）。
   */
  publishedTime?: string;
  /**
   * 只在 type 为 article 时写进 Open Graph（article:modified_time）。
   * website 类型的页面 Open Graph 协议没有对应字段，日期由 WebPage 结构化数据的 datePublished/dateModified 与 sitemap lastmod 表达（两者用 lib/page-dates.ts 的同一个函数）。
   */
  modifiedTime?: string;
  /**
   * @deprecated 已不起作用：buildMetadata 一律输出完整标题（absolute），是否加站名后缀由 documentTitle 按显示宽度决定（审计 TS-06）。
   * 保留这个字段只是为了旧的调用不报错，新代码不要再传。
   */
  absoluteTitle?: boolean;
  /** 分享图；不传时用默认分享图 DEFAULT_OG_IMAGE */
  images?: OgImage[];
}

/**
 * 统一生成页面 Metadata：Title、Description、Canonical、订阅源、Open Graph、Robots。
 * 非生产环境全站 noindex（由 NEXT_PUBLIC_SITE_ENV 控制）。
 * Title 一律用 { absolute }，不再套用 app/layout.tsx 的模板：后缀由 documentTitle 决定；Open Graph 与 Twitter 的标题不加后缀。
 */
export function buildMetadata(seo: PageSeo): Metadata {
  const canonical = absoluteUrl(seo.path);
  const index = IS_PRODUCTION_SITE && !seo.noindex;
  const images = seo.images ?? [DEFAULT_OG_IMAGE];
  return {
    title: { absolute: documentTitle(seo.title) },
    description: seo.description,
    // 每页 <head> 都有一条指向 Atom 订阅源的 alternate 链接（审计 BG-10）
    alternates: { canonical, types: { "application/atom+xml": [{ url: absoluteUrl(FEED_PATH), title: FEED_TITLE }] } },
    robots: {
      index,
      follow: index,
      googleBot: { index, follow: index },
    },
    openGraph: {
      type: seo.type ?? "website",
      locale: "zh_CN",
      url: canonical,
      siteName: SITE_NAME,
      title: seo.title,
      description: seo.description,
      // 带上宽高、类型与 alt：页面自己的 images 会盖掉 opengraph-image 文件约定输出的 alt（审计 TS-09）
      images: images.map((i) => ({ url: i.url, width: i.width, height: i.height, alt: i.alt, ...(i.type ? { type: i.type } : {}) })),
      ...(seo.type === "article"
        ? { publishedTime: seo.publishedTime, modifiedTime: seo.modifiedTime }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: images.map((i) => ({ url: i.url, alt: i.alt })),
    },
  };
}

// ---------- JSON-LD ----------

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    url: `${SITE_URL}/`,
    // PNG 版 logo 由 app/icon.svg 生成（scripts/generate-site-icons.mjs），部分平台不接受 SVG logo（审计 TS-10）
    logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.png`, width: 512, height: 512 },
    email: CONTACT_EMAIL,
    // 读者反馈与纠错的联系方式，与 /contact/ 一致；本站匿名运营、没有官方社交主页，所以不写 sameAs（审计 SC-06）
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "editorial",
      email: CONTACT_EMAIL,
      url: `${SITE_URL}/contact/`,
      availableLanguage: "zh-CN",
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    url: `${SITE_URL}/`,
    inLanguage: "zh-CN",
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function webPageJsonLd(seo: { title: string; description: string; path: string; modifiedTime?: string; publishedTime?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: seo.title,
    description: seo.description,
    url: absoluteUrl(seo.path),
    inLanguage: "zh-CN",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    ...(seo.publishedTime ? { datePublished: seo.publishedTime } : {}),
    ...(seo.modifiedTime ? { dateModified: seo.modifiedTime } : {}),
  };
}

// ---------- 作者（Person）与关于页（AboutPage），站长 2026-12-01 ----------

/** 作者 Person 节点的 @id，也是署名链接的目标：关于页的作者档案 */
export const AUTHOR_PERSON_ID = absoluteUrl(AUTHOR_PATH);

/**
 * 文章 author 用的作者节点：只有姓名、英文名和作者档案的地址，完整的 Person 写在关于页（authorPersonJsonLd），两处用同一个 @id。
 */
export function authorRefJsonLd() {
  return {
    "@type": "Person",
    "@id": AUTHOR_PERSON_ID,
    name: AUTHOR.name,
    alternateName: AUTHOR.nameEn,
    url: AUTHOR_PERSON_ID,
  };
}

/**
 * 关于页上的作者 Person：字段都是关于页作者档案里看得见的内容（姓名、英文名、身份、地区、简介、研究方向、所属网站）。
 * 不写 sameAs、邮箱、学历与认证：站长没有提供，页面上也没有（不得虚构）。
 */
export function authorPersonJsonLd() {
  return {
    "@context": "https://schema.org",
    ...authorRefJsonLd(),
    jobTitle: AUTHOR.role,
    description: AUTHOR.bio.join(""),
    homeLocation: {
      "@type": "Place",
      name: AUTHOR.region,
      address: { "@type": "PostalAddress", addressCountry: AUTHOR.country, addressRegion: AUTHOR.province, addressLocality: AUTHOR.locality },
    },
    knowsAbout: RESEARCH_DIRECTIONS.map((d) => d.title),
    worksFor: { "@id": `${SITE_URL}/#organization` },
    mainEntityOfPage: absoluteUrl("/about/"),
  };
}

/** 关于页的 AboutPage：主体是本站（Organization），作者写在 about 里，指向同一页上的 Person 节点 */
export function aboutPageJsonLd(seo: { title: string; description: string; path: string; modifiedTime?: string }) {
  return {
    ...webPageJsonLd(seo),
    "@type": "AboutPage",
    mainEntity: { "@id": `${SITE_URL}/#organization` },
    about: [{ "@id": `${SITE_URL}/#organization` }, { "@id": AUTHOR_PERSON_ID }],
  };
}

export function faqJsonLd(faqs: ArticleFaq[]) {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

/**
 * 指南与对比文章的 Article 结构化数据。
 * dates.dateModified 是页面更新日期（lib/page-dates.ts 的 getArticlePageLastModified），与 sitemap lastmod、
 * article:modified_time、页面上的「页面更新」相同；正文自己的 updatedAt 只在页面上显示为「正文最近修改」（审计 TS-05、BG-07）。
 * author 是作者本人（Person，站长 2026-12-01 决定）：指南与对比文章都署「凯文 Kevin」，与页面上的署名一致，
 * 不再读 frontmatter 的 author；品牌档案页仍由编辑部署名，见 brandPageJsonLd。
 */
export function articleJsonLd(article: Article, path: string, dates: { dateModified: string }) {
  const fm = article.frontmatter;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: fm.title,
    description: fm.description,
    inLanguage: "zh-CN",
    datePublished: fm.publishedAt,
    // 页面更新日期，与 sitemap lastmod、article:modified_time、页面上的「页面更新」相同
    dateModified: dates.dateModified,
    author: authorRefJsonLd(),
    publisher: { "@id": `${SITE_URL}/#organization` },
    mainEntityOfPage: absoluteUrl(path),
    url: absoluteUrl(path),
    keywords: fm.tags.join(","),
    image: [DEFAULT_OG_IMAGE.url],
  };
}

/**
 * 品牌页整页只有一个 datePublished（审计 BG-07 / CD-10 / CE-12）：有档案文章时写在 Article 上，取品牌页首次公开的日期
 * （brand.createdAt，与更新记录里第一次点名这一页的日期一致），WebPage 只保留 dateModified；没有档案文章时写在 WebPage 上。
 * dateModified 两处都是 getBrandPageLastModified 的结果。
 * Article 的 about 是这个品牌（Organization），英文名与别名写进 alternateName（审计 KW-03）；与品牌名相同的、重复的去掉，一个都没有时不写这个键。
 */
export function brandPageJsonLd(opts: {
  path: string;
  brandName: string;
  /** 品牌的英文名与别名（brand.nameEn、brand.aliases） */
  alternateNames?: string[];
  publishedAt: string;
  modifiedAt: string;
  webPage: { title: string; description: string };
  article: { headline: string; description: string; author: string } | null;
}): Record<string, unknown>[] {
  const webPage = webPageJsonLd({
    ...opts.webPage,
    path: opts.path,
    modifiedTime: opts.modifiedAt,
    ...(opts.article ? {} : { publishedTime: opts.publishedAt }),
  });
  if (!opts.article) return [webPage];
  const alternateNames = [...new Set((opts.alternateNames ?? []).filter((n) => !!n && n !== opts.brandName))];
  return [
    webPage,
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: opts.article.headline,
      description: opts.article.description,
      inLanguage: "zh-CN",
      datePublished: opts.publishedAt,
      dateModified: opts.modifiedAt,
      author: { "@type": "Organization", name: opts.article.author, url: `${SITE_URL}/about/` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntityOfPage: absoluteUrl(opts.path),
      url: absoluteUrl(opts.path),
      about: { "@type": "Organization", name: opts.brandName, ...(alternateNames.length ? { alternateName: alternateNames } : {}) },
      image: [DEFAULT_OG_IMAGE.url],
    },
  ];
}

/**
 * ItemList 结构化数据。position 默认按顺序编号；
 * 有并列名次的榜单要传入每一项自己的名次，并列的品牌共用同一个 position，和页面上写的「并列、不分先后」一致。
 */
export function itemListJsonLd(name: string, items: { name: string; path: string; position?: number }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: it.position ?? i + 1,
      name: it.name,
      url: absoluteUrl(it.path),
    })),
  };
}

/**
 * Dataset 结构化数据。
 * temporalCoverage 写 ISO 8601 时间范围（例如「2026-11-12/..」表示从这天起持续更新）；variableMeasured 写页面列出的测量项。两者不传就不输出。
 */
export function datasetJsonLd(opts: {
  name: string;
  description: string;
  path: string;
  dateModified: string;
  temporalCoverage?: string;
  variableMeasured?: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: opts.name,
    description: opts.description,
    url: absoluteUrl(opts.path),
    inLanguage: "zh-CN",
    dateModified: opts.dateModified,
    creator: { "@id": `${SITE_URL}/#organization` },
    // 不写 license：本站没有单独的数据使用条款页，方法页不是许可协议，站长定下许可后再补（审计 TS-10）
    isAccessibleForFree: true,
    ...(opts.temporalCoverage ? { temporalCoverage: opts.temporalCoverage } : {}),
    ...(opts.variableMeasured?.length ? { variableMeasured: opts.variableMeasured } : {}),
  };
}
