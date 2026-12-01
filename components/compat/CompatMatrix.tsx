import Link from "next/link";

import {
  COMPAT_MAX_AGE_DAYS,
  COMPAT_SCENARIOS,
  COMPAT_STATE_LABEL,
  summarizeCompat,
  type CompatRow,
  type CompatScenarioId,
  type CompatState,
} from "@/lib/compat";
import { NO_DATA_LABEL } from "@/lib/format";

import styles from "./compat-matrix.module.css";
import {
  COMPAT_CATEGORY_LABEL,
  COMPAT_CLAIM_TAG_CLASS,
  COMPAT_EXTERNAL_LINE_CLASS,
  COMPAT_SCENARIO_GROUPS,
  compatCellOf as cellOf,
  CompatCellParts,
  CompatRule,
  CompatStateBadge,
  type CompatCellSkin,
} from "./CompatCellView";
import { CompatEvidenceList } from "./CompatEvidenceList";

/** 精简模式下直接显示的行数，其余收进 <details> */
const COMPACT_ROWS = 8;
/** 精简模式、完整模式下直接显示的检测记录条数，其余收进 <details> */
const COMPACT_EVIDENCE = 3;
const FULL_EVIDENCE = 9;

const GROUP_START = new Set<CompatScenarioId>(COMPAT_SCENARIO_GROUPS.map((g) => g.scenarios[0].id));

const STATE_STYLE: Record<CompatState, string> = {
  verified_ok: styles.ok,
  verified_fail: styles.fail,
  untested: styles.untested,
};

/**
 * 矩阵格子的外观：和品牌页同一套内容（CompatCellParts），换成 compat-matrix.module.css 里的短 class。
 * 状态标记的图标由 CSS 画（::before 遮罩图），不再每格输出一个 SVG；文字与颜色和 CompatStateBadge 相同。
 */
const MATRIX_SKIN: CompatCellSkin = {
  badge: (state) => <span className={`badge ${styles.state} ${STATE_STYLE[state]}`}>{COMPAT_STATE_LABEL[state]}</span>,
  site: `tnum ${styles.site}`,
  ext: `tnum ${styles.ext}`,
  claim: styles.claim,
};

function noteId(row: CompatRow, id: CompatScenarioId): string {
  return `compat-note-${row.brandSlug}-${id}`;
}

function Count({ value }: { value: number }) {
  return <span className="tnum font-semibold text-text">{value}</span>;
}

/**
 * 矩阵表格。表体的行标题与格子不带工具类，样式写在 compat-matrix.module.css 的 .matrix 下面；
 * 表头、caption、colgroup 与 scope 的写法不变。
 */
