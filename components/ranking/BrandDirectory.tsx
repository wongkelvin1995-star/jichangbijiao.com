import Link from "next/link";

import { BrandIcon, BRAND_ICON_NOTE } from "@/components/brand/BrandIcon";
import { NO_DATA_LABEL } from "@/lib/format";
import type { BrandSummary } from "@/lib/view-models";

/**
 * 品牌档案目录：每个已收录品牌一张小卡，链接到它自己的独立网址 /brands/<slug>/。
 * 品牌数量、更新日期与是否有深度评测都来自传入的数据，新增品牌不需要改这里。
 */
export function BrandDirectory({ brands }: { brands: BrandSummary[] }) {
  if (!brands.length) {
    return <p className="no-data mt-6 text-sm">{NO_DATA_LABEL}</p>;
  }

  return (
    <div className="mt-6">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {brands.map((b) => (
          <li key={b.id} className="card card-hover min-w-0 p-4">
            <Link href={`/brands/${b.slug}/`} prefetch={false} className="flex min-w-0 items-center gap-2.5">
              <BrandIcon name={b.name} icon={b.icon} size={40} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text" title={b.name}>
                {b.name}
              </span>
            </Link>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <span className="tnum text-muted">更新 {b.updatedAt}</span>
              {b.review ? <span className="badge-accent">深度评测</span> : <span className="badge-neutral">暂无深度评测</span>}
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href="/brands/" className="btn-secondary btn-sm">
          查看全部品牌档案
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
        <p className="text-xs leading-5 text-muted">{BRAND_ICON_NOTE}</p>
      </div>
    </div>
  );
}
