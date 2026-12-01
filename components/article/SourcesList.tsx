import type { ArticleSource } from "@/lib/types";

// 审计 PF-02：站内链接只在悬停、聚焦或触摸时预取
import { IntentLink } from "../layout/IntentLink";

/** 站内来源：以单个 / 开头的站内路径；以 // 开头的是协议相对的站外地址，不算站内 */
export function isInternalSourceUrl(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

/**
 * 文章底部「资料来源」的有序列表（指南与对比文章两个模板共用，审计 TS-07）。
 *  - 站内来源用普通站内链接：不加 nofollow、不开新窗口，与同一目标在页面其他位置的链接信号一致；
 *  - 站外编辑引用维持原有的新窗口与 rel；
 *  - 没有地址的来源只显示标题；查阅日期与备注的写法与原来相同，备注前的分隔符由模板决定（指南「 — 」，对比文章「：」）。
 * 服务端组件。
 */
export function SourcesList({ sources, noteSeparator }: { sources: ArticleSource[]; noteSeparator: " — " | "：" }) {
  return (
    <ol className="mt-4 space-y-2 text-sm text-slate-300" style={{ listStyle: "decimal", paddingLeft: "1.25rem" }}>
      {sources.map((s, i) => (
        <li key={i}>
          {s.url ? (
            isInternalSourceUrl(s.url) ? (
              <IntentLink href={s.url} className="link-inline">
                {s.title}
              </IntentLink>
            ) : (
              // 编辑引用维持原有 rel，站长 2026-11-26 默认
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="link-inline">
                {s.title}
              </a>
            )
          ) : (
            <span>{s.title}</span>
          )}
          {s.accessedAt ? <span className="tnum text-muted">（查阅于 {s.accessedAt}）</span> : null}
          {s.note ? (
            <span className="text-muted">
              {noteSeparator}
              {s.note}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
