import type { ReactNode } from "react";

import {
  COMPAT_MAX_AGE_DAYS,
  COMPAT_SCENARIOS,
  COMPAT_STATE_LABEL,
  type CompatCell,
  type CompatEvidence,
  type CompatRow,
  type CompatScenario,
  type CompatScenarioId,
  type CompatState,
} from "@/lib/compat";
import { TEST_CONDUCTOR_LABEL } from "@/lib/format";
import type { TestConductor } from "@/lib/types";

export const COMPAT_CATEGORY_LABEL: Record<CompatScenario["category"], string> = {
  ai: "AI 工具",
  streaming: "流媒体",
};

export interface CompatScenarioGroup {
  category: CompatScenario["category"];
  scenarios: CompatScenario[];
}

/** 按 COMPAT_SCENARIOS 的顺序，把相邻的同类场景归到一组：矩阵的表头分组与品牌页的小标题都用它 */
export const COMPAT_SCENARIO_GROUPS: CompatScenarioGroup[] = COMPAT_SCENARIOS.reduce<CompatScenarioGroup[]>((groups, scenario) => {
  const last = groups[groups.length - 1];
  if (last && last.category === scenario.category) last.scenarios.push(scenario);
  else groups.push({ category: scenario.category, scenarios: [scenario] });
  return groups;
}, []);

/** 行里缺这个场景的格子时按未测试显示：没有检测记录就是未测试，不补任何数据 */
export function compatCellOf(row: CompatRow, id: CompatScenarioId): CompatCell {
  return row.cells.find((c) => c.scenario === id) ?? { scenario: id, state: "untested", site: null, external: null, claimed: false, note: null };
}

/** 外部检测数据那一行的开头：按提供方区分，品牌方与第三方不混称 */
export const COMPAT_EXTERNAL_LABEL: Record<TestConductor, string> = {
  site: "本站检测",
  brand: "品牌方数据",
  third_party: "第三方数据",
};

const BADGE_BASE = "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

const STATE_CLASS: Record<CompatState, string> = {
  verified_ok: "border-success/30 bg-success/10 text-success",
  verified_fail: "border-danger/30 bg-danger/10 text-danger",
  untested: "border-dashed border-border text-muted",
};

/** 图例里用到、但矩阵中一项都没有的状态：不上色，避免页面上出现并不存在的“已验证” */
const SUBDUED_CLASS = "border-border bg-surface-hover/40 text-muted";

function StateIcon({ state }: { state: CompatState }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3 w-3 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {state === "verified_ok" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : null}
      {state === "verified_fail" ? <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /> : null}
      {state === "untested" ? <circle cx="12" cy="12" r="8" strokeWidth="2" strokeDasharray="3.2 3.6" /> : null}
    </svg>
  );
}

/**
 * 状态标记：图标与文字同时出现，颜色不是唯一的区分方式。
 * subdued 只给图例用：这个状态在当前矩阵里一项都没有时，用中性色显示。
 */
export function CompatStateBadge({ state, subdued = false }: { state: CompatState; subdued?: boolean }) {
  return (
    <span className={`${BADGE_BASE} ${subdued ? SUBDUED_CLASS : STATE_CLASS[state]}`}>
      <StateIcon state={state} />
      {COMPAT_STATE_LABEL[state]}
    </span>
  );
}

/** 外部检测数据行的样式：警示色加左侧竖线，与状态标记明显不同。披露信息，字号不小于 12px（审计 UI-04） */
export const COMPAT_EXTERNAL_LINE_CLASS = "tnum border-l-2 border-warning/60 pl-1.5 text-xs leading-4 text-warning";

/** 品牌自述小标签的样式。披露信息，字号不小于 12px（审计 UI-04） */
export const COMPAT_CLAIM_TAG_CLASS = "inline-flex rounded border border-border px-1 text-xs leading-4 font-medium text-muted";

/** 解锁检测显示“解锁节点数/检测节点数”；连通性检测只有能否打开，不写成节点数 */
function evidenceResult(evidence: CompatEvidence, unit: string): string {
  if (evidence.kind === "node_unlock") return `${evidence.ok}/${evidence.total} ${unit}`;
  return evidence.ok > 0 ? "可以打开" : "无法打开";
}

