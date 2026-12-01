import type { ComponentProps, ReactNode } from "react";

import { IntentLink } from "../layout/IntentLink";
// 审计 CB-05、CB-12、CB-13、CA-06：正文里的全站性数字与资料表由数据组件现算，不再手写
import { BrandProfileTable, CycleDiscountStats, DataFigure, DeviceRouterFacts, LowBudgetTiers, MonthlyPlanPicks, UsageCostExample } from "./ArticleDataBlocks";
import { BrandSubscriptionTable, PlanPriceStats } from "./DataBlocks";

/** 文章内可用的 MDX 组件 */

function Callout({ type = "info", title, children }: { type?: "info" | "warning" | "tip"; title?: string; children: ReactNode }) {
  const styles = {
    info: "border-primary/40 bg-primary/5",
    warning: "border-warning/40 bg-warning/5",
    tip: "border-success/40 bg-success/5",
  }[type];
  const label = title ?? { info: "说明", warning: "注意", tip: "建议" }[type];
  return (
    <aside className={`my-6 rounded-xl border px-5 py-4 ${styles}`}>
      <p className="text-sm font-semibold text-text">{label}</p>
      <div className="mt-1.5 text-[15px] leading-7 text-slate-300 [&>p]:mt-0">{children}</div>
    </aside>
  );
}

function KeyTakeaway({ children }: { children: ReactNode }) {
  return (
    <div className="card-glass my-6 px-5 py-4">
      <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">直接回答</p>
      <div className="mt-2 text-[16px] leading-7 text-slate-100 [&>p]:mt-0 [&>ul]:my-2">{children}</div>
    </div>
  );
}

function ProsCons({ pros, cons }: { pros: string[]; cons: string[] }) {
  return (
    <div className="my-6 grid gap-4 sm:grid-cols-2">
      <div className="card p-5">
        <p className="text-sm font-semibold text-success">优点</p>
        <ul className="mt-2 space-y-1.5 pl-5 text-[15px] leading-7 text-slate-300" style={{ listStyle: "disc" }}>
          {pros.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <div className="card p-5">
        <p className="text-sm font-semibold text-warning">限制</p>
        <ul className="mt-2 space-y-1.5 pl-5 text-[15px] leading-7 text-slate-300" style={{ listStyle: "disc" }}>
          {cons.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <div className="my-5 overflow-x-auto rounded-xl border border-border bg-[#0b1528] px-5 py-4 font-mono text-[15px] text-sky-200">
      {children}
    </div>
  );
}

function Table(props: ComponentProps<"table">) {
  return (
    <>
      <div className="table-wrap my-6">
        <table {...props} />
      </div>
      {/* 正文表格宽度超过手机屏幕，小屏给出横向滚动提示 */}
      <p className="mt-2 text-xs leading-6 text-muted md:hidden">可左右滑动查看全部列</p>
    </>
  );
}

function Anchor({ href = "", children, ...rest }: ComponentProps<"a">) {
  const internal = href.startsWith("/") || href.startsWith("#");
  if (internal) {
    // 审计 PF-02：正文里的站内链接只在悬停、聚焦或触摸时预取，滚过正文不再成批预取；页内锚点与首页链接不预取
    return (
      <IntentLink href={href} {...rest}>
        {children}
      </IntentLink>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" {...rest}>
      {children}
    </a>
  );
}

export const mdxComponents = {
  Callout,
  KeyTakeaway,
  ProsCons,
  Formula,
  BrandSubscriptionTable,
  PlanPriceStats,
  BrandProfileTable,
  CycleDiscountStats,
  DataFigure,
  DeviceRouterFacts,
  LowBudgetTiers,
  MonthlyPlanPicks,
  UsageCostExample,
  table: Table,
  a: Anchor,
};
