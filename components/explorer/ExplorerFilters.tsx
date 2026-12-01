"use client";

import type { ReactNode } from "react";

import type { BrandTagInfo } from "@/lib/brand-tags";
import { STATUS_FILTER_OPTIONS, type ExplorerFilters, type StatusFilter } from "@/lib/explorer";
import { CLIENT_PLATFORM_LABEL } from "@/lib/format";
import { isOneOffKind, PLAN_KIND_HINT, PLAN_KIND_LABEL } from "@/lib/price-board";
import type { RegionInfo } from "@/lib/regions";
import { SITE_TEST_OPTION_SUFFIX, SITE_TEST_OPTIONS_NOTE, SITE_TEST_STATUS_FILTERS } from "@/lib/site-test-filters";
import type { BrandTagId, ClientPlatform, PlanKind, RegionCode } from "@/lib/types";

/**
 * 筛选表单的状态：数值条件保留输入框里的原始文字（空字符串表示没填），
 * 交给 lib/explorer.ts 之前用 toExplorerFilters 换成数字或 null，空输入不会变成 0。
 */
export interface ExplorerForm {
  query: string;
  priceMin: string;
  priceMax: string;
  trafficMin: string;
  trafficMax: string;
  maxCostPerGB: string;
  planKind: PlanKind | "";
  regions: RegionCode[];
  platforms: ClientPlatform[];
  tag: BrandTagId | "";
  status: StatusFilter;
}

export const EMPTY_EXPLORER_FORM: ExplorerForm = {
  query: "",
  priceMin: "",
  priceMax: "",
  trafficMin: "",
  trafficMax: "",
  maxCostPerGB: "",
  planKind: "",
  regions: [],
  platforms: [],
  tag: "",
  status: "",
};

/** 输入框文字转成筛选边界：没填、不是数字或小于 0 时为 null（不参与筛选） */
export function parseBound(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function toExplorerFilters(form: ExplorerForm): ExplorerFilters {
  return {
    query: form.query,
    priceMin: parseBound(form.priceMin),
    priceMax: parseBound(form.priceMax),
    trafficMin: parseBound(form.trafficMin),
    trafficMax: parseBound(form.trafficMax),
    maxCostPerGB: parseBound(form.maxCostPerGB),
    planKind: form.planKind,
    regions: form.regions,
    platforms: form.platforms,
    tag: form.tag,
    status: form.status,
  };
}

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 text-xs leading-5 text-muted">{children}</p>;
}

function RangeField({
  legend,
  hint,
  minLabel,
  maxLabel,
  min,
  max,
  step,
  onMin,
  onMax,
}: {
  legend: string;
  hint: string;
  minLabel: string;
  maxLabel: string;
  min: string;
  max: string;
  step: string;
  onMin: (v: string) => void;
  onMax: (v: string) => void;
}) {
  const low = parseBound(min);
  const high = parseBound(max);
  const inverted = low !== null && high !== null && low > high;
  return (
    <fieldset className="min-w-0">
      <legend className="label">{legend}</legend>
      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step={step}
          className="input tnum min-w-0 flex-1 text-base sm:text-sm"
          placeholder="最低"
          aria-label={minLabel}
          value={min}
          onChange={(e) => onMin(e.target.value)}
        />
        <span aria-hidden="true" className="shrink-0 text-xs text-muted">
          至
        </span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step={step}
          className="input tnum min-w-0 flex-1 text-base sm:text-sm"
          placeholder="最高"
          aria-label={maxLabel}
          value={max}
          onChange={(e) => onMax(e.target.value)}
        />
      </div>
      {inverted ? (
        <p className="mt-1.5 text-xs leading-5 text-warning" role="status">
          最低值大于最高值，没有套餐能同时满足，请调整其中一个。
        </p>
      ) : (
        <Hint>{hint}</Hint>
      )}
    </fieldset>
  );
}

