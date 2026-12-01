import "server-only";

import { getPublishedGuides } from "./articles";
import { getPublishedComparisonEntries, type ComparisonEntry } from "./comparisons";
import { pickGuideRelated, pickRelatedComparisons, type RelatedItem } from "./related-scoring";
import type { Article } from "./types";

/**
 * 指南与对比文章页的相关内容（审计 KW-08、CC-04）：从已发布的文章里挑，规则见 lib/related-scoring.ts。
 * 草稿、审核中与 noindex 的文章不会被挑中（只在 getPublishedGuides / getPublishedComparisonEntries 的范围里找）。
 */

type ArticleItem = RelatedItem & { article: Article };
type EntryItem = RelatedItem & { entry: ComparisonEntry };

function articleItem(a: Article): ArticleItem {
  return {
    slug: a.frontmatter.slug,
    kind: a.basePath === "/articles/" ? "comparison" : "guide",
    related: a.frontmatter.related,
    tags: a.frontmatter.tags,
    brandIds: a.frontmatter.relatedBrands,
    article: a,
  };
}

function entryItem(e: ComparisonEntry): EntryItem {
  return {
    slug: e.slug,
    kind: "comparison",
    related: e.article?.frontmatter.related ?? [],
    tags: e.tags,
    brandIds: e.brands.map((b) => b.id),
    entry: e,
  };
}

/** 指南页底部的「相关内容」：写明的指南与对比文章、反向链接的对比文章、同标签指南；链接地址用各自的 basePath */
export function getRelatedForGuide(article: Article, limit = 4): Article[] {
  const guides = getPublishedGuides().map(articleItem);
  const comparisons = getPublishedComparisonEntries().flatMap((e) => (e.article ? [articleItem(e.article)] : []));
  return pickGuideRelated(articleItem(article), guides, comparisons, limit).map((x) => x.article);
}

/** 对比文章侧栏的「相关对比」，最多 k 篇，不含这一篇自己 */
export function getRelatedComparisonsFor(entry: ComparisonEntry, k = 3): ComparisonEntry[] {
  const guideSlugs = new Set(getPublishedGuides().map((g) => g.frontmatter.slug));
  return pickRelatedComparisons(entryItem(entry), getPublishedComparisonEntries().map(entryItem), guideSlugs, k).map((x) => x.entry);
}

/** 对比文章写明的相关指南：按 frontmatter.related 的顺序，只取已发布的指南，全部列出不截断 */
export function getRelatedGuidesForComparison(entry: ComparisonEntry): { title: string; href: string }[] {
  const guides = new Map(getPublishedGuides().map((g) => [g.frontmatter.slug, g] as const));
  const seen = new Set<string>();
  const out: { title: string; href: string }[] = [];
  for (const slug of entry.article?.frontmatter.related ?? []) {
    const g = guides.get(slug);
    if (!g || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ title: g.frontmatter.title, href: `/guides/${slug}/` });
  }
  return out;
}
