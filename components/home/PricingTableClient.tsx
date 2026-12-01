"use client";

import Link from "next/link";
import { memo, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";

import { deviceLimitLabel, formatMoney, NO_DATA_LABEL, PLAN_TIER_LABEL, VERIFICATION_LABEL } from "@/lib/format";
import { formatCostPerGB } from "@/lib/pricing";
import {
  CLAIM_NOTES_DISCLAIMER,
  decodePricingTable,
  DEFAULT_PRICING_FILTERS,
  filterAndSortPricingRows,
  periodLabel,
  PRICING_TABLE_ROWS,
  trafficLabel,
  type PlanTier,
  type PricingFilters,
  type PricingRow,
  type PricingSort,
  type PricingTableData,
} from "@/lib/pricing-table";
import type { BillingCycle, VerificationStatus } from "@/lib/types";

import { ExampleBadge } from "../ui/StatusBadge";
import styles from "./pricing-table.module.css";

type View = "auto" | "table" | "cards";

/** 价格表的显示选项；components/home/PricingTable.tsx 原样转交，不传时用这里的默认值 */
export interface PricingTableOptions {
  /** 首页精简版：固定显示前 PRICING_TABLE_ROWS.compact 行，加「查看全部」链接 */
  compact?: boolean;
  showBrandFilter?: boolean;
  /** 每行的品牌名链接到品牌页；品牌页自己的套餐表可以传 false，去掉指向本页的链接 */
  brandLinks?: boolean;
  /** 卡片排版先显示的个数（默认 PRICING_TABLE_ROWS.initial） */
  initialRows?: number;
  /** 结果不超过这个数时不分批，全部显示（默认 PRICING_TABLE_ROWS.threshold） */
  revealThreshold?: number;
}

/** 与 pricing-table.module.css 的卡片 / 表格分界一致（Tailwind md = 48rem） */
const WIDE_QUERY = "(min-width: 48rem)";

const CYCLES: { value: BillingCycle | "all"; label: string }[] = [
  { value: "all", label: "全部周期" },
  { value: "monthly", label: "月付" },
  { value: "quarterly", label: "季付" },
  { value: "semiannual", label: "半年付" },
  { value: "annual", label: "年付" },
  { value: "biennial", label: "两年付" },
  { value: "triennial", label: "三年付" },
  { value: "one_time", label: "一次性" },
];

const TIERS: { value: PlanTier | "all"; label: string }[] = [
  { value: "all", label: "全部类别" },
  { value: "period", label: PLAN_TIER_LABEL.period },
  { value: "annual_lite", label: PLAN_TIER_LABEL.annual_lite },
  { value: "one_time", label: PLAN_TIER_LABEL.one_time },
  { value: "custom", label: PLAN_TIER_LABEL.custom },
];

/** 与 components/ui/StatusBadge.tsx 相同的配色；圆点由 CSS 伪元素画，不再是一个元素 */
const STATUS_CLASS: Record<VerificationStatus, string> = { verified: "badge-success", pending: "badge-warning", unverified: "badge-neutral", outdated: "badge-danger" };
const cycleClass = (c: BillingCycle) => (c === "monthly" ? "badge-primary" : c === "one_time" ? "badge-secondary" : "badge-neutral");

function subscribeWide(onChange: () => void) {
  const m = window.matchMedia(WIDE_QUERY);
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
}
const getWide = () => window.matchMedia(WIDE_QUERY).matches;
/** 服务端不知道屏宽：两个按钮都不标按下，按下的样子由 CSS 按屏宽给出 */
const getWideOnServer = () => null;

/**
 * 不运行脚本时的补救样式（审计 C-R2-08）：手机的卡片排版把带 data-more 的卡片也显示出来，
 * 只靠脚本工作的元素（视图切换、「再显示 / 显示全部」、「当前显示前 N 个」，都带 data-needs-js）藏起来。
 * 只用 data 属性选择：CSS Module 的类名构建后带哈希；data-view、data-more 只有价格表用。
 * 媒体查询与 pricing-table.module.css 卡片排版 B 段相同。文字里没有引号和尖括号，服务端 HTML 原样输出。
 */
const NOSCRIPT_CSS = "@media (max-width:47.99rem){[data-view] tbody tr[data-more]{display:grid!important}}[data-view] [data-needs-js]{display:none!important}";

/** 元素现在能不能滚动：overflow 允许滚动，而且内容确实比框大 */
function canScroll(el: HTMLElement): boolean {
  const s = getComputedStyle(el);
  const scrolls = (o: string) => o === "auto" || o === "scroll";
  return (scrolls(s.overflowX) && el.scrollWidth > el.clientWidth) || (scrolls(s.overflowY) && el.scrollHeight > el.clientHeight);
}

/**
 * 滚动框现在能不能滚（审计 C-R2-07），返回给框用的 ref 回调和结果。
 * 服务端与水合时一律按「能滚」输出，与原来的标记相同，没有水合差异；水合后由 ResizeObserver 量框和表格的尺寸，
 * 卡片排版、宽屏表格（overflow: clip）这类滚不动的情况改为 false，框就不再是键盘的一个 Tab 停留点。
 */
function useScrollable(): [(el: HTMLDivElement | null) => (() => void) | undefined, boolean] {
  const [scrollable, setScrollable] = useState(true);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === "undefined") return;
    // 框的尺寸随容器与视口变，表格的尺寸随筛选、分批与视图切换变：两个都量
    const ro = new ResizeObserver(() => setScrollable(canScroll(el)));
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);
  return [ref, scrollable];
}

