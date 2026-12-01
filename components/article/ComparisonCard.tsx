import type { ComparisonEntry } from "@/lib/comparisons";

import { BrandIcon } from "../brand/BrandIcon";
// 审计 PF-02：卡片链接只在悬停、聚焦或触摸时预取，列表滚过视口时不成批预取
import { IntentLink as Link } from "../layout/IntentLink";

/** 核验状态：只有已发布且写了核验日期的文章才显示“已核验” */
function VerifyBadge({ entry }: { entry: ComparisonEntry }) {
  if (entry.status === "published" && entry.reviewedAt) {
    return (
      <span className="badge-success">
        <span aria-hidden="true" className="dot bg-success" />
        数据已核验
      </span>
    );
  }
  if (entry.status === "published") return <span className="badge-warning">核验日期待补</span>;
  if (entry.status === "in_review") return <span className="badge-warning">审核中，尚未发布</span>;
  return <span className="badge-danger">草稿，尚未发布</span>;
}

/**
 * 编辑对比文章卡片：两个品牌的图标与名称、VS 标识、标题、简介、主题标签、资料整理日期、核验状态与阅读入口。
 * 未发布的文章不会被画成已发布的样子：标题不带链接，只有在预览环境才给“预览”入口。
 */
export function ComparisonCard({ entry, preview = false }: { entry: ComparisonEntry; preview?: boolean }) {
  const published = entry.status === "published";
  const [a, b] = entry.brands;
  const tags = entry.tags.slice(0, 4);

  return (
    <li
      className={`card-glass flex h-full flex-col p-5 transition-[transform,border-color,box-shadow] duration-300 sm:p-6 ${
        published ? "hover:-translate-y-1 hover:border-accent/40" : "opacity-90"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <BrandIcon name={a.name} icon={a.icon} size={44} />
          <span className="truncate text-sm font-semibold text-text" title={a.name}>
            {a.name}
          </span>
        </div>
        <span
          aria-label="对比"
          className="shrink-0 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-bold tracking-[0.18em] text-accent"
        >
          VS
        </span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5">
          <span className="truncate text-right text-sm font-semibold text-text" title={b.name}>
            {b.name}
          </span>
          <BrandIcon name={b.name} icon={b.icon} size={44} />
        </div>
      </div>

      <h3 className="mt-5 text-lg leading-7 font-semibold text-text">
        {published ? (
          <Link href={entry.path} className="hover:text-primary">
            {entry.title}
          </Link>
        ) : (
          entry.title
        )}
      </h3>

      {entry.description ? <p className="mt-2.5 line-clamp-4 flex-1 text-sm leading-6 text-muted">{entry.description}</p> : <div className="flex-1" />}

      {tags.length ? (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="主题标签">
          {tags.map((t) => (
            <li key={t} className="badge-neutral">
              {t}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <VerifyBadge entry={entry} />
          <span className="tnum">资料整理 {entry.updatedAt}</span>
          {entry.reviewedAt ? <span className="tnum">核验 {entry.reviewedAt}</span> : null}
        </div>
        {published ? (
          // 链接文字后补上是哪两家的对比（sr-only），读屏软件的链接列表里分得清（审计 KW-09）
          <Link href={entry.path} className="btn-secondary btn-sm shrink-0">
            阅读全文<span className="sr-only">：{a.name} 与 {b.name} 对比文章</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        ) : preview && entry.article ? (
          <Link href={entry.path} className="btn-ghost btn-sm shrink-0">
            预览（未发布）
          </Link>
        ) : null}
      </div>
    </li>
  );
}
