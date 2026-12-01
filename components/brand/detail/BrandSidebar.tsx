import Link from "next/link";
import type { ReactNode } from "react";

import { BRAND_ICON_NOTE, BrandIcon } from "@/components/brand/BrandIcon";
import { DataStatusRow } from "@/components/brand/DataStatusRow";
import { ScoreCard } from "@/components/brand/ScoreCard";
import { deviceLimitSummary, regionCountNote } from "@/lib/brand-display";
import { CLIENT_PLATFORM_LABEL, formatDate, formatGB, formatMoney, NO_DATA_LABEL } from "@/lib/format";
import { isLimitedTimePlan } from "@/lib/profile-ranking";
import { regularMonthlyPlan } from "@/lib/ranking-facts";
import { regionLabel } from "@/lib/regions";
import { TRAFFIC_PENDING_TAG, trafficPendingGroups } from "@/lib/traffic-pending";
import type { Currency, PromoInfo } from "@/lib/types";
import type { BrandSummary } from "@/lib/view-models";

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

/** 价格：整数不带小数位（¥20），有小数时保留两位（¥19.90） */
function price(value: number, currency: Currency): string {
  return formatMoney(value, currency, Number.isInteger(value) ? 0 : 2);
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-border/60 py-2.5 last:border-b-0">
      <dt className="w-[4.5rem] shrink-0 pt-0.5 text-xs leading-5 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm leading-6 break-words text-text">{children}</dd>
    </div>
  );
}

/**
 * 品牌档案页的侧栏：品牌资料卡、四种数据状态、综合评分、推广信息、数据透明度。
 * 所有数字都来自 BrandSummary；缺失的项目显示“暂无可核实数据”。
 *
 * 排版：大屏幕上整栏吸顶；手机上外层元素不产生盒子（display: contents），
 * 资料卡排到正文前面（order-1），其余内容排到正文后面（order-3）。
 * 使用它的页面要把正文栏设为 order-2，并在大屏幕上指定两栏各自的位置。
 */
