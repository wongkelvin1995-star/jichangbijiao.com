import { RESEARCH_DIRECTIONS } from "@/lib/author";

// 链接只在悬停、聚焦或触摸时预取（审计 PF-02）
import { IntentLink as Link } from "../layout/IntentLink";

/**
 * 八个研究方向的卡片：桌面四列、平板两列、手机单列（站长 2026-12-01）。
 * 每张卡片链接到站内真实存在的栏目或文章，地址写在 lib/author.ts，tests/about-page.test.ts 逐个检查。
 */
export function ResearchDirections() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {RESEARCH_DIRECTIONS.map((d, i) => (
        <li key={d.title} className="flex flex-col rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
          <p className="tnum text-xs font-semibold tracking-[0.18em] text-primary" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </p>
          <h3 className="mt-2 text-base leading-snug font-semibold text-text">{d.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-6 text-muted">{d.intro}</p>
          <p className="mt-4 text-sm">
            <Link href={d.href} className="link-inline">
              {d.linkLabel}
            </Link>
          </p>
        </li>
      ))}
    </ul>
  );
}
