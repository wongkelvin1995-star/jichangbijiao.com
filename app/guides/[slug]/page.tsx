import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleLayout } from "@/components/article/ArticleLayout";
import { ScenarioSiblingsNav } from "@/components/article/ScenarioSiblingsNav";
import { JsonLd } from "@/components/seo/JsonLd";
import { getGuideBySlug } from "@/lib/articles";
import { getArticlePageLastModified } from "@/lib/page-dates";
import { getRelatedForGuide } from "@/lib/related-content";
import { articleJsonLd, buildMetadata, faqJsonLd } from "@/lib/seo";
import { guideStaticParams } from "@/lib/static-params";

type Params = { slug: string };

// 只认 generateStaticParams 给出的 slug（审计 TS-04、BG-13）：不存在、未发布或已归档的指南直接走 app/not-found.tsx，返回完整的 404 页面
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return guideStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getGuideBySlug(slug);
  if (!article) return { title: "页面不存在", robots: { index: false, follow: false } };
  const fm = article.frontmatter;
  const path = `/guides/${fm.slug}/`;
  return buildMetadata({
    // frontmatter 里写了 seoTitle 就用它当 <title>，没写就退回文章标题；站名后缀由 documentTitle 统一处理，放得下才加（审计 TS-06）
    title: fm.seoTitle ?? fm.title,
    description: fm.description,
    path,
    type: "article",
    publishedTime: fm.publishedAt,
    // 页面级修改日期，与 sitemap lastmod、Article dateModified、页面上的「页面更新」相同（审计 TS-05）
    modifiedTime: getArticlePageLastModified(path, fm.updatedAt),
    noindex: fm.status !== "published" || !!fm.noindex,
  });
}

export default async function GuidePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const article = getGuideBySlug(slug);
  if (!article) notFound();
  const fm = article.frontmatter;
  const path = `/guides/${fm.slug}/`;
  const pageModified = getArticlePageLastModified(path, fm.updatedAt);
  // 相关内容：frontmatter.related 写明的指南与对比文章全部保留、不截断，再补点名这篇的对比文章与同标签指南（审计 KW-08、CA-09）
  const related = getRelatedForGuide(article);

  return (
    <>
      <JsonLd data={[articleJsonLd(article, path, { dateModified: pageModified }), faqJsonLd(fm.faq)]} />
      <ArticleLayout
        article={article}
        path={path}
        pageModified={pageModified}
        breadcrumbs={[
          { name: "选购指南", path: "/guides/" },
          { name: fm.title, path },
        ]}
        related={related}
        // 场景专题的底部列出其余场景，场景页之间互相链接（审计 KW-08）
        after={fm.category === "scenario" ? <ScenarioSiblingsNav currentSlug={fm.slug} /> : undefined}
      />
    </>
  );
}
