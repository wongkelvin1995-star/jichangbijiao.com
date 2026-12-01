"use client";

import { useId, useMemo, useState } from "react";

import { BRAND_TAGS } from "@/lib/brand-tags";
import {
  applyExplorerFilters,
  countActiveExplorerFilters,
  DEFAULT_EXPLORER_FILTERS,
  EXPLORER_SORT_OPTIONS,
  isPlanLevelActive,
  rankBrands,
  type ExplorerSortKey,
} from "@/lib/explorer";
import { decodeExplorerBrands, type ExplorerBrand, type ExplorerBrandWire } from "@/lib/explorer-view";
import { CLIENT_PLATFORM_LABEL, NO_DATA_LABEL } from "@/lib/format";
import { MOBILE_INITIAL_CARDS } from "@/lib/mobile-list";
import { PLAN_KIND_ORDER } from "@/lib/price-board";
import { regionsForDisplay } from "@/lib/regions";
import { SITE_TEST_OPTION_SUFFIX, SITE_TEST_SORTS, siteTestOptionsPaused } from "@/lib/site-test-filters";
import type { ClientPlatform } from "@/lib/types";

import { BrandCard } from "../brand/BrandCard";
import { EMPTY_EXPLORER_FORM, ExplorerFilterPanel, toExplorerFilters, type ExplorerForm } from "./ExplorerFilters";

const ALL_PLATFORMS = Object.keys(CLIENT_PLATFORM_LABEL) as ClientPlatform[];

/**
 * 品牌搜索、高级筛选与排序（lib/explorer.ts）加品牌卡片列表。
 * 首次渲染没有任何条件、按收录顺序，服务端输出的 HTML 里就有全部品牌卡片。
 * 选项（套餐类型、地区、客户端、分类）都从传入的品牌数据里算出来，新增品牌不用改这里。
 * 品牌资料是服务端挑选后的精简载荷（lib/explorer-view.ts），这里解码一次，服务端渲染和浏览器里用的是同一份数据。
 */
