import { ANNUAL_MONTHLY_LABEL, type AboutBrandRow } from "@/lib/about-brands";
import { formatGB, formatMoney, NO_DATA_LABEL } from "@/lib/format";

// 链接只在悬停、聚焦或触摸时预取（审计 PF-02）
import { IntentLink as Link } from "../layout/IntentLink";

/**
 * 关于页的品牌卡片（名单由 lib/about-brands.ts 生成）。
 * 卡片上不写序号：这是编辑指定的展示顺序，不是名次。
 * 价格一栏写「年付折合月均」，下面一定跟着年付一次要付的金额，不能读成月付价格；没有已核实的年付套餐时显示「暂无可核实数据」。
 */
function BrandCard({ row }: { row: AboutBrandRow }) {
  const a = row.annual;
  return (
    <li className="flex flex-col rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
      <h4 className="text-base leading-snug font-semibold text-text">
        <Link href={row.brandHref} className="hover:text-primary">
          {row.name}
        </Link>
      </h4>
      {row.line ? <p className="mt-1 text-xs leading-5 text-muted">线路：{row.line}</p> : null}

      <dl className="mt-3 flex-1 space-y-3 text-sm">
        <div>
          <dt className="text-xs text-muted">{ANNUAL_MONTHLY_LABEL}</dt>
          {a ? (
            <dd className="mt-0.5">
              <span className="tnum text-lg font-bold text-text">{formatMoney(a.monthlyEquivalent, a.currency)}</span>
              <span className="tnum mt-0.5 block text-xs leading-5 text-muted">
                「{a.planName}」年付，一次付 {formatMoney(a.price, a.currency)}（12 个月）
                {a.monthlyTrafficGB !== null ? `，每月 ${formatGB(a.monthlyTrafficGB)}` : ""}
              </span>
            </dd>
          ) : (
            <dd className="no-data mt-0.5">{NO_DATA_LABEL}</dd>
          )}
        </div>
        <div>
          <dt className="text-xs text-muted">核心特色</dt>
          <dd className={`mt-0.5 leading-6 ${row.feature ? "text-slate-200" : "no-data"}`}>{row.feature ?? NO_DATA_LABEL}</dd>
        </div>
      </dl>

      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={row.compareHref} className="link-inline">
          查看品牌比较<span className="sr-only">：{row.name}</span>
        </Link>
        <Link href={row.brandHref} className="link-inline">
          品牌档案<span className="sr-only">：{row.name}</span>
        </Link>
      </p>
    </li>
  );
}

export function CoreBrandList({ rows }: { rows: AboutBrandRow[] }) {
  const core = rows.filter((r) => r.core);
  const rest = rows.filter((r) => !r.core);
  const grid = "mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
  return (
    <>
      <h3 className="text-base font-semibold text-text">
        编辑指定展示的品牌<span className="tnum ml-2 text-sm font-normal text-muted">{core.length} 家</span>
      </h3>
      <ul className={grid}>
        {core.map((r) => (
          <BrandCard key={r.id} row={r} />
        ))}
      </ul>
      {rest.length ? (
        <>
          <h3 className="mt-8 text-base font-semibold text-text">
            其他已收录品牌<span className="tnum ml-2 text-sm font-normal text-muted">{rest.length} 家，按收录顺序</span>
          </h3>
          <ul className={grid}>
            {rest.map((r) => (
              <BrandCard key={r.id} row={r} />
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
