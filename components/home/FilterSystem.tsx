"use client";

import Link from "next/link";
import { useId, useMemo, useState, type CSSProperties } from "react";

import {
  applyFilters,
  countActiveFilters,
  DEFAULT_FILTERS as DEFAULT,
  isPlanLevelActive,
  representativePlan,
  sortBrands,
  type FilterBrandCard,
  type FilterPlan,
  type FilterResult,
  type Filters,
  type SortKey,
} from "@/lib/filters";
import { CLIENT_PLATFORM_LABEL, formatGB, formatMoney, formatNumber, NO_DATA_LABEL } from "@/lib/format";
import { MOBILE_INITIAL_CARDS } from "@/lib/mobile-list";
import { formatCostPerGB } from "@/lib/pricing";
import { regionsForDisplay } from "@/lib/regions";
import { SITE_TEST_OPTIONS_NOTE, siteSpeedFilterPaused } from "@/lib/site-test-filters";
import type { BillingCycle, ClientPlatform } from "@/lib/types";

import { BrandCardNotes } from "../brand/BrandCardNotes";
import { BrandIcon } from "../brand/BrandIcon";
import { DataLoadState } from "../compare/DataLoadState";
import { ExampleBadge, SponsoredBadge, StatusBadge } from "../ui/StatusBadge";

import { useFilterPlans } from "./useFilterPlans";

const BUDGET_OPTIONS = [
  { label: "不限", value: null },
  { label: "≤ ¥10/月", value: 10 },
  { label: "≤ ¥20/月", value: 20 },
  { label: "≤ ¥30/月", value: 30 },
  { label: "≤ ¥50/月", value: 50 },
  { label: "≤ ¥100/月", value: 100 },
];
const TRAFFIC_OPTIONS = [
  { label: "不限", value: null },
  { label: "≥ 50 GB/月", value: 50 },
  { label: "≥ 100 GB/月", value: 100 },
  { label: "≥ 200 GB/月", value: 200 },
  { label: "≥ 500 GB/月", value: 500 },
  { label: "≥ 1 TB/月", value: 1024 },
];
const GB_OPTIONS = [
  { label: "不限", value: null },
  { label: "≤ ¥0.05/GB", value: 0.05 },
  { label: "≤ ¥0.10/GB", value: 0.1 },
  { label: "≤ ¥0.20/GB", value: 0.2 },
  { label: "≤ ¥0.50/GB", value: 0.5 },
];
const CYCLE_OPTIONS: { label: string; value: BillingCycle | "" }[] = [
  { label: "不限", value: "" },
  { label: "月付", value: "monthly" },
  { label: "季付", value: "quarterly" },
  { label: "半年付", value: "semiannual" },
  { label: "年付", value: "annual" },
  { label: "两年付", value: "biennial" },
  { label: "三年付", value: "triennial" },
  { label: "一次性", value: "one_time" },
];
const DEVICE_OPTIONS: { label: string; value: number | "unlimited" | null }[] = [
  { label: "不限", value: null },
  { label: "≥ 2 台", value: 2 },
  { label: "≥ 3 台", value: 3 },
  { label: "≥ 5 台", value: 5 },
  { label: "官方不限设备", value: "unlimited" },
];
const PLATFORMS: ClientPlatform[] = ["windows", "macos", "ios", "android", "linux", "router"];

/**
 * 卡片延后渲染（globals.css 的 .cv-card，审计 PF-03）前的占位高度估计；渲染过一次后浏览器改用真实高度。
 * 2026-11-25 实测（审计 A-2）：没有套餐条件时卡片高 381–457px（390–1440px 宽），取 420px。
 */
const CARD_DEFER_STYLE = { "--cv-card-h": "420px" } as CSSProperties;

type MergedBrand = FilterBrandCard & { plans: FilterPlan[] };

/** 套餐资料还没载入时每个品牌的套餐（同一个空数组，免得每次都是新对象） */
const NO_PLANS: FilterPlan[] = [];
/** 等待套餐资料时不计算结果 */
const PENDING: FilterResult<MergedBrand> = { results: [], excludedForMissing: 0, matched: {} };

