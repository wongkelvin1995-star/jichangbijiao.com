import type { ReactNode } from "react";

import type { BreadcrumbItem } from "@/lib/seo";
import type { Article } from "@/lib/types";

import { FeedbackForm } from "../feedback/FeedbackForm";
import { Breadcrumbs } from "../layout/Breadcrumbs";
// 审计 PF-02：文章页的站内链接只在悬停、聚焦或触摸时预取，滚完整篇不再成批预取
import { IntentLink as Link } from "../layout/IntentLink";
import { FaqList } from "../ui/FaqList";
import { DraftBadge } from "../ui/StatusBadge";
import { ArticleBody } from "./ArticleBody";
import { ArticleCard } from "./ArticleCard";
import { AuthorBox, AuthorByline, DateStamp } from "./ArticleDates";
import { SourcesList } from "./SourcesList";

const CATEGORY_LABEL: Record<Article["frontmatter"]["category"], string> = {
  guide: "选购指南",
  scenario: "使用场景专题",
  knowledge: "机场知识库",
  comparison: "机场对比",
};

export function ArticleLayout({
  article,
  path,
  pageModified,
  breadcrumbs,
  related,
  before,
  after,
}: {
  article: Article;
  path: string;
  /** 页面更新日期（lib/page-dates.ts 的 getArticlePageLastModified），与 sitemap lastmod、Article dateModified 相同 */
  pageModified: string;
  breadcrumbs: BreadcrumbItem[];
  related: Article[];
  /** 正文之前插入的内容（如对比页的数据表） */
  before?: ReactNode;
  after?: ReactNode;
}) {
  const fm = article.frontmatter;
  // 草稿与审核中的文章都按未发布处理
  const isDraft = fm.status !== "published";

  return (
    <article className="container-x pt-8 pb-16 sm:pt-10">
      <Breadcrumbs items={breadcrumbs} />

      {isDraft ? (
        <div className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-5 py-3 text-sm text-slate-100">
          <strong>草稿预览：</strong>本文尚未发布，缺少可核实资料的部分以“待核实”标注，不代表平台结论。生产环境不会展示此页面。
        </div>
      ) : null}

      <header className="mt-6 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="badge-primary">{CATEGORY_LABEL[fm.category]}</span>
          {isDraft ? <DraftBadge /> : null}
          {/* 日期一律写成 <time>；「页面更新」与 Article dateModified、sitemap lastmod 相同（审计 BG-07、TS-05） */}
          <DateStamp label="首发" date={fm.publishedAt} />
          <DateStamp label="页面更新" date={pageModified} />
          {fm.reviewedAt ? <DateStamp label="资料核验" date={fm.reviewedAt} /> : null}
          <span className="tnum">约 {article.charCount.toLocaleString("zh-CN")} 字 · {article.readingMinutes} 分钟</span>
        </div>
        <h1 className="mt-4 text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">{fm.title}</h1>
        <p className="mt-4 text-lg leading-8 text-muted">{fm.description}</p>
        {/* 搜索意图（frontmatter.intent）是写给编辑看的，不再显示在页头（审计 CA-08）。
            署名：作者链接到关于页的作者档案，后面是所属平台（站长 2026-12-01）；发布与更新日期就在上面一行（首发、页面更新），这里不重复 */}
        <p className="mt-3 text-sm leading-6 text-muted">
          <AuthorByline />
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          {before}
          <ArticleBody source={article.body} />

          {fm.faq.length ? (
            <section className="mt-14" aria-labelledby="faq-heading">
              <h2 id="faq-heading" className="text-2xl font-bold">
                常见问题
              </h2>
              <div className="mt-5">
                <FaqList items={fm.faq} />
              </div>
            </section>
          ) : null}

          <section className="mt-14" aria-labelledby="sources-heading">
            <h2 id="sources-heading" className="text-xl font-bold">
              资料来源与核验
            </h2>
            {/* 站内来源用普通站内链接（不加 nofollow、不开新窗口），站外编辑引用保留原来的 rel（审计 TS-07） */}
            {fm.sources.length ? (
              <SourcesList sources={fm.sources} noteSeparator=" — " />
            ) : (
              <p className="mt-3 text-sm text-muted">本文为平台独立整理的通用方法说明，未引用特定品牌资料。</p>
            )}
            {/* 正文自己的修改日期与页面更新日期分开写：只改了数据表、卡片或相关文章时，页面更新晚于正文最近修改（审计 BG-07） */}
            <p className="mt-4 text-xs leading-5 text-muted">
              页面地址：<span className="font-mono text-slate-400">{path}</span> · <DateStamp label="首次发布" date={fm.publishedAt} className="" /> ·{" "}
              <DateStamp label="正文最近修改" date={fm.updatedAt} className="" />
              {pageModified !== fm.updatedAt ? (
                <>
                  {" "}
                  · <DateStamp label="页面更新" date={pageModified} className="" />
                  （页面其他部分的改动见
                  <Link href="/updates/" className="link-inline mx-1">
                    更新记录
                  </Link>
                  ）
                </>
              ) : null}
              {fm.reviewedAt ? (
                <>
                  {" "}
                  · <DateStamp label="资料核验" date={fm.reviewedAt} className="" />
                </>
              ) : null}
              。平台独立整理的数据与品牌官方资料、实测数据分别标注，详见
              <Link href="/methodology/" className="link-inline ml-1">
                评分方法与数据透明度
              </Link>
              。
            </p>
          </section>

          {after}

          {/* 文章底部的作者介绍与更多文章入口（站长 2026-12-01）。对比类文章回到对比文章列表，其余回到选购指南 */}
          {fm.category === "comparison" ? <AuthorBox moreHref="/articles/" moreLabel="全部品牌对比文章" /> : <AuthorBox moreHref="/guides/" moreLabel="全部选购指南" />}

          {/* 反馈表单的标题不再重复文章标题（审计 CA-08） */}
          <div className="mt-14">
            <FeedbackForm targetType={fm.category === "comparison" ? "comparison" : "article"} targetId={fm.slug} compact />
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {article.toc.length ? (
            <nav aria-label="文章目录" className="card p-5">
              <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">目录</p>
              <ol className="mt-3 space-y-1.5 text-sm">
                {article.toc.map((item) => (
                  <li key={item.id} className={item.depth === 3 ? "pl-4" : ""}>
                    <a href={`#${item.id}`} className={`block py-0.5 leading-6 hover:text-primary ${item.depth === 2 ? "text-slate-200" : "text-muted"}`}>
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          <div className="card mt-4 p-5 text-sm text-muted">
            <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">标签</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {fm.tags.map((t) => (
                <span key={t} className="badge-neutral">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {related.length ? (
        <section className="mt-16" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-2xl font-bold">
            相关内容
          </h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => (
              <ArticleCard key={r.frontmatter.slug} article={r} href={`${r.basePath}${r.frontmatter.slug}/`} />
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
