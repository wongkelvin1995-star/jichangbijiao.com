import { PricingTable } from "@/components/home/PricingTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatMoney, NO_DATA_LABEL } from "@/lib/format";
import { isOneOffKind, PLAN_KIND_LABEL, PLAN_KIND_ORDER } from "@/lib/price-board";
import { BRAND_PLAN_ROWS } from "@/lib/pricing-table";
import { isLimitedTimePlan } from "@/lib/profile-ranking";
import type { Currency, PlanKind } from "@/lib/types";
import type { PlanView } from "@/lib/view-models";

/** 价格：整数不带小数位（¥20），有小数时保留两位（¥19.90） */
function price(value: number, currency: Currency): string {
  return formatMoney(value, currency, Number.isInteger(value) ? 0 : 2);
}

interface KindSummary {
  kind: PlanKind;
  count: number;
  /** 每个币种里实际付款最低的套餐（不同币种不互相比较） */
  lowest: PlanView[];
}

/** 按套餐类别汇总：数量与实际付款最低的套餐。只统计传入的套餐，不补任何数字 */
function summarizeByKind(plans: PlanView[]): KindSummary[] {
  return PLAN_KIND_ORDER.flatMap((kind) => {
    const list = plans.filter((p) => p.kind === kind);
    if (!list.length) return [];
    const byCurrency = new Map<Currency, PlanView>();
    for (const p of list) {
      const best = byCurrency.get(p.currency);
      if (!best || p.price < best.price) byCurrency.set(p.currency, p);
    }
    return [{ kind, count: list.length, lowest: [...byCurrency.values()] }];
  });
}

/**
 * 品牌页“完整套餐与价格”的数据区块：先按套餐类别给出一份摘要（数量、最低实际付款、折算月价），
 * 再接完整的套餐表（PricingTable，可筛选、可切换卡片视图）。
 * 实际付款与折算月价分开写：折算月价只是换算值；一次性套餐没有月均价，写“不适用”，不写 0。
 */
export function PlanTables({ plans }: { plans: PlanView[] }) {
  const kinds = summarizeByKind(plans);

  return (
    <div className="min-w-0 space-y-6">
      {kinds.length ? (
        <div>
          <h3 className="text-base font-semibold">按套餐类别汇总</h3>
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {kinds.map(({ kind, count, lowest }) => (
              <li key={kind} className="min-w-0 rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-text">{PLAN_KIND_LABEL[kind]}</h4>
                  <span className="badge-neutral tnum">{count} 个套餐</span>
                </div>
                {lowest.map((p) => (
                  <dl key={p.id} className="mt-3 space-y-2.5 border-t border-border/60 pt-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted">最低实际付款</dt>
                      <dd className="mt-0.5 leading-6">
                        <span className="tnum text-lg font-bold text-text">{price(p.price, p.currency)}</span>
                        {/* 最低的一档是限时开放档时照实标出（审计 CE-07） */}
                        <span className="ml-1.5 text-xs text-muted">{`${p.name} · ${p.billingLabel}${isLimitedTimePlan(p) ? " · 限时开放" : ""}`}</span>
                        {p.dataStatus !== "verified" ? (
                          <span className="ml-1.5 inline-block align-middle">
                            <StatusBadge status={p.dataStatus} />
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">
                        折算月价<span className="ml-1 text-warning/90">换算值</span>
                      </dt>
                      <dd className="mt-0.5 leading-6">
                        {isOneOffKind(kind) ? (
                          <span className="text-muted">不适用，一次性套餐没有月均价</span>
                        ) : p.monthlyEquivalent !== null ? (
                          <>
                            <span className="tnum font-semibold text-text">{price(p.monthlyEquivalent, p.currency)}</span>
                            <span className="text-xs text-muted">
                              {kind === "monthly" ? " / 月，按月付款，无需换算" : ` / 月，由一次付 ${price(p.price, p.currency)} 换算`}
                            </span>
                          </>
                        ) : (
                          <span className="no-data">{NO_DATA_LABEL}</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                ))}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-5 text-muted">
            折算月价是把一次付清的金额平摊到每个月得到的换算值，购买时仍按“最低实际付款”一次付清。不同类别的套餐不放在一起比较高低。
          </p>
        </div>
      ) : null}

      <div className="min-w-0">
        <h3 className="text-base font-semibold">全部套餐</h3>
        <div className="mt-3">
          {/* 手机默认是卡片；套餐多于 12 个时卡片先显示 10 个，其余点「再显示 / 显示全部」。表格排版始终显示全部套餐，横滑提示由价格表自己按需显示。
              brandLinks={false}：表里全是本品牌的套餐，每行都链接回本页只会产生几十个自链接（审计 CD-15） */}
          <PricingTable plans={plans} showBrandFilter={false} initialRows={BRAND_PLAN_ROWS.initial} revealThreshold={BRAND_PLAN_ROWS.threshold} brandLinks={false} />
        </div>
      </div>
    </div>
  );
}
