import type { Metadata } from "next";

// 审计 PF-02：受影响页面的链接很多，只在悬停、聚焦或触摸时预取；指向首页与本页的链接不预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { getComparisonArticles, getGuides } from "@/lib/articles";
import { getChangeLog } from "@/lib/data";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { createPageLabeler } from "@/lib/page-labels";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";
import type { ChangeType } from "@/lib/types";

const SEO = {
  title: "更新记录：数据、内容与站点变更",
  description: "机场比较平台的更新记录：品牌与套餐数据核实、测速记录新增、文章发布与实质修改、站点功能变更，以及对应页面的 IndexNow 提交状态。",
  path: "/updates/",
};

export const metadata: Metadata = buildMetadata(SEO);

const TYPE_LABEL: Record<ChangeType, string> = {
  content: "内容",
  data: "数据",
  site: "站点",
  speedtest: "测速",
};

export default function UpdatesPage() {
  const log = getChangeLog();
  // 受影响页面用页面名称作链接文字（审计 KW-09、KW-10），路径仍在 href 里；现在打不开的页面名称为 null，只显示路径并注明，不链到 404
  const labelOf = createPageLabeler();
  const drafts = [...getGuides({ includeDrafts: true }), ...getComparisonArticles({ includeDrafts: true })].filter((a) => a.frontmatter.status === "draft" || a.frontmatter.status === "in_review");

  return (
    <>
      {/* dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）：本页的日期就是最近一条更新记录的日期 */}
      <JsonLd data={webPageJsonLd({ ...SEO, modifiedTime: getStaticPageLastModified(SEO.path) })} />
      <PageHeader
        breadcrumbs={[{ name: "更新记录", path: "/updates/" }]}
        kicker="Updates · 更新记录"
        title="更新记录"
        description="记录所有实质性的数据核实、内容发布与站点变更。每条记录列出受影响页面，以及是否已通过 IndexNow 通知 Bing（“已提交”只表示已通知，不代表已收录）。"
      />
      <div className="container-x grid gap-10 pb-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ol className="space-y-4">
          {log.map((entry) => (
            <li key={entry.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <time dateTime={entry.date} className="tnum font-semibold text-text">
                  {entry.date}
                </time>
                <span className="badge-primary">{TYPE_LABEL[entry.type]}</span>
                {entry.indexNowSubmitted ? (
                  <span className="badge-success" title={entry.indexNowSubmittedAt ?? ""}>
                    IndexNow 已提交
                  </span>
                ) : (
                  <span className="badge-neutral">IndexNow 未提交</span>
                )}
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-200">{entry.summary}</p>
              {entry.affectedPaths.length ? (
                <details className="mt-3">
                  <summary className="text-xs text-muted hover:text-primary">受影响页面（{entry.affectedPaths.length}）</summary>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {entry.affectedPaths.map((p) => {
                      const label = labelOf(p);
                      return (
                        <li key={p} className="max-w-full">
                          {/* 名称可能比路径长：允许换行（覆盖 badge 的 nowrap），窄屏不撑出横向滚动 */}
                          {label !== null ? (
                            <Link href={p} className="badge-neutral max-w-full rounded-lg text-left whitespace-normal hover:text-text">
                              {label}
                            </Link>
                          ) : (
                            <span className="badge-neutral max-w-full rounded-lg text-left whitespace-normal opacity-70">{p}（当前无公开页面）</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ) : null}
            </li>
          ))}
        </ol>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-primary">草稿中的内容</h2>
            <p className="mt-2 text-xs leading-5 text-muted">以下内容因缺少可核实资料暂未发布。生产环境不展示草稿页面，也不进入 sitemap。</p>
            {drafts.length ? (
              <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
                {drafts.map((d) => (
                  <li key={d.frontmatter.slug}>· {d.frontmatter.title}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">暂无草稿。</p>
            )}
          </div>
          <div className="card p-5 text-xs leading-5 text-muted">
            更新记录由 <code className="font-mono text-slate-300">data/changelog.json</code> 维护；发布后运行 IndexNow 脚本提交受影响 URL，并把提交状态写回记录。
          </div>
        </aside>
      </div>
    </>
  );
}
