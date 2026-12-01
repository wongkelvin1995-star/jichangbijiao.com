"use client";

import Link from "next/link";
import { useId, useMemo, useState, useSyncExternalStore, type KeyboardEvent } from "react";

import { REGION_GUIDES } from "@/lib/region-guides";
import { MAJOR_REGIONS } from "@/lib/regions";
import { buildRegionOverview, type ExternalBatchSummary } from "@/lib/speed-center";
import type { RegionCode } from "@/lib/types";
import type { SpeedTestView } from "@/lib/view-models";

import { MetricGuideCards } from "./MetricGuideCards";
import { RegionGuidePanel, type RegionPanelMode } from "./RegionGuidePanel";
import { RouteDiagram } from "./RouteDiagram";

/**
 * 节点性能实验室：按地区说明线路特点与测速方法，并在有本站实测记录时展示这些记录。
 *
 * 三种用法：
 *  - 完整模式（默认）：/speedtests/ 使用。地区选择、八个区块的地区面板、连接路径示意图、六张指标卡。
 *  - compact：首页与排行榜页使用。地区选择、精简的地区面板、六张指标卡、进入实验室的按钮。
 *  - recordsOnly：只有地区选择与各地区的实测记录状态，给已经有自己正文的页面用（例如品牌页），不重复输出说明文字。
 *
 * 规则：
 *  - 地区按钮上的数字是该地区真实的本站实测记录数；没有记录显示“待测”，不显示 0。
 *  - 所有地区的面板都输出在服务端 HTML 里，未选中的用 hidden 属性隐藏，文字可以被抓取。
 *  - 图表只在所选地区有本站记录时渲染，并按需加载；没有记录时不画任何坐标轴或示例曲线。
 *  - 品牌方或第三方提供的数据（external）只带出数量与入口，不计入记录数，也不显示读数。
 */

export interface NodePerformanceLabProps {
  /** 本站实测的测速记录（lib/view-models.ts 的 getAllSpeedTestViews），可以为空 */
  tests: SpeedTestView[];
  /** 品牌方或第三方提供的节点批量测速摘要（getExternalBatchSummaries），本站未复测 */
  external: ExternalBatchSummary[];
  compact?: boolean;
  /** 只显示地区选择与实测记录状态；此时 compact 只决定记录表列出多少条、是否画图 */
  recordsOnly?: boolean;
  /**
   * 组件内最高一级标题的级别。完整模式默认 2（直接放在页面 H1 之下），
   * 其余模式默认 3（放在已经有 H2 的模块里）。
   */
  headingLevel?: 2 | 3;
  /** 已发布的教程地址（以 / 结尾的站内路径）；传入后地区面板只链接到其中存在的教程 */
  availableGuides?: string[];
  /** 只列出这些地区（品牌页按品牌资料里的地区）；不传或一个都对不上时列出全部主要地区 */
  regions?: readonly RegionCode[] | null;
}

const LAB_PATH = "/speedtests/";

/** 页内锚点的前缀：/speedtests/#region-jp 打开时直接选中日本 */
const HASH_PREFIX = "region-";

/** 精简模式下记录表最多列出的条数 */
const COMPACT_ROW_LIMIT = 5;

/** 有说明文字的主要地区，顺序与 lib/regions.ts 一致；地区的数量和名称都来自数据，不在这里写死 */
const LAB_REGIONS = MAJOR_REGIONS.flatMap((info) => {
  const guide = REGION_GUIDES.find((g) => g.code === info.code);
  return guide ? [{ info, guide }] : [];
});

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function subscribeToNothing(): () => void {
  return () => {};
}

function readHash(): string {
  return window.location.hash;
}

function readNoHash(): string {
  return "";
}

