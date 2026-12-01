import Link from "next/link";

import { deviceLimitLabel, formatMoney, NO_DATA_LABEL, PLAN_TIER_LABEL } from "@/lib/format";
import { formatCostPerGB } from "@/lib/pricing";
import { CLAIM_NOTE_PATTERN, CLAIM_NOTES_DISCLAIMER, periodLabel, trafficLabel, type PricingRow } from "@/lib/pricing-table";

import { ExampleBadge, StatusBadge } from "../ui/StatusBadge";

/**
 * 首页的套餐价格预览（审计 PF-01）：服务端组件，整张表直接输出在 HTML 里，不把全部套餐传给浏览器。
 * rows 是 /pricing/ 价格表默认排序（月均价格从低到高）的前几行（lib/home-compare-views.ts 的 selectHomePricePreview），
 * total 是全部套餐数；视图切换、品牌与周期筛选、排序和「只看已核实」都在 /pricing/。
 * 表格的列、标签与徽标和原来首页精简价格表的表格视图相同：一次付款与月均换算分列，月均写明按几个月换算，
 * 一次性流量包的流量写「（一次性）」，不把年付价写成月付价，也不把一次性流量写成每月流量。
 */
export function PriceTeaser({ rows, total }: { rows: PricingRow[]; total: number }) {
  // 套餐说明只在首列的悬停提示里；说明写了品牌对速度、稳定性的说法时，在表下注明是品牌自述、本站未实测（审计 CD-04）
  const claimNotes = rows.some((r) => r.note !== null && CLAIM_NOTE_PATTERN.test(r.note));

  return (
    <div>
      {/* 首页没有排序控件，写明这几行是怎么排出来的 */}
      <p className="text-xs text-muted">
        按月均价格从低到高列出前 <span className="tnum text-text">{rows.length}</span> 个，共 <span className="tnum text-text">{total}</span> 个套餐
        {" · 月均价 = 一次付款金额 ÷ 周期月数，仅为换算值"}
      </p>

      {rows.length === 0 ? (
        <div className="card mt-4 px-6 py-12 text-center">
          <p className="no-data">{NO_DATA_LABEL}</p>
        </div>
      ) : (
        <div className="table-wrap mt-4">
          <table className="data-table">
            <caption className="sr-only">{`套餐价格总表节选：月均价格最低的 ${rows.length} 个套餐`}</caption>
            <thead>
              <tr>
                <th scope="col">品牌 / 套餐</th>
                <th scope="col">实际付款周期</th>
                <th scope="col" className="num">
                  一次付款
                </th>
                <th scope="col" className="num">
                  月均（换算）
                </th>
                <th scope="col">流量</th>
                <th scope="col" className="num">
                  每 GB 成本
                </th>
                <th scope="col">设备</th>
                <th scope="col">核实状态</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.i}>
                  <td>
                    {/* 表格里的链接不预取（审计 PF-02） */}
                    <Link href={`/brands/${r.brandSlug}/`} prefetch={false} className="font-semibold text-text hover:text-primary">
                      {r.brandName}
                    </Link>
                    <div className="text-xs text-muted" title={r.note ?? undefined}>
                      {r.name}
                      {r.tier && r.tier !== "period" ? <span className="badge-neutral ml-1.5">{PLAN_TIER_LABEL[r.tier]}</span> : null}
                      {r.isExample ? (
                        <>
                          {" "}
                          <ExampleBadge />
                        </>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${r.billingCycle === "monthly" ? "badge-primary" : r.billingCycle === "one_time" ? "badge-secondary" : "badge-neutral"}`}>
                      {r.billingLabel}
                    </span>
                    <div className="mt-1 text-xs text-muted">{periodLabel(r)}</div>
                  </td>
                  <td className="num font-semibold">{formatMoney(r.price, r.currency)}</td>
                  <td className="num">
                    {r.monthlyEquivalent !== null ? (
                      <>
                        {formatMoney(r.monthlyEquivalent, r.currency)}
                        <div className="text-xs font-normal text-muted">按 {r.months} 个月换算</div>
                      </>
                    ) : (
                      <span className="no-data">不适用</span>
                    )}
                  </td>
                  <td className="tnum">{trafficLabel(r)}</td>
                  <td className="num">{r.costPerGB !== null ? formatCostPerGB(r.costPerGB) : <span className="no-data">{NO_DATA_LABEL}</span>}</td>
                  <td className="tnum">{deviceLimitLabel(r.deviceLimit)}</td>
                  <td>
                    <StatusBadge status={r.dataStatus} />
                    {r.verifiedAt ? <div className="tnum mt-1 text-xs text-muted">{r.verifiedAt}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {claimNotes ? <p className="mt-3 text-xs leading-5 text-muted">{CLAIM_NOTES_DISCLAIMER}</p> : null}

      {total > rows.length ? (
        <div className="mt-4 text-center">
          <Link href="/pricing/" className="btn-secondary btn-sm">
            查看全部 {total} 个套餐 →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
