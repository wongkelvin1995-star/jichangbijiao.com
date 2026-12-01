"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

import type { CompareBrand, CompareIndexBrand } from "@/lib/compare-brand";
import { buildCompareHash, COMPARE_MAX, derivePair, droppedFrom, parseCompareHash, placeInPair, selectPair, swapPair } from "@/lib/compare-store";
import type { LoadState } from "@/lib/static-json";

import { BRAND_ICON_NOTE, BrandIcon } from "../brand/BrandIcon";
import { DataStatusRow } from "../brand/DataStatusRow";
import type { ComparisonLink } from "../home/DualCompare";
import { ExampleBadge, SponsoredBadge } from "../ui/StatusBadge";

import { BrandPicker } from "./BrandPicker";
import { DataLoadState, dataLoadMessage, pairLoadState, useHeldHeight } from "./DataLoadState";
import { DataNotes } from "./DataNotes";
import { GroupedCompare } from "./GroupedCompare";
import { KeyDifferences } from "./KeyDifferences";
import { PlanCompare } from "./PlanCompare";
import { RecentComparisons, recordRecentPair } from "./RecentComparisons";
import { SelectionGuide } from "./SelectionGuide";
import { useCompareBrands } from "./useCompareBrands";

export type { ComparisonLink };

/**
 * 比较组合保存在 URL 的 hash 里（#brands=a,b,c,d）：hash 不会发送到服务器，
 * 可以收藏和分享，也不会产生新的可索引页面。旧链接的 #a=…&b=… 也能读。
 * 清单前两个是当前并排比较的品牌 A、B，其余是候选（审计 LK-01，站长决定）：
 *  - 点候选的「换到 A / B」、交换、在选择框里选清单里已有的品牌：只调整顺序，谁都不移出；
 *  - 在选择框里换成清单外的品牌、或整组换入最近比较记录：被换下的品牌留作候选，
 *    清单超过 COMPARE_MAX 个放不下时才移出，并在状态区写明移出了谁——不会悄悄丢掉。
 * 服务端渲染的是默认组合，没有 JavaScript 也能看到完整的比较内容。
 * 页面只带品牌索引和默认组合两家的资料（审计 PF-01）；其他品牌的资料从 /api/compare/<slug>/data.json 按需载入。
 */
const HASH_EVENT = "compare-hash-change";

function subscribeHash(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  window.addEventListener(HASH_EVENT, callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener(HASH_EVENT, callback);
  };
}

function readHash(): string {
  return window.location.hash;
}

function serverHash(): string {
  return "";
}

/** 把完整清单写回 hash（#brands=…），前两个是当前比较的 A、B */
function writeSelection(list: string[]): void {
  const next = buildCompareHash(list);
  if (!next || window.location.hash === next) return;
  window.history.replaceState(null, "", next);
  window.dispatchEvent(new Event(HASH_EVENT));
}

function clearHash(): void {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  window.dispatchEvent(new Event(HASH_EVENT));
}

