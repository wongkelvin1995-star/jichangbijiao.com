import type { Article } from "@/lib/types";

// 审计 PF-02：卡片链接只在悬停、聚焦或触摸时预取，列表滚过视口时不成批预取
import { IntentLink as Link } from "../layout/IntentLink";
import { DraftBadge } from "../ui/StatusBadge";

const CATEGORY_LABEL: Record<Article["frontmatter"]["category"], string> = {
  guide: "指南",
  scenario: "场景专题",
  knowledge: "知识库",
  comparison: "对比",
};

export function ArticleCard({ article, href }: { article: Article; href: string }) {
  const fm = article.frontmatter;
  return (
    <li className="card card-hover flex h-full flex-col p-5">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="badge-primary">{CATEGORY_LABEL[fm.category]}</span>
        {fm.status !== "published" ? <DraftBadge /> : null}
        <span className="tnum">更新 {fm.updatedAt}</span>
        <span className="tnum">约 {article.readingMinutes} 分钟</span>
      </div>
      <h3 className="mt-3 text-lg leading-snug font-semibold">
        <Link href={href} className="text-text hover:text-primary">
          {fm.title}
        </Link>
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-muted">{fm.description}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {fm.tags.slice(0, 4).map((t) => (
          <span key={t} className="badge-neutral">
            {t}
          </span>
        ))}
      </div>
    </li>
  );
}
