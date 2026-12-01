import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ComparisonArticleLayout } from "@/components/article/ComparisonArticleLayout";
import { BrandCompareTable } from "@/components/brand/BrandCompareTable";
import { JsonLd } from "@/components/seo/JsonLd";
import { editorialFaqForJsonLd } from "@/lib/brand-articles";
import { ARTICLES_PATH, getComparisonEntryBySlug, getPublishedComparisonEntries } from "@/lib/comparisons";
import { getBrandById } from "@/lib/data";
import { getArticlePageLastModified } from "@/lib/page-dates";
import { externalRecordLinks } from "@/lib/record-links";
import { getRelatedComparisonsFor, getRelatedGuidesForComparison } from "@/lib/related-content";
import { articleJsonLd, buildMetadata, faqJsonLd } from "@/lib/seo";
import { comparisonStaticParams } from "@/lib/static-params";
import { buildBrandSummary } from "@/lib/view-models";

type Params = { slug: string };

/**
 * 编辑对比文章详情页：/articles/[slug]/。
 * 只有已发布的文章会被预渲染并进入 sitemap；草稿与审核中的文章在正式环境返回 404，
 * 在开发或预览环境可以打开，但带状态横幅并且 noindex。
 */
// 只认 generateStaticParams 给出的 slug（审计 TS-04、BG-13）：不存在或未发布的对比文章直接走 app/not-found.tsx，返回完整的 404 页面
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return comparisonStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const entry = getComparisonEntryBySlug(slug);
  if (!entry?.article) return { title: "页面不存在", robots: { index: false, follow: false } };
  const fm = entry.article.frontmatter;
  return buildMetadata({
    // 写了 seoTitle 就用它，没写用文章标题；站名后缀由 documentTitle 统一处理，放得下才加（审计 TS-06）
    title: fm.seoTitle ?? fm.title,
    description: fm.description,
    path: entry.path,
    type: "article",
    publishedTime: fm.publishedAt,
    // 页面级修改日期，与 sitemap lastmod、Article dateModified、页面上的「页面更新」相同（审计 TS-05）
    modifiedTime: getArticlePageLastModified(entry.path, fm.updatedAt),
    noindex: entry.status !== "published" || !!fm.noindex,
  });
}

export default async function ComparisonArticlePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const entry = getComparisonEntryBySlug(slug);
  if (!entry?.article) notFound();
  const article = entry.article;
  const brandA = getBrandById(entry.brands[0].id);
  const brandB = getBrandById(entry.brands[1].id);
  if (!brandA || !brandB) notFound();
  const pageModified = getArticlePageLastModified(entry.path, article.frontmatter.updatedAt);

  const published = getPublishedComparisonEntries();
  const others = published.filter((e) => e.slug !== entry.slug);
  // 相关对比按真实相关性挑选：先是文章写明的对比文章，再按同品牌、同引指南、共有标签打分（审计 CC-04，规则见 lib/related-scoring.ts）
  const relatedComparisons = getRelatedComparisonsFor(entry);
  // 相关指南：frontmatter.related 写明的已发布指南，按书写顺序全部列出，不截断（审计 CA-09）
  const relatedGuides = getRelatedGuidesForComparison(entry);
  // 下一篇：正式列表里排在这篇之后的那一篇，到末尾回到第一篇
  const index = published.findIndex((e) => e.slug === entry.slug);
  const next = others.length ? (index >= 0 ? published[(index + 1) % published.length] : others[0]) : null;

  return (
    <>
      <JsonLd
        data={[
          entry.status === "published" ? articleJsonLd(article, entry.path, { dateModified: pageModified }) : null,
          // FAQPage 只放编辑问答：提到两家任何一家优惠码的问答属于推广信息，页面上照常显示（问题带“推广信息”标注），不写进结构化数据
          faqJsonLd(editorialFaqForJsonLd(article.frontmatter.faq, [brandA, brandB])),
        ]}
      />
      <ComparisonArticleLayout
        entry={entry}
        article={article}
        pageModified={pageModified}
        breadcrumbs={[
          { name: "品牌深度对比", path: ARTICLES_PATH },
          { name: article.frontmatter.title, path: entry.path },
        ]}
        compareHref={`/compare/#a=${entry.brands[0].slug}&b=${entry.brands[1].slug}`}
        relatedGuides={relatedGuides}
        relatedComparisons={relatedComparisons}
        next={next && next.slug !== entry.slug ? next : null}
        dataTable={
          <section className="mb-10" aria-labelledby="data-table-heading">
            <h2 id="data-table-heading" className="text-2xl font-bold">
              数据对照表
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              下表直接读取两个品牌档案里的已核验数据，资料更新后会跟着变化；缺少可靠依据的项目显示“暂无可核实数据”。“本站测速记录”一行只算本站自己的测速；品牌方提供的记录单列一行，本站未复测。
            </p>
            <div className="mt-5">
              {/* 品牌方或第三方提供的记录与本站测速分开列（审计 CC-12），链接文字带品牌名与日期（复核 KW-09） */}
              <BrandCompareTable
                a={buildBrandSummary(brandA)}
                b={buildBrandSummary(brandB)}
                records={{ a: externalRecordLinks(brandA.id), b: externalRecordLinks(brandB.id) }}
              />
            </div>
            <p className="mt-2 text-xs text-muted md:hidden">表格较宽，可以左右滑动查看。</p>
          </section>
        }
      />
    </>
  );
}
