import type { ReactNode } from "react";

import { NO_DATA_LABEL } from "@/lib/format";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import { PLAN_STATE_LABEL, PROFILE_STATE_LABEL, SCORE_PAUSED_LABEL, SCORE_STATE_LABEL, SPEED_PAUSED_LABEL, SPEED_STATE_LABEL } from "@/lib/statuses";
import type { BrandStatuses } from "@/lib/types";

/**
 * 四种互不替代的数据状态：套餐核验、品牌资料、本站测速、综合评分。
 * 固定顺序、各自的图标与文字标签，任何一个都不代替另一个；颜色只是辅助，状态一律写成文字。
 * 无状态组件，服务端与客户端组件都可以直接使用。
 */

type Tone = "good" | "partial" | "none";

const TONE_TEXT: Record<Tone, string> = {
  good: "text-success",
  partial: "text-warning",
  none: "text-muted",
};

const TONE_BADGE: Record<Tone, string> = {
  good: "badge-success",
  partial: "badge-warning",
  none: "badge-neutral",
};

const PLAN_TONE: Record<BrandStatuses["plans"]["state"], Tone> = {
  all_verified: "good",
  partly_verified: "partial",
  none_verified: "none",
  no_plans: "none",
};
const PROFILE_TONE: Record<BrandStatuses["profile"]["state"], Tone> = { complete: "good", partial: "partial" };
const SPEED_TONE: Record<BrandStatuses["speed"]["state"], Tone> = { done: "good", in_progress: "partial", not_tested: "none" };
const SCORE_TONE: Record<BrandStatuses["score"]["state"], Tone> = { qualified: "good", not_qualified: "none" };

