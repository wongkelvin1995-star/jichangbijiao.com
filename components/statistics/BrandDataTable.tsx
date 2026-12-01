"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { BrandIcon, type BrandIconData } from "../brand/BrandIcon";

/**
 * 品牌资料与运营信息表。
 *
 * 可抓取性：默认筛选为「全部」、默认排序为页面传入的顺序，所以服务端渲染出来的 HTML
 * 里就是全部品牌的行，没有任何一行要靠脚本才出现。筛选与排序只是在已有的行里做取舍。
 * 默认顺序由页面决定并在页面上说明（/statistics/ 是首页对照表的品牌在前、其余按收录顺序），这里只叫「默认顺序」。
 *
 * 口径：这张表只写资料面的事实（套餐条数、设备与客户端、节点地区、资料完整度、更新日期），
 * 不包含任何速度、延迟、在线率或解锁结论——本站没有这些数据，也不借用品牌方提供的数据。
 */

export interface BrandDataRow {
  slug: string;
  name: string;
  nameEn: string | null;
  icon: BrandIconData | null;
  /** 已整理的套餐条数 */
  planCount: number;
  /** 其中已核验的条数 */
  verifiedPlanCount: number;
  /** 套餐类别，例如「月付」「年付小包」 */
  planKinds: string[];
  /** 设备数量的展示文案（已含「暂无可核实数据」的兜底） */
  deviceLabel: string;
  /** 明确支持的客户端平台中文名；空数组表示资料未列明 */
  platforms: string[];
  /** 节点地区中文名；空数组表示资料未列明 */
  regionLabels: string[];
  nodeCount: number | null;
  nodeCountPlus: boolean;
  /** 基础资料里已有可核实值的项数 */
  profileFilled: number;
  profileTotal: number;
  /** 还缺的资料项名称 */
  profileMissing: string[];
  updatedAt: string;
}

type StatusFilter = "all" | "complete" | "partial";
type SortKey = "default" | "plans" | "profile" | "regions" | "updated";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "default", label: "默认顺序" },
  { value: "plans", label: "套餐条数 从多到少" },
  { value: "profile", label: "资料完整度 从高到低" },
  { value: "regions", label: "节点地区数 从多到少" },
  { value: "updated", label: "资料更新日期 从新到旧" },
];

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "complete", label: "资料已收录" },
  { value: "partial", label: "资料待完善" },
];

function isComplete(row: BrandDataRow): boolean {
  return row.profileFilled >= row.profileTotal;
}

