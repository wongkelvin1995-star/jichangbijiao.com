// 审计 PF-02：首页列表里的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import type { BrandBoardRow } from "@/lib/home-brand-board";

import { BrandIcon } from "../brand/BrandIcon";

/**
 * 七个品牌的核心优势摘要。服务端组件，正文直接输出在 HTML 里。
 *
 * 每段摘要只写资料面能查证的事实（套餐名、价格、流量、地区、客户端与订阅政策），
 * 不写速度、延迟、稳定性或解锁结论——本站没有这些实测数据。
 * 品牌自述的内容在摘要里一律写明「品牌自述」或「官方说明」。
 */

export interface BrandHighlight {
  slug: string;
  /** 60–100 汉字的优势摘要 */
  summary: string;
}

export function BrandHighlights({ rows, highlights }: { rows: BrandBoardRow[]; highlights: BrandHighlight[] }) {
  const bySlug = new Map(highlights.map((h) => [h.slug, h.summary]));

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => {
        const summary = bySlug.get(row.slug);
        if (!summary) return null;
        return (
          <li key={row.slug} className="card card-hover flex min-w-0 flex-col p-5">
            <div className="flex items-center gap-3">
              <BrandIcon name={row.name} icon={row.icon} size={36} />
              <div className="min-w-0">
                <h4 className="text-base font-semibold text-text">
                  <Link href={`/brands/${row.slug}/`} className="hover:text-primary">
                    {row.name}
                  </Link>
                </h4>
                {row.nameEn ? <p className="text-xs text-muted">{row.nameEn}</p> : null}
              </div>
            </div>

            <p className="mt-3 flex-1 text-sm leading-7 text-slate-300">{summary}</p>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border/70 pt-3 text-xs">
              <div>
                <dt className="text-muted">最低月付</dt>
                <dd className="tnum mt-0.5 font-semibold text-text">
                  {row.monthly ? `¥${row.monthly.price}` : <span className="no-data">资料待核实</span>}
                </dd>
              </div>
              <div>
                <dt className="text-muted">节点地区</dt>
                <dd className="tnum mt-0.5 font-semibold text-text">
                  {row.regionCount !== null ? `${row.regionCount} 个` : <span className="no-data">资料待核实</span>}
                </dd>
              </div>
            </dl>

            <Link href={`/brands/${row.slug}/`} className="mt-3 text-sm font-medium text-primary hover:underline">
              查看 {row.name} 完整资料
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
