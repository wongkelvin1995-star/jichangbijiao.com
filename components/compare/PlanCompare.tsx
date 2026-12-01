"use client";

import { useMemo, useState } from "react";

import type { CompareBrand, ComparePlan } from "@/lib/compare-brand";
import { compactMoney, PLAN_SORT_LABEL, comparePlansByKind, sortBreakdowns, type PlanSort, type PriceBreakdown } from "@/lib/compare-insights";
import { NO_DATA_LABEL, VERIFICATION_LABEL, deviceLimitLabel, formatGB, speedLimitLabel, validityLabel } from "@/lib/format";
import { PLAN_KIND_HINT, isOneOffKind } from "@/lib/price-board";
import { formatCostPerGB } from "@/lib/pricing";
import type { Currency, PlanKind } from "@/lib/types";

const SORTS: PlanSort[] = ["price-asc", "price-desc", "traffic-desc", "traffic-asc"];
/** 套餐多的一侧先只显示这么多，其余折叠 */
const VISIBLE = 4;

function currencyOf(brand: CompareBrand, planId: string): Currency {
  return brand.plans.find((p) => p.id === planId)?.currency ?? "CNY";
}

function hasPlans(brand: CompareBrand): boolean {
  return brand.planCount > 0 || brand.plans.length > 0;
}

/** 缺数据的格子统一显示“暂无可核实数据” */
function Value({ text }: { text: string | null }) {
  return text === null || text === NO_DATA_LABEL ? <span className="no-data">{NO_DATA_LABEL}</span> : <>{text}</>;
}

function Row({ label, value, hint }: { label: string; value: string | null; hint?: string | null }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <dt className="text-xs leading-6 text-muted">{label}</dt>
      <dd className="min-w-0 text-sm leading-6 text-text">
        <span className="tnum break-words">
          <Value text={value} />
        </span>
        {hint ? <span className="mt-0.5 block text-xs leading-5 text-muted">{hint}</span> : null}
      </dd>
    </div>
  );
}

/** 流量按规则显示：按月重置的看每月流量，一次性的看总流量，两种规则不混用 */
function trafficRows(x: PriceBreakdown): { label: string; value: string | null }[] {
  if (x.trafficRule === "monthly_reset") {
    const rows = [{ label: "月流量", value: x.monthlyTrafficGB === null ? null : formatGB(x.monthlyTrafficGB) }];
    if (x.months !== null && x.months > 1) {
      rows.push({ label: "周期总流量", value: x.totalTrafficGB === null ? null : formatGB(x.totalTrafficGB) });
    }
    return rows;
  }
  if (x.trafficRule === "one_off_total") {
    return [{ label: "总流量", value: x.totalTrafficGB === null ? null : formatGB(x.totalTrafficGB) }];
  }
  return [{ label: "流量", value: null }];
}

/** 倍率只在套餐说明里真的写了的时候显示，取出带“倍率”的那几句 */
function rateNote(notes: string | null): string | null {
  if (!notes || !notes.includes("倍率")) return null;
  const parts = notes
    .split(/[。；;]/)
    .map((s) => s.trim())
    .filter((s) => s.includes("倍率"));
  return parts.length ? parts.join("；") : notes;
}

function PlanRowCard({ brand, item }: { brand: CompareBrand; item: PriceBreakdown }) {
  const plan: ComparePlan | undefined = brand.plans.find((p) => p.id === item.planId);
  const currency = plan?.currency ?? "CNY";
  const oneOff = isOneOffKind(item.kind);

  return (
    <li className="rounded-[var(--radius-card)] border border-border bg-bg/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 text-sm font-semibold break-words text-text">{item.planName}</p>
        {plan ? <span className="badge-neutral shrink-0">本套餐{VERIFICATION_LABEL[plan.dataStatus]}</span> : null}
      </div>
      <dl className="mt-3 space-y-1.5">
        <Row label="实际付款金额" value={`${compactMoney(item.payOnce, currency)}（一次付款）`} />
        <Row label="付款周期" value={item.months !== null && item.months > 1 ? `${item.cycleLabel}，${item.months} 个月` : item.cycleLabel} />
        {oneOff ? <Row label="有效期" value={plan ? validityLabel(plan.validityDays) : null} /> : null}
        {item.months !== null && item.months > 1 ? (
          <Row
            label="折算月均"
            value={item.monthlyEquivalent === null ? null : `${compactMoney(item.monthlyEquivalent, currency)}/月`}
            hint="折算，需一次付清"
          />
        ) : null}
        {trafficRows(item).map((row) => (
          <Row key={row.label} label={row.label} value={row.value} />
        ))}
        <Row
          label="每 GB 成本"
          value={item.costPerGB === null ? null : formatCostPerGB(item.costPerGB)}
          hint={item.costPerGBFormula}
        />
        <Row label="设备限制" value={plan ? deviceLimitLabel(plan.deviceLimit) : null} />
        <Row label="限速" value={plan ? speedLimitLabel(plan.speedLimitMbps) : null} />
        <Row label="倍率说明" value={rateNote(plan?.notes ?? null)} />
        <Row label="附加说明" value={plan?.notes ?? null} />
      </dl>
    </li>
  );
}