function MatrixTable({ rows, caption, headHidden = false }: { rows: CompatRow[]; caption: string; headHidden?: boolean }) {
  return (
    <table className={`data-table min-w-[1160px] table-fixed border-separate border-spacing-0 ${styles.matrix}`}>
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col className="w-[7.5rem] sm:w-[9.5rem]" />
      </colgroup>
      {COMPAT_SCENARIO_GROUPS.map((g) => (
        <colgroup key={g.category} span={g.scenarios.length} />
      ))}
      <thead className={headHidden ? "sr-only" : undefined}>
        <tr>
          <th scope="col" rowSpan={2} className="left-0 z-20 bg-surface-hover px-3 align-bottom shadow-[1px_0_0_0_var(--color-border)]">
            品牌
          </th>
          {COMPAT_SCENARIO_GROUPS.map((g) => (
            <th key={g.category} scope="colgroup" colSpan={g.scenarios.length} className="border-l border-border px-2.5 py-2 text-text">
              {COMPAT_CATEGORY_LABEL[g.category]}
            </th>
          ))}
        </tr>
        <tr>
          {COMPAT_SCENARIOS.map((s) => (
            <th key={s.id} scope="col" title={s.note} className={`px-2.5 ${GROUP_START.has(s.id) ? "border-l border-border" : ""}`}>
              {s.label}
              {s.note ? (
                <span className="text-primary" aria-hidden="true">
                  {" "}
                  *
                </span>
              ) : null}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const tested = row.cells.filter((c) => c.state !== "untested").length;
          return (
            <tr key={row.brandId}>
              <th scope="row">
                <Link href={`/brands/${row.brandSlug}/#compat`} prefetch={false}>
                  {row.brandName}
                </Link>
                <span className="tnum">{tested > 0 ? `本站已测 ${tested}/${row.cells.length} 项` : "本站尚未检测"}</span>
              </th>
              {COMPAT_SCENARIOS.map((s) => {
                const cell = cellOf(row, s.id);
                return (
                  <td key={s.id} className={GROUP_START.has(s.id) ? styles.groupStart : undefined} title={cell.note || undefined}>
                    <CompatCellParts cell={cell} noteHref={cell.note ? `#${noteId(row, s.id)}` : undefined} skin={MATRIX_SKIN} />
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Legend({ counts, hasThirdParty }: { counts: Record<CompatState, number>; hasThirdParty: boolean }) {
  const states: { state: CompatState; text: string }[] = [
    { state: "verified_ok", text: "本站检测时，至少有一个节点可以正常使用这项服务。" },
    { state: "verified_fail", text: "本站检测时，没有节点可以使用这项服务。" },
    { state: "untested", text: `本站还没有检测，或者上次检测已超过 ${COMPAT_MAX_AGE_DAYS} 天。` },
  ];
  return (
    <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      {states.map(({ state, text }) => (
        <li key={state} className="flex flex-col items-start gap-1.5">
          {/* 当前矩阵里一项都没有的“已验证”状态用中性色，页面上不出现并不存在的绿色或红色 */}
          <CompatStateBadge state={state} subdued={state !== "untested" && counts[state] === 0} />
          <span className="text-xs leading-5 text-muted">{text}</span>
        </li>
      ))}
      <li className="flex flex-col items-start gap-1.5">
        <span className={COMPAT_EXTERNAL_LINE_CLASS}>{hasThirdParty ? "品牌方数据 / 第三方数据" : "品牌方数据"}</span>
        <span className="text-xs leading-5 text-muted">
          {hasThirdParty ? "品牌方或第三方" : "品牌方"}提供的检测结果，本站未复测。单独一行显示，写明解锁节点数和日期，不改变状态。
        </span>
      </li>
      <li className="flex flex-col items-start gap-1.5">
        <span className={COMPAT_CLAIM_TAG_CLASS}>品牌自述</span>
        <span className="text-xs leading-5 text-muted">品牌在自己的介绍里提到支持这项服务，本站没有验证，不改变状态。</span>
      </li>
    </ul>
  );
}

/**
 * AI 与流媒体兼容性矩阵：场景为列、品牌为行。
 * 服务端组件；精简模式只直接显示前 8 行，其余放在原生 <details> 里，全部行都在 HTML 中。
 * 状态只来自本站检测；全部未测试时页面上没有任何绿色。
 */
export function CompatMatrix({ rows, compact = false }: { rows: CompatRow[]; compact?: boolean }) {
  const summary = summarizeCompat(rows);
  const counts: Record<CompatState, number> = {
    verified_ok: summary.verifiedOk,
    verified_fail: summary.verifiedFail,
    untested: summary.untested,
  };
  const hasThirdParty = rows.some((r) => r.cells.some((c) => c.external?.conductedBy === "third_party"));
  const externalSource = hasThirdParty ? "品牌方或第三方" : "品牌方";
  const nothingVerified = summary.verifiedOk + summary.verifiedFail === 0;

  const head = compact ? rows.slice(0, COMPACT_ROWS) : rows;
  const rest = compact ? rows.slice(COMPACT_ROWS) : [];

  const scenarioNotes = COMPAT_SCENARIOS.filter((s) => s.note);
  const cellNotes = rows.flatMap((row) =>
    COMPAT_SCENARIOS.flatMap((s) => {
      const note = cellOf(row, s.id).note;
      return note ? [{ id: noteId(row, s.id), brandName: row.brandName, scenario: s.label, note }] : [];
    }),
  );

  return (
    <div className="min-w-0">
      <div className="card p-4 sm:p-5">
        <p className="text-sm leading-7 text-slate-200">
          共 <Count value={rows.length} /> 个品牌、<Count value={COMPAT_SCENARIOS.length} /> 个使用场景，合计 <Count value={summary.total} /> 项。本站已验证可用{" "}
          <Count value={summary.verifiedOk} /> 项、已验证不可用 <Count value={summary.verifiedFail} /> 项、未测试 <Count value={summary.untested} /> 项
          {summary.withExternal > 0 ? (
            <>
              ；另有 <Count value={summary.withExternal} /> 项有{externalSource}提供的检测数据，未计入状态
            </>
          ) : null}
          。
        </p>
        {rows.length > 0 && nothingVerified ? (
          <p className="mt-3 rounded-xl border border-dashed border-border px-3.5 py-3 text-sm leading-6 text-muted">
            本站目前还没有完成任何一项兼容性检测，下表每一格的状态都是未测试。
            {summary.withExternal > 0 ? `表里以警示色单独列出的数据来自${externalSource}，不等于本站验证通过。` : null}
          </p>
        ) : null}
        <h3 className="mt-4 text-xs font-semibold tracking-wide text-muted">图例</h3>
        <div className="mt-2.5">
          <Legend counts={counts} hasThirdParty={hasThirdParty} />
        </div>
        <CompatRule className="mt-4 border-t border-border/70 pt-3" />
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-5 text-sm">
          <span className="no-data">{NO_DATA_LABEL}</span>
        </p>
      ) : (
        <>
          <div className="table-wrap mt-4" role="region" aria-label="AI 与流媒体兼容性矩阵，可左右滚动" tabIndex={0}>
            <div className="min-w-[1160px]">
              <MatrixTable rows={head} caption="各品牌在 AI 工具与流媒体场景下的兼容性状态" />
              {rest.length > 0 ? (
                <details className="group/more border-t border-border">
                  <summary className="sticky left-0 inline-flex min-h-11 items-center gap-2 px-4 text-sm font-medium text-primary hover:underline">
                    <span className="group-open/more:hidden">
                      展开全部品牌，还有 <span className="tnum">{rest.length}</span> 个
                    </span>
                    <span className="hidden group-open/more:inline">
                      收起，只看前 <span className="tnum">{head.length}</span> 个品牌
                    </span>
                  </summary>
                  <div className="border-t border-border/70">
                    <MatrixTable rows={rest} caption="其余品牌在 AI 工具与流媒体场景下的兼容性状态" headHidden />
                  </div>
                </details>
              ) : null}
            </div>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            <span className="xl:hidden">可左右滑动查看全部列，品牌一列保持固定。</span>点击品牌名称可以查看这个品牌的兼容情况与检测记录。
          </p>
        </>
      )}

      {scenarioNotes.length > 0 || cellNotes.length > 0 ? (
        <div className="mt-6">
          <h3 className="text-base font-semibold text-text">备注</h3>
          <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted">
            {scenarioNotes.map((s) => (
              <li key={s.id}>
                <span className="text-primary" aria-hidden="true">
                  *{" "}
                </span>
                <span className="font-medium text-slate-200">{s.label}：</span>
                {s.note}。
              </li>
            ))}
            {cellNotes.map((n) => (
              <li key={n.id} id={n.id}>
                <span className="font-medium text-slate-200">
                  {n.brandName} · {n.scenario}：
                </span>
                {n.note}。
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <CompatEvidenceList rows={rows} limit={compact ? COMPACT_EVIDENCE : FULL_EVIDENCE} className="mt-6" />
    </div>
  );
}