export function BrandExplorer({ brands: wire, showTagFilter = true }: { brands: ExplorerBrandWire[]; showTagFilter?: boolean }) {
  const uid = useId();
  const brands = useMemo(() => decodeExplorerBrands(wire), [wire]);
  const panelId = `${uid}-filters`;
  const [form, setForm] = useState<ExplorerForm>(EMPTY_EXPLORER_FORM);
  const [sort, setSort] = useState<ExplorerSortKey>("default");
  const [panelOpen, setPanelOpen] = useState(false);
  const [showAllCards, setShowAllCards] = useState(false);
  // 实测口径暂停、这批品牌一条本站记录都没有时，依赖本站实测的排序与状态选项停用并加说明（站长 2026-11-26 默认决定）
  const siteTestsPaused = useMemo(() => siteTestOptionsPaused(brands), [brands]);

  const options = useMemo(
    () => ({
      kinds: PLAN_KIND_ORDER.filter((k) => brands.some((b) => b.planKinds.includes(k))),
      regions: regionsForDisplay(brands.flatMap((b) => b.regions ?? [])),
      platforms: ALL_PLATFORMS.filter((p) => brands.some((b) => b.clientPlatforms?.includes(p))),
      tags: BRAND_TAGS.filter((t) => brands.some((b) => b.tags.includes(t.id))),
    }),
    [brands],
  );

  const filters = useMemo(() => toExplorerFilters(form), [form]);
  const result = useMemo(() => applyExplorerFilters(brands, filters), [brands, filters]);
  const { ranked, unranked } = useMemo(() => rankBrands(result.results, sort), [result, sort]);

  const activeCount = countActiveExplorerFilters(filters);
  // 折叠按钮上的数字只算面板里的条件，搜索框在面板外面
  const panelCount = countActiveExplorerFilters({ ...filters, query: DEFAULT_EXPLORER_FILTERS.query });
  const planLevel = isPlanLevelActive(filters);
  const showRank = sort !== "default" && sort !== "updated-desc";
  const metricLabel = EXPLORER_SORT_OPTIONS.find((o) => o.key === sort)?.metricLabel ?? null;
  const total = ranked.length + unranked.length;
  // 默认只有一个列表时，手机上先显示前几张（审计 UI-12）；按指标排序分成两个列表时不收起
  const collapsible = unranked.length === 0 && ranked.length > MOBILE_INITIAL_CARDS;
  const matchedPlans = (b: ExplorerBrand) => (planLevel ? (result.matchedPlanCount[b.id] ?? null) : null);

  const patch = (change: Partial<ExplorerForm>) => setForm((f) => ({ ...f, ...change }));
  const reset = () => setForm(EMPTY_EXPLORER_FORM);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div role="search" className="min-w-0 flex-1">
          <label htmlFor={`${uid}-q`} className="label">
            搜索品牌：中文名、英文名或别名
          </label>
          <input
            id={`${uid}-q`}
            type="search"
            className="input text-base sm:text-sm"
            placeholder="输入品牌名称"
            autoComplete="off"
            enterKeyHint="search"
            value={form.query}
            onChange={(e) => patch({ query: e.target.value })}
          />
        </div>
        <div className="min-w-0 sm:w-60">
          <label htmlFor={`${uid}-sort`} className="label">
            排序方式
          </label>
          <select id={`${uid}-sort`} className="select" value={sort} onChange={(e) => setSort(e.target.value as ExplorerSortKey)}>
            {EXPLORER_SORT_OPTIONS.map((o) => {
              const paused = siteTestsPaused && SITE_TEST_SORTS.includes(o.key);
              return (
                <option key={o.key} value={o.key} disabled={paused}>
                  {`${o.label}${paused ? SITE_TEST_OPTION_SUFFIX : ""}`}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <button
        type="button"
        className="btn-secondary mt-3 w-full justify-between lg:hidden"
        aria-expanded={panelOpen}
        aria-controls={panelId}
        onClick={() => setPanelOpen((open) => !open)}
      >
        <span className="tnum">筛选条件（{panelCount}）</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ${panelOpen ? "rotate-180" : ""}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div className="mt-4 grid gap-6 lg:mt-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <ExplorerFilterPanel
          id={panelId}
          className={`${panelOpen ? "" : "hidden"} lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto`}
          form={form}
          onChange={patch}
          onReset={reset}
          activeCount={activeCount}
          kinds={options.kinds}
          regions={options.regions}
          platforms={options.platforms}
          tags={options.tags}
          showTagFilter={showTagFilter}
          siteTestsPaused={siteTestsPaused}
        />

        <div className="min-w-0">
          <p className="text-sm leading-6 text-muted" aria-live="polite">
            匹配 <span className="tnum font-semibold text-text">{total}</span> / <span className="tnum">{brands.length}</span> 个品牌
            {result.excludedForMissing > 0 ? (
              <span className="tnum mt-0.5 block text-xs">
                {result.excludedForMissing} 个品牌因相关字段{NO_DATA_LABEL}未纳入
              </span>
            ) : null}
          </p>

          {total === 0 ? (
            <div className="card mt-4 px-5 py-10 text-center">
              <p className="text-base font-semibold">没有符合条件的品牌</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                可以放宽价格或流量范围，或减少所选的地区与客户端。资料里没有可核实数据的字段不参与匹配，不会用猜测值代替。
              </p>
              <button type="button" className="btn-secondary btn-sm mt-4" onClick={reset}>
                重置全部条件
              </button>
            </div>
          ) : (
            <>
              {ranked.length ? (
                <>
                  {/* 手机上先显示前 MOBILE_INITIAL_CARDS 张，其余卡片仍在 HTML 里，只用 CSS 收起（审计 UI-12） */}
                  <ul id={`${uid}-list`} className="mt-4 grid gap-4 md:grid-cols-2" data-mobile-collapsed={collapsible && !showAllCards ? "" : undefined}>
                    {ranked.map((b, i) => (
                      <BrandCard key={b.id} brand={b} rank={showRank ? i + 1 : null} matchedPlans={matchedPlans(b)} />
                    ))}
                  </ul>
                  {collapsible ? (
                    <button
                      type="button"
                      className="btn-secondary mt-4 w-full md:hidden"
                      aria-controls={`${uid}-list`}
                      aria-expanded={showAllCards}
                      onClick={() => setShowAllCards((v) => !v)}
                    >
                      {showAllCards ? `收起，只看前 ${MOBILE_INITIAL_CARDS} 个品牌` : `展开更多（还有 ${ranked.length - MOBILE_INITIAL_CARDS} 个品牌）`}
                    </button>
                  ) : null}
                </>
              ) : null}

              {unranked.length ? (
                <>
                  <p className="mt-6 rounded-xl border border-dashed border-border bg-surface/50 px-4 py-3 text-sm leading-6 text-muted">
                    {sort === "score-desc" && ranked.length === 0 ? (
                      // 没有综合分是因为实测口径暂停时写口径，不写成品牌「不符合条件」
                      unranked.some((b) => b.statuses.score.pausedDimensions > 0) ? (
                        "实测维度暂不计分，综合分暂不计算，以下按收录顺序列出；按已核实资料排出的名次见机场排行榜里的资料面排名"
                      ) : (
                        "当前暂无符合完整评分条件的品牌，以下按收录顺序列出"
                      )
                    ) : (
                      <span className="tnum">
                        以下 {unranked.length} 个品牌没有「{metricLabel}」的数据，未参与排序，按收录顺序列出
                      </span>
                    )}
                  </p>
                  <ul className="mt-4 grid gap-4 md:grid-cols-2">
                    {unranked.map((b) => (
                      <BrandCard key={b.id} brand={b} matchedPlans={matchedPlans(b)} />
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
