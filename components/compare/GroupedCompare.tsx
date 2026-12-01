"use client";

import { useMemo, useState } from "react";

import type { CompareBrand } from "@/lib/compare-brand";
import {
  COMPARED_FIELD_FILTER_LABEL,
  COMPARE_GROUPS,
  DIFF_STATE_LABEL,
  buildComparedFields,
  countFieldStates,
  filterComparedFields,
  type ComparedField,
  type ComparedFieldFilter,
  type CompareGroupId,
  type DiffState,
} from "@/lib/compare-insights";
import { NO_DATA_LABEL } from "@/lib/format";

import { BrandIcon } from "../brand/BrandIcon";

import styles from "./compare.module.css";

const FILTERS: ComparedFieldFilter[] = ["all", "different", "insufficient"];

const STATE_BADGE: Record<DiffState, string> = {
  same: "badge-neutral",
  different: "badge-primary",
  insufficient: "badge-warning",
};

function Value({ text }: { text: string | null }) {
  return text === null ? <span className="no-data">{NO_DATA_LABEL}</span> : <>{text}</>;
}

/** 分组层面的固定说明：只解释本站怎么对待这组数据，不添加任何读数 */
function groupNote(group: CompareGroupId, a: CompareBrand, b: CompareBrand): string | null {
  if (group === "streaming") {
    return "品牌自述的内容来自各家官网或公告，本站没有逐项复测；本站验证状态单独列出，两者不互相替代。";
  }
  if (group === "performance") {
    if (a.speed.count === 0 && b.speed.count === 0) {
      return "两家都没有本站公开的测速记录，所以实测延迟、实测速度与丢包率显示暂无可核实数据，本站也不按速度给品牌排序。";
    }
    return "只有本站自己测过并公开记录的数据才会出现在这里；品牌方提供的数据单独列出，不计入本站的测量与评分。";
  }
  return null;
}

export function GroupedCompare({ a, b }: { a: CompareBrand; b: CompareBrand }) {
  const fields = useMemo(() => buildComparedFields(a, b), [a, b]);
  const [filter, setFilter] = useState<ComparedFieldFilter>("all");

  const counts = useMemo(() => countFieldStates(fields), [fields]);
  const visible = useMemo(() => filterComparedFields(fields, filter), [fields, filter]);

  const groups = useMemo(
    () =>
      COMPARE_GROUPS.map((group) => ({ ...group, rows: visible.filter((f) => f.group === group.id) })).filter((group) => group.rows.length > 0),
    [visible],
  );

  const filterCount: Record<ComparedFieldFilter, number> = {
    all: fields.length,
    different: counts.different,
    insufficient: counts.insufficient,
  };

  return (
    <div>
      <div role="group" aria-label="对照项目筛选">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((value) => {
            const on = value === filter;
            return (
              <li key={value}>
                <button type="button" className={on ? "chip-on" : "chip"} aria-pressed={on} onClick={() => setFilter(value)}>
                  {COMPARED_FIELD_FILTER_LABEL[value]}
                  <span className="tnum text-xs">{filterCount[value]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {groups.length === 0 ? (
        <p className="mt-4 text-sm leading-6 text-muted">
          {filter === "different" ? "按现有资料，这些项目两家没有差异。" : "按现有资料，这些项目两家都有可核实的数据。"}
        </p>
      ) : (
        <>
          {/* 平板与桌面：三列表格，表头吸顶，始终能看到两个品牌名称 */}
          <div className="mt-4 hidden md:block">
            <div className={`table-wrap ${styles.tableScroll}`}>
              <table className="w-full text-sm">
                <caption className="sr-only">
                  {a.name} 与 {b.name} 的逐项对照表
                </caption>
                <thead className={styles.stickyHead}>
                  <tr>
                    <th
                      scope="col"
                      className="w-44 border-b border-border bg-surface-hover/95 px-4 py-3 text-left text-xs font-semibold tracking-wide text-muted"
                    >
                      项目
                    </th>
                    {[a, b].map((brand) => (
                      <th
                        key={brand.slug}
                        scope="col"
                        className="border-b border-border bg-surface-hover/95 px-4 py-3 text-left text-sm font-semibold text-text"
                      >
                        <span className="flex items-center gap-2">
                          <BrandIcon name={brand.name} icon={brand.icon} size={26} />
                          <span className="min-w-0 break-words">{brand.name}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                {groups.map((group) => {
                  const note = groupNote(group.id, a, b);
                  return (
                    <tbody key={group.id}>
                      <tr>
                        <td colSpan={3} className="border-b border-border bg-bg/50 px-4 py-2.5">
                          <span className="text-xs font-semibold tracking-wide text-primary">{group.label}</span>
                          {note ? <span className="mt-1 block text-xs leading-5 text-muted">{note}</span> : null}
                        </td>
                      </tr>
                      {group.rows.map((row) => (
                        <tr key={row.id}>
                          <th scope="row" className="border-b border-border/70 px-4 py-3 text-left align-top">
                            <span className="block text-xs font-semibold text-muted">{row.label}</span>
                            <span className={`${STATE_BADGE[row.state]} mt-1.5`}>{DIFF_STATE_LABEL[row.state]}</span>
                            {row.note ? <span className="mt-1.5 block text-xs leading-5 text-muted">{row.note}</span> : null}
                          </th>
                          <td className="border-b border-border/70 px-4 py-3 align-top text-sm leading-6 text-text">
                            <Value text={row.a} />
                          </td>
                          <td className="border-b border-border/70 px-4 py-3 align-top text-sm leading-6 text-text">
                            <Value text={row.b} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })}
              </table>
            </div>
            <p className="mt-2 text-xs text-muted lg:hidden">表格较宽时可左右滑动查看全部列。</p>
          </div>

          {/* 手机：按分组改成卡片，两个品牌上下排列，避免表格字号过小 */}
          <div className="mt-4 space-y-6 md:hidden">
            {groups.map((group) => {
              const note = groupNote(group.id, a, b);
              return (
                <section key={group.id} aria-label={group.label}>
                  <h3 className="text-sm font-semibold tracking-wide text-primary">{group.label}</h3>
                  {note ? <p className="mt-1.5 text-xs leading-5 text-muted">{note}</p> : null}
                  <ul className="mt-3 space-y-3">
                    {group.rows.map((row) => (
                      <li key={row.id} className="card p-4">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                          <p className="text-sm font-semibold text-text">{row.label}</p>
                          <span className={STATE_BADGE[row.state]}>{DIFF_STATE_LABEL[row.state]}</span>
                        </div>
                        {row.note ? <p className="mt-1.5 text-xs leading-5 text-muted">{row.note}</p> : null}
                        <dl className="mt-3 space-y-2.5">
                          {([
                            [a, row.a],
                            [b, row.b],
                          ] as [CompareBrand, ComparedField["a"]][]).map(([brand, text]) => (
                            <div key={brand.slug}>
                              <dt className="text-xs font-semibold text-muted">{brand.name}</dt>
                              <dd className="mt-0.5 text-sm leading-6 break-words text-text">
                                <Value text={text} />
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
