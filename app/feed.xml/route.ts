import { getPublishedGuides } from "@/lib/articles";
import { getPublishedComparisonEntries } from "@/lib/comparisons";
import { buildAtomFeed, type FeedEntry } from "@/lib/feed";
import { getArticlePageLastModified, getSiteLaunchDate } from "@/lib/page-dates";
import { FEED_PATH, FEED_SUBTITLE, FEED_TITLE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

// 构建时生成一次，内容只有已发布、可索引的指南与对比文章（审计 BG-10）
export const dynamic = "force-static";

/** 订阅源整体的作者：与文章署名、Organization 同一个编辑部 */
const FEED_AUTHOR = "机场比较编辑部";

/**
 * /feed.xml：Atom 1.0。每条的 published 是首发日期，updated 是页面更新日期（getArticlePageLastModified，与 sitemap lastmod 相同）。
 * 条目范围与 sitemap 一致：已发布、没有 noindex 的指南，以及已发布且有正文的对比文章。
 */
export function GET(): Response {
  const guides: FeedEntry[] = getPublishedGuides()
    .filter((a) => !a.frontmatter.noindex)
    .map((a) => {
      const fm = a.frontmatter;
      const path = `/guides/${fm.slug}/`;
      return {
        title: fm.title,
        path,
        summary: fm.description,
        author: fm.author,
        published: fm.publishedAt,
        updated: getArticlePageLastModified(path, fm.updatedAt),
        categories: fm.tags,
      };
    });

  // getPublishedComparisonEntries 只返回有正文的文章；这里再判断一次只是为了让类型收窄
  const comparisons: FeedEntry[] = getPublishedComparisonEntries().flatMap((e) =>
    e.article && e.publishedAt
      ? [
          {
            title: e.title,
            path: e.path,
            summary: e.description ?? e.title,
            author: e.article.frontmatter.author,
            published: e.publishedAt,
            updated: getArticlePageLastModified(e.path, e.updatedAt),
            categories: e.tags,
          },
        ]
      : [],
  );

  const xml = buildAtomFeed({
    siteUrl: SITE_URL,
    feedPath: FEED_PATH,
    title: FEED_TITLE,
    subtitle: FEED_SUBTITLE,
    authorName: FEED_AUTHOR,
    entries: [...guides, ...comparisons],
    updatedFallback: getSiteLaunchDate(),
  });
  return new Response(xml, { headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
}
