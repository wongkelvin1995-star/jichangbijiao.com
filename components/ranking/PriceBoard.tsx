"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatGB, formatMoney, NO_DATA_LABEL, validityLabel } from "@/lib/format";
import {
  availablePriceSorts,
  countPlansByKind,
  isOneOffKind,
  PLAN_KIND_HINT,
  PLAN_KIND_LABEL,
  PLAN_KIND_ORDER,
  PRICE_SORT_LABEL,
  rankPlans,
  type PriceSort,
} from "@/lib/price-board";
import { decodePriceBoard, type PriceBoardData, type PriceBoardPlan } from "@/lib/price-board-view";
import { formatCostPerGB } from "@/lib/pricing";
import type { PlanKind } from "@/lib/types";

/** 默认先显示多少行，其余由“展开全部”打开 */
const PREVIEW_ROWS = 10;
/** 表格列数，给跨列的说明行用 */
const COLUMN_COUNT = 8;

/** 计费周期：周期套餐写清几个月，一次性套餐写有效期，避免把“年付”读成每月的价格 */
function cycleText(p: PriceBoardPlan): string {
  if (p.months !== null) return `${p.billingLabel} · ${p.months} 个月`;
  if (p.validityDays !== null) return `${p.billingLabel} · ${validityLabel(p.validityDays)}`;
  return p.billingLabel;
}

function cycleBadgeClass(p: PriceBoardPlan): string {
  if (p.kind === "monthly") return "badge-primary";
  if (isOneOffKind(p.kind)) return "badge-secondary";
  return "badge-neutral";
}

/** 流量：一次性套餐看总量，周期套餐看每月流量，两种口径分别写明 */
function TrafficCell({ plan }: { plan: PriceBoardPlan }) {
  const oneOff = isOneOffKind(plan.kind);
  const value = oneOff ? plan.totalTrafficGB : plan.monthlyTrafficGB;
  if (value === null) return <span className="no-data">{NO_DATA_LABEL}</span>;
  return (
    <span className="tnum whitespace-nowrap">
      {oneOff ? "总量 " : "每月 "}
      {formatGB(value)}
    </span>
  );
}

/** 折算月价：一次性套餐没有这个口径，写“不适用”，不写 0，也不参与排序 */
function MonthlyCell({ plan }: { plan: PriceBoardPlan }) {
  if (isOneOffKind(plan.kind)) return <span className="no-data">不适用</span>;
  if (plan.monthlyEquivalent === null) return <span className="no-data">{NO_DATA_LABEL}</span>;
  return (
    <>
      <span className="tnum">{formatMoney(plan.monthlyEquivalent, plan.currency)}</span>
      {plan.months !== null ? <span className="tnum block text-xs font-normal text-muted">按 {plan.months} 个月换算</span> : null}
    </>
  );
}

function PlanRow({ plan, rank }: { plan: PriceBoardPlan; rank: number | null }) {
  return (
    <tr>
      <td className="num tnum font-bold">{rank !== null ? rank : <span className="no-data text-xs font-normal">未排序</span>}</td>
      <td>
        <Link href={`/brands/${plan.brandSlug}/`} prefetch={false} className="font-semibold text-text hover:text-primary">
          {plan.brandName}
        </Link>
        <div className="text-xs text-muted" title={plan.notes ?? undefined}>
          {plan.name}
        </div>
      </td>
      <td className="num tnum font-semibold">{formatMoney(plan.price, plan.currency)}</td>
      <td>
        <span className={cycleBadgeClass(plan)}>{cycleText(plan)}</span>
      </td>
      <td>
        <TrafficCell plan={plan} />
      </td>
      <td className="num">
        <MonthlyCell plan={plan} />
      </td>
      <td className="num tnum">{plan.costPerGB !== null ? formatCostPerGB(plan.costPerGB) : <span className="no-data">{NO_DATA_LABEL}</span>}</td>
      <td>
        <StatusBadge status={plan.dataStatus} />
        {plan.verifiedAt ? <div className="tnum mt-1 text-xs text-muted">{plan.verifiedAt}</div> : null}
      </td>
    </tr>
  );
}

/**
 * 套餐价格排行榜：每个计费类别各自一个排名，不同类别不混排。
 * 首次渲染（含服务端 HTML）就是“月付”类别按实际付款金额从低到高的排名。
 * 排序用的数值缺失的套餐排在已排名的套餐之后、不给名次，缺失值不当成 0。
 * 数据是服务端编码的紧凑载荷（lib/price-board-view.ts），这里解码一次；数值都是服务端算好的原值。
 */
