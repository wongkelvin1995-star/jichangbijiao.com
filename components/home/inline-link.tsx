import type { ReactNode } from "react";

import { IntentLink as Link } from "@/components/layout/IntentLink";

/**
 * 把文案里的 [文字](/路径/) 渲染成真正的站内链接，其余按纯文本输出。
 *
 * 只认以 / 开头的站内路径，不处理外链——站外链接要单独审（rel、是否推广），
 * 不能靠这个顺手写进正文里。
 * 链接只在悬停、聚焦或触摸时预取（审计 PF-02），指向首页与当前页面的不预取。
 */
export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(
      <Link key={`l${key++}`} href={match[2]} className="link-inline">
        {match[1]}
      </Link>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
