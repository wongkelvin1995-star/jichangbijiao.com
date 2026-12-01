import type { CSSProperties, ReactNode } from "react";

/**
 * 延后渲染前的占位高度估计（CSS px，指内容框，不含上下内边距）：base 用于 1024px 以下，lg 用于 1024px 及以上。
 * 只影响区块第一次渲染之前的占位（滚动条长度、跳转前的位置估算）；渲染过一次后浏览器改用记住的真实高度。
 */
export interface DeferSize {
  base: number;
  lg?: number;
}

/** 把占位高度写成 globals.css 里 .cv-auto 读取的 CSS 变量；不传时返回 undefined，沿用 CSS 的默认值 */
export function deferSizeStyle(size?: DeferSize): CSSProperties | undefined {
  if (!size) return undefined;
  // 与 app/compare/page.tsx 的 PAGE_PALETTE 同样的写法：CSS 变量键放进 CSSProperties
  const style: CSSProperties & Record<string, string> = { "--cv-h": `${Math.round(size.base)}px` };
  if (size.lg) style["--cv-h-lg"] = `${Math.round(size.lg)}px`;
  return style;
}

export function Section({
  id,
  kicker,
  title,
  description,
  action,
  children,
  className = "",
  reveal = true,
  lab = false,
  defer = reveal,
  deferSize,
}: {
  id?: string;
  kicker?: string;
  /** 模块标题（H2）。可以传入带局部强调的节点，例如 <>智能筛选机场，找到<span className="text-primary">更适合你的套餐</span></> */
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  reveal?: boolean;
  /** 实验室样式：蓝青色英文小标签，标题下留白更多，标题与右侧入口在桌面端底部对齐 */
  lab?: boolean;
  /**
   * 首屏以下的区块延后排版与绘制（审计 PF-03，移动端 TBT）：加 .cv-auto（content-visibility:auto），靠近视口才渲染；
   * HTML 里的文字、标题和链接位置不变。
   * 这里刻意不包 <Suspense>：较大的 Suspense 区块会被 React 在静态 HTML 里移出原位（正文挪到 </main> 后面的隐藏 div，
   * 再靠内联脚本 $RC 搬回来），不运行脚本时正文看不到，<main> 里也几乎没有正文（2026-11-25 构建实测，已撤回）。
   * 默认跟随 reveal：首屏内的区块本来就传 reveal={false}，也就不会延后。页面上的第一个区块不要打开。
   * 首屏就要用的交互模块（例如品牌百科的筛选列表）不要放进延后的区块。
   */
  defer?: boolean;
  /** 延后渲染前的占位高度估计；不传用 globals.css 的默认值（1024px 以下 1200px，以上 800px） */
  deferSize?: DeferSize;
}) {
  return (
    <section
      id={id}
      className={`container-x scroll-mt-24 py-12 sm:py-16 ${reveal ? "reveal" : ""} ${defer ? "cv-auto" : ""} ${className}`}
      style={defer ? deferSizeStyle(deferSize) : undefined}
    >
      <div className={`flex flex-col sm:flex-row sm:items-end sm:justify-between ${lab ? "gap-6" : "gap-4"}`}>
        <div className="min-w-0">
          {kicker ? <p className={lab ? "kicker-lab" : "section-kicker"}>{kicker}</p> : null}
          <h2 className={lab ? "text-[1.7rem] leading-tight font-bold tracking-tight sm:text-4xl" : "section-title"}>{title}</h2>
          {description ? <p className={lab ? "mt-5 max-w-2xl text-base leading-7 text-muted" : "section-desc"}>{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={lab ? "mt-10" : "mt-8"}>{children}</div>
    </section>
  );
}