/** 规则说明：矩阵与品牌页用同一句话，天数读自 COMPAT_MAX_AGE_DAYS */
export function CompatRule({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs leading-6 text-muted ${className}`}>
      只有本站自己完成的检测才会改变状态；品牌方提供的检测结果和品牌自述只作参考，不代表本站验证通过；本站检测超过{" "}
      <span className="tnum">{COMPAT_MAX_AGE_DAYS}</span> 天需要重新检测。
    </p>
  );
}

/**
 * 一格的外观：状态标记怎么画，各行文字用哪些 class。
 * 品牌页的卡片用下面的默认外观（全是 Tailwind 工具类，这个文件不引入任何 CSS）；
 * 排行榜页的矩阵换成自己 CSS Module 里的短 class，看起来与默认外观一样（见 CompatMatrix.tsx）。
 */
export interface CompatCellSkin {
  badge: (state: CompatState) => ReactNode;
  /** 本站检测那一行 */
  site: string;
  /** 品牌方 / 第三方数据那一行 */
  ext: string;
  /** 「品牌自述」小标签 */
  claim: string;
  /** 行内两段文字各自不换行；矩阵在自己的 CSS 里写了，可以不传 */
  nowrap?: string;
}

/** 品牌页卡片的默认外观；本站检测那一行同样是披露信息，字号不小于 12px（审计 UI-04） */
export const COMPAT_CELL_SKIN: CompatCellSkin = {
  badge: (state) => <CompatStateBadge state={state} />,
  site: "tnum text-xs leading-4 text-muted",
  ext: COMPAT_EXTERNAL_LINE_CLASS,
  claim: COMPAT_CLAIM_TAG_CLASS,
  nowrap: "whitespace-nowrap",
};

/**
 * 一格里的内容，不带外层包裹（矩阵直接放进 <td>，品牌页由 CompatCellView 包一层）。
 *  - 状态只来自本站检测；
 *  - 外部检测数据单独一行，警示色，不参与状态；读屏另有一句提供方标注（如「品牌方提供 · 本站未复测」）和「未计入状态」；
 *  - 品牌自述是一个灰色小标签；
 *  - 备注：默认提示到表下查看（noteHref 给出时是页内链接），showNote 为 true 时直接显示全文。
 * 文字用模板字符串拼好再输出，HTML 里不会多出 <!-- --> 分隔。
 */
export function CompatCellParts({
  cell,
  showNote = false,
  noteHref,
  skin = COMPAT_CELL_SKIN,
}: {
  cell: CompatCell;
  showNote?: boolean;
  noteHref?: string;
  skin?: CompatCellSkin;
}) {
  const { site, external, note } = cell;
  // 外部检测只能说明能否访问、说明不了这个场景时（YouTube 4K），外部数据那一行写明检测的是什么、还差什么（审计 CD-06）
  const ext = COMPAT_SCENARIOS.find((s) => s.id === cell.scenario)?.externalLabel ?? null;
  return (
    <>
      {skin.badge(cell.state)}
      {site ? (
        <p className={skin.site}>
          <span className={skin.nowrap}>{`本站检测 ${site.testedAt.slice(0, 10)}`}</span>{" "}
          <span className={skin.nowrap}>{evidenceResult(site, "个节点")}</span>
        </p>
      ) : null}
      {external ? (
        <p className={skin.ext} title={TEST_CONDUCTOR_LABEL[external.conductedBy]}>
          {ext ? (
            // 多出的说明拆成几段各自不换行的短段：排行榜矩阵的格子很窄，整句不换行会压到旁边一列；抽出的文字不变
            <>
              <span className={skin.nowrap}>{COMPAT_EXTERNAL_LABEL[external.conductedBy]}</span>{" "}
              <span className={skin.nowrap}>{ext.service}</span>{" "}
              <span className={skin.nowrap}>{evidenceResult(external, "节点")}</span>
            </>
          ) : (
            <span className={skin.nowrap}>{`${COMPAT_EXTERNAL_LABEL[external.conductedBy]} ${evidenceResult(external, "节点")}`}</span>
          )}{" "}
          <span className={skin.nowrap}>{`· ${external.testedAt.slice(0, 10)}`}</span>
          {ext ? <span className={skin.nowrap}>{`（${ext.caveat}）`}</span> : null}
          <span className="sr-only">{`，${TEST_CONDUCTOR_LABEL[external.conductedBy]}，未计入状态`}</span>
        </p>
      ) : null}
      {cell.claimed ? <span className={skin.claim}>品牌自述</span> : null}
      {note ? (
        showNote ? (
          <p className="text-xs leading-5 text-muted">{note}</p>
        ) : noteHref ? (
          <a href={noteHref} className="text-xs leading-4 text-muted underline decoration-dotted underline-offset-2 hover:text-text">
            见表下备注
          </a>
        ) : (
          <span className="text-xs leading-4 text-muted">见表下备注</span>
        )
      ) : null}
    </>
  );
}

/**
 * 一格（品牌页的单个场景卡片用）：CompatCellParts 加一层竖排、左对齐的包裹，外观用默认的 Tailwind 工具类。
 * 备注没有直接显示时放在包裹的 title 里。
 */
export function CompatCellView({ cell, showNote = false, noteHref }: { cell: CompatCell; showNote?: boolean; noteHref?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5" title={!showNote && cell.note ? cell.note : undefined}>
      <CompatCellParts cell={cell} showNote={showNote} noteHref={noteHref} />
    </div>
  );
}
