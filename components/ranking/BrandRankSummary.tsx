import Link from "next/link";

import { ExampleBadge, SponsoredBadge } from "@/components/ui/StatusBadge";
import { formatMoney, NO_DATA_LABEL } from "@/lib/format";
import { PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import type { BrandRankSummaryRow } from "@/lib/ranking-summary";

const PR = PROFILE_RANK_CONFIG;

/** 一行：名次、品牌名称、最低月付排成一排 */
const ROW_CLASS = "flex min-w-0 break-inside-avoid items-center gap-3 border-b border-border/60 py-2.5";
/** 带限时说明的行：允许换行，说明自成第二行（见 LimitedNote）；第一行的排法与 ROW_CLASS 相同 */
const ROW_WITH_NOTE_CLASS = "flex min-w-0 break-inside-avoid flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/60 py-2.5";

/**
 * 最低月付一格：月付套餐里实际按月付款的最低价加「/月」；是限时开放档时，说明另起一行（LimitedNote）。
 * 有套餐但没有月付套餐写「暂无月付套餐」，不拿年付折算的月均价顶替；一个套餐都没有写「暂无可核实数据」。
 */
function MonthlyPrice({ row }: { row: BrandRankSummaryRow }) {
  const m = row.monthly;
  if (m) {
    return (
      <>
        <span className="font-semibold text-text">{formatMoney(m.price, m.currency)}</span>
        <span className="text-xs text-muted">/月</span>
      </>
    );
  }
  if (row.hasPlans) return <span className="text-muted">暂无月付套餐</span>;
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

/**
 * 最低月付是限时开放档时的说明：照实写，并注明不计入资料分、给出常规月付起价（与综合资料卡同一套规则）。
 * 说明占满一行、靠右对齐在价格下面（审计 B-02）：原来放在价格格里，价格格不收缩，会按说明的宽度撑开，
 * 320–360、640–790、1024–1100px 的窄行里品牌名被挤到 0 宽、点不到，说明还会超出行宽。
 */
function LimitedNote({ monthly }: { monthly: NonNullable<BrandRankSummaryRow["monthly"]> }) {
  return (
    <span className="basis-full text-right text-xs leading-4 text-muted">
      {`${PR.pricePlans.excludeNoteContains}，不计入${PR.scoreName}${monthly.regular ? `；常规月付 ${formatMoney(monthly.regular.price, monthly.regular.currency)} 起` : ""}`}
    </span>
  );
}

/**
 * 排行榜页的品牌速览：已收录的全部品牌，每行一个名次、品牌名称和最低月付。
 * 服务端组件，整张表直接输出在 HTML 里；名次与价格都由 lib/ranking-summary.ts 从已有资料整理，这里不做计算。
 * 列表的无障碍名称由页面传入，资料面排名期间里面带「不含实测」。
 * 宽屏分成两到三栏，名次按栏从上往下读。按条件筛选品牌请到品牌百科。
 */
export function BrandRankSummary({ rows, listLabel }: { rows: BrandRankSummaryRow[]; listLabel: string }) {
  return (
    <div className="mt-6">
      {rows.length ? (
        <ol className="gap-x-8 sm:columns-2 lg:columns-3" aria-label={listLabel}>
          {rows.map((r) => (
            <li key={r.id} className={r.monthly?.limited ? ROW_WITH_NOTE_CLASS : ROW_CLASS}>
              <span className="tnum w-16 shrink-0 text-sm font-semibold text-text">
                {r.rank ? (
                  <>
                    {`第 ${r.rank.rank} 名`}
                    {r.rank.tied ? <span className="block text-xs leading-4 font-normal text-muted">并列</span> : null}
                  </>
                ) : (
                  <span className="no-data text-xs font-normal">未参与排名</span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <Link href={`/brands/${r.slug}/`} prefetch={false} className="block truncate text-sm font-semibold text-text hover:text-primary" title={r.name}>
                  {r.name}
                </Link>
                {r.isExample || r.sponsored ? (
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {r.isExample ? <ExampleBadge /> : null}
                    {r.sponsored ? <SponsoredBadge /> : null}
                  </span>
                ) : null}
              </span>
              <span className="tnum shrink-0 text-right text-sm">
                <MonthlyPrice row={r} />
              </span>
              {r.monthly?.limited ? <LimitedNote monthly={r.monthly} /> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="no-data text-sm">{NO_DATA_LABEL}</p>
      )}
      <p className="mt-5">
        <Link href="/brands/#list" className="btn-secondary btn-sm">
          到品牌百科筛选全部品牌<span aria-hidden="true"> →</span>
        </Link>
      </p>
    </div>
  );
}
