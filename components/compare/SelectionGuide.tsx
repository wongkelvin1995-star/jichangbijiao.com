import Link from "next/link";

import type { CompareBrand } from "@/lib/compare-brand";
import { buildSelectionGuide } from "@/lib/compare-insights";

import type { ComparisonLink } from "../home/DualCompare";

/** 编辑对比文章的站内路径：文章在 /articles/ 下，不再使用 /compare/<slug>/ */
const ARTICLE_BASE = "/articles/";

const PENDING_LABEL: Record<Exclude<ComparisonLink["status"], "published">, string> = {
  draft: "对比文章撰写中",
  in_review: "对比文章审核中，尚未发布",
  archived: "对比文章已下线",
};

/**
 * 品牌比较与选择指南：全部段落来自 buildSelectionGuide，只陈述两家已核验资料里的差异，
 * 不包含实测结论，也不判断哪一家更值得选。
 * 两个链接都不预取（审计 PF-02），点击时再载入。
 */
export function SelectionGuide({ a, b, article }: { a: CompareBrand; b: CompareBrand; article: ComparisonLink | null }) {
  const sections = buildSelectionGuide(a, b);
  const pendingStatus = article && article.status !== "published" ? article.status : null;

  return (
    <div className="card p-5 sm:p-7">
      <p className="text-sm leading-6 text-muted">以下内容由两家的已核验资料自动整理，不包含实测结论。</p>

      <div className="mt-5 space-y-7">
        {sections.map((section) => (
          <section key={section.id}>
            <h3 className="text-base font-semibold text-text sm:text-lg">{section.title}</h3>
            <div className="mt-2.5 space-y-2.5">
              {section.paragraphs.map((text, index) => (
                <p key={`${section.id}-${index}`} className="text-sm leading-7 text-muted">
                  {text}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border pt-5">
        {article && article.status === "published" ? (
          <>
            <Link href={`${ARTICLE_BASE}${article.slug}/`} prefetch={false} className="btn-primary btn-sm">
              阅读完整对比文章
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
            <span className="text-xs text-muted">{article.title}</span>
          </>
        ) : pendingStatus ? (
          <>
            <span className="badge-warning">{PENDING_LABEL[pendingStatus]}</span>
            <span className="text-xs text-muted">这一组合的原创分析还没有发布，发布前不提供链接。</span>
          </>
        ) : (
          <>
            <span className="text-sm text-muted">这一组合还没有编辑撰写的对比文章。</span>
            <Link href={ARTICLE_BASE} prefetch={false} className="btn-secondary btn-sm">
              查看已发布的对比文章
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