/** 地址里的 #region-xx 对应哪个地区；写的不是实验室里的地区时为 null */
function regionFromHash(hash: string): RegionCode | null {
  const id = hash.replace(/^#/, "").toLowerCase();
  if (!id.startsWith(HASH_PREFIX)) return null;
  const code = id.slice(HASH_PREFIX.length).toUpperCase();
  return LAB_REGIONS.find((r) => r.info.code === code)?.info.code ?? null;
}

function ArrowIcon() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const TAB_BASE =
  "flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-center transition-colors duration-200 lg:flex-row lg:justify-between lg:gap-2 lg:px-4";
const TAB_ON = "border-primary/60 bg-primary/15 text-text shadow-[0_0_0_1px_rgba(54,197,240,0.18),0_12px_30px_-20px_rgba(54,197,240,0.8)]";
const TAB_OFF = "border-border bg-surface text-muted hover:border-primary/40 hover:bg-surface-hover hover:text-text";

export function NodePerformanceLab({ tests, external, compact = false, recordsOnly = false, headingLevel, availableGuides, regions }: NodePerformanceLabProps) {
  const uid = useId();
  // 实际列出的地区：传了 regions 就只列其中有说明文字的主要地区，一个都对不上时退回全部主要地区
  const labRegions = useMemo(() => {
    const only = regions?.length ? LAB_REGIONS.filter((r) => regions.includes(r.info.code)) : [];
    return only.length ? only : LAB_REGIONS;
  }, [regions]);
  const mode: RegionPanelMode = recordsOnly ? "records" : compact ? "compact" : "full";
  // 页内锚点只在完整模式下生效：其他页面上的地区选择不读也不写地址
  const anchors = mode === "full";
  const hash = useSyncExternalStore(anchors ? subscribeToHash : subscribeToNothing, anchors ? readHash : readNoHash, readNoHash);
  // 手动选中的地区，连同选中时的地址锚点一起记下：之后锚点变了（例如点了页内链接），以新的锚点为准
  const [picked, setPicked] = useState<{ code: RegionCode; hash: string } | null>(null);
  // 最近一次从地址锚点 #region-xx 读到的地区：锚点换成别的页内锚点（例如面板里的 #record-requirements）时，
  // 没有手动选过地区就停在这个地区，不退回默认地区（审计 E-R2）
  const [lastHashRegion, setLastHashRegion] = useState<RegionCode | null>(null);

  const regionData = useMemo(() => {
    const overview = buildRegionOverview(tests);
    return new Map(
      labRegions.map(({ info }) => [
        info.code,
        {
          records: tests.filter((t) => t.region === info.code),
          latestAt: overview.find((o) => o.region === info.code)?.latestAt ?? null,
          external: external.filter((s) => s.regions.some((r) => r.region === info.code)),
        },
      ]),
    );
  }, [tests, external, labRegions]);

  if (!labRegions.length) return null;

  const countOf = (code: RegionCode): number => regionData.get(code)?.records.length ?? 0;
  // 默认选中第一个有本站记录的地区；都没有记录时选第一个地区
  const defaultRegion = (labRegions.find((r) => countOf(r.info.code) > 0) ?? labRegions[0]).info.code;
  const hashRegion = regionFromHash(hash);
  // 渲染时记下新读到的地区（按上一次渲染调整状态的写法：只在地区变了时更新，不会反复渲染）
  if (hashRegion !== null && hashRegion !== lastHashRegion) setLastHashRegion(hashRegion);
  const region = picked !== null && picked.hash === hash ? picked.code : (hashRegion ?? picked?.code ?? lastHashRegion ?? defaultRegion);

  const sectionLevel = headingLevel ?? (mode === "full" ? 2 : 3);
  const SectionTitle = sectionLevel === 2 ? "h2" : "h3";
  // 完整模式下地区面板排在“各地区”小节标题之下，低一级；其余模式没有这个小节标题
  const panelLevel = (mode === "full" ? sectionLevel + 1 : sectionLevel) as 2 | 3 | 4;
  const itemLevel = (sectionLevel + 1) as 3 | 4;

  const tabId = (code: RegionCode): string => (anchors ? `${HASH_PREFIX}${code.toLowerCase()}` : `${uid}-tab-${code}`);
  const panelId = (code: RegionCode): string => `${uid}-panel-${code}`;
  const select = (code: RegionCode): void => setPicked({ code, hash });

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const last = labRegions.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight":
        next = index === last ? 0 : index + 1;
        break;
      case "ArrowLeft":
        next = index === 0 ? last : index - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    const code = labRegions[next].info.code;
    select(code);
    document.getElementById(tabId(code))?.focus();
  }

  const showCharts = mode === "full" || (mode === "records" && !compact);
  const rowLimit = mode === "compact" || (mode === "records" && compact) ? COMPACT_ROW_LIMIT : undefined;
  const labHref = region === defaultRegion ? LAB_PATH : `${LAB_PATH}#${HASH_PREFIX}${region.toLowerCase()}`;

  const regionArea = (
    <>
      <div role="tablist" aria-label="节点地区" className="grid grid-cols-[repeat(auto-fit,minmax(4.75rem,1fr))] gap-2">
        {labRegions.map(({ info }, i) => {
          const selected = info.code === region;
          const count = countOf(info.code);
          return (
            <button
              key={info.code}
              type="button"
              role="tab"
              id={tabId(info.code)}
              aria-selected={selected}
              aria-controls={panelId(info.code)}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(info.code)}
              onKeyDown={(event) => onTabKeyDown(event, i)}
              className={`${TAB_BASE} ${selected ? TAB_ON : TAB_OFF}`}
            >
              <span className="text-sm leading-5 font-semibold">{info.label}</span>
              {/* 「待测 / N 条」是披露信息，字号不小于 12px（审计 UI-04） */}
              <span className={`tnum text-xs leading-4 ${count > 0 ? "font-semibold text-accent" : selected ? "text-primary" : "text-muted/80"}`}>
                <span className="sr-only">，本站实测记录：</span>
                {count > 0 ? `${count} 条` : "待测"}
              </span>
            </button>
          );
        })}
      </div>

      {labRegions.map(({ info, guide }) => {
        const data = regionData.get(info.code);
        const active = info.code === region;
        return (
          <div
            key={info.code}
            role="tabpanel"
            id={panelId(info.code)}
            aria-labelledby={tabId(info.code)}
            hidden={!active}
            tabIndex={0}
            // 切换地区时淡入；首次渲染不加动画，正文不必等动画结束才出现
            className={`mt-5 min-w-0 rounded-2xl ${picked !== null ? "fade-up" : ""}`}
          >
            <RegionGuidePanel
              guide={guide}
              label={info.label}
              summary={info.description}
              records={data?.records ?? []}
              latestAt={data?.latestAt ?? null}
              external={data?.external ?? []}
              mode={mode}
              showCharts={showCharts && active}
              rowLimit={rowLimit}
              headingLevel={panelLevel}
              availableGuides={availableGuides}
            />
          </div>
        );
      })}
    </>
  );

  return (
    <div className={`min-w-0 ${mode === "full" ? "space-y-14" : "space-y-10"}`}>
      {mode === "full" ? (
        <section aria-labelledby={`${uid}-regions`}>
          <SectionTitle id={`${uid}-regions`} className="text-2xl font-bold tracking-tight">
            各地区节点的线路特点与实测记录
          </SectionTitle>
          <p className="mt-2 mb-6 max-w-3xl text-sm leading-6 text-muted sm:text-base sm:leading-7">
            选择一个地区，查看当地的网络连接特点、影响延迟和速度的因素、适合的测速方法，以及本站在该地区公开的实测记录。
          </p>
          {regionArea}
        </section>
      ) : (
        <div>
          <p className="mb-3 text-sm leading-6 text-muted">
            {mode === "compact" ? "选择一个地区，查看当地节点的线路特点和本站实测记录的状态。" : "按地区查看本站实测记录。"}
          </p>
          {regionArea}
        </div>
      )}

      {mode === "full" ? (
        <section aria-labelledby={`${uid}-route`}>
          <SectionTitle id={`${uid}-route`} className="text-2xl font-bold tracking-tight">
            一次连接经过哪些环节
          </SectionTitle>
          <p className="mt-2 mb-6 max-w-3xl text-sm leading-6 text-muted sm:text-base sm:leading-7">
            延迟、抖动和丢包不一定出在节点上。看懂数据从设备到目标网站依次经过哪几段，才知道一个读数偏高时该先查哪里。
          </p>
          <RouteDiagram headingLevel={itemLevel} />
        </section>
      ) : null}

      {mode !== "records" ? (
        <section aria-labelledby={`${uid}-metrics`}>
          <SectionTitle id={`${uid}-metrics`} className={mode === "full" ? "text-2xl font-bold tracking-tight" : "text-xl font-bold tracking-tight"}>
            测速指标怎么看
          </SectionTitle>
          <p className="mt-2 mb-5 max-w-3xl text-sm leading-6 text-muted sm:text-base sm:leading-7">
            点开一项，查看指标解释、常见影响因素和基本判断方法。其中的数值是常用的经验参考，不是任何品牌的测量结果。
          </p>
          <MetricGuideCards headingLevel={itemLevel} />
        </section>
      ) : null}

      {mode === "compact" ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border/70 pt-6">
          <p className="max-w-xl text-sm leading-6 text-muted">各地区的完整说明、连接路径示意图和测速方法都在节点性能实验室。</p>
          <Link href={labHref} className="btn-secondary">
            查看节点性能实验室
            <ArrowIcon />
          </Link>
        </div>
      ) : null}

      {mode === "records" ? (
        <p className="text-sm leading-6 text-muted">
          各地区的线路说明与测速方法见
          <Link href={LAB_PATH} className="link-inline ml-1">
            节点性能实验室
          </Link>
          。
        </p>
      ) : null}
    </div>
  );
}