export function PriceBoard({ data }: { data: PriceBoardData }) {
  const uid = useId();
  const plans = useMemo(() => decodePriceBoard(data), [data]);
  const tableId = `${uid}-table`;
  const [kind, setKind] = useState<PlanKind>("monthly");
  const [sort, setSort] = useState<PriceSort>("price-asc");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // 数据里完全没有的类别用来决定选择片是否禁用；“只看已核验”之后的数量用来显示在选择片上
  const totalCounts = useMemo(() => countPlansByKind(plans), [plans]);
  const pool = useMemo(() => (verifiedOnly ? plans.filter((p) => p.dataStatus === "verified") : plans), [plans, verifiedOnly]);
  const counts = useMemo(() => countPlansByKind(pool), [pool]);

  const sorts = availablePriceSorts(kind);
  // 换类别后原来的排序方式可能不适用（一次性类别没有折算月价），这时回到实际付款金额
  const activeSort: PriceSort = sorts.includes(sort) ? sort : "price-asc";
  const { ranked, unranked } = useMemo(() => rankPlans(pool, kind, activeSort), [pool, kind, activeSort]);

  const shownRanked = expanded ? ranked : ranked.slice(0, PREVIEW_ROWS);
  const shownUnranked = expanded ? unranked : unranked.slice(0, PREVIEW_ROWS);
  const hidden = ranked.length - shownRanked.length + (unranked.length - shownUnranked.length);
  const total = ranked.length + unranked.length;

  function pickKind(next: PlanKind) {
    setKind(next);
    setExpanded(false);
    if (!availablePriceSorts(next).includes(sort)) setSort("price-asc");
  }

  return (
    <div className="mt-6">
      <ul className="scroll-x flex gap-2 pb-1" aria-label="套餐计费类别">
        {PLAN_KIND_ORDER.map((k) => {
          const active = k === kind;
          return (
            <li key={k} className="shrink-0">
              <button
                type="button"
                className={active ? "chip-on" : "chip"}
                aria-pressed={active}
                // 数据里一条也没有的类别不能点；当前选中的类别始终可点，便于看到它的空状态说明
                disabled={totalCounts[k] === 0 && !active}
                onClick={() => pickKind(k)}
              >
                {PLAN_KIND_LABEL[k]}
                <span className="tnum text-xs opacity-80">{counts[k]}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="min-w-0">
            <label className="label" htmlFor={`${uid}-sort`}>
              排序方式
            </label>
            <select id={`${uid}-sort`} className="select w-auto" value={activeSort} onChange={(e) => setSort(e.target.value as PriceSort)}>
              {sorts.map((s) => (
                <option key={s} value={s}>
                  {PRICE_SORT_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-9 items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#36C5F0]"
              checked={verifiedOnly}
              onChange={(e) => {
                setVerifiedOnly(e.target.checked);
                setExpanded(false);
              }}
            />
            只看已核验
          </label>
        </div>
        <p className="text-xs leading-5 text-muted" aria-live="polite">
          {PLAN_KIND_LABEL[kind]}共 <span className="tnum text-text">{total}</span> 个套餐 · {PLAN_KIND_HINT[kind]}
        </p>
      </div>

      {total === 0 ? (
        <div className="card mt-4 p-5">
          <p className="text-sm font-semibold text-text">
            {verifiedOnly ? `当前没有已核验的${PLAN_KIND_LABEL[kind]}套餐` : `当前没有收录${PLAN_KIND_LABEL[kind]}套餐`}
          </p>
          <p className="mt-2 text-sm leading-6 text-muted">
            {verifiedOnly
              ? "取消“只看已核验”可以看到仍在核验中的套餐，它们会带上核验状态。"
              : "这个类别的套餐还没有收录。拿到官方资料并核对后会补上，不会先用估算的价格占位。"}
          </p>
        </div>
      ) : (
        <>
          <div className="table-wrap mt-4" id={tableId}>
            <table className="data-table">
              <caption className="sr-only">
                {PLAN_KIND_LABEL[kind]}套餐价格排行，按{PRICE_SORT_LABEL[activeSort]}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="num">
                    名次
                  </th>
                  <th scope="col">品牌 / 套餐</th>
                  <th scope="col" className="num">
                    实际付款金额
                  </th>
                  <th scope="col">计费周期</th>
                  <th scope="col">流量</th>
                  <th scope="col" className="num">
                    折算月价
                  </th>
                  <th scope="col" className="num">
                    每 GB 成本
                  </th>
                  <th scope="col">核验状态</th>
                </tr>
              </thead>
              <tbody>
                {shownRanked.map((row) => (
                  <PlanRow key={row.plan.key} plan={row.plan} rank={row.rank} />
                ))}
                {shownUnranked.length ? (
                  <tr>
                    <td colSpan={COLUMN_COUNT} className="bg-bg/40 text-xs leading-5 text-muted">
                      以下套餐没有这项数据，未参与排序
                    </td>
                  </tr>
                ) : null}
                {shownUnranked.map((plan) => (
                  <PlanRow key={plan.key} plan={plan} rank={null} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted md:hidden">可左右滑动查看全部列</p>

          {hidden > 0 || expanded ? (
            <div className="mt-4">
              <button type="button" className="btn-secondary btn-sm" aria-expanded={expanded} aria-controls={tableId} onClick={() => setExpanded(!expanded)}>
                {expanded ? `只看前 ${PREVIEW_ROWS} 个` : `展开全部 ${total} 个套餐`}
              </button>
            </div>
          ) : null}
        </>
      )}

      <p className="mt-5 text-sm">
        <Link href="/pricing/" prefetch={false} className="link-inline">
          查看完整价格总表
        </Link>
      </p>
    </div>
  );
}
