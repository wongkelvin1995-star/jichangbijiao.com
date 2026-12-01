import Link from "next/link";

import { ComparisonCard } from "@/components/article/ComparisonCard";
import { IntentLink } from "@/components/layout/IntentLink";
import { getPublishedGuides } from "@/lib/articles";
import { ARTICLES_PATH, getPublishedComparisonEntries } from "@/lib/comparisons";
import type { Article } from "@/lib/types";

/** 每个主题对应一篇真实存在的文章；文章没有发布时这一张卡直接跳过，不生成链接 */
const TOPICS: { label: string; slug: string }[] = [
  { label: "2026 机场推荐指南", slug: "complete-guide-2026" },
  { label: "便宜机场如何选择", slug: "scenario-low-budget" },
  { label: "Clash 机场兼容指南", slug: "clash-compatibility-guide" },
  { label: "机场晚高峰测速怎么看", slug: "reading-batch-speedtest-charts" },
  { label: "AI 工具适用的网络条件", slug: "scenario-ai-tools" },
  { label: "机场套餐价格比较方法", slug: "plan-price-comparison-method" },
];

/** 额外给出的一篇测速方法文章 */
const EXTRA_SLUG = "node-speedtest-guide-2026";

/** 最多展示几篇编辑对比文章 */
const COMPARISON_LIMIT = 2;

function guideHref(slug: string): string {
  return `/guides/${slug}/`;
}

function TopicCard({ label, article }: { label: string; article: Article }) {
  const fm = article.frontmatter;
  return (
    <li className="card card-hover flex h-full min-w-0 flex-col p-5">
      <span className="badge-primary self-start">{label}</span>
      <h3 className="mt-3 text-base leading-6 font-semibold">
        {/* 文章卡片的链接悬停、聚焦或触摸后才预取，不随视口成批预取（审计 PF-02） */}
        <IntentLink href={guideHref(fm.slug)} className="text-text hover:text-primary">
          {fm.title}
        </IntentLink>
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-muted">{fm.description}</p>
      <p className="tnum mt-4 text-xs text-muted">
        更新 {fm.updatedAt} · 约 {article.readingMinutes} 分钟
      </p>
    </li>
  );
}

/**
 * 推荐阅读：主题标签加对应的真实文章。标题与简介都读自文章 frontmatter，
 * 没有发布的文章不出现，也不留下指向 404 的链接。
 */
export function RecommendedReading() {
  const published = new Map(getPublishedGuides().map((a) => [a.frontmatter.slug, a]));
  const cards = TOPICS.map((t) => ({ label: t.label, article: published.get(t.slug) })).filter(
    (c): c is { label: string; article: Article } => c.article !== undefined,
  );
  const extra = published.get(EXTRA_SLUG) ?? null;
  const comparisons = getPublishedComparisonEntries().slice(0, COMPARISON_LIMIT);

  return (
    <div className="mt-6">
      {cards.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <TopicCard key={c.article.frontmatter.slug} label={c.label} article={c.article} />
          ))}
        </ul>
      ) : (
        <p className="no-data text-sm">相关文章尚未发布，发布后会在这里列出。</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {extra ? (
          <Link href={guideHref(EXTRA_SLUG)} className="btn-secondary btn-sm">
            {extra.frontmatter.title}
          </Link>
        ) : null}
        <Link href="/guides/" className="btn-secondary btn-sm">
          全部文章
        </Link>
        <Link href={ARTICLES_PATH} className="btn-secondary btn-sm">
          品牌深度对比
        </Link>
      </div>

      {comparisons.length ? (
        <div className="mt-8">
          <h3 className="text-base font-semibold text-text">机场品牌深度对比</h3>
          <ul className="mt-4 grid gap-4 lg:grid-cols-2">
            {comparisons.map((entry) => (
              <ComparisonCard key={entry.id} entry={entry} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
