import type { ReactNode } from "react";

import { ARTICLE_STATUS_LABEL, type ComparisonEntry } from "@/lib/comparisons";
import { VERIFICATION_LABEL } from "@/lib/format";
import type { BreadcrumbItem } from "@/lib/seo";
import type { Article, TocItem } from "@/lib/types";

import { BrandIcon } from "../brand/BrandIcon";
import { FeedbackForm } from "../feedback/FeedbackForm";
import { Breadcrumbs } from "../layout/Breadcrumbs";
// 审计 PF-02：文章页的站内链接只在悬停、聚焦或触摸时预取，滚完整篇不再成批预取
import { IntentLink as Link } from "../layout/IntentLink";
import { FaqList } from "../ui/FaqList";
import { ArticleBody } from "./ArticleBody";
import { AuthorBox, AuthorByline, DateStamp } from "./ArticleDates";
import { SourcesList } from "./SourcesList";

function Toc({ toc }: { toc: TocItem[] }) {
  return (
    <ol className="mt-3 space-y-1.5 text-sm">
      {toc.map((item) => (
        <li key={item.id} className={item.depth === 3 ? "pl-4" : ""}>
          <a href={`#${item.id}`} className={`block py-0.5 leading-6 hover:text-primary ${item.depth === 2 ? "text-slate-200" : "text-muted"}`}>
            {item.text}
          </a>
        </li>
      ))}
    </ol>
  );
}

/**
 * 编辑对比文章的阅读模板。
 * 桌面端：左侧约七成放正文，右侧约三成放目录、品牌档案入口、数据核验状态与相关文章；手机端单栏，目录收在正文上方的折叠块里。
 * 文章顶部：面包屑、标题、简介、署名与首发、页面更新日期，以及资料整理日期与核验状态；底部：返回对比工具、查看品牌档案、阅读下一篇。
 * 页面上的日期一律写成 <time>（审计 BG-07）。
 */