export function BrandSidebar({
  summary,
  promo,
  updatedAt,
  className = "",
}: {
  summary: BrandSummary;
  /** 推广信息（优惠码）；没有为 null */
  promo: PromoInfo | null;
  /** 页面内容的最近更新日期 */
  updatedAt: string;
  className?: string;
}) {
  // 最便宜的月付档是限时开放档时，主数字用常规月付档、限时档另起一行（与排行榜资料卡同一规则，审计 CE-07）
  const lowest = summary.lowestMonthlyPlan;
  const lowestPlan = lowest ? summary.plans.find((p) => p.id === lowest.planId) : undefined;
  const limitedPlan = lowestPlan && isLimitedTimePlan(lowestPlan) ? lowestPlan : null;
  const regular = limitedPlan ? (regularMonthlyPlan(summary.plans) ?? null) : null;
  const monthly = regular ? { price: regular.price, planId: regular.id, planName: regular.name } : lowest;
  const currencyOf = (planId: string): Currency => summary.plans.find((p) => p.id === planId)?.currency ?? "CNY";
  const range = summary.monthlyTrafficRange;
  // 最高一档的流量是按 TB 换算录入、换算口径待确认的，范围下面注明（审计 CD-13）
  const pendingMax = range ? trafficPendingGroups(summary.plans).find((g) => g.recordedGB === range.max) : undefined;
  const platforms = summary.clientPlatforms?.length ? summary.clientPlatforms.map((p) => CLIENT_PLATFORM_LABEL[p]).join("、") : null;
  const regions = summary.regions?.length ? summary.regions : null;
  const protocols = summary.protocols?.length ? summary.protocols : null;
  const { site: siteFieldTests, external: externalFieldTests } = summary.fieldTests;

  return (
    <aside
      aria-label="品牌资料卡与数据状态"
      className={`contents lg:block lg:max-h-[calc(100vh-7rem)] lg:space-y-4 lg:self-start lg:overflow-y-auto lg:pr-1 lg:[scrollbar-width:thin] lg:sticky lg:top-24 ${className}`}
    >
      <div className="card order-1 min-w-0 p-5">
        <div className="flex items-center gap-3">
          <BrandIcon name={summary.name} icon={summary.icon} size={44} />
          <div className="min-w-0">
            <h2 className="text-base leading-6 font-semibold">品牌资料卡</h2>
            <p className="truncate text-xs leading-5 text-muted">{summary.name}</p>
          </div>
        </div>

        <dl className="mt-3">
          <Fact label="最低月付">
            {monthly ? (
              <>
                <span className="tnum text-lg font-bold text-text">{price(monthly.price, currencyOf(monthly.planId))}</span>
                <span className="text-xs text-muted"> / 月</span>
                <span className="block text-xs leading-5 text-muted">{`${monthly.planName}，按月实际付款${limitedPlan && !regular ? "（限时开放）" : ""}`}</span>
                {limitedPlan && regular ? (
                  <span className="tnum block text-xs leading-5 text-muted">{`限时档 ${price(limitedPlan.price, limitedPlan.currency)} / 月（${limitedPlan.name}，限时开放）`}</span>
                ) : null}
              </>
            ) : summary.planCount > 0 ? (
              <span className="text-muted">暂无月付套餐</span>
            ) : (
              <NoData />
            )}
          </Fact>
          <Fact label="可选月流量">
            {range ? (
              <>
                <span className="tnum">{range.min === range.max ? formatGB(range.min) : `${formatGB(range.min)} – ${formatGB(range.max)}`}</span>
                {pendingMax ? (
                  <span className="block text-xs leading-5 text-warning/90">{`最高档按 ${pendingMax.recordedGB} GB 计（官方标注 ${pendingMax.stated} TB），${TRAFFIC_PENDING_TAG}`}</span>
                ) : null}
              </>
            ) : (
              <NoData />
            )}
          </Fact>
          <Fact label="设备">{summary.deviceLimit !== null ? <span className="tnum">{deviceLimitSummary(summary.deviceLimit, summary.plans)}</span> : <NoData />}</Fact>
          <Fact label="客户端">{platforms ?? <NoData />}</Fact>
          <Fact label="节点地区">
            {regions ? (
              <>
                {regions.map(regionLabel).join("、")}
                <span className="tnum block text-xs leading-5 text-muted">{regionCountNote(regions, summary.nodesByRegion)}</span>
              </>
            ) : (
              <NoData />
            )}
          </Fact>
          <Fact label="协议">{protocols ? protocols.join("、") : <NoData />}</Fact>
        </dl>

        <div className="mt-3 border-t border-border/60 pt-3.5">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted">数据状态</p>
          <DataStatusRow statuses={summary.statuses} compact />
        </div>

        {/* 整页的更新日期，与页头的「页面更新」相同（审计 BG-07） */}
        <p className="tnum mt-3.5 text-xs leading-5 text-muted">
          页面更新 <time dateTime={formatDate(updatedAt)}>{formatDate(updatedAt)}</time>
        </p>
      </div>

      <div className="order-3 min-w-0 space-y-4">
        <ScoreCard score={summary.score} brandName={summary.name} profileRank={summary.profileRank} />

        {promo ? (
          <div className="card border-warning/30 p-5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-text">推广信息：优惠码</h2>
              <span className="badge-warning">推广</span>
            </div>
            {/* 一句话写完：抽出的文字读作「优惠码 lw888，8 折」，优惠码与折扣之间有分隔（审计 CE-15） */}
            <p className="mt-2 text-sm leading-7 text-slate-200">
              优惠码 <code className="rounded-md bg-surface-hover px-2 py-1 font-mono text-base break-all text-sky-200">{promo.code}</code>
              {promo.discount ? `，${promo.discount}` : <span className="text-muted">，折扣幅度资料未说明</span>}
            </p>
            <ul className="mt-3 space-y-1 text-xs leading-5 text-muted">
              {promo.appliesTo ? <li>适用：{promo.appliesTo}</li> : null}
              {promo.excludes ? <li>不适用：{promo.excludes}</li> : null}
              {promo.limits ? <li>限制：{promo.limits}</li> : null}
              {promo.note ? <li>{promo.note}</li> : null}
            </ul>
            <p className="mt-3 text-xs leading-5 text-muted">
              优惠码与购买链接属于商业推广内容，不影响本站的数据与评分。
              <Link href="/disclosure/" className="link-inline ml-1">
                商业推广声明
              </Link>
            </p>
          </div>
        ) : null}

        <div className="card p-5 text-sm">
          <h2 className="text-sm font-semibold text-primary">数据透明度</h2>
          <ul className="tnum mt-3 space-y-2 text-xs leading-5 text-muted">
            <li>来源记录：{summary.sourceCount} 条</li>
            <li>已核实套餐：{summary.verifiedPlanCount} 个</li>
            <li>
              公开测速：{summary.speed.count} 条（晚高峰 {summary.speed.peakCount} 条）
            </li>
            {siteFieldTests > 0 ? <li>其他实测记录：{siteFieldTests} 份（延迟、连通性、出口 IP）</li> : null}
            {externalFieldTests > 0 ? <li>外部测速数据：{externalFieldTests} 份（本站未复测，不计入实测与评分）</li> : null}
            <li>赞助位：{summary.sponsored ? "是（已标识，不影响评分）" : "否"}</li>
            <li>推广链接：{summary.purchaseLinkType === "affiliate" ? "是（已披露）" : "无"}</li>
          </ul>
        </div>

        <p className="px-1 text-xs leading-5 text-muted">{BRAND_ICON_NOTE}</p>
      </div>
    </aside>
  );
}
