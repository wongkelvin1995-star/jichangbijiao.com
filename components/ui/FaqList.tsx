import type { ArticleFaq } from "@/lib/types";

/**
 * 可展开 FAQ：使用原生 <details>，问答内容完整输出在 HTML 中，可被抓取，键盘可操作。
 */
export function FaqList({ items, openFirst = false }: { items: ArticleFaq[]; openFirst?: boolean }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-3">
      {items.map((item, i) => (
        <details key={item.q} className="faq-item" open={openFirst && i === 0 ? true : undefined}>
          <summary>
            <span>{item.q}</span>
            <svg className="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="faq-body">
            <p>{item.a}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