/**
 * 一行 = 一个套餐。表格和卡片共用这份标记，排版只由 CSS 决定。
 * more：超出卡片排版当前显示数量的行，带 data-more，只有卡片排版的规则把它藏起来；表格排版照常显示，不用 hidden。
 * 套餐说明既是第 9 列，也留在首列的悬停提示（title）里：表格较窄、第 9 列隐藏时仍能看到。
 * 文字先用模板字符串拼好：相邻的文本节点在服务端 HTML 里会多出 <!-- --> 分隔符。
 */
const PlanRow = memo(function PlanRow({ r, more, brandLinks }: { r: PricingRow; more: boolean; brandLinks: boolean }) {
  return (
    <tr data-more={more ? "" : undefined}>
      <th scope="row" title={r.note ?? undefined}>
        {brandLinks ? (
          <Link href={`/brands/${r.brandSlug}/`} prefetch={false}>
            {r.brandName}
          </Link>
        ) : (
          <span>{r.brandName}</span>
        )}
        {r.name}
        {r.tier && r.tier !== "period" ? <span className="badge-neutral">{PLAN_TIER_LABEL[r.tier]}</span> : null}
        {r.isExample ? <ExampleBadge /> : null}
      </th>
      <td>
        <span className={cycleClass(r.billingCycle)}>{r.billingLabel}</span>
        {periodLabel(r)}
      </td>
      <td>{formatMoney(r.price, r.currency)}</td>
      <td>
        {r.monthlyEquivalent !== null ? (
          <>
            {formatMoney(r.monthlyEquivalent, r.currency)}
            <small>{`按 ${r.months} 个月换算`}</small>
          </>
        ) : (
          <span className="no-data">不适用</span>
        )}
      </td>
      <td>{trafficLabel(r)}</td>
      <td>{r.costPerGB !== null ? formatCostPerGB(r.costPerGB) : <span className="no-data">{NO_DATA_LABEL}</span>}</td>
      <td>{deviceLimitLabel(r.deviceLimit)}</td>
      <td>
        <span className={STATUS_CLASS[r.dataStatus]}>{VERIFICATION_LABEL[r.dataStatus]}</span>
        {r.verifiedAt}
      </td>
      <td>{r.note}</td>
    </tr>
  );
});

/**
 * 套餐价格表的交互部分（审计 UI-02、PF-04）：数据由服务端的 components/home/PricingTable.tsx 编码后传入（PF-01）。
 * 一份 <table> 标记，表格 / 卡片两种排版由 CSS 切换；筛选、排序与分批状态只在组件里，不写进网址。
 */