export function ComparisonArticleLayout({
  entry,
  article,
  pageModified,
  breadcrumbs,
  dataTable,
  compareHref,
  relatedGuides,
  relatedComparisons,
  next,
}: {
  entry: ComparisonEntry;
  article: Article;
  /** 页面更新日期（lib/page-dates.ts 的 getArticlePageLastModified），与 sitemap lastmod、Article dateModified 相同 */
  pageModified: string;
  breadcrumbs: BreadcrumbItem[];
  /** 正文前的实时数据对照表 */
  dataTable?: ReactNode;
  /** 回到对比工具并预选这两个品牌的链接 */
  compareHref: string;
  relatedGuides: { title: string; href: string }[];
  relatedComparisons: ComparisonEntry[];
  /** 下一篇已发布的对比文章 */
  next: ComparisonEntry | null;
}) {
  const fm = article.frontmatter;
  const published = entry.status === "published";
  const [a, b] = entry.brands;
  const hasFaqHeading = article.toc.some((t) => t.text.includes("常见问题"));

  return (
    <article className="container-x pt-8 pb-16 sm:pt-10">
      <Breadcrumbs items={breadcrumbs} />

      {!published ? (
        <div className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-5 py-3 text-sm leading-6 text-slate-100" role="status">
          <strong>{ARTICLE_STATUS_LABEL[entry.status]}预览：</strong>
          这篇文章还没有发布，文中的价格、流量与规则尚未逐项核对完毕，不代表本站结论。正式环境不会展示这个页面，也不会被搜索引擎收录。
        </div>
      ) : null}

      <header className="mt-6 max-w-4xl">
        <p className="kicker-lab">Editorial Comparison · 品牌深度对比</p>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-4xl lg:text-[2.5rem] lg:leading-[1.18]">{fm.title}</h1>
        <p className="mt-4 text-base leading-8 text-muted sm:text-lg">{fm.description}</p>
        {/* 署名、所属平台与首发、页面更新日期（审计 BG-07、SC-06/CC-14；作者署名为站长 2026-12-01 决定）；页面更新与 Article dateModified、sitemap lastmod 相同 */}
        <p className="mt-4 text-sm leading-6 text-muted">
          <AuthorByline /> · <DateStamp label="首发" date={fm.publishedAt} /> · <DateStamp label="页面更新" date={pageModified} />
        </p>
        <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
          <div className="flex items-center gap-1.5">
            <dt>资料整理日期</dt>
            <dd className="tnum text-slate-200">
              <time dateTime={fm.updatedAt}>{fm.updatedAt}</time>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>核验状态</dt>
            <dd>
              {published && fm.reviewedAt ? (
                <span className="badge-success">
                  <span aria-hidden="true" className="dot bg-success" />
                  已核验{" "}
                  <time dateTime={fm.reviewedAt} className="tnum">
                    {fm.reviewedAt}
                  </time>
                </span>
              ) : published ? (
                <span className="badge-warning">核验日期待补</span>
              ) : (
                <span className="badge-danger">{ARTICLE_STATUS_LABEL[entry.status]}，尚未核验</span>
              )}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>篇幅</dt>
            <dd className="tnum text-slate-200">
              约 {article.charCount.toLocaleString("zh-CN")} 字 · {article.readingMinutes} 分钟
            </dd>
          </div>
        </dl>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <div className="min-w-0">
          {/* 手机端：目录收在折叠块里，不遮挡正文 */}
          {article.toc.length ? (
            <details className="card mb-8 p-4 lg:hidden">
              <summary className="flex items-center justify-between text-sm font-semibold text-text">
                文章目录
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <nav aria-label="文章目录">
                <Toc toc={article.toc} />
              </nav>
            </details>
          ) : null}

          {dataTable}

          <ArticleBody source={article.body} />

          {fm.faq.length && !hasFaqHeading ? (
            <section className="mt-14" aria-labelledby="faq-heading">
              <h2 id="faq-heading" className="text-2xl font-bold">
                常见问题
              </h2>
              <div className="mt-5">
                <FaqList items={fm.faq} />
              </div>
            </section>
          ) : fm.faq.length ? (
            <div className="mt-6">
              <FaqList items={fm.faq} />
            </div>
          ) : null}

          <section className="mt-14" aria-labelledby="sources-heading">
            <h2 id="sources-heading" className="text-xl font-bold">
              数据来源与核验日期
            </h2>
            {/* 站内来源用普通站内链接（不加 nofollow、不开新窗口），站外编辑引用保留原来的 rel（审计 TS-07） */}
            {fm.sources.length ? (
              <SourcesList sources={fm.sources} noteSeparator="：" />
            ) : (
              <p className="mt-3 text-sm text-muted">这篇文章还没有登记资料来源。</p>
            )}
            <p className="mt-4 text-xs leading-6 text-muted">
              首次发布{" "}
              <time dateTime={fm.publishedAt} className="tnum">
                {fm.publishedAt}
              </time>
              ，资料整理{" "}
              <time dateTime={fm.updatedAt} className="tnum">
                {fm.updatedAt}
              </time>
              {/* 只改了数据表、卡片或相关文章时，页面更新晚于资料整理日期（审计 BG-07） */}
              {pageModified !== fm.updatedAt ? (
                <>
                  ，页面更新{" "}
                  <time dateTime={pageModified} className="tnum">
                    {pageModified}
                  </time>
                </>
              ) : null}
              {fm.reviewedAt ? (
                <>
                  ，数据核验{" "}
                  <time dateTime={fm.reviewedAt} className="tnum">
                    {fm.reviewedAt}
                  </time>
                </>
              ) : null}
              。文中的品牌自述会写明“品牌自述”或“官方说明”，本站没有公开实测记录的项目不下速度与稳定性的结论。规则见
              <Link href="/methodology/" className="link-inline ml-1">
                评分方法与数据透明度
              </Link>
              。
            </p>
          </section>

          {/* 文章底部的三个去向 */}
          <nav aria-label="继续浏览" className="mt-12 grid gap-3 sm:grid-cols-3">
            <Link href={compareHref} className="card card-hover flex flex-col gap-1 p-4">
              <span className="text-xs text-muted">工具</span>
              <span className="text-sm font-semibold text-text">返回机场对比工具</span>
              <span className="text-xs leading-5 text-muted">
                并排查看{a.name}与{b.name}的最新资料
              </span>
            </Link>
            <div className="card flex flex-col gap-2 p-4">
              <span className="text-xs text-muted">品牌档案</span>
              {[a, b].map((x) => (
                <Link key={x.id} href={`/brands/${x.slug}/`} className="text-sm font-semibold text-text hover:text-primary">
                  查看{x.name}档案
                </Link>
              ))}
            </div>
            {next ? (
              <Link href={next.path} className="card card-hover flex flex-col gap-1 p-4">
                <span className="text-xs text-muted">下一篇对比文章</span>
                <span className="line-clamp-2 text-sm font-semibold text-text">{next.title}</span>
              </Link>
            ) : (
              <Link href="/articles/" className="card card-hover flex flex-col gap-1 p-4">
                <span className="text-xs text-muted">更多</span>
                <span className="text-sm font-semibold text-text">全部品牌对比文章</span>
              </Link>
            )}
          </nav>

          {/* 文章底部的作者介绍与更多文章入口（站长 2026-12-01） */}
          <AuthorBox moreHref="/articles/" moreLabel="全部品牌对比文章" />

          {/* 反馈表单的标题不再重复文章标题（审计 CA-08） */}
          <div className="mt-14">
            <FeedbackForm targetType="comparison" targetId={fm.slug} compact />
          </div>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          {article.toc.length ? (
            <nav aria-label="文章目录" className="card hidden p-5 lg:block">
              <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">文章目录</p>
              <Toc toc={article.toc} />
            </nav>
          ) : null}

          <section className="card p-5" aria-labelledby="aside-brands">
            <h2 id="aside-brands" className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
              品牌资料入口
            </h2>
            <ul className="mt-3 space-y-3">
              {[a, b].map((x) => (
                <li key={x.id}>
                  <Link href={`/brands/${x.slug}/`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-surface-hover">
                    <BrandIcon name={x.name} icon={x.icon} size={40} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-text">{x.name}</span>
                      <span className="block text-xs text-muted">品牌档案、完整套餐与来源</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href={compareHref} className="btn-secondary btn-sm mt-4 w-full">
              在对比工具里并排查看
            </Link>
          </section>

          <section className="card p-5 text-sm" aria-labelledby="aside-verify">
            <h2 id="aside-verify" className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
              数据核验状态
            </h2>
            <dl className="mt-3 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">文章状态</dt>
                <dd className={published ? "text-success" : "text-warning"}>{ARTICLE_STATUS_LABEL[entry.status]}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">文章数据核验</dt>
                <dd className="tnum text-slate-200">{fm.reviewedAt ? <time dateTime={fm.reviewedAt}>{fm.reviewedAt}</time> : "尚未核验"}</dd>
              </div>
              {[a, b].map((x) => (
                <div key={x.id} className="flex items-start justify-between gap-3">
                  <dt className="text-muted">{x.name}资料</dt>
                  <dd className="text-right text-slate-200">
                    {VERIFICATION_LABEL[x.dataStatus]}
                    {x.verifiedAt ? (
                      <time dateTime={x.verifiedAt} className="tnum block text-xs text-muted">
                        {x.verifiedAt}
                      </time>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-muted">
              套餐价格与流量以各品牌档案页的已核验数据为准；文章发布后数据有变动时，以档案页为准并更新文章。
            </p>
          </section>

          {relatedComparisons.length || relatedGuides.length ? (
            <section className="card p-5" aria-labelledby="aside-related">
              <h2 id="aside-related" className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
                相关文章
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm">
                {relatedComparisons.map((r) => (
                  <li key={r.slug}>
                    <Link href={r.path} className="leading-6 text-slate-200 hover:text-primary">
                      {r.title}
                    </Link>
                  </li>
                ))}
                {relatedGuides.map((g) => (
                  <li key={g.href}>
                    <Link href={g.href} className="leading-6 text-slate-200 hover:text-primary">
                      {g.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {fm.tags.length ? (
            <div className="card p-5">
              <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">主题标签</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {fm.tags.map((t) => (
                  <span key={t} className="badge-neutral">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </article>
  );
}
