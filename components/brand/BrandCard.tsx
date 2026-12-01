import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import type { ExplorerBrand } from "@/lib/explorer-view";
import { CLIENT_PLATFORM_LABEL, deviceLimitLabel, formatGB, formatMoney, NO_DATA_LABEL } from "@/lib/format";
import { PLAN_KIND_LABEL } from "@/lib/price-board";
import { regionLabel } from "@/lib/regions";
import type { Currency } from "@/lib/types";

import { CompareToggle } from "../compare/CompareToggle";
import { ExampleBadge, SponsoredBadge } from "../ui/StatusBadge";
import { BrandCardNotes } from "./BrandCardNotes";
import { BrandIcon } from "./BrandIcon";
import { DataStatusRow } from "./DataStatusRow";

/** 卡片上最多列出几个节点地区，其余用“等 N 个地区”概括 */
const REGION_PREVIEW = 5;
/** 主要特点最多显示几条 */
const HIGHLIGHT_MAX = 4;
/**
 * 卡片延后渲染（globals.css 的 .cv-card，审计 PF-03）前的占位高度：按卡片在手机上大约 850–950px 估的。
 * 只影响第一次渲染之前的占位；渲染过一次后浏览器改用记住的真实高度
 */
const CARD_DEFER_STYLE = { "--cv-card-h": "900px" } as CSSProperties;

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

/** 价格：整数不带小数位（¥20），有小数时保留两位（¥19.90） */
function price(value: number, currency: Currency): string {
  return formatMoney(value, currency, Number.isInteger(value) ? 0 : 2);
}

function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm leading-6 break-words text-text">{children}</dd>
    </div>
  );
}

function BlockLabel({ children }: { children: ReactNode }) {
  return <p className="text-xs font-semibold tracking-wide text-muted">{children}</p>;
}

/**
 * 品牌卡片：定位、关键资料、主要特点、套餐摘要、四种数据状态与三个入口。
 * 所有数字都来自品牌资料（ExplorerBrand，是 BrandSummary 的结构子集，完整的 BrandSummary 也能传入）；缺失的项目显示“暂无可核实数据”。
 * 不用 hooks，服务端页面与客户端的品牌筛选器都可以渲染它（“比较套餐”按钮是单独的客户端组件）。
 * 卡片带 .cv-card：离视口较远时跳过排版与绘制，HTML 里的文字和链接不变。
 *
 * @param rank 当前排序下的名次；只在按某项指标排序时传入
 * @param matchedPlans 符合当前套餐条件的套餐数；只在有套餐层面的筛选条件时传入
 */
