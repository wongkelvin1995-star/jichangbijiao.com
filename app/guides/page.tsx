import type { Metadata } from "next";

import { ArticleCard } from "@/components/article/ArticleCard";
// 审计 PF-02：导语与「最近更新」里的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { articleUrl, getGuides, getPublishedGuides } from "@/lib/articles";
import { GUIDE_TOPICS, groupGuidesByTopic } from "@/lib/guide-topics";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { buildMetadata, itemListJsonLd, webPageJsonLd } from "@/lib/seo";

/** 「最近更新」列出几篇：展示上限，不是数据里的数 */
const RECENT_LIMIT = 5;

/** 主题名由 lib/guide-topics.ts 拼出，分组改了这里跟着变 */
const TOPIC_NAMES = GUIDE_TOPICS.map((t) => t.name).join("、");

const SEO = {
  // 2026-12-11：Title 补上「机场怎么选」「机场哪个好」这两个问法，H1 不变（关键词映射见 docs/seo/KEYWORD_MAPPING.md）
  title: "机场怎么选、机场哪个好：选购指南与原创分析",
  // 审计 CA-10：场景专题没有引用外部资料，描述不再说每篇都附资料来源，只说引用的资料列在文末
  description: `机场比较平台的原创指南，按主题分组：${TOPIC_NAMES}。从每 GB 成本、月付年付、测速报告、晚高峰到 IEPL、IPLC 线路与 Clash 订阅，每篇标注更新日期，引用的资料列在文末。`,
  path: "/guides/",
};

export const metadata: Metadata = buildMetadata(SEO);

/**
 * 选购指南枢纽（审计 KW-10，站长 2026-11-26 决定 5）：按主题分组，每组一个 H2、一段导语和指向本组主页面的链接，组内代表文章排第一。
 * 分组规则在 lib/guide-topics.ts，按 frontmatter 的 category 与 tags 现算，页面不写篇数。
 * 导语说的日期与资料来源，与文章模板（components/article/ArticleLayout.tsx）实际显示的一致（审计 CA-10）：
 * 每篇都有首发与更新日期；列了资料的文章在文末列出来源与查阅日期，没有列资料的写明是通用方法说明。
 */
export default function GuidesPage() {
  const all = getGuides();
  const groups = groupGuidesByTopic(all);
  // 结构化数据里的列表与页面上的顺序一致：按分组顺序，组内代表文章在前
  const ordered = groups.flatMap((g) => g.guides);
  const recent = getPublishedGuides().slice(0, RECENT_LIMIT);
  const names = groups.map((g) => g.topic.name).join("、");

  return (
    <>
      <JsonLd
        data={[
          // dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）：只算已发布的指南与更新记录，不含预览环境的草稿
          webPageJsonLd({ ...SEO, modifiedTime: getStaticPageLastModified(SEO.path) }),
          itemListJsonLd(
            "机场选购指南",
            ordered.filter((a) => a.frontmatter.status === "published").map((a) => ({ name: a.frontmatter.title, path: articleUrl(a) })),
          ),
        ]}
      />
      <PageHeader
        breadcrumbs={[{ name: "选购指南", path: "/guides/" }]}
        kicker="Guides · 原创分析"
        title="机场选购指南与原创分析"
        description={`按主题分组的原创指南：${names}。每篇标注首次发布与最近更新日期；引用了资料的文章在文末列出来源与查阅日期，没有引用特定品牌资料的通用方法说明也会写明。`}
      >
        {/* 页内目录：只是本页的锚点，不产生新的可索引地址 */}
        <nav aria-label="指南主题" className="mt-6">
          <ul className="flex flex-wrap gap-2">
            {groups.map(({ topic }) => (
              <li key={topic.key}>
                <a href={`#topic-${topic.key}`} className="chip">
                  {topic.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHeader>
      <div className="container-x space-y-14 pb-8">
        {groups.map(({ topic, guides }) => (
          <section key={topic.key} id={`topic-${topic.key}`} aria-labelledby={`topic-${topic.key}-title`} className="scroll-mt-24">
            <h2 id={`topic-${topic.key}-title`} className="text-2xl font-bold">
              {topic.heading}
            </h2>
            <p className="mt-2 max-w-3xl leading-7 text-muted">
              {topic.lead}
              {topic.hub.before}
              <Link href={topic.hub.href} className="link-inline mx-1">
                {topic.hub.label}
              </Link>
              。
            </p>
            <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {guides.map((a) => (
                <ArticleCard key={a.frontmatter.slug} article={a} href={articleUrl(a)} />
              ))}
            </ul>
          </section>
        ))}

        {recent.length ? (
          <section aria-labelledby="guides-recent" className="card p-5 sm:p-6">
            <h2 id="guides-recent" className="text-lg font-semibold">
              最近更新
            </h2>
            <ol className="mt-3 space-y-2 text-sm leading-6">
              {recent.map((a) => (
                <li key={a.frontmatter.slug} className="flex flex-wrap items-baseline gap-x-2">
                  <Link href={articleUrl(a)} className="link-inline">
                    {a.frontmatter.title}
                  </Link>
                  {/* 与文章卡片上的「更新」同一个日期（frontmatter updatedAt） */}
                  <time dateTime={a.frontmatter.updatedAt} className="tnum text-xs text-muted">
                    {a.frontmatter.updatedAt}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </>
  );
}
