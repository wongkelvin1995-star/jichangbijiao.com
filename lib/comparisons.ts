import "server-only";

import { canShowDrafts, getComparisonArticles } from "./articles";
import { getBrandById, getBrandIcon, getComparisons } from "./data";
import type { Article, ArticleStatus, VerificationStatus } from "./types";

/**
 * 编辑对比文章（/articles/[slug]/）的统一入口：把 data/comparisons.json 的登记信息
 * 与 content/comparisons/ 下的正文合在一起，并算出“生效状态”。
 *
 * 发布规则：登记记录与文章正文两边都是 published，才算已发布；
 * 任何一边是 in_review 就算审核中，其余算草稿。未发布的文章只在开发或预览环境可见，
 * 不出现在正式列表与 sitemap 里。
 */

export const ARTICLES_PATH = "/articles/";

export interface EntryBrand {
  id: string;
  slug: string;
  name: string;
  icon: { src: string; width: number; height: number; kind: "site_icon" | "official_logo" } | null;
  dataStatus: VerificationStatus;
  verifiedAt: string | null;
}

export interface ComparisonEntry {
  id: string;
  slug: string;
  /** 站内路径：/articles/[slug]/ */
  path: string;
  title: string;
  /** 生效状态 */
  status: ArticleStatus;
  brands: [EntryBrand, EntryBrand];
  description: string | null;
  tags: string[];
  /** 资料整理日期（文章最近一次实质更新） */
  updatedAt: string;
  /** 数据核验日期；未核验为 null */
  reviewedAt: string | null;
  publishedAt: string | null;
  article: Article | null;
}

function toEntryBrand(id: string): EntryBrand | null {
  const b = getBrandById(id);
  if (!b) return null;
  const icon = getBrandIcon(b.id);
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    icon: icon ? { src: icon.src, width: icon.width, height: icon.height, kind: icon.kind } : null,
    dataStatus: b.dataStatus,
    verifiedAt: b.verifiedAt ?? null,
  };
}

function effectiveStatus(recordStatus: ArticleStatus, articleStatus: ArticleStatus | null): ArticleStatus {
  if (recordStatus === "archived" || articleStatus === "archived") return "archived";
  if (recordStatus === "published" && articleStatus === "published") return "published";
  if (recordStatus === "in_review" || articleStatus === "in_review") return "in_review";
  return "draft";
}

/** 全部对比文章（不含已下线的），已发布的排前面，再按更新日期从新到旧 */
export function getAllComparisonEntries(): ComparisonEntry[] {
  const articles = getComparisonArticles({ includeDrafts: true });
  const entries: ComparisonEntry[] = [];
  for (const c of getComparisons()) {
    const article = articles.find((a) => a.frontmatter.slug === c.slug) ?? null;
    const status = effectiveStatus(c.status, article ? article.frontmatter.status : null);
    if (status === "archived") continue;
    const a = toEntryBrand(c.brandIds[0]);
    const b = toEntryBrand(c.brandIds[1]);
    if (!a || !b) continue;
    entries.push({
      id: c.id,
      slug: c.slug,
      path: `${ARTICLES_PATH}${c.slug}/`,
      title: article?.frontmatter.title ?? c.title,
      status,
      brands: [a, b],
      description: article?.frontmatter.description ?? null,
      tags: article?.frontmatter.tags ?? [],
      updatedAt: article?.frontmatter.updatedAt ?? c.updatedAt,
      reviewedAt: article?.frontmatter.reviewedAt ?? null,
      publishedAt: article?.frontmatter.publishedAt ?? null,
      article,
    });
  }
  return entries.sort(
    (x, y) => Number(y.status === "published") - Number(x.status === "published") || y.updatedAt.localeCompare(x.updatedAt) || x.slug.localeCompare(y.slug),
  );
}

/** 已发布且有正文的对比文章：正式列表、内部链接与 sitemap 只用这个 */
export function getPublishedComparisonEntries(): ComparisonEntry[] {
  return getAllComparisonEntries().filter((e) => e.status === "published" && e.article !== null && !e.article.frontmatter.noindex);
}

/** 当前环境能看到的对比文章：生产环境只有已发布的；开发或预览环境包含草稿与审核中的 */
export function getVisibleComparisonEntries(): ComparisonEntry[] {
  return canShowDrafts() ? getAllComparisonEntries().filter((e) => e.article !== null) : getPublishedComparisonEntries();
}

export function getComparisonEntryBySlug(slug: string): ComparisonEntry | undefined {
  return getVisibleComparisonEntries().find((e) => e.slug === slug);
}

/** 涉及某个品牌的已发布对比文章 */
export function getPublishedComparisonsForBrand(brandId: string): ComparisonEntry[] {
  return getPublishedComparisonEntries().filter((e) => e.brands.some((b) => b.id === brandId));
}

/** 某一对品牌的已发布对比文章（不分先后） */
export function findPublishedComparison(brandIdA: string, brandIdB: string): ComparisonEntry | undefined {
  return getPublishedComparisonEntries().find((e) => e.brands.some((b) => b.id === brandIdA) && e.brands.some((b) => b.id === brandIdB));
}

export const ARTICLE_STATUS_LABEL: Record<ArticleStatus, string> = {
  draft: "草稿",
  in_review: "审核中",
  published: "已发布",
  archived: "已下线",
};
