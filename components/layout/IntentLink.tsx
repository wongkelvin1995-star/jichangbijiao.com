"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentProps } from "react";

import { isHomeHref, isSamePage } from "@/lib/link-prefetch";

/** 与 next/link 的属性相同，只是不接受 prefetch：预取时机由组件自己决定 */
export type IntentLinkProps = Omit<ComponentProps<typeof Link>, "prefetch">;

/**
 * 读者表现出意图后才预取的站内链接（审计 PF-02）。
 *
 * next/link 默认在链接进入视口时就预取目标页。页头、页脚、文章正文和卡片里的链接很多，整页滚一遍要预取几百 KB。
 * 这个组件改成：进入视口时不预取，鼠标悬停、键盘聚焦或手指触摸之后才预取，此后与普通 Link 相同。
 *  - 指向首页（/、/#…）或当前页面（包括只有锚点的 href）的链接永远不预取，悬停也不预取；
 *  - 不要给它传 prefetch；需要默认预取的单个醒目入口直接用 next/link；
 *  - 服务端输出的 HTML 与 next/link 相同（同一个 <a href>），不影响抓取与无脚本访问。
 * 原理：prefetch={false} 时 Link 不登记视口观察，也不响应悬停与触摸；表现出意图后改成 null（默认），
 * Link 重新登记，链接这时就在视口里，随即预取（Next 文档 prefetching.md 里 HoverPrefetchLink 的写法）。
 */
export function IntentLink({ href, onMouseEnter, onFocus, onTouchStart, ...rest }: IntentLinkProps) {
  const pathname = usePathname();
  const [armed, setArmed] = useState(false);
  const target = typeof href === "string" ? href : (href.pathname ?? "");
  const never = isHomeHref(target) || isSamePage(target, pathname);
  const arm = () => {
    if (!never && !armed) setArmed(true);
  };
  return (
    <Link
      {...rest}
      href={href}
      prefetch={armed && !never ? null : false}
      onMouseEnter={(e) => {
        arm();
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        arm();
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        arm();
        onTouchStart?.(e);
      }}
    />
  );
}
