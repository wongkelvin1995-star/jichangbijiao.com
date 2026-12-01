import { renderInline } from "./inline-link";

/**
 * 机场套餐选购指南。
 *
 * 可抓取性：全文都在服务端渲染的 HTML 里。第一段常驻显示，其余小节包在原生
 * <details> 里——折叠只是视觉上的，内容始终存在于文档中，不依赖 JavaScript，
 * 这样既不会把下面的筛选器挤到很远，又不影响抓取。
 */

export interface GuideBlock {
  id: string;
  heading: string;
  /** 段落文本；可以用 [文字](/路径/) 写站内链接 */
  paragraphs: string[];
}

function Block({ block }: { block: GuideBlock }) {
  return (
    <section aria-labelledby={`guide-${block.id}`}>
      <h4 id={`guide-${block.id}`} className="text-base font-semibold text-text">
        {block.heading}
      </h4>
      {block.paragraphs.map((p, i) => (
        <p key={i} className="mt-2 text-sm leading-7 text-slate-300">
          {renderInline(p)}
        </p>
      ))}
    </section>
  );
}

export function BuyingGuide({ lead, blocks }: { lead: string; blocks: GuideBlock[] }) {
  return (
    <div className="card p-5 sm:p-6">
      <p className="text-[15px] leading-8 text-slate-200">{renderInline(lead)}</p>

      {blocks.length ? (
        <details className="group mt-4">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline">
            展开完整选购指南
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
          <div className="mt-4 grid gap-5 border-t border-border/70 pt-4 md:grid-cols-2">
            {blocks.map((b) => (
              <Block key={b.id} block={b} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