/** 品牌卡片里的两个链接都指向品牌页：不预取（审计 PF-02），点击时再载入 */
function BrandHeaderCard({ brand }: { brand: CompareBrand }) {
  return (
    <div className="card min-w-0 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <BrandIcon name={brand.name} icon={brand.icon} size={64} />
        <div className="min-w-0">
          <h3 className="text-lg leading-7 font-semibold break-words">
            <Link href={`/brands/${brand.slug}/`} prefetch={false} className="text-text hover:text-primary">
              {brand.name}
            </Link>
          </h3>
          {brand.nameEn ? <p className="text-sm text-muted">{brand.nameEn}</p> : null}
          {brand.isExample || brand.sponsored ? (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {brand.isExample ? <ExampleBadge /> : null}
              {brand.sponsored ? <SponsoredBadge /> : null}
            </p>
          ) : null}
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-muted">{brand.summary}</p>
      <div className="mt-4">
        <DataStatusRow statuses={brand.statuses} />
      </div>
      {/* 按钮补上品牌名（sr-only），读屏软件的链接列表分得清是哪一家（审计 KW-09） */}
      <Link href={`/brands/${brand.slug}/`} prefetch={false} className="btn-secondary btn-sm mt-4">
        查看品牌档案<span className="sr-only">：{brand.name}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}

/**
 * 机场对比工具：两个品牌的横向比较。
 * 全部数字与文字来自传入的品牌数据，缺少依据的项目显示“暂无可核实数据”，
 * 不对速度与稳定性下结论，也不判断哪一家更值得选。
 *  - index：全部已发布品牌的索引（选择器、候选、最近比较用）；
 *  - initialBrands：默认组合两家的完整比较资料（服务端由 lib/home-compare-views.ts 的 getCompareLabProps 生成）；
 *  - dataVersion：服务端的数据版本号，写进按需载入的请求地址，保证页面与 JSON 来自同一次构建。
 */
export function CompareLab({
  index,
  initialBrands,
  comparisons,
  dataVersion,
}: {
  index: CompareIndexBrand[];
  initialBrands: Record<string, CompareBrand>;
  comparisons: ComparisonLink[];
  dataVersion: string;
}) {
  // 选择器按平台收录顺序排列（displayOrder），未设置的排最后
  const sorted = useMemo(
    () =>
      [...index].sort(
        (x, y) => (x.displayOrder ?? Infinity) - (y.displayOrder ?? Infinity) || x.name.localeCompare(y.name, "zh-CN"),
      ),
    [index],
  );

  const hash = useSyncExternalStore(subscribeHash, readHash, serverHash);
  const picked = useMemo(() => parseCompareHash(hash), [hash]);

  // A、B 与候选：只认已收录的品牌，不认识的 slug 不占位置；推导规则在 lib/compare-store.ts，有单元测试
  const { a, b, extras, list: pairList } = derivePair(picked, sorted.map((x) => x.slug));

  const entryA = sorted.find((x) => x.slug === a);
  const entryB = sorted.find((x) => x.slug === b);
  const nameOf = (slug: string) => sorted.find((x) => x.slug === slug)?.name ?? slug;

  // 两家的完整资料：默认组合由页面带来，其余按需载入（载入中、失败时下面显示 DataLoadState）
  const { stateOf, retry, prefetch } = useCompareBrands([a, b], initialBrands, dataVersion);
  const detailOf = (slug: string): LoadState<CompareBrand> =>
    Object.hasOwn(initialBrands, slug) ? { status: "ready", data: initialBrands[slug] } : stateOf(slug);
  const detailA = detailOf(a);
  const detailB = detailOf(b);
  const brandA = detailA.status === "ready" ? detailA.data : null;
  const brandB = detailB.status === "ready" ? detailB.data : null;
  // 比较结果最近一次渲染出的高度：换品牌后资料还在载入或没有载入成功时，占位卡片撑到这个高度（审计 A-1）；
  // 挂上时先量一次，打开分享链接时水合后马上换组合也拿得到服务端渲染出的高度
  const { measure, hold } = useHeldHeight({ measureOnMount: true });

  // 每次改动后在状态区写一句发生了什么（也供读屏播报）；放不下而移出清单的品牌一定写明
  const [status, setStatus] = useState("");
  const commit = (next: string[]) => {
    writeSelection(next);
    if (next[0] && next[1]) recordRecentPair(next[0], next[1]);
    const dropped = droppedFrom(pairList, next);
    setStatus(
      `现在比较：${nameOf(next[0])} 对 ${nameOf(next[1])}。` +
        (dropped.length ? `比较清单最多 ${COMPARE_MAX} 个品牌，${dropped.map(nameOf).join("、")}已移出清单。` : ""),
    );
  };
  // 选中另一侧或候选里已有的品牌时互相对调；换成清单外的品牌时，被换下的品牌留作候选（放不下才移出并提示）
  const setA = (next: string) => commit(placeInPair(pairList, 0, next));
  const setB = (next: string) => commit(placeInPair(pairList, 1, next));
  // 「最近比较过」整组换入：原来的品牌留作候选，超过上限的才移出并提示
  const select = (nextA: string, nextB: string) => commit(selectPair(pairList, nextA, nextB));

  if (sorted.length < 2 || !entryA || !entryB) {
    return (
      <div className="card px-6 py-12 text-center">
        <p className="font-semibold text-text">至少需要两个已收录品牌才能比较</p>
        <p className="mt-2 text-sm text-muted">
          当前收录的品牌数量不足，可以先看
          <Link href="/brands/" prefetch={false} className="link-inline">
            品牌库
          </Link>
          。
        </p>
      </div>
    );
  }

  const article =
    comparisons.find(
      (c) =>
        (c.brandIds[0] === entryA.id && c.brandIds[1] === entryB.id) || (c.brandIds[0] === entryB.id && c.brandIds[1] === entryA.id),
    ) ?? null;

  // 有一家的资料还在载入或没有载入成功时的状态与说明：失败时只写没有载入成功的那一家（审计 A-3）
  const pending =
    brandA && brandB ? null : pairLoadState({ name: entryA.name, status: detailA.status }, { name: entryB.name, status: detailB.status });

  return (
    <div className="space-y-10">
      <section aria-labelledby="lab-pick">
        <div className="card p-5 sm:p-6">
          <h2 id="lab-pick" className="text-lg font-semibold text-text">
            选择要比较的两个品牌
          </h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-start">
            <BrandPicker label="品牌 A" brands={sorted} value={a} otherSlug={b} onSelect={setA} onIntent={prefetch} />
            <div className="flex flex-wrap gap-2 lg:mt-7 lg:flex-col">
              <button type="button" className="btn-secondary btn-sm" aria-label="交换品牌 A 与品牌 B" onClick={() => commit(swapPair(pairList))}>
                交换
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                aria-label="清除选择，回到默认组合"
                onClick={() => {
                  clearHash();
                  setStatus("已清除选择，回到默认组合。");
                }}
              >
                清除
              </button>
            </div>
            <BrandPicker label="品牌 B" brands={sorted} value={b} otherSlug={a} onSelect={setB} onIntent={prefetch} />
          </div>
          {extras.length ? (
            <div className="mt-4 rounded-xl border border-border/70 bg-bg/40 p-3 sm:p-4">
              <p className="text-xs leading-5 text-muted">
                比较清单里选了 {pairList.length} 个品牌，这里一次并排比较 2 个。点候选的「换到 A」「换到 B」会和该位置的品牌对调，谁都不会移出清单：
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {extras.map((slug, i) => {
                  const x = sorted.find((y) => y.slug === slug) as CompareIndexBrand;
                  // key 用位置：对调后同一位置的按钮留在原处（变成被换下来的品牌），键盘焦点不会丢
                  return (
                    <li key={i} className="flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1">
                      <BrandIcon name={x.name} icon={x.icon} size={24} />
                      <span className="max-w-[9rem] truncate text-sm text-text" title={x.name}>
                        {x.name}
                      </span>
                      {/* 可访问名称以按钮上的可见文字开头（WCAG 2.5.3）；悬停或聚焦时先载入这个品牌的资料 */}
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        aria-label={`换到 A：${x.name}`}
                        onClick={() => setA(slug)}
                        onMouseEnter={() => prefetch(slug)}
                        onFocus={() => prefetch(slug)}
                      >
                        换到 A
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        aria-label={`换到 B：${x.name}`}
                        onClick={() => setB(slug)}
                        onMouseEnter={() => prefetch(slug)}
                        onFocus={() => prefetch(slug)}
                      >
                        换到 B
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {/* 状态区一直在页面上（内容先为空），改动后写一句发生了什么，读屏会播报；
              资料载入中或没有载入成功时，再补一句只给读屏的说明（审计 A-4），下面的卡片只做显示 */}
          <p className="mt-3 min-h-5 text-xs leading-5 text-muted" role="status" aria-live="polite">
            {status}
            {pending ? <span className="sr-only">{dataLoadMessage(pending.status, pending.what)}</span> : null}
          </p>
          <RecentComparisons brands={sorted} current={{ a, b }} onPick={select} />
        </div>
      </section>

      {brandA && brandB ? (
        // 比较结果包一层：量它的高度，换品牌时载入卡片撑到这个高度（审计 A-1）；space-y-10 与外层相同，间距不变
        <div className="space-y-10" ref={measure}>
          <section aria-labelledby="lab-brands">
            <h2 id="lab-brands" className="section-title">
              两家品牌的<span className="text-lab">基本资料</span>
            </h2>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <BrandHeaderCard brand={brandA} />
              <BrandHeaderCard brand={brandB} />
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">{BRAND_ICON_NOTE}</p>
          </section>

          <section aria-labelledby="lab-key">
            <h2 id="lab-key" className="section-title">
              核心差异<span className="text-lab">速览</span>
            </h2>
            <p className="section-desc">六项常被问到的条件，相同、有差异与数据不足分开标出，缺少依据的项目不猜测。</p>
            <div className="mt-5">
              <KeyDifferences a={brandA} b={brandB} />
            </div>
          </section>

          <section aria-labelledby="lab-plans">
            <h2 id="lab-plans" className="section-title">
              价格<span className="text-lab">比较</span>
            </h2>
            <p className="section-desc">按套餐类别分开比较，月付不与年付混在一起；长周期的折算月均始终和一次付款金额一起显示。</p>
            <div className="mt-5">
              <PlanCompare key={`${brandA.slug}-${brandB.slug}`} a={brandA} b={brandB} />
            </div>
          </section>

          <section aria-labelledby="lab-fields">
            <h2 id="lab-fields" className="section-title">
              详细<span className="text-lab">比较</span>
            </h2>
            <p className="section-desc">按基础资料、套餐与价格、节点与线路、设备与客户端、AI 与流媒体、测速与性能、服务支持、数据来源分组逐项对照。</p>
            <div className="mt-5">
              <GroupedCompare a={brandA} b={brandB} />
            </div>
          </section>

          <section aria-labelledby="lab-guide">
            <h2 id="lab-guide" className="section-title">
              品牌比较与<span className="text-lab">选择指南</span>
            </h2>
            <div className="mt-5">
              <SelectionGuide a={brandA} b={brandB} article={article} />
            </div>
          </section>

          <section aria-labelledby="lab-notes">
            <h2 id="lab-notes" className="section-title">
              数据说明与<span className="text-lab">纠错</span>
            </h2>
            <div className="mt-5">
              <DataNotes a={brandA} b={brandB} />
            </div>
          </section>
        </div>
      ) : pending ? (
        // 有一家的资料还在载入或没有载入成功：不显示半份比较，也不用旧值顶替；重试只重新请求失败的那一家。
        // 载入中卡片撑到比较结果原来的高度，下面的内容不跳动；失败时按卡片自身高度显示，不留一大块空白
        // （key 按状态换，失败时外框重新挂上、不带最小高度）。读屏由上面的状态区播报，卡片只做显示
        <div className="grid" key={pending.status} ref={pending.status === "loading" ? hold : undefined}>
          <DataLoadState
            status={pending.status}
            what={pending.what}
            announce={false}
            onRetry={() => {
              if (detailA.status === "error") retry(a);
              if (detailB.status === "error") retry(b);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
