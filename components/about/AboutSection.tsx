import type { ReactNode } from "react";

/**
 * 关于页的一个模块：统一的深色边框卡片、小标签、H2 和说明文字（站长 2026-12-01：各模块分开放进卡片，不再把文字直接堆在背景上）。
 * id 同时是锚点；吸顶导航栏高 4rem，scroll-mt-24 让跳转过来时标题不被挡住。
 */
export function AboutSection({
  id,
  kicker,
  title,
  lead,
  children,
  className,
}: {
  id: string;
  kicker?: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`card scroll-mt-24 p-5 sm:p-7 lg:p-8 ${className ?? ""}`.trim()}>
      {kicker ? <p className="section-kicker">{kicker}</p> : null}
      <h2 id={`${id}-heading`} className="text-xl leading-snug font-bold tracking-tight sm:text-2xl">
        {title}
      </h2>
      {lead ? <div className="mt-3 max-w-3xl text-[15px] leading-7 text-muted sm:text-base">{lead}</div> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** 卡片里的正文段落与列表：统一字号、行高和颜色 */
export const ABOUT_TEXT = "text-[15px] leading-7 text-slate-200 sm:text-base sm:leading-8";