function BrandColumn({
  brand,
  list,
  kindLabel,
  expanded,
  onToggle,
}: {
  brand: CompareBrand;
  list: PriceBreakdown[];
  kindLabel: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const shown = expanded ? list : list.slice(0, VISIBLE);

  return (
    <div className="card min-w-0 p-5">
      <h4 className="text-base font-semibold text-text">{brand.name}</h4>
      {list.length ? (
        <>
          <p className="mt-1 text-xs text-muted">
            {kindLabel} 共 {list.length} 个套餐
          </p>
          <ul className="mt-4 space-y-3">
            {shown.map((item) => (
              <PlanRowCard key={item.planId} brand={brand} item={item} />
            ))}
          </ul>
          {list.length > VISIBLE ? (
            <button type="button" className="btn-secondary btn-sm mt-4" aria-expanded={expanded} onClick={onToggle}>
              {expanded ? `只看前 ${VISIBLE} 个套餐` : `展开全部 ${list.length} 个套餐`}
            </button>
          ) : null}
        </>
      ) : (
        <p className="mt-3 text-sm leading-6 text-muted">本站收录的套餐里没有这一类。</p>
      )}
    </div>
  );
}

function LowestSummary({ brand }: { brand: CompareBrand }) {
  const monthly = brand.lowestMonthlyPlan;
  const converted = brand.lowestMonthly;
  const monthlyFallback = hasPlans(brand) ? "没有月付套餐" : null;
  const convertedFallback = hasPlans(brand) ? "没有可折算月均的周期套餐" : null;

  const items: { label: string; value: string | null; hint?: string | null }[] = [
    {
      label: "实际月付价格",
      value: monthly ? `${compactMoney(monthly.price, currencyOf(brand, monthly.planId))}/月` : monthlyFallback,
      hint: monthly ? monthly.planName : null,
    },
    {
      label: "折算月均价格",
      value: converted ? `${compactMoney(converted.value, currencyOf(brand, converted.planId))}/月` : convertedFallback,
      hint: converted ? converted.planName : null,
    },
    {
      label: "购买周期",
      value: converted ? `${converted.billingLabel}，${converted.months} 个月` : convertedFallback,
      hint: converted && converted.months > 1 ? "需一次付清整个周期" : null,
    },
    {
      label: "一次性实际付款金额",
      value: converted ? compactMoney(converted.price, currencyOf(brand, converted.planId)) : convertedFallback,
      hint: null,
    },
  ];

  return (
    <div className="card min-w-0 p-5">
      <h4 className="text-base font-semibold text-text">{brand.name}</h4>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-xl border border-border bg-bg/40 px-3.5 py-3">
            <dt className="text-xs leading-5 text-muted">{item.label}</dt>
            <dd className="tnum mt-1 text-base leading-6 font-semibold break-words text-text">
              <Value text={item.value} />
            </dd>
            {/* 补充说明也是这一项的值，用 <dd>：<dl> 的分组里只能放 <dt> 与 <dd>（审计 UI-09） */}
            {item.hint ? <dd className="mt-1 text-xs leading-5 text-muted">{item.hint}</dd> : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * 价格比较：先并排列出两家的最低月付与折算月均，再按套餐类别分开比较。
 * 不同计费类别从不合并，长周期的折算月均始终和一次付款金额一起出现，
 * 任何套餐都不会被标成“最优”或“推荐”。
 */
export function PlanCompare({ a, b }: { a: CompareBrand; b: CompareBrand }) {
  const kinds = useMemo(() => comparePlansByKind(a, b), [a, b]);
  const [kind, setKind] = useState<PlanKind | null>(null);
  const [sort, setSort] = useState<PlanSort>("price-asc");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const current = kinds.find((k) => k.kind === kind) ?? kinds[0] ?? null;

  const sortedA = useMemo(() => (current ? sortBreakdowns(current.a, sort) : []), [current, sort]);
  const sortedB = useMemo(() => (current ? sortBreakdowns(current.b, sort) : []), [current, sort]);

  const toggle = (key: string) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div>
      <h3 className="text-lg font-semibold text-text">最低月付价格与折算月均</h3>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
        实际月付价格是按月购买时每个月要付的钱；折算月均价格由一次付款金额除以周期月数得到，购买时需要一次付清整个周期，不能按这个价格单买一个月。
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <LowestSummary brand={a} />
        <LowestSummary brand={b} />
      </div>

      <h3 className="mt-10 text-lg font-semibold text-text">按套餐类别并排比较</h3>
      {current ? (
        <>
          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div role="group" aria-label="套餐类别">
              <p className="label">套餐类别</p>
              <ul className="flex flex-wrap gap-2">
                {kinds.map((item) => {
                  const on = item.kind === current.kind;
                  return (
                    <li key={item.kind}>
                      <button type="button" className={on ? "chip-on" : "chip"} aria-pressed={on} onClick={() => setKind(item.kind)}>
                        {item.label}
                        <span className="tnum text-xs">{item.a.length + item.b.length}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="lg:w-64">
              <label htmlFor="plan-compare-sort" className="label">
                排序
              </label>
              <select
                id="plan-compare-sort"
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value as PlanSort)}
              >
                {SORTS.map((value) => (
                  <option key={value} value={value}>
                    {PLAN_SORT_LABEL[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="mt-3 text-sm leading-6 text-muted">{PLAN_KIND_HINT[current.kind]}流量缺少依据的套餐排在最后，不按 0 处理。</p>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <BrandColumn
              brand={a}
              list={sortedA}
              kindLabel={current.label}
              expanded={!!expanded[`${current.kind}-a`]}
              onToggle={() => toggle(`${current.kind}-a`)}
            />
            <BrandColumn
              brand={b}
              list={sortedB}
              kindLabel={current.label}
              expanded={!!expanded[`${current.kind}-b`]}
              onToggle={() => toggle(`${current.kind}-b`)}
            />
          </div>
        </>
      ) : (
        <p className="mt-4 text-sm leading-6 text-muted">两家都没有已收录的套餐资料，这里没有可比较的内容。</p>
      )}
    </div>
  );
}