function Svg({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

/** 四个类别各用一个形状不同的图标：价签、文档、仪表、星标 */
const ICONS = {
  plans: (
    <>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.6" cy="7.6" r="1.1" />
    </>
  ),
  profile: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  speed: (
    <>
      <path d="M4.6 18a9 9 0 1 1 14.8 0" />
      <path d="m12 13 3.6-4.6" />
      <circle cx="12" cy="13" r="1" />
    </>
  ),
  score: <path d="m12 3.6 2.6 5.2 5.8.9-4.2 4.1 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.2-4.1 5.8-.9z" />,
} as const;

/** 状态的形状标记：对勾、半圆、空心圆，与颜色一起表示完成程度 */
function ToneMark({ tone }: { tone: Tone }) {
  return (
    <Svg size={12}>
      {tone === "good" ? (
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      ) : tone === "partial" ? (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none" />
        </>
      ) : (
        <circle cx="12" cy="12" r="8" />
      )}
    </Svg>
  );
}

interface StatusItem {
  key: keyof typeof ICONS;
  /** 类别名称，完整模式下作小标题 */
  category: string;
  tone: Tone;
  /** 状态文字 */
  label: string;
  /** 紧凑模式下跟在状态后面的计数；没有可显示的计数时为 null */
  count: string | null;
  /** 计数的含义，用作提示文字 */
  countTitle: string | null;
}

function buildItems(s: BrandStatuses): StatusItem[] {
  return [
    {
      key: "plans",
      category: "套餐核验",
      tone: PLAN_TONE[s.plans.state],
      label: PLAN_STATE_LABEL[s.plans.state],
      count: s.plans.total > 0 ? `${s.plans.verified}/${s.plans.total}` : null,
      countTitle: s.plans.total > 0 ? `已核验 ${s.plans.verified} 个，共 ${s.plans.total} 个套餐` : null,
    },
    {
      key: "profile",
      category: "品牌资料",
      tone: PROFILE_TONE[s.profile.state],
      label: PROFILE_STATE_LABEL[s.profile.state],
      count: `${s.profile.filled}/${s.profile.total} 项`,
      countTitle: `基础资料 ${s.profile.total} 项里有 ${s.profile.filled} 项有可核实的值`,
    },
    {
      key: "speed",
      category: "本站测速",
      tone: SPEED_TONE[s.speed.state],
      // 测速状态只看本站自己的记录，标签前加“本站”，不和品牌方提供的数据混淆。
      // 因站点口径没有记录时写口径，不写「尚未测试」——那读起来像是这个品牌还欠着一项。
      label: s.speed.paused ? SPEED_PAUSED_LABEL : `本站${SPEED_STATE_LABEL[s.speed.state]}`,
      count: s.speed.siteTests > 0 ? `${s.speed.siteTests} 条` : null,
      countTitle: s.speed.paused ? FIELD_TEST_POLICY.statement : s.speed.siteTests > 0 ? `本站已公开测速记录 ${s.speed.siteTests} 条` : null,
    },
    {
      key: "score",
      category: "综合评分",
      tone: SCORE_TONE[s.score.state],
      label: scorePaused(s) ? SCORE_PAUSED_LABEL : SCORE_STATE_LABEL[s.score.state],
      // 口径暂停时不显示「1/5 维度」：那又是一条看起来像欠数据的进度
      count: scorePaused(s) ? null : s.score.total > 0 ? `${s.score.sufficient}/${s.score.total} 维度` : null,
      countTitle: scorePaused(s)
        ? `${s.score.pausedDimensions} 个实测维度暂不计分，暂不计算综合分`
        : s.score.total > 0
          ? `${s.score.total} 个评分维度里有 ${s.score.sufficient} 个数据充足`
          : null,
    },
  ];
}

/** 没有综合分是因为实测口径暂停，而不是这个品牌的资料不足 */
function scorePaused(s: BrandStatuses): boolean {
  return s.score.state === "not_qualified" && s.score.pausedDimensions > 0;
}

export function DataStatusRow({ statuses, compact = false }: { statuses: BrandStatuses; compact?: boolean }) {
  const items = buildItems(statuses);

  if (compact) {
    return (
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs leading-5" aria-label="数据状态">
        {items.map((item) => (
          <li key={item.key} className="inline-flex items-center gap-1.5 whitespace-nowrap" title={item.countTitle ?? undefined}>
            <span className={TONE_TEXT[item.tone]}>
              <Svg size={14}>{ICONS[item.key]}</Svg>
            </span>
            <span className={item.tone === "none" ? "text-muted" : "text-slate-200"}>{item.label}</span>
            {item.count ? <span className="tnum text-muted">{item.count}</span> : null}
          </li>
        ))}
      </ul>
    );
  }

  const { plans, profile, speed, score } = statuses;
  const details: Record<StatusItem["key"], ReactNode> = {
    plans:
      plans.total > 0 ? (
        <p className="tnum">
          已核验 {plans.verified}/{plans.total} 个套餐
        </p>
      ) : (
        <p className="no-data">{NO_DATA_LABEL}</p>
      ),
    profile: (
      <>
        <p className="tnum">
          基础资料 {profile.filled}/{profile.total} 项有可核实的值
        </p>
        {profile.missing.length ? <p>待补：{profile.missing.join("、")}</p> : null}
      </>
    ),
    speed: (
      <>
        {speed.paused ? (
          <p>{FIELD_TEST_POLICY.statement}，这一项暂不计分</p>
        ) : (
          <>
            <p className="tnum">
              最近 {speed.windowDays} 天 {speed.recentTests}/{speed.requiredTests} 条，地区 {speed.recentRegions}/{speed.requiredRegions} 个
            </p>
            <p className="tnum">{speed.siteTests > 0 ? `本站已公开测速记录 ${speed.siteTests} 条` : "本站尚未公开这个品牌的测速记录"}</p>
          </>
        )}
        {speed.externalRecords > 0 ? (
          <p className="tnum">另有 {speed.externalRecords} 份品牌方或第三方提供的测试记录，本站未复测，不计入这一项</p>
        ) : null}
      </>
    ),
    score:
      score.total > 0 ? (
        scorePaused(statuses) ? (
          <p className="tnum">{score.pausedDimensions} 个实测维度暂不计分，综合分暂不计算，也不用其他数据顶替</p>
        ) : (
          <>
            <p className="tnum">
              {score.sufficient}/{score.total} 个评分维度数据充足
            </p>
            {statuses.score.state === "not_qualified" ? <p>数据不足时不给出综合得分</p> : null}
          </>
        )
      ) : (
        <p className="no-data">{NO_DATA_LABEL}</p>
      ),
  };

  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="数据状态">
      {items.map((item) => (
        <li key={item.key} className="rounded-xl border border-border bg-bg/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-text">
              <span className={TONE_TEXT[item.tone]}>
                <Svg size={18}>{ICONS[item.key]}</Svg>
              </span>
              {item.category}
            </p>
            <span className={TONE_BADGE[item.tone]}>
              <ToneMark tone={item.tone} />
              {item.label}
            </span>
          </div>
          <div className="mt-2.5 space-y-1 text-xs leading-5 text-muted">{details[item.key]}</div>
        </li>
      ))}
    </ul>
  );
}