export function PricingTableClient({
  data,
  compact = false,
  showBrandFilter = true,
  brandLinks = true,
  initialRows = PRICING_TABLE_ROWS.initial,
  revealThreshold = PRICING_TABLE_ROWS.threshold,
}: { data: PricingTableData } & PricingTableOptions) {
  const all = useMemo(() => decodePricingTable(data), [data]);
  const [view, setView] = useState<View>("auto");
  const [filters, setFilters] = useState<PricingFilters>(DEFAULT_PRICING_FILTERS);
  // 筛选、排序先更新下拉框本身，行在后台重算，可被下一次操作打断
  const deferred = useDeferredValue(filters);
  const rows = useMemo(() => filterAndSortPricingRows(all, deferred), [all, deferred]);
  const shown = useMemo(() => (compact ? rows.slice(0, PRICING_TABLE_ROWS.compact) : rows), [rows, compact]);
  const [limit, setLimit] = useState<number>(initialRows);
  // 卡片排版显示前 cap 行；结果不多（不超过 revealThreshold）时全部显示；compact 固定行数，没有分批
  const cap = compact ? shown.length : shown.length <= revealThreshold ? shown.length : limit;
  const visible = Math.min(cap, shown.length);
  const revealing = !compact && visible < rows.length;
  // 还剩不到一批时只留「显示全部」：两个按钮做的是同一件事（审计 C-R2-05）
  const moreThanStep = rows.length - visible > PRICING_TABLE_ROWS.step;
  // 只有长表（多于 threshold 行）的滚动框限高、在框里上下滚动；短表（品牌页）随页面滚动，只在框里左右滑（审计 C-R2-04）
  const long = shown.length > PRICING_TABLE_ROWS.threshold;
  const wide = useSyncExternalStore(subscribeWide, getWide, getWideOnServer);
  const shownView: "table" | "cards" | null = view !== "auto" ? view : wide === null ? null : wide ? "table" : "cards";
  const set = <K extends keyof PricingFilters>(key: K, value: PricingFilters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const [scrollRef, scrollable] = useScrollable();
  const tableRef = useRef<HTMLTableElement>(null);

  // 「再显示 / 显示全部」（审计 C-R2-03）：按下时按钮有焦点，就记下第一张新卡片的位置
  const revealFrom = useRef<number | null>(null);
  const reveal = (e: MouseEvent<HTMLButtonElement>, next: number) => {
    revealFrom.current = e.currentTarget === document.activeElement ? visible : null;
    startTransition(() => setLimit(next));
  };
  // 按下的按钮还在（后面还有一批）时焦点留在按钮上。按钮随这次展开消失时焦点会掉到 body，下一次 Tab 跳过刚显示的卡片，
  // 所以把焦点接到第一张新卡片上：卡片里有链接就给链接，没有链接（品牌页）就让卡片本身临时可聚焦（tabindex=-1，失焦后去掉）
  useEffect(() => {
    const from = revealFrom.current;
    revealFrom.current = null;
    if (from === null || visible <= from) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const row = tableRef.current?.tBodies[0]?.rows[from];
    if (!row) return;
    const link = row.querySelector("a");
    if (link) {
      link.focus();
      return;
    }
    row.tabIndex = -1;
    row.addEventListener("blur", () => row.removeAttribute("tabindex"), { once: true });
    row.focus();
  }, [visible]);

  // 只依赖行数据和分批数量：切换视图时 tbody 是同一个元素，React 不会重新渲染任何一行（审计 PF-04）。
  // 所有行都直接输出在 tbody 里，不放进 Suspense：大的 Suspense 区块会被 React 在静态 HTML 里移到 </main> 后面，
  // 靠内联脚本搬回原位，不运行脚本时价格表只剩前几行（2026-11-25 构建实测，已撤回）。
  const body = useMemo(
    () => (
      <tbody>
        {shown.map((r, k) => (
          <PlanRow key={r.i} r={r} more={k >= cap} brandLinks={brandLinks} />
        ))}
      </tbody>
    ),
    [shown, cap, brandLinks],
  );

  return (
    <div className={styles.root} data-view={view} aria-busy={filters !== deferred ? true : undefined}>
      {/* 不运行脚本时：卡片全部显示，藏起不起作用的按钮（审计 C-R2-08，样式见 NOSCRIPT_CSS） */}
      <noscript>
        <style>{NOSCRIPT_CSS}</style>
      </noscript>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="视图切换" className={`inline-flex rounded-xl border border-border bg-surface p-1 ${styles.toggle}`} data-needs-js="">
            <button type="button" data-v="table" aria-pressed={shownView === "table"} className="btn btn-sm rounded-lg" onClick={() => setView("table")}>
              表格
            </button>
            <button type="button" data-v="cards" aria-pressed={shownView === "cards"} className="btn btn-sm rounded-lg" onClick={() => setView("cards")}>
              卡片
            </button>
          </div>
          {showBrandFilter && data.brands.length > 1 ? (
            <select className="select w-auto" value={filters.brand} onChange={(e) => set("brand", e.target.value)} aria-label="筛选品牌">
              <option value="all">全部品牌</option>
              {data.brands.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          ) : null}
          <select className="select w-auto" value={filters.tier} onChange={(e) => set("tier", e.target.value as PricingFilters["tier"])} aria-label="筛选套餐类别">
            {TIERS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <select className="select w-auto" value={filters.cycle} onChange={(e) => set("cycle", e.target.value as PricingFilters["cycle"])} aria-label="筛选计费周期">
            {CYCLES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select className="select w-auto" value={filters.sort} onChange={(e) => set("sort", e.target.value as PricingSort)} aria-label="排序">
            <option value="monthly-asc">月均价格 低→高</option>
            <option value="monthly-desc">月均价格 高→低</option>
            <option value="gb-asc">每 GB 成本 低→高</option>
            <option value="price-asc">一次付款金额 低→高</option>
            <option value="traffic-desc">流量 多→少</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="h-4 w-4 accent-[#38BDF8]" checked={filters.verifiedOnly} onChange={(e) => set("verifiedOnly", e.target.checked)} />
            只看已核实
          </label>
        </div>
        <p className="text-xs text-muted" aria-live="polite">
          共 <span className="tnum text-text">{rows.length}</span> 个套餐
          {/* 只在卡片排版显示：表格排版显示全部行 */}
          {revealing ? <span className={styles.shownCount} data-needs-js="">{`，当前显示前 ${visible} 个`}</span> : null} · 月均价 = 一次付款金额 ÷ 周期月数，仅为换算值
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="card mt-4 px-6 py-12 text-center">
          <p className="font-semibold">暂无符合条件的套餐</p>
          <p className="mt-2 text-sm text-muted">
            {filters.verifiedOnly ? "当前没有已核实的套餐。价格表只在编辑核对来源后才标记“已核实”，待核实套餐仍会显示并带有状态标识。" : "请放宽筛选条件。"}
          </p>
        </div>
      ) : (
        <>
          <p className={styles.hint}>左右滑动查看全部列</p>
          {/* 能滚动时才是可聚焦、带名称的区域（useScrollable）；长表才限高（data-long） */}
          <div
            ref={scrollRef}
            className={styles.scroll}
            data-long={long ? "" : undefined}
            tabIndex={scrollable ? 0 : undefined}
            role={scrollable ? "region" : undefined}
            aria-label={scrollable ? "套餐价格总表" : undefined}
          >
            <table ref={tableRef}>
              <caption className="sr-only">套餐价格总表</caption>
              <thead>
                <tr>
                  <th scope="col">品牌 / 套餐</th>
                  <th scope="col">实际付款周期</th>
                  <th scope="col">一次付款</th>
                  <th scope="col">月均（换算）</th>
                  <th scope="col">流量</th>
                  <th scope="col">每 GB 成本</th>
                  <th scope="col">设备</th>
                  <th scope="col">核实状态</th>
                  <th scope="col">说明</th>
                </tr>
              </thead>
              {body}
            </table>
          </div>
          {revealing ? (
            // 只在卡片排版显示（见 pricing-table.module.css 的 .more）。只剩「显示全部」时它是唯一的按钮，用有边框的样式
            <div className={styles.more} data-needs-js="">
              {moreThanStep ? (
                <button type="button" className="btn-secondary btn-sm" onClick={(e) => reveal(e, visible + PRICING_TABLE_ROWS.step)}>
                  再显示 {PRICING_TABLE_ROWS.step} 个
                </button>
              ) : null}
              <button type="button" className={moreThanStep ? "btn-ghost btn-sm" : "btn-secondary btn-sm"} onClick={(e) => reveal(e, Number.POSITIVE_INFINITY)}>
                显示全部 {rows.length} 个
              </button>
            </div>
          ) : null}
          {/* 套餐说明在卡片里、宽表格的「说明」列和首列的悬停提示里都看得到：备注写了品牌的速度说法时注明是品牌自述（审计 CD-04） */}
          {data.claimNotes ? <p className="mt-3 text-xs leading-5 text-muted">{CLAIM_NOTES_DISCLAIMER}</p> : null}
        </>
      )}

      {compact && rows.length > shown.length ? (
        <div className="mt-4 text-center">
          <Link href="/pricing/" className="btn-secondary btn-sm">
            查看全部 {rows.length} 个套餐 →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
