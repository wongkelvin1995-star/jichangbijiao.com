import type { ReactNode } from "react";

import { ArticleBody } from "@/components/article/ArticleBody";
import { deferSizeStyle, type DeferSize } from "@/components/layout/Section";

/**
 * 品牌档案章节的默认占位高度估计，页面没有单独指定（deferSize）的章节用它：这些章节实测在手机上约 600–1,300px、
 * 桌面约 400–800px（2026-11-26，18 个品牌页）；渲染过一次后浏览器改用真实高度
 */
const BLOCK_DEFER_SIZE: DeferSize = { base: 900, lg: 600 };

/**
 * 品牌档案页的一个章节：小标签、H2 标题、说明文字，然后是品牌档案文章里对应的那一节正文（有才显示），最后是数据区块。
 * 服务端组件；正文由 ArticleBody 输出为静态 HTML。没有文章的品牌只显示数据区块，不输出占位文字。
 *
 * 默认延后处理（审计 PF-03）：整块加 .cv-auto，排版与绘制延后到靠近视口；HTML 里的内容与位置不变。
 * 刻意不包 <Suspense>：较大的 Suspense 区块会被 React 在静态 HTML 里移到 </main> 后面的隐藏 div，
 * 再靠内联脚本搬回原位，不运行脚本时看不到（2026-11-25 构建实测，已撤回）。
 * 页面上的第一个章节传 defer={false}。
 */
export function SectionBlock({
  id,
  title,
  kicker,
  note,
  editorial,
  children,
  defer = true,
  deferSize = BLOCK_DEFER_SIZE,
}: {
  /** 章节锚点，例如 plans、tests */
  id: string;
  title: string;
  /** 标题上方的小标签，例如章节序号 */
  kicker?: string;
  /** 标题下方的一行说明（数据口径、标注规则） */
  note?: ReactNode;
  /** 品牌档案文章里这一节的 MDX 原文；没有文章或没有这一节时不传 */
  editorial?: string;
  children?: ReactNode;
  /** 首屏以下的章节延后排版与绘制；页面第一个章节传 false */
  defer?: boolean;
  /** 延后渲染前的占位高度估计，默认 { base: 900, lg: 600 } */
  deferSize?: DeferSize;
}) {
  const headingId = `${id}-heading`;
  const data = children ? <div className="mt-5 space-y-5">{children}</div> : null;
  return (
    <section id={id} aria-labelledby={headingId} className={defer ? "min-w-0 cv-auto" : "min-w-0"} style={defer ? deferSizeStyle(deferSize) : undefined}>
      {kicker ? <p className="kicker-lab">{kicker}</p> : null}
      <h2 id={headingId} className="text-2xl leading-tight font-bold tracking-tight sm:text-[1.75rem]">
        {title}
      </h2>
      {note ? <div className="mt-2 text-xs leading-5 text-muted">{note}</div> : null}
      {editorial ? (
        <div className="mt-5">
          <ArticleBody source={editorial} />
        </div>
      ) : null}
      {data}
    </section>
  );
}
