// 审计 PF-02：品牌入口只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";

import { renderInline } from "./inline-link";

/**
 * 按使用强度给的选购建议：轻度 / 中度 / 重度三块。
 *
 * 这里写的都是资料面的条件（价格、流量、设备、订阅政策），不是性能承诺。
 * 每块下面的品牌入口说明也只写具体套餐与价格流量，点进去是真实存在的品牌详情页。
 */

export interface TierPick {
  slug: string;
  name: string;
  /** 为什么把它列在这一档：必须是具体的套餐与价格流量 */
  reason: string;
}

export interface UserTier {
  id: string;
  title: string;
  /** 一句话说明这一档的人在做什么 */
  scene: string;
  /** 选购建议：讲怎么比、看哪些字段 */
  advice: string;
  picks: TierPick[];
}

export function UserTierPicks({ tiers }: { tiers: UserTier[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {tiers.map((tier, i) => (
        <li key={tier.id} className="card flex min-w-0 flex-col p-5">
          <p className="kicker-lab mb-2">{`0${i + 1} · ${tier.id.toUpperCase()}`}</p>
          <h4 className="text-lg font-semibold text-text">{tier.title}</h4>
          <p className="mt-1 text-xs leading-5 text-muted">{tier.scene}</p>
          <p className="mt-3 flex-1 text-sm leading-7 text-slate-300">{renderInline(tier.advice)}</p>

          {tier.picks.length ? (
            <div className="mt-4 border-t border-border/70 pt-3">
              <p className="text-xs font-semibold tracking-wide text-muted">可以先看这几家</p>
              <ul className="mt-2 grid gap-2">
                {tier.picks.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/brands/${p.slug}/`}
                      className="group flex items-start justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-surface-hover/70"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-text group-hover:text-primary">{p.name}</span>
                        <span className="block text-xs leading-5 text-muted">{p.reason}</span>
                      </span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-muted group-hover:text-primary"
                      >
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
