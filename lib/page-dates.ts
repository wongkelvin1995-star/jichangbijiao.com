import "server-only";

import { getPublishedGuides } from "./articles";
import { ARTICLES_PATH, getPublishedComparisonEntries } from "./comparisons";
import { getChangeLog, getPageLastModified, getRealBrands, getRealDataUpdatedAt, getRealFieldTests, getRealSpeedTests } from "./data";

/**
 * 页面日期的统一规则（审计 TS-05、BG-07、TS-10）：同一类页面的 sitemap lastmod、结构化数据 dateModified、
 * Open Graph 的 article:modified_time 与页面上的「页面更新」只用这里的一个函数，几处不会对不上。
 * 日期都是北京时间的 YYYY-MM-DD 字符串，按字面排序就是按时间排序。品牌页的规则在 lib/data.ts 的 getBrandPageLastModified。
 */

/** 一组日期里最晚的一个；全是空值时返回 null */
function latest(dates: (string | null | undefined)[]): string | null {
  return (
    dates
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? null
  );
}

/** 更新记录里最近一次点名这一路径的日期；没有条目点名时返回 null */
export function getNamedDate(path: string): string | null {
  return latest(getChangeLog().filter((e) => e.affectedPaths.includes(path)).map((e) => e.date));
}

/** 最早一条更新记录的日期（首版上线日），用来检查发布日期不早于网站存在 */
export function getSiteLaunchDate(): string | null {
  return (
    getChangeLog()
      .map((e) => e.date)
      .sort()[0] ?? null
  );
}

/**
 * 指南与对比文章页：正文 updatedAt 与点名日期取较晚。
 * 只改卡片、数据表、相关文章时不改 updatedAt，在更新记录里点名这一页即可，lastmod 与「页面更新」跟着更新记录走。
 */
export function getArticlePageLastModified(path: string, updatedAt: string): string {
  return latest([updatedAt, getNamedDate(path)]) as string;
}

/**
 * 测速与检测记录页：publishedAt＝本站收录日期（本站自己的速度测试没有这个字段，用测试日期）；
 * modifiedAt＝收录日期与点名日期取较晚。testedAt 按北京时间书写，日期直接取前 10 个字符。
 */
export function getRecordPageDates(
  path: string,
  record: { publishedAt?: string | null; testedAt?: string | null },
): { publishedAt: string | null; modifiedAt: string | null } {
  const publishedAt = record.publishedAt ?? (record.testedAt ? record.testedAt.slice(0, 10) : null);
  return { publishedAt, modifiedAt: latest([publishedAt, getNamedDate(path)]) };
}

/** 固定页显示的数据的最新日期；没有列出的页面只看更新记录 */
const STATIC_PAGE_DATA_DATE: Record<string, () => string | null | undefined> = {
  "/guides/": () => latest(getPublishedGuides().map((a) => a.frontmatter.updatedAt)),
  "/pricing/": () => getRealDataUpdatedAt("plans"),
  "/brands/": () => getRealDataUpdatedAt("brands"),
  "/statistics/": () => latest([getRealDataUpdatedAt("brands"), getRealDataUpdatedAt("plans")]),
  "/speedtests/": () =>
    latest([...getRealSpeedTests().map((t) => t.testedAt.slice(0, 10)), ...getRealFieldTests().map((t) => t.publishedAt ?? null)]),
};

/**
 * sitemap 里的固定页（首页、列表页、说明页）：数据日期与点名日期取较晚；
 * 没有条目点名时退到最近一条更新记录（getPageLastModified）。
 */
export function getStaticPageLastModified(path: string): string {
  return getPageLastModified(path, STATIC_PAGE_DATA_DATE[path]?.());
}

/** 对比文章列表 /articles/：列表里文章的最新 updatedAt 与点名日期取较晚 */
export function getArticlesIndexLastModified(): string {
  return getPageLastModified(ARTICLES_PATH, latest(getPublishedComparisonEntries().map((e) => e.updatedAt)));
}

/** 最早收录的真实品牌的日期（资料统计数据集 temporalCoverage 的起点） */
export function getBrandDataStartDate(): string | null {
  return (
    getRealBrands()
      .map((b) => b.createdAt)
      .sort()[0] ?? null
  );
}
