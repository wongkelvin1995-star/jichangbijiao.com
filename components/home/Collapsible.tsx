import type { ReactNode } from "react";

/**
 * 原生 <details> 折叠块。
 *
 * 折叠只是视觉上的：内容始终在服务端渲染的 HTML 里，不依赖 JavaScript，
 * 抓取不受影响。用它把长内容收起来，是为了不让下面的工具被挤到很远。
 */
export function Collapsible({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline">
        {summary}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="transition-transform duration-300 group-open:rotate-180"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="mt-4 border-t border-border/70 pt-4">{children}</div>
    </details>
  );
}