function ChipGroup<T extends string>({
  legend,
  options,
  isOn,
  onToggle,
}: {
  legend: string;
  options: { value: T; label: string; title?: string }[];
  isOn: (value: T) => boolean;
  onToggle: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = isOn(o.value);
          return (
            <button key={o.value} type="button" aria-pressed={on} title={o.title} className={on ? "chip-on" : "chip"} onClick={() => onToggle(o.value)}>
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * 高级筛选面板：价格、流量、每 GB 成本、套餐类型、节点地区、客户端、品牌分类、数据核验状态。
 * 选项全部由父组件按数据算好传入，这里不写死任何品牌、地区或类别。
 * siteTestsPaused：实测口径暂停、这批品牌都没有本站记录时，依赖本站实测的状态选项停用并写明原因（lib/site-test-filters.ts）。
 */
export function ExplorerFilterPanel({
  id,
  className = "",
  form,
  onChange,
  onReset,
  activeCount,
  kinds,
  regions,
  platforms,
  tags,
  showTagFilter,
  siteTestsPaused = false,
}: {
  id: string;
  className?: string;
  form: ExplorerForm;
  onChange: (patch: Partial<ExplorerForm>) => void;
  onReset: () => void;
  /** 已生效的条件数（含搜索词） */
  activeCount: number;
  kinds: PlanKind[];
  regions: RegionInfo[];
  platforms: ClientPlatform[];
  tags: BrandTagInfo[];
  showTagFilter: boolean;
  /** 依赖本站实测的状态选项是否停用 */
  siteTestsPaused?: boolean;
}) {
  const oneOff = form.planKind !== "" && isOneOffKind(form.planKind);

  return (
    <form id={id} className={`card p-5 ${className}`} aria-label="筛选条件" onSubmit={(e) => e.preventDefault()}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 flex-1 pt-1.5 text-base leading-6 font-semibold">筛选条件</h3>
        <button type="button" className="btn-ghost btn-sm shrink-0" onClick={onReset} disabled={activeCount === 0}>
          重置{activeCount ? `（${activeCount}）` : ""}
        </button>
      </div>

      <div className="mt-4 grid gap-5">
        <div className="min-w-0">
          <label htmlFor={`${id}-kind`} className="label">
            套餐类型
          </label>
          <select id={`${id}-kind`} className="select" value={form.planKind} onChange={(e) => onChange({ planKind: e.target.value as PlanKind | "" })}>
            <option value="">不限</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {PLAN_KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <Hint>
            {form.planKind === ""
              ? "不限类型时，价格与流量只在周期套餐里比较；价格、流量、每 GB 成本要落在同一个套餐上才算符合。"
              : PLAN_KIND_HINT[form.planKind]}
          </Hint>
        </div>

        <RangeField
          legend="价格区间（¥）"
          hint={oneOff ? "一次性套餐没有月均价，按一次实际付款的金额匹配。" : "周期套餐按折算月均价格匹配：一次付款金额除以周期月数。"}
          minLabel={oneOff ? "最低实际付款金额，单位元" : "最低折算月均价格，单位元"}
          maxLabel={oneOff ? "最高实际付款金额，单位元" : "最高折算月均价格，单位元"}
          min={form.priceMin}
          max={form.priceMax}
          step="any"
          onMin={(v) => onChange({ priceMin: v })}
          onMax={(v) => onChange({ priceMax: v })}
        />

        <RangeField
          legend={oneOff ? "流量范围（GB）" : "月流量范围（GB）"}
          hint={oneOff ? "一次性套餐按这份流量包的总流量匹配。" : "周期套餐按每月可用流量匹配。"}
          minLabel={oneOff ? "最低总流量，单位 GB" : "最低每月流量，单位 GB"}
          maxLabel={oneOff ? "最高总流量，单位 GB" : "最高每月流量，单位 GB"}
          min={form.trafficMin}
          max={form.trafficMax}
          step="any"
          onMin={(v) => onChange({ trafficMin: v })}
          onMax={(v) => onChange({ trafficMax: v })}
        />

        <div className="min-w-0">
          <label htmlFor={`${id}-gb`} className="label">
            每 GB 成本上限（¥）
          </label>
          <input
            id={`${id}-gb`}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            className="input tnum text-base sm:text-sm"
            placeholder="不限"
            value={form.maxCostPerGB}
            onChange={(e) => onChange({ maxCostPerGB: e.target.value })}
          />
          <Hint>一次付款金额除以这次付款买到的总流量。流量未核实的套餐算不出这个值，不参与匹配。</Hint>
        </div>

        <ChipGroup
          legend="节点地区（所选地区需全部包含）"
          options={regions.map((r) => ({ value: r.code, label: r.label }))}
          isOn={(code) => form.regions.includes(code)}
          onToggle={(code) => onChange({ regions: toggleIn(form.regions, code) })}
        />

        {platforms.length ? (
          <ChipGroup
            legend="客户端兼容性（所选平台需全部支持）"
            options={platforms.map((p) => ({ value: p, label: CLIENT_PLATFORM_LABEL[p] }))}
            isOn={(p) => form.platforms.includes(p)}
            onToggle={(p) => onChange({ platforms: toggleIn(form.platforms, p) })}
          />
        ) : null}

        {showTagFilter && tags.length ? (
          <ChipGroup
            legend="品牌分类（单选，由资料推导）"
            options={tags.map((t) => ({ value: t.id, label: t.label, title: t.description }))}
            isOn={(tagId) => form.tag === tagId}
            onToggle={(tagId) => onChange({ tag: form.tag === tagId ? "" : tagId })}
          />
        ) : null}

        <div className="min-w-0">
          <label htmlFor={`${id}-status`} className="label">
            数据核验状态
          </label>
          <select
            id={`${id}-status`}
            className="select"
            value={form.status}
            aria-describedby={siteTestsPaused ? `${id}-status-note` : undefined}
            onChange={(e) => onChange({ status: e.target.value as StatusFilter })}
          >
            {STATUS_FILTER_OPTIONS.map((o) => {
              const paused = siteTestsPaused && SITE_TEST_STATUS_FILTERS.includes(o.value);
              return (
                <option key={o.value} value={o.value} disabled={paused}>
                  {`${o.label}${paused ? SITE_TEST_OPTION_SUFFIX : ""}`}
                </option>
              );
            })}
          </select>
          {siteTestsPaused ? (
            <p id={`${id}-status-note`} className="mt-1.5 text-xs leading-5 text-muted">
              {SITE_TEST_OPTIONS_NOTE}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