const PLAN_DATA_DETAIL = "按月付预算、套餐流量、每 GB 成本或购买周期筛选要用到它；节点地区、客户端与设备条件不受影响。";

/**
 * 首页智能筛选。品牌卡片要显示的字段由服务端传入（FilterBrandCard，审计 PF-01）；
 * 套餐资料只在读者表现出使用筛选器的意图、或选了套餐层面的条件时，才从 /api/filter-plans.json 载入（useFilterPlans）。
 * dataVersion 是服务端的数据版本号，写进请求地址，保证页面与 JSON 来自同一次构建。
 */
export function FilterSystem({ brands, dataVersion }: { brands: FilterBrandCard[]; dataVersion: string }) {
  const [filters, setFilters] = useState<Filters>(DEFAULT);
  const [sort, setSort] = useState<SortKey>("default");
  const uid = useId();
  const [showAllCards, setShowAllCards] = useState(false);
  // 实测口径暂停、所有品牌都没有本站测速时，「只看有可核实实测资料」选了只会得到空列表：停用并说明原因（站长 2026-11-26 默认决定）
  const testsPaused = useMemo(() => siteSpeedFilterPaused(brands), [brands]);

  // 有套餐条件时，卡片上的品牌整体数字改标「全部套餐中…」，和下面那行「符合条件的套餐」分开
  const planLevel = isPlanLevelActive(filters);
  const { state: planState, ensure, retry } = useFilterPlans(planLevel, dataVersion);
  const planData = planState?.status === "ready" ? planState.data.plans : null;
  const merged = useMemo<MergedBrand[]>(() => brands.map((b) => ({ ...b, plans: planData?.[b.id] ?? NO_PLANS })), [brands, planData]);
  // 套餐资料没到之前不计算结果：拿空套餐去算，会把每个品牌都误报成「因相关字段暂无可核实数据未纳入」
  const waiting = planLevel && planData === null;
  const { results, excludedForMissing, matched } = useMemo(() => (waiting ? PENDING : applyFilters(merged, filters)), [waiting, merged, filters]);
  const sorted = useMemo(() => sortBrands(results, sort, matched), [results, sort, matched]);
  // 选了「一次性」又按月均预算或每月流量筛：一次性流量包没有这两个数，提醒读者把它们设为不限
  const oneTimeConflict = filters.cycle === "one_time" && (filters.budget !== null || filters.minTraffic !== null);
  // 只看一次性流量包时，月均价格与流量排序改按实际付款金额与总流量（流量包没有月均价，也没有每月流量）
  const oneTimeSortNote =
    filters.cycle === "one_time" && sort !== "default" && sort !== "gb-asc"
      ? `一次性流量包没有月均价，也没有每月流量：这里按${sort.startsWith("price") ? "实际付款金额" : "总流量"}排序。`
      : null;
  const activeCount = countActiveFilters(filters);
  const regionChips = useMemo(() => regionsForDisplay(brands.flatMap((b) => b.regions ?? [])), [brands]);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      {/* 指针移入或键盘聚焦到表单时就开始载入套餐资料：读者多半接着就要选套餐条件 */}
      <form
        className="card h-fit p-5 lg:sticky lg:top-24"
        aria-label="筛选条件"
        onSubmit={(e) => e.preventDefault()}
        onPointerEnter={ensure}
        onFocusCapture={ensure}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 flex-1 pt-1.5 text-base leading-6 font-semibold">自定义你的机场筛选条件</h3>
          <button
            type="button"
            className="btn-ghost btn-sm shrink-0"
            onClick={() => {
              setFilters(DEFAULT);
              setSort("default");
            }}
            disabled={activeCount === 0 && sort === "default"}
          >
            重置{activeCount ? `（${activeCount}）` : ""}
          </button>
        </div>

        <div className="mt-4 grid gap-4">
          <SelectField id={`${uid}-budget`} label="月付预算（按月均换算）" value={filters.budget ?? ""} options={BUDGET_OPTIONS} onChange={(v) => set("budget", v === "" ? null : Number(v))} />
          <SelectField id={`${uid}-traffic`} label="套餐流量（每月）" value={filters.minTraffic ?? ""} options={TRAFFIC_OPTIONS} onChange={(v) => set("minTraffic", v === "" ? null : Number(v))} />
          <SelectField id={`${uid}-gb`} label="每 GB 成本" value={filters.maxCostPerGB ?? ""} options={GB_OPTIONS} onChange={(v) => set("maxCostPerGB", v === "" ? null : Number(v))} />
          <SelectField id={`${uid}-cycle`} label="购买周期" value={filters.cycle} options={CYCLE_OPTIONS} onChange={(v) => set("cycle", v as BillingCycle | "")} />
          <SelectField
            id={`${uid}-devices`}
            label="设备数量"
            value={filters.minDevices ?? ""}
            options={DEVICE_OPTIONS}
            onChange={(v) => set("minDevices", v === "" ? null : v === "unlimited" ? "unlimited" : Number(v))}
          />

          <fieldset>
            <legend className="label">节点地区（需全部包含）</legend>
            <div className="flex flex-wrap gap-1.5">
              {regionChips.map((r) => {
                const on = filters.regions.includes(r.code);
                return (
                  <button
                    key={r.code}
                    type="button"
                    aria-pressed={on}
                    className={on ? "badge-primary cursor-pointer" : "badge-neutral cursor-pointer hover:text-text"}
                    onClick={() => set("regions", toggleIn(filters.regions, r.code))}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">客户端兼容性（需全部支持）</legend>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => {
                const on = filters.platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    className={on ? "badge-primary cursor-pointer" : "badge-neutral cursor-pointer hover:text-text"}
                    onClick={() => set("platforms", toggleIn(filters.platforms, p))}
                  >
                    {CLIENT_PLATFORM_LABEL[p]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label className={`flex items-center gap-2.5 text-sm ${testsPaused ? "cursor-not-allowed text-muted" : "cursor-pointer text-slate-200"}`}>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border bg-bg accent-[#38BDF8]"
                checked={filters.requireTests}
                disabled={testsPaused}
                aria-describedby={testsPaused ? `${uid}-tests-note` : undefined}
                onChange={(e) => set("requireTests", e.target.checked)}
              />
              只看有可核实实测资料的品牌
            </label>
            {testsPaused ? (
              <p id={`${uid}-tests-note`} className="mt-1.5 text-xs leading-5 text-muted">
                {SITE_TEST_OPTIONS_NOTE}
              </p>
            ) : null}
          </div>

          {oneTimeConflict ? (
            <p className="rounded-lg border border-warning/30 px-3 py-2 text-xs leading-5 text-warning/90" role="status">
              一次性流量包没有月均价，也没有每月流量；选「一次性」时，请把月付预算和套餐流量设为不限。
            </p>
          ) : null}
          {/* 2026-11-18 起：套餐条件要由同一个套餐同时满足（lib/filters.ts 的 matchingPlans） */}
          <p className="text-xs leading-5 text-muted">
            月付预算、套餐流量、每 GB 成本与购买周期要由同一个套餐同时满足。卡片上会写出符合条件的套餐里决定当前排序的那一个（默认顺序时是付款最少的），排序就按它来排。
          </p>
        </div>
      </form>

      <div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted" aria-live="polite">
            {waiting ? (
              // 载入中不报匹配数：那时还没有结果
              planState?.status === "error" ? (
                "套餐资料没有载入成功"
              ) : (
                "正在载入套餐资料…"
              )
            ) : (
              <>
                匹配 <span className="tnum font-semibold text-text">{sorted.length}</span> / {brands.length} 个品牌
                {excludedForMissing > 0 ? (
                  <span className="ml-2 text-xs">（{excludedForMissing} 个品牌因相关字段暂无可核实数据未纳入）</span>
                ) : null}
              </>
            )}
          </p>
          <label className="flex items-center gap-2 text-sm text-muted">
            排序
            <select className="select w-auto min-w-44" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="排序方式">
              <option value="default">默认（收录顺序）</option>
              <option value="price-asc">月均价格 从低到高</option>
              <option value="price-desc">月均价格 从高到低</option>
              <option value="traffic-desc">流量 从多到少</option>
              <option value="traffic-asc">流量 从少到多</option>
              <option value="gb-asc">每 GB 成本 从低到高</option>
            </select>
          </label>
        </div>
        {oneTimeSortNote ? (
          <p className="mt-2 text-xs text-muted" role="status">
            {oneTimeSortNote}
          </p>
        ) : null}

        {waiting ? (
          // 上面匹配数那一行已经播报载入中或失败，卡片只做显示，不再播报一遍（审计 A-4）
          <div className="mt-4">
            <DataLoadState status={planState?.status === "error" ? "error" : "loading"} what="套餐资料" detail={PLAN_DATA_DETAIL} onRetry={retry} announce={false} />
          </div>
        ) : sorted.length === 0 ? (
          <div className="card mt-4 px-6 py-12 text-center">
            <p className="text-base font-semibold">没有符合条件的品牌</p>
            <p className="mt-2 text-sm text-muted">
              请放宽筛选条件。注意：缺少可核实数据的字段不会参与匹配，这是为了避免用猜测值误导你。
            </p>
            <button type="button" className="btn-secondary btn-sm mt-4" onClick={() => setFilters(DEFAULT)}>
              重置筛选
            </button>
          </div>
        ) : (
          <>
            {/* 手机上先显示前 MOBILE_INITIAL_CARDS 张，其余卡片仍在 HTML 里，只用 CSS 收起（审计 UI-12） */}
            <ul
              id={`${uid}-results`}
              className="mt-4 grid gap-3 md:grid-cols-2"
              data-mobile-collapsed={!showAllCards && sorted.length > MOBILE_INITIAL_CARDS ? "" : undefined}
            >
              {sorted.map((b) => (
                // cv-card：离视口较远的卡片跳过排版与绘制（审计 PF-03），HTML 里的文字和链接不变；父级 <ul> 是 grid，不是 flex 行
                <li key={b.id} className="card card-hover cv-card min-w-0 p-5" style={CARD_DEFER_STYLE}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <BrandIcon name={b.name} icon={b.icon} size={40} />
                      <div className="min-w-0">
                        {/* 列表里的链接不预取（审计 PF-02）：卡片多，滚动一遍会预取十几个品牌页 */}
                        <Link href={`/brands/${b.slug}/`} prefetch={false} className="text-lg font-semibold text-text hover:text-primary">
                          {b.name}
                        </Link>
                        {b.nameEn ? <span className="ml-2 text-sm text-muted">{b.nameEn}</span> : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {b.isExample ? <ExampleBadge /> : null}
                      {b.sponsored ? <SponsoredBadge /> : null}
                      <StatusBadge status={b.dataStatus} />
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <Item label={planLevel ? "全部套餐中最低月均" : "最低月均"}>
                      {b.lowestMonthly ? (
                        <>
                          <span className="tnum font-semibold text-text">{formatMoney(b.lowestMonthly.value)}</span>
                          <span className="block text-xs text-muted">
                            {b.lowestMonthly.billingLabel}一次付 {formatMoney(b.lowestMonthly.price)}
                          </span>
                        </>
                      ) : (
                        <span className="no-data">暂无可核实数据</span>
                      )}
                    </Item>
                    <Item label={planLevel ? "全部套餐中最低每 GB" : "最低每 GB"}>
                      {b.lowestCostPerGB ? (
                        <>
                          <span className="tnum font-semibold text-text">{formatCostPerGB(b.lowestCostPerGB.value)}</span>
                          {/* 最低单价多半来自年付或多年付：写明是哪一档、要一次付多少，不让它读成按月付款的单价（说明在服务端用全部套餐算好） */}
                          <span className="block text-xs text-muted">{b.lowestCostPerGBNote}</span>
                        </>
                      ) : (
                        <span className="no-data">暂无可核实数据</span>
                      )}
                    </Item>
                    <Item label={planLevel ? "全部套餐中最大月流量" : "最大月流量"}>
                      {b.maxMonthlyTrafficGB !== null ? <span className="tnum">{formatGB(b.maxMonthlyTrafficGB)}</span> : <span className="no-data">暂无可核实数据</span>}
                    </Item>
                    {/* 平均延迟只取本站实测且有延迟读数的记录；没有读数就照实显示暂无可核实数据，不借用品牌方的数据 */}
                    <Item label="平均延迟">
                      {b.speed.avgLatencyMs !== null ? (
                        <>
                          <span className="tnum font-semibold text-text">{formatNumber(b.speed.avgLatencyMs, 0, " ms")}</span>
                          <span className="block text-xs text-muted">
                            本站实测 {b.speed.count} 条 · {b.speed.regionCount} 个地区
                          </span>
                        </>
                      ) : (
                        <span className="no-data">暂无可核实数据</span>
                      )}
                    </Item>
                  </dl>
                  <MatchedPlan plans={matched[b.id]} sort={sort} />
                  <BrandCardNotes card={b.card} />
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-xs text-muted">更新：{b.updatedAt}</span>
                    {/* 审计 KW-09：读屏与抓取看到「查看资料：品牌名」，不是十几个相同的「查看资料 →」 */}
                    <Link href={`/brands/${b.slug}/`} prefetch={false} className="text-sm font-medium text-primary hover:underline">
                      查看资料<span className="sr-only">：{b.name}</span>
                      <span aria-hidden="true"> →</span>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            {sorted.length > MOBILE_INITIAL_CARDS ? (
              <button
                type="button"
                className="btn-secondary mt-4 w-full md:hidden"
                aria-controls={`${uid}-results`}
                aria-expanded={showAllCards}
                onClick={() => setShowAllCards((v) => !v)}
              >
                {showAllCards ? `收起，只看前 ${MOBILE_INITIAL_CARDS} 个品牌` : `展开更多（还有 ${sorted.length - MOBILE_INITIAL_CARDS} 个品牌）`}
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/** 代表套餐是按什么选出来的：和当前排序一致，排序就按卡片上写的这个套餐来排 */
function representativeLabel(p: FilterPlan, sort: SortKey): string {
  if (sort === "price-asc" || sort === "price-desc") return p.months === null ? "付款最少的是" : "月均最低的是";
  if (sort === "traffic-desc" || sort === "traffic-asc") return p.months === null ? "总流量最大的是" : "每月流量最大的是";
  if (sort === "gb-asc") return "每 GB 成本最低的是";
  return "付款最少的是";
}

/**
 * 有套餐条件时，写出符合条件的套餐里决定当前排序的那一个（lib/filters.ts 的 representativePlan）：
 * 付款方式与实际付款金额、流量、每 GB 成本。长周期写明一次付清和折合月均，一次性流量包写总流量，
 * 免得把它们读成按月付款。没有套餐条件时不显示。
 */
function MatchedPlan({ plans, sort }: { plans: FilterPlan[] | undefined; sort: SortKey }) {
  const p = plans ? representativePlan(plans, sort) : null;
  if (!plans || !p) return null;
  const pay =
    p.months === 1
      ? `月付 ${formatMoney(p.price, p.currency)}`
      : p.months === null
        ? `${p.billingLabel}，一次付 ${formatMoney(p.price, p.currency)}`
        : `${p.billingLabel}，一次付 ${formatMoney(p.price, p.currency)}（折合每月 ${formatMoney(p.monthlyEquivalent, p.currency)}）`;
  const traffic = p.monthlyTrafficGB !== null ? `每月 ${formatGB(p.monthlyTrafficGB)}` : p.totalTrafficGB !== null ? `共 ${formatGB(p.totalTrafficGB)}` : `流量${NO_DATA_LABEL}`;
  return (
    <p className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-5 text-slate-200">
      <span className="text-muted">{plans.length > 1 ? `符合条件的套餐有 ${plans.length} 个，${representativeLabel(p, sort)}：` : "符合条件的套餐："}</span>
      {p.name} · {pay} · {traffic} · {formatCostPerGB(p.costPerGB)}
    </p>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function SelectField<T extends string | number | null>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string | number;
  options: { label: string; value: T }[];
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={String(o.value)} value={o.value === null ? "" : String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