export function BrandDataTable({ rows }: { rows: BrandDataRow[] }) {
  const uid = useId();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [region, setRegion] = useState<string>("");
  const [sort, setSort] = useState<SortKey>("default");

  const regionOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const r of rows) for (const label of r.regionLabels) seen.add(label);
    return [...seen];
  }, [rows]);

  const shown = useMemo(() => {
    const filtered = rows.filter((r) => {
      if (status === "complete" && !isComplete(r)) return false;
      if (status === "partial" && isComplete(r)) return false;
      if (region && !r.regionLabels.includes(region)) return false;
      return true;
    });
    if (sort === "default") return filtered;
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sort) {
        case "plans":
          return b.planCount - a.planCount;
        case "profile":
          return b.profileFilled - a.profileFilled || b.planCount - a.planCount;
        case "regions":
          return b.regionLabels.length - a.regionLabels.length || b.planCount - a.planCount;
        case "updated":
          return b.updatedAt.localeCompare(a.updatedAt);
        default:
          return 0;
      }
    });
    return sorted;
  }, [rows, status, region, sort]);

  const reset = () => {
    setStatus("all");
    setRegion("");
    setSort("default");
  };
  const filtered = status !== "all" || region !== "";

  return (
    <div>
      <div className="card p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`${uid}-status`}>
              品牌资料状态
            </label>
            <select
              id={`${uid}-status`}
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-region`}>
              节点地区
            </label>
            <select id={`${uid}-region`} className="select" value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">不限</option>
              {regionOptions.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${uid}-sort`}>
              排序
            </label>
            <select id={`${uid}-sort`} className="select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted" aria-live="polite">
            显示 <span className="tnum font-semibold text-text">{shown.length}</span> / {rows.length} 个品牌
          </p>
          {filtered ? (
            <button type="button" className="btn-secondary btn-sm" onClick={reset}>
              重置筛选
            </button>
          ) : null}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="card mt-4 px-6 py-12 text-center">
          <p className="text-base font-semibold">没有符合条件的品牌</p>
          <p className="mt-2 text-sm text-muted">请放宽筛选条件。</p>
          <button type="button" className="btn-secondary btn-sm mt-4" onClick={reset}>
            重置筛选
          </button>
        </div>
      ) : (
        <div className="table-wrap mt-4">
          <table className="data-table min-w-[1090px] table-fixed">
            <caption className="sr-only">
              各机场品牌的套餐条数、支持设备、节点地区资料、品牌资料状态与最近资料更新日期
            </caption>
            {/* 固定列宽：不定宽时地区那一列会把其余列挤到换行，各行高度也对不齐 */}
            <colgroup>
              <col className="w-[170px]" />
              <col className="w-[160px]" />
              <col className="w-[150px]" />
              <col className="w-[220px]" />
              <col className="w-[190px]" />
              <col className="w-[110px]" />
              <col className="w-[90px]" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">品牌名称</th>
                <th scope="col">套餐资料</th>
                <th scope="col">支持设备</th>
                <th scope="col">节点地区资料</th>
                <th scope="col">品牌资料状态</th>
                <th scope="col">最近资料更新</th>
                <th scope="col">详情</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const pct = Math.round((row.profileFilled / row.profileTotal) * 100);
                const complete = isComplete(row);
                return (
                  <tr key={row.slug}>
                    <th scope="row" className="px-4 py-3 text-left align-top font-normal">
                      <span className="flex items-start gap-2.5">
                        <BrandIcon name={row.name} icon={row.icon} size={32} className="shrink-0" />
                        <span className="min-w-0">
                          {/* 表格里的链接不预取（审计 PF-02）：每行的品牌名与「查看资料」都指向品牌页，滚动一遍会预取全部品牌页 */}
                          <Link
                            href={`/brands/${row.slug}/`}
                            prefetch={false}
                            className="block truncate font-semibold text-text hover:text-primary"
                            title={row.name}
                          >
                            {row.name}
                          </Link>
                          {row.nameEn ? (
                            <span className="block truncate text-xs text-muted" title={row.nameEn}>
                              {row.nameEn}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </th>
                    <td>
                      <span className="block whitespace-nowrap">
                        <span className="tnum font-semibold text-text">{row.planCount}</span>
                        <span className="text-xs text-muted"> 条</span>
                      </span>
                      <span className="mt-0.5 block text-xs whitespace-nowrap text-muted">
                        {row.verifiedPlanCount === row.planCount
                          ? "全部已核验"
                          : `其中已核验 ${row.verifiedPlanCount} 条`}
                      </span>
                      {row.planKinds.length ? (
                        <span className="mt-1 block text-xs leading-5 text-muted">{row.planKinds.join(" · ")}</span>
                      ) : null}
                    </td>
                    <td>
                      <span className="block whitespace-nowrap text-text">{row.deviceLabel}</span>
                      {row.platforms.length ? (
                        <span className="mt-0.5 block text-xs leading-5 text-muted">{row.platforms.join("、")}</span>
                      ) : (
                        <span className="no-data mt-0.5 block text-xs">客户端资料待完善</span>
                      )}
                    </td>
                    <td>
                      {row.regionLabels.length ? (
                        <>
                          <span className="block whitespace-nowrap">
                            <span className="tnum font-semibold text-text">{row.regionLabels.length}</span>
                            <span className="text-xs text-muted"> 个地区</span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-muted">{row.regionLabels.join("、")}</span>
                        </>
                      ) : (
                        <span className="no-data">暂无可核实数据</span>
                      )}
                      {row.nodeCount !== null ? (
                        <span className="mt-1 block text-xs whitespace-nowrap text-muted">
                          资料记载节点 {row.nodeCount}
                          {row.nodeCountPlus ? "+" : ""} 个
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span className={`${complete ? "badge-success" : "badge-warning"} whitespace-nowrap`}>
                        {complete ? "资料已收录" : "资料待完善"}
                      </span>
                      <span className="mt-1.5 block text-xs whitespace-nowrap text-muted">
                        基础资料 {row.profileFilled}/{row.profileTotal} 项
                      </span>
                      <span className="mt-1.5 block h-1.5 w-28 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
                        <span
                          className={`block h-full rounded-full ${complete ? "bg-gradient-to-r from-primary to-secondary" : "bg-warning/70"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      {row.profileMissing.length ? (
                        <span className="mt-1 block text-xs leading-5 text-muted">待补：{row.profileMissing.join("、")}</span>
                      ) : null}
                    </td>
                    <td>
                      <time className="tnum whitespace-nowrap text-text" dateTime={row.updatedAt}>
                        {row.updatedAt}
                      </time>
                    </td>
                    <td>
                      {/* 链接补上品牌名（sr-only），读屏软件的链接列表分得清是哪一家（审计 KW-09） */}
                      <Link
                        href={`/brands/${row.slug}/`}
                        prefetch={false}
                        className="text-sm font-medium whitespace-nowrap text-primary hover:underline"
                      >
                        查看资料<span className="sr-only">：{row.name}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
