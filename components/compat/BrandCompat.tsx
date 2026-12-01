import { summarizeCompat, type CompatRow } from "@/lib/compat";

import { COMPAT_CATEGORY_LABEL, COMPAT_SCENARIO_GROUPS, compatCellOf, CompatCellView, CompatRule } from "./CompatCellView";
import { CompatEvidenceList } from "./CompatEvidenceList";

function Count({ value }: { value: number }) {
  return <span className="tnum font-semibold text-text">{value}</span>;
}

/**
 * 单个品牌的 AI 与流媒体兼容情况：与矩阵同一套信息，改成按场景排列的小卡片。
 * 服务端组件。状态只来自本站检测；品牌方数据与品牌自述各自单独标出；备注直接显示全文。
 * 小节标题（H2）由页面提供，这里从 H3 开始。
 */
export function BrandCompat({ row }: { row: CompatRow }) {
  const summary = summarizeCompat([row]);
  const hasThirdParty = row.cells.some((c) => c.external?.conductedBy === "third_party");
  const externalSource = hasThirdParty ? "品牌方或第三方" : "品牌方";
  const nothingVerified = summary.verifiedOk + summary.verifiedFail === 0;

  return (
    <div className="min-w-0">
      <p className="text-sm leading-7 text-slate-200">
        {row.brandName} 的 <Count value={summary.total} /> 个使用场景里，本站已验证可用 <Count value={summary.verifiedOk} /> 项、已验证不可用{" "}
        <Count value={summary.verifiedFail} /> 项、未测试 <Count value={summary.untested} /> 项
        {summary.withExternal > 0 ? (
          <>
            ；另有 <Count value={summary.withExternal} /> 项有{externalSource}提供的检测数据，未计入状态
          </>
        ) : null}
        。
      </p>
      {nothingVerified ? (
        <p className="mt-3 rounded-xl border border-dashed border-border px-3.5 py-3 text-sm leading-6 text-muted">
          本站目前还没有为这个品牌完成任何一项兼容性检测，下面每一项的状态都是未测试。
          {summary.withExternal > 0 ? `以警示色单独列出的数据来自${externalSource}，不等于本站验证通过。` : null}
        </p>
      ) : null}

      {COMPAT_SCENARIO_GROUPS.map((group) => (
        <div key={group.category} className="mt-5">
          <h3 className="text-xs font-semibold tracking-wide text-muted">{COMPAT_CATEGORY_LABEL[group.category]}</h3>
          <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {group.scenarios.map((scenario) => (
              <li key={scenario.id} className="min-w-0 rounded-xl border border-border bg-surface p-4">
                <h4 className="text-sm font-semibold text-text">{scenario.label}</h4>
                <div className="mt-2.5">
                  <CompatCellView cell={compatCellOf(row, scenario.id)} showNote />
                </div>
                {/* 场景说明是披露信息，字号不小于 12px（审计 UI-04） */}
                {scenario.note ? <p className="mt-2.5 border-t border-border/70 pt-2 text-xs leading-4 text-muted">{scenario.note}。</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <CompatRule className="mt-5" />
      <CompatEvidenceList rows={[row]} showBrand={false} className="mt-6" />
    </div>
  );
}
