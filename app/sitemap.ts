import type { MetadataRoute } from "next";

import { getPublishedGuides } from "@/lib/articles";
import { getPublishedBrandArticle, hasCompleteBrandArticle } from "@/lib/brand-articles";
import { ARTICLES_PATH, getPublishedComparisonEntries } from "@/lib/comparisons";
import { getBrandPageLastModified, getRealBrands, getRealFieldTests, getRealSpeedTests } from "@/lib/data";
import { fieldTestSlug } from "@/lib/field-tests";
import { getArticlePageLastModified, getArticlesIndexLastModified, getRecordPageDates, getStaticPageLastModified } from "@/lib/page-dates";
import { absoluteUrl } from "@/lib/site";

// 静态导出要求这类生成文件声明为构建时生成
export const dynamic = "force-static";

/**
 * Sitemap 规则：
 *  - 只包含已发布、可索引的正式页面；草稿、演示数据、筛选参数与即时生成的比较组合不进入。
 *  - lastmod 使用真实的内容更新时间（文章 updatedAt / 数据 updatedAt / 更新记录），不是构建时间。
 *  - lastmod 规则统一在 lib/page-dates.ts（固定页、指南与对比文章、对比文章列表、记录页）与 lib/data.ts（品牌页），
 *    页面结构化数据的 dateModified（以及文章页的 article:modified_time 与页面上的「页面更新」）用同一个函数，两边不会对不上。
 *    改了页面要在更新记录的 affectedPaths 里点名它，lastmod 才会跟着变（审计 TS-05、TS-10）。
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/compare/", priority: 0.9, changeFrequency: "weekly" },
    { path: "/pricing/", priority: 0.9, changeFrequency: "weekly" },
    { path: "/ranking/", priority: 0.8, changeFrequency: "weekly" },
    { path: "/brands/", priority: 0.8, changeFrequency: "weekly" },
    { path: "/speedtests/", priority: 0.8, changeFrequency: "weekly" },
    { path: "/guides/", priority: 0.8, changeFrequency: "weekly" },
    { path: "/statistics/", priority: 0.7, changeFrequency: "weekly" },
    { path: "/methodology/", priority: 0.6, changeFrequency: "monthly" },
    { path: "/updates/", priority: 0.5, changeFrequency: "weekly" },
    { path: "/about/", priority: 0.4, changeFrequency: "yearly" },
    { path: "/contact/", priority: 0.3, changeFrequency: "yearly" },
    { path: "/disclosure/", priority: 0.3, changeFrequency: "yearly" },
    { path: "/privacy/", priority: 0.2, changeFrequency: "yearly" },
  ];

  // 固定页：页面显示的数据的最新日期与更新记录点名日期取较晚（列表页、价格总表、品牌百科、资料统计、节点测速），
  // 其余只看更新记录；页面的 WebPage dateModified 用同一个函数
  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: absoluteUrl(p.path),
    lastModified: getStaticPageLastModified(p.path),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));

  // 品牌页：只有正文完整（有已发布且达到最低字数的档案文章）的品牌才进入 sitemap
  for (const brand of getRealBrands()) {
    if (!hasCompleteBrandArticle(brand.slug)) continue;
    const article = getPublishedBrandArticle(brand.slug);
    // 品牌页的内容不只来自档案文章和品牌数据：评分卡、名次这类全站改动会写进更新记录，
    // 取三者里最新的那个日期，搜索引擎才知道这一页变过；页面上显示的更新日期用的是同一个函数
    entries.push({
      url: absoluteUrl(`/brands/${brand.slug}/`),
      lastModified: getBrandPageLastModified(brand, article?.frontmatter.updatedAt),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  // 指南：正文 updatedAt 与更新记录点名日期取较晚（只改了数据表、卡片或相关文章时在更新记录里点名，不改 updatedAt）
  for (const article of getPublishedGuides()) {
    if (article.frontmatter.noindex) continue;
    const path = `/guides/${article.frontmatter.slug}/`;
    entries.push({
      url: absoluteUrl(path),
      lastModified: getArticlePageLastModified(path, article.frontmatter.updatedAt),
      changeFrequency: "monthly",
      priority: article.frontmatter.featured ? 0.8 : 0.7,
    });
  }

  // 编辑对比文章：只收录已发布且有正文的；列表页在至少有一篇已发布文章时才进入 sitemap
  const comparisonEntries = getPublishedComparisonEntries();
  if (comparisonEntries.length) {
    entries.push({
      url: absoluteUrl(ARTICLES_PATH),
      lastModified: getArticlesIndexLastModified(),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }
  for (const entry of comparisonEntries) {
    entries.push({
      url: absoluteUrl(entry.path),
      lastModified: getArticlePageLastModified(entry.path, entry.updatedAt),
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  // 测速与检测记录页：本站收录日期（本站自己的速度测试用测试日期）与更新记录点名日期取较晚；页面上的「测试时间」仍是测试日期
  for (const test of getRealSpeedTests()) {
    const path = `/speedtests/${test.slug}/`;
    entries.push({
      url: absoluteUrl(path),
      lastModified: getRecordPageDates(path, { testedAt: test.testedAt }).modifiedAt as string,
      changeFrequency: "yearly",
      priority: 0.5,
    });
  }

  // 其他已公开的实测记录（含品牌方提供、本站未复测的记录）：每条记录有独立的详情页
  for (const test of getRealFieldTests()) {
    const path = `/speedtests/${fieldTestSlug(test.id)}/`;
    const { modifiedAt } = getRecordPageDates(path, test);
    if (!modifiedAt) continue;
    entries.push({
      url: absoluteUrl(path),
      lastModified: modifiedAt,
      changeFrequency: "yearly",
      priority: 0.4,
    });
  }

  return entries;
}