export function BrandCard({ brand, rank = null, matchedPlans = null }: { brand: ExplorerBrand; rank?: number | null; matchedPlans?: number | null }) {
  const href = `/brands/${brand.slug}/`;
  const monthly = brand.lowestMonthlyPlan;
  const currencyOf = (planId: string): Currency => brand.plans.find((p) => p.id === planId)?.currency ?? "CNY";
  const range = brand.monthlyTrafficRange;
  const platforms = brand.clientPlatforms?.length ? brand.clientPlatforms.map((p) => CLIENT_PLATFORM_LABEL[p]).join("、") : null;
  const regions = brand.regions?.length ? brand.regions : null;
  const line = brand.card?.line || (brand.lineTypes?.length ? brand.lineTypes.join("、") : null);
  const highlights = brand.highlights.slice(0, HIGHLIGHT_MAX);
  const externalRecords = brand.statuses.speed.externalRecords;

  return (
    <li className="cv-card card card-hover flex h-full min-w-0 flex-col p-5" style={CARD_DEFER_STYLE}>
      {/* 1. 标题 */}
      <div className="flex items-start gap-3.5">
        <BrandIcon name={brand.name} icon={brand.icon} size={52} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-7 font-semibold break-words">
            <Link href={href} prefetch={false} className="text-text hover:text-primary">
              {brand.name}
            </Link>
          </h3>
          {brand.nameEn ? <p className="truncate text-sm text-muted">{brand.nameEn}</p> : null}
        </div>
        {typeof rank === "number" || brand.isExample || brand.sponsored ? (
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            {typeof rank === "number" ? (
              <span className="badge-primary tnum">
                <span className="sr-only">当前排序第 {rank} 位</span>
                <span aria-hidden="true">#{rank}</span>
              </span>
            ) : null}
            {brand.isExample ? <ExampleBadge /> : null}
            {brand.sponsored ? <SponsoredBadge /> : null}
          </div>
        ) : null}
      </div>

      {/* 2. 品牌定位 */}
      <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-200">{brand.summary}</p>
      {brand.positioning ? (
        <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted" title={brand.positioning}>
          <span className="font-semibold">品牌自述：</span>
          {brand.positioning}
        </p>
      ) : null}

      {/* 3. 关键资料 */}
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-border/60 pt-4">
        <Fact label="最低月付">
          {monthly ? (
            <>
              <span className="tnum text-lg font-bold text-text">{price(monthly.price, currencyOf(monthly.planId))}</span>
              <span className="text-xs text-muted">/月</span>
              <span className="block text-xs leading-5 text-muted">
                {monthly.planName}
                {" · "}
                {monthly.trafficGB !== null ? <span className="tnum">{formatGB(monthly.trafficGB)}</span> : <span className="no-data">流量{NO_DATA_LABEL}</span>}
              </span>
            </>
          ) : brand.planCount > 0 ? (
            <>
              <span className="text-muted">暂无月付套餐</span>
              {brand.lowestMonthly ? (
                <span className="tnum block text-xs leading-5 text-muted">
                  折算月均最低 {price(brand.lowestMonthly.value, currencyOf(brand.lowestMonthly.planId))}（按{brand.lowestMonthly.billingLabel}一次付{" "}
                  {price(brand.lowestMonthly.price, currencyOf(brand.lowestMonthly.planId))}）
                </span>
              ) : null}
            </>
          ) : (
            <NoData />
          )}
        </Fact>
        <Fact label="可选月流量">
          {range ? (
            <span className="tnum font-semibold">{range.min === range.max ? formatGB(range.min) : `${formatGB(range.min)} – ${formatGB(range.max)}`}</span>
          ) : (
            <NoData />
          )}
        </Fact>
        <Fact label="同时连接设备">
          {brand.deviceLimit !== null ? <span className="tnum">{deviceLimitLabel(brand.deviceLimit)}</span> : <NoData />}
        </Fact>
        <Fact label="支持客户端">{platforms ?? <NoData />}</Fact>
        <Fact label="节点地区" wide>
          {regions ? (
            <>
              {regions.slice(0, REGION_PREVIEW).map(regionLabel).join("、")}
              {regions.length > REGION_PREVIEW ? <span className="tnum text-muted"> 等 {regions.length} 个地区</span> : null}
            </>
          ) : (
            <NoData />
          )}
        </Fact>
        <Fact label="线路" wide>
          {line ? <span className="line-clamp-2">{line}</span> : <NoData />}
        </Fact>
      </dl>

      {/* 4. 主要特点 */}
      {highlights.length ? (
        <div className="mt-4 border-t border-border/60 pt-4">
          <BlockLabel>主要特点</BlockLabel>
          <ul className="mt-2 space-y-1.5 text-sm leading-6 text-slate-200">
            {highlights.map((h) => (
              <li key={h} className="flex gap-2">
                <span aria-hidden="true" className="dot mt-2.5 bg-accent" />
                <span className="min-w-0">{h}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : brand.card?.advantage ? (
        <div className="mt-4 border-t border-border/60 pt-4">
          <BlockLabel>主要特点</BlockLabel>
          <p className="mt-2 text-sm leading-6 text-slate-200">{brand.card.advantage}</p>
        </div>
      ) : null}

      {/* 5. 套餐摘要 */}
      <div className="mt-4 border-t border-border/60 pt-4">
        <BlockLabel>套餐摘要</BlockLabel>
        {brand.planCount > 0 ? (
          <>
            <p className="tnum mt-2 text-sm text-text">
              {brand.planCount} 个套餐，已核验 {brand.verifiedPlanCount} 个
            </p>
            {brand.planKinds.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="套餐类型">
                {brand.planKinds.map((k) => (
                  <li key={k} className="badge-neutral">
                    {PLAN_KIND_LABEL[k]}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="no-data mt-2 text-sm">{NO_DATA_LABEL}</p>
        )}
        {typeof matchedPlans === "number" ? (
          <p className="tnum mt-2 text-xs font-medium text-accent">符合当前条件的套餐 {matchedPlans} 个</p>
        ) : null}
      </div>

      {/* 6. 数据完整度 */}
      <div className="mt-4 border-t border-border/60 pt-4">
        <BlockLabel>数据完整度</BlockLabel>
        <div className="mt-2">
          <DataStatusRow statuses={brand.statuses} compact />
        </div>
        {externalRecords > 0 ? (
          <p className="tnum mt-2 text-xs leading-5 text-muted">另有 {externalRecords} 份品牌方或第三方提供的测试记录，本站未复测</p>
        ) : null}
      </div>

      {/* 7. 四行说明，默认收起 */}
      {brand.card ? (
        <details className="group mt-4 rounded-xl border border-border/70 bg-bg/40">
          <summary className="flex min-h-9 items-center justify-between gap-3 px-3.5 py-2 text-xs font-semibold text-muted hover:text-text">
            线路 · 使用 · 注意
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0 transition-transform duration-200 group-open:rotate-180"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="px-3.5 pb-3.5 [&>dl]:mt-0">
            <BrandCardNotes card={brand.card} />
          </div>
        </details>
      ) : null}

      {/* 8. 更新日期与入口 */}
      <div className="mt-auto pt-5">
        <p className="tnum text-xs text-muted">更新 {brand.updatedAt}</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {/* 两个按钮补上品牌名（sr-only），读屏软件的链接列表分得清是哪一家（审计 KW-09） */}
          <Link href={href} prefetch={false} className="btn-secondary btn-sm border-primary/45 text-primary">
            查看品牌档案<span className="sr-only">：{brand.name}</span>
          </Link>
          <CompareToggle slug={brand.slug} name={brand.name} />
          {brand.review ? (
            <Link href={`${href}#review`} prefetch={false} className="btn-ghost btn-sm">
              阅读深度评测<span className="sr-only">：{brand.name}</span>
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}
