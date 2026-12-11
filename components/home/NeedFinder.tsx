import Link from "next/link";

import type { NeedCategory } from "@/lib/need-categories";

/** 每类最多直接列出几家，其余的写「另有 N 家」 */
const SHOW = 6;

/**
 * 首页「按需求选择机场」：每类写明数据条件，列出符合的品牌（链接到站内品牌档案），不是排名，不写推荐理由。
 * 服务端组件，全部内容直接输出在 HTML 里。分类规则见 lib/need-categories.ts。
 */
export function NeedFinder({ categories }: { categories: NeedCategory[] }) {
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <article key={c.id} id={`need-${c.id}`} className="card flex flex-col p-5">
            <h3 className="text-lg font-semibold text-text">
              {c.title}
              <span className="tnum ml-2 text-sm font-normal text-muted">{c.brands.length} 家符合</span>
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-300">条件：{c.rule}</p>
            <p className="mt-1 text-sm leading-6 text-muted">适合：{c.forWhom}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {c.brands.slice(0, SHOW).map((b) => (
                <li key={b.slug} className="flex items-baseline justify-between gap-3">
                  <Link href={`/brands/${b.slug}/`} className="link-inline min-w-0 truncate">
                    {b.name}
                  </Link>
                  <span className="tnum shrink-0 text-muted">{b.figure}</span>
                </li>
              ))}
            </ul>
            {c.brands.length > SHOW ? <p className="mt-2 text-xs text-muted">另有 {c.brands.length - SHOW} 家符合，见品牌大全的筛选。</p> : null}
            <Link href={c.more.href} className="link-inline mt-auto pt-4 text-sm">
              {c.more.label} →
            </Link>
          </article>
        ))}
      </div>
      <p className="mt-4 text-xs leading-6 text-muted">
        以上按套餐与品牌资料里的条件现算，同一类里按数字或展示顺序列出，不是排名，也不代表速度与稳定性；按公开规则算出的名次见
        <Link href="/ranking/" className="link-inline mx-1">
          机场排行榜
        </Link>
        。品牌名链接到站内档案，购买前请看档案里的退款条件与资料核实日期。
      </p>
    </div>
  );
}
