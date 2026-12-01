// 审计 PF-02：表格里的品牌链接与说明里的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { formatGB, formatMoney, NO_DATA_LABEL } from "@/lib/format";
import type { BoardPlanCell, BrandBoardRow } from "@/lib/home-brand-board";
import { formatCostPerGB } from "@/lib/pricing";
import { countWord } from "@/lib/zh-numerals";

import { BrandIcon } from "../brand/BrandIcon";

/**
 * 首页品牌价格对照表。服务端组件，整张表直接输出在 HTML 里，不依赖脚本。
 * 表格标题里的品牌数由行数现算（审计 X-02），十以内用中文数字，与首页小标题的写法相同（lib/zh-numerals.ts）。
 *
 * 价格全部由数据层现算（见 lib/home-brand-board.ts）：
 *  - 月付那一列是实际按月支付的金额；
 *  - 年付那一列是一次付清 12 个月的实付金额，**不换算成月价**，
 *    免得被读成「每月只要这么多」；流量后面注明是每月重置还是一次性总量；
 *  - 缺数据的格子显示「资料待核实」，不补零也不估算。
 */

const BASIS_LABEL: Record<BoardPlanCell["basis"], string> = {
  monthly_reset: "每月重置",
  per_cycle_total: "周期内总量",
  one_time_total: "一次性总量",
  unknown: "口径待核实",
};

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

function Traffic({ cell }: { cell: BoardPlanCell }) {
  if (cell.trafficGB === null) return <span className="no-data text-xs">流量待核实</span>;
  // whitespace-nowrap：不让「每月重置」「一次性总量」这类短语在词中间断行，否则各列高低不齐
  return (
    <span className="mt-0.5 block text-xs whitespace-nowrap text-muted">
      {formatGB(cell.trafficGB)} · {BASIS_LABEL[cell.basis]}
    </span>
  );
}

export function BrandPriceBoard({ rows, latestVerifiedAt }: { rows: BrandBoardRow[]; latestVerifiedAt: string | null }) {
  return (
    <div>
      <div className="table-wrap">
        <table className="data-table min-w-[1060px] table-fixed">
          <caption className="sr-only">
            {`${countWord(rows.length)}个机场品牌的最低月付价格、月付每 GB 成本、年付实付金额、一次性流量包与线路类型对照`}
          </caption>
          {/* 固定列宽：不定宽时线路那一列会把价格列挤到换行，各行高度也对不齐 */}
          <colgroup>
            <col className="w-[180px]" />
            <col className="w-[150px]" />
            <col className="w-[110px]" />
            <col className="w-[160px]" />
            <col className="w-[150px]" />
            <col className="w-[200px]" />
            <col className="w-[110px]" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">品牌</th>
              <th scope="col">最低月付</th>
              <th scope="col" className="num">
                月付每 GB
              </th>
              <th scope="col">年付实付</th>
              <th scope="col">一次性流量包</th>
              <th scope="col">线路类型</th>
              <th scope="col">核实日期</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.slug}>
                <th scope="row" className="px-4 py-3 text-left align-top font-normal">
                  <span className="flex items-start gap-2.5">
                    <BrandIcon name={row.name} icon={row.icon} size={30} className="shrink-0" />
                    <span className="min-w-0">
                      <Link
                        href={`/brands/${row.slug}/`}
                        className="block truncate font-semibold text-text hover:text-primary"
                        title={row.name}
                      >
                        {row.name}
                      </Link>
                      {row.nameEn ? (
                        <span className="block truncate text-xs text-muted" title={row.nameEn}>
                          {row.nameEn}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </th>

                <td>
                  {row.monthly ? (
                    <>
                      <span className="block whitespace-nowrap">
                        <span className="tnum font-semibold text-text">{formatMoney(row.monthly.price)}</span>
                        <span className="text-xs text-muted"> / 月</span>
                      </span>
                      <Traffic cell={row.monthly} />
                      <span className="mt-0.5 block truncate text-xs text-muted" title={row.monthly.planName}>
                        {row.monthly.planName}
                      </span>
                    </>
                  ) : (
                    <NoData />
                  )}
                </td>

                <td className="num">
                  {row.monthly?.costPerGB !== null && row.monthly?.costPerGB !== undefined ? (
                    <span className="tnum text-text">{formatCostPerGB(row.monthly.costPerGB)}</span>
                  ) : (
                    <span className="no-data text-xs">资料待核实</span>
                  )}
                </td>

                <td>
                  {row.annual ? (
                    <>
                      <span className="block whitespace-nowrap">
                        <span className="tnum font-semibold text-text">{formatMoney(row.annual.price)}</span>
                        <span className="text-xs text-muted"> 一次付清</span>
                      </span>
                      <Traffic cell={row.annual} />
                      <span className="mt-0.5 block truncate text-xs text-muted" title={row.annual.planName}>
                        {row.annual.planName}
                      </span>
                    </>
                  ) : (
                    <span className="no-data text-xs">没有年付套餐</span>
                  )}
                </td>

                <td>
                  {row.pack ? (
                    <>
                      <span className="tnum block font-semibold whitespace-nowrap text-text">{formatMoney(row.pack.price)}</span>
                      <Traffic cell={row.pack} />
                      {/* formatCostPerGB 自带 /GB 后缀，前面不要再写「每 GB」，否则单位重复 */}
                      <span className="tnum mt-0.5 block text-xs whitespace-nowrap text-muted">
                        {row.pack.costPerGB !== null ? formatCostPerGB(row.pack.costPerGB) : "每 GB 待核实"}
                      </span>
                    </>
                  ) : (
                    <span className="no-data text-xs">没有一次性流量包</span>
                  )}
                </td>

                <td>
                  {row.lineTypes?.length ? (
                    <span className="block text-xs leading-5 text-slate-300">{row.lineTypes.join("、")}</span>
                  ) : (
                    <span className="no-data text-xs">资料待核实</span>
                  )}
                  {row.regionCount !== null ? (
                    <span className="mt-1 block text-xs whitespace-nowrap text-muted">资料列出 {row.regionCount} 个地区</span>
                  ) : null}
                </td>

                <td>
                  {row.verifiedAt ? (
                    <time className="tnum text-xs whitespace-nowrap text-muted" dateTime={row.verifiedAt}>
                      {row.verifiedAt}
                    </time>
                  ) : (
                    <span className="no-data text-xs whitespace-nowrap">资料待核实</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs leading-5 text-muted">
        口径：月付是实际按月支付的金额；月付每 GB ＝ 月付价 ÷ 每月流量。年付那一列是
        <strong className="font-semibold text-slate-300">一次付清 12 个月</strong>的实付金额，不是每月扣款，
        表里不提供折算月价以免被读成月付价；流量后面标明是每月重置还是一次性总量。
        一次性流量包的每 GB ＝ 包价 ÷ 总流量。所有数字由套餐数据实时算出，缺字段的位置显示「{NO_DATA_LABEL}」。
        {latestVerifiedAt ? `这些套餐最近一次核实于 ${latestVerifiedAt}。` : null} 完整价格见
        <Link href="/pricing/" className="link-inline">
          全站套餐价格表
        </Link>
        ，口径说明见
        <Link href="/methodology/" className="link-inline">
          评分方法与数据透明度
        </Link>
        。
      </p>
    </div>
  );
}
