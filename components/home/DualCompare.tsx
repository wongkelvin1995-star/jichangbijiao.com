"use client";

import Link from "next/link";
import { useId, useMemo, useSyncExternalStore } from "react";

import { toDualCompareView, type DualCompareIndexBrand, type DualCompareView } from "@/lib/compare-brand";
import { CLIENT_PLATFORM_LABEL, deviceLimitLabel, formatGB, formatMoney, formatNumber, NO_DATA_LABEL, validityLabel } from "@/lib/format";
import { formatCostPerGB } from "@/lib/pricing";
import { regionLabel } from "@/lib/regions";

import { DataLoadState, dataLoadMessage, pairLoadState, useHeldHeight } from "../compare/DataLoadState";
import { useCompareBrands } from "../compare/useCompareBrands";
import { ExampleBadge, SponsoredBadge, StatusBadge } from "../ui/StatusBadge";

export interface ComparisonLink {
  slug: string;
  brandIds: [string, string];
  status: "draft" | "in_review" | "published" | "archived";
  title: string;
}

/**
 * 比较组合的状态保存在 URL hash（#a=slug&b=slug）：
 * hash 不会发送到服务器，也不会产生新的可索引 URL，但可以分享与刷新保留。
 */
const HASH_EVENT = "compare-hash-change";

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener(HASH_EVENT, callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener(HASH_EVENT, callback);
  };
}

function parseHash(hash: string): { a: string | null; b: string | null } {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return { a: params.get("a"), b: params.get("b") };
}

function writeHash(a: string, b: string) {
  const next = `#a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
  if (window.location.hash !== next) {
    window.history.replaceState(null, "", next);
    window.dispatchEvent(new Event(HASH_EVENT));
  }
}

function Cell({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-3 align-top text-sm text-slate-200">{children}</td>;
}

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

/** 品牌方提供的检测记录的一句话摘要，注明来源并链接到记录页；没有这类记录时不输出 */
function BrandRecordLine({ x, kind }: { x: DualCompareView; kind: "latency" | "connectivity" }) {
  const record = x.brandRecords.find((r) => r.kind === kind);
  if (!record) return null;
  return (
    <div className="mt-1.5 text-xs text-muted">
      <span className="text-text">{record.text}</span>
      <br />
      品牌方提供 · 本站未复测 · <span className="tnum">{record.date}</span> ·{" "}
      <Link href={record.href} className="link">
        查看记录
      </Link>
    </div>
  );
}

/**
 * 首页双品牌比较（审计 PF-01）：页面只带品牌索引（index）和默认组合两家的表格内容（initial，服务端用
 * lib/home-compare-views.ts 的 getDualCompareProps 生成）；换到别的品牌时从 /api/compare/<slug>/data.json 载入，
 * 载入中或失败时显示 DataLoadState，不用旧值或估计值顶替。
 * initial 必须包含默认组合两家；传了 initialA / initialB 时，也要包含这两家。
 * dataVersion 是服务端的数据版本号，写进请求地址，保证页面与 JSON 来自同一次构建。
 */
export function DualCompare({
  index,
  initial,
  comparisons,
  dataVersion,
  initialA,
  initialB,
}: {
  index: DualCompareIndexBrand[];
  initial: Record<string, DualCompareView>;
  comparisons: ComparisonLink[];
  dataVersion: string;
  initialA?: string;
  initialB?: string;
}) {
  // 选择器按平台收录顺序排列（displayOrder），未设置的排最后
  const sorted = useMemo(
    () => [...index].sort((x, y) => (x.displayOrder ?? Infinity) - (y.displayOrder ?? Infinity) || x.name.localeCompare(y.name, "zh-CN")),
    [index],
  );
  const uid = useId();

  // 服务端快照为空 hash → 使用默认组合；客户端水合后自动切换到 hash 中的组合
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const parsed = parseHash(hash);
  const valid = (slug: string | null | undefined) => (slug && sorted.some((x) => x.slug === slug) ? slug : null);
  const defaultA = valid(initialA) ?? sorted[0]?.slug ?? "";
  const defaultB = valid(initialB) ?? sorted.find((x) => x.slug !== defaultA)?.slug ?? "";
  const a = valid(parsed.a) ?? defaultA;
  let b = valid(parsed.b) ?? defaultB;
  if (a === b) b = sorted.find((x) => x.slug !== a)?.slug ?? "";

  const setA = (next: string) => writeHash(next, next === b ? a : b);
  const setB = (next: string) => writeHash(next === a ? b : a, next);

  const entryA = sorted.find((x) => x.slug === a);
  const entryB = sorted.find((x) => x.slug === b);
  const article =
    entryA && entryB
      ? comparisons.find(
          (c) =>
            (c.brandIds[0] === entryA.id && c.brandIds[1] === entryB.id) ||
            (c.brandIds[0] === entryB.id && c.brandIds[1] === entryA.id),
        )
      : undefined;

  // 两家的表格内容：页面带来的直接用，其余按需载入后在浏览器里整理成同样的内容
  const { stateOf, retry } = useCompareBrands([a, b], initial, dataVersion);
  const viewOf = (slug: string): DualCompareView | "loading" | "error" => {
    if (Object.hasOwn(initial, slug)) return initial[slug];
    const state = stateOf(slug);
    return state.status === "ready" ? toDualCompareView(state.data) : state.status;
  };
  const viewA = viewOf(a);
  const viewB = viewOf(b);
  const brandA = typeof viewA === "string" ? null : viewA;
  const brandB = typeof viewB === "string" ? null : viewB;
  // 表格最近一次渲染出的高度：换品牌后资料还在载入或没有载入成功时，占位卡片撑到这个高度（审计 A-1）
  const { measure, hold } = useHeldHeight();

  if (sorted.length < 2) {
    return (
      <div className="card px-6 py-12 text-center">
        <p className="font-semibold">至少需要两个已收录品牌才能比较</p>
        <p className="mt-2 text-sm text-muted">当前收录品牌数量不足。</p>
      </div>
    );
  }

  const rows: { label: string; render: (x: DualCompareView) => React.ReactNode }[] = [
    {
      label: "品牌基本资料",
      render: (x) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {/* 表格里的链接不预取（审计 PF-02） */}
            <Link href={`/brands/${x.slug}/`} prefetch={false} className="font-semibold text-text hover:text-primary">
              {x.name}
            </Link>
            {x.nameEn ? <span className="text-muted">{x.nameEn}</span> : null}
            {x.isExample ? <ExampleBadge /> : null}
            {x.sponsored ? <SponsoredBadge /> : null}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">{x.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <StatusBadge status={x.dataStatus} />
            <span className="badge-neutral">来源 {x.sourceCount} 条</span>
            {x.founded ? <span className="badge-neutral">成立 {x.founded}</span> : null}
          </div>
        </div>
      ),
    },
    {
      // 实际按月付款的最低一档。年付、季付折算出来的月均不能放在这一行——
      // 那是换算值，要一次付清整个周期，读成「每月只要这么多」就错了（折算月均在下一行单独列出）
      label: "最低月付价格",
      render: (x) =>
        x.lowestMonthlyPlan ? (
          <div>
            <span className="tnum text-lg font-semibold text-text">{formatMoney(x.lowestMonthlyPlan.price)}/月</span>
            <div className="text-xs text-muted">
              按月付款 · {x.lowestMonthlyPlan.planName}
              {x.lowestMonthlyPlan.trafficGB !== null ? ` · 每月 ${formatGB(x.lowestMonthlyPlan.trafficGB)}` : ""}
            </div>
          </div>
        ) : (
          <span className="text-sm text-muted">没有按月付款的套餐</span>
        ),
    },
    {
      // 折算月均只是换算值：大字写一次要付的钱，小字才写折算后每月多少，避免把年付价读成月付价
      label: "折算月均最低（换算值）",
      render: (x) =>
        x.lowestMonthly ? (
          x.lowestMonthly.months > 1 ? (
            <div>
              <span className="tnum text-lg font-semibold text-text">一次付 {formatMoney(x.lowestMonthly.price)}</span>
              <div className="text-xs text-muted">
                {x.lowestMonthly.billingLabel} {x.lowestMonthly.months} 个月 · {x.lowestMonthly.planName} · 折算每月 {formatMoney(x.lowestMonthly.value)}，需一次付清
              </div>
            </div>
          ) : (
            <span className="text-sm text-muted">与上一行相同：最低月均就是按月付款的价格</span>
          )
        ) : (
          <NoData />
        ),
    },
    {
      label: "主要套餐及流量",
      render: (x) =>
        x.topPlans.length ? (
          <ul className="space-y-1.5">
            {x.topPlans.map((p) => (
              <li key={p.id} className="text-sm">
                <span className="text-text">{p.name}</span>
                <span className="text-muted">
                  {" "}
                  · {p.billingLabel} {formatMoney(p.price, p.currency)} ·{" "}
                  {p.trafficGB !== null
                    ? `${formatGB(p.trafficGB)}${p.trafficPeriod === "monthly" ? "/月" : p.trafficPeriod === "per_cycle" ? "/周期" : "（一次性）"}`
                    : NO_DATA_LABEL}
                </span>
              </li>
            ))}
            {x.planTotal > x.topPlans.length ? <li className="text-xs text-muted">另有 {x.planTotal - x.topPlans.length} 个套餐，见品牌页</li> : null}
          </ul>
        ) : (
          <NoData />
        ),
    },
    {
      // 最低单价往往来自年付、多年付或流量包：写出付款方式和一次要付多少，免得读成按月付款也是这个单价
      label: "每 GB 成本（最低）",
      render: (x) =>
        x.lowestCostPerGB !== null ? (
          <div>
            <span className="tnum font-semibold text-text">{formatCostPerGB(x.lowestCostPerGB)}</span>
            <div className="text-xs text-muted">{x.lowestCostPerGBNote}</div>
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "套餐有效期",
      render: (x) =>
        x.topPlans.length ? (
          <ul className="space-y-1 text-sm">
            {x.topPlans.map((p) => (
              <li key={p.id}>
                <span className="text-muted">{p.name}：</span>
                {p.billingCycle === "one_time" ? validityLabel(p.validityDays) : `${p.months} 个月（${p.billingLabel}）`}
              </li>
            ))}
          </ul>
        ) : (
          <NoData />
        ),
    },
    { label: "设备限制", render: (x) => (x.deviceLimit === null ? <NoData /> : <span className="tnum">{deviceLimitLabel(x.deviceLimit)}</span>) },
    {
      label: "客户端兼容性",
      render: (x) =>
        x.clientPlatforms || x.subscriptionLabel ? (
          <div>
            <div className="flex flex-wrap gap-1.5">
              {x.clientPlatforms?.length ? (
                x.clientPlatforms.map((p) => (
                  <span key={p} className="badge-neutral">
                    {CLIENT_PLATFORM_LABEL[p]}
                  </span>
                ))
              ) : (
                <span className="no-data text-xs">支持的系统：{NO_DATA_LABEL}</span>
              )}
            </div>
            {x.subscriptionLabel ? <div className="mt-1.5 text-xs text-muted">订阅：{x.subscriptionLabel}</div> : null}
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "节点覆盖",
      render: (x) =>
        x.regions ? (
          <div>
            <div className="flex flex-wrap gap-1.5">
              {x.regions.map((r) => (
                <span key={r} className="badge-neutral">
                  {regionLabel(r)}
                </span>
              ))}
            </div>
            <div className="mt-1.5 text-xs text-muted">
              节点数：{x.nodeCount !== null ? <span className="tnum">{x.nodeCount}{x.nodeCountPlus ? "+" : ""}</span> : NO_DATA_LABEL}
              {x.nodesByRegion ? `（${Object.entries(x.nodesByRegion).map(([r, n]) => `${regionLabel(r)} ${n}`).join("、")}）` : ""}
              {x.lineTypes?.length ? ` · 线路：${x.lineTypes.join("、")}` : ""}
            </div>
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "流媒体 / AI（品牌宣称）",
      render: (x) =>
        x.claimedStreaming?.length || x.claimedAi?.length ? (
          <div className="text-sm">
            {x.claimedStreaming?.length ? <div>流媒体：{x.claimedStreaming.join("、")}</div> : null}
            {x.claimedAi?.length ? <div>AI：{x.claimedAi.join("、")}</div> : null}
            <div className="mt-1 text-xs text-warning/90">品牌自述，未经本站实测核实</div>
            <BrandRecordLine x={x} kind="connectivity" />
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "测速数据",
      render: (x) =>
        x.speed.count > 0 ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">记录数</dt>
            <dd className="tnum">{x.speed.count} 条 / {x.speed.regionCount} 地区</dd>
            <dt className="text-muted">平均延迟</dt>
            <dd className="tnum">{formatNumber(x.speed.avgLatencyMs, 0, " ms")}</dd>
            <dt className="text-muted">平均下载</dt>
            <dd className="tnum">{formatNumber(x.speed.avgDownloadMbps, 0, " Mbps")}</dd>
            <dt className="text-muted">平均丢包</dt>
            <dd className="tnum">{formatNumber(x.speed.avgPacketLossPct, 1, "%")}</dd>
          </dl>
        ) : x.brandRecords.some((r) => r.kind === "latency") ? (
          // 本站没有测速记录、但品牌方交了延迟记录：照实写出来并注明来源，不当成本站的测速数据
          <BrandRecordLine x={x} kind="latency" />
        ) : (
          <NoData />
        ),
    },
    {
      label: "晚高峰表现",
      render: (x) =>
        x.speed.peakCount > 0 ? (
          <div className="text-sm">
            <div>
              晚高峰平均下载 <span className="tnum font-semibold text-text">{formatNumber(x.speed.peakAvgDownloadMbps, 0, " Mbps")}</span>
            </div>
            <div className="text-xs text-muted">
              相对非高峰保留率：{x.speed.peakRetentionPct !== null ? <span className="tnum">{x.speed.peakRetentionPct}%</span> : NO_DATA_LABEL} · 晚高峰记录 {x.speed.peakCount} 条
            </div>
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "客户支持",
      render: (x) =>
        x.supportChannels || x.refundNote ? (
          <div className="text-sm">
            {x.supportChannels?.length ? x.supportChannels.join("、") : <span className="no-data">渠道未列明</span>}
            {x.supportNote ? <div className="text-xs text-muted">{x.supportNote}</div> : null}
            {x.refundNote ? <div className="text-xs text-muted">退款：{x.refundNote}</div> : null}
          </div>
        ) : (
          <NoData />
        ),
    },
    {
      label: "数据核实时间",
      render: (x) => (
        <div className="text-sm">
          {x.verifiedAt ? <span className="tnum">核实于 {x.verifiedAt}</span> : <span className="no-data">尚未核实</span>}
          <div className="text-xs text-muted">资料更新：{x.updatedAt}</div>
        </div>
      ),
    },
  ];

  // 有一家的资料还在载入或没有载入成功时的状态与说明：失败时只写没有载入成功的那一家（审计 A-3）
  const pending =
    entryA && entryB && !(brandA && brandB)
      ? pairLoadState(
          { name: entryA.name, status: typeof viewA === "string" ? viewA : "ready" },
          { name: entryB.name, status: typeof viewB === "string" ? viewB : "ready" },
        )
      : null;

  return (
    <div>
      <div className="card grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div>
          <label htmlFor={`${uid}-a`} className="label">
            品牌 A
          </label>
          <select id={`${uid}-a`} className="select" value={a} onChange={(e) => setA(e.target.value)}>
            {sorted.map((x) => (
              <option key={x.slug} value={x.slug} disabled={x.slug === b}>
                {x.name}
                {x.isExample ? "（演示）" : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm justify-self-center"
          aria-label="交换品牌 A 与品牌 B"
          onClick={() => writeHash(b, a)}
        >
          ⇄ 交换
        </button>
        <div>
          <label htmlFor={`${uid}-b`} className="label">
            品牌 B
          </label>
          <select id={`${uid}-b`} className="select" value={b} onChange={(e) => setB(e.target.value)}>
            {sorted.map((x) => (
              <option key={x.slug} value={x.slug} disabled={x.slug === a}>
                {x.name}
                {x.isExample ? "（演示）" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 读屏播报载入状态（审计 A-4）：常驻的状态区，载入中或失败时写一句，资料齐全时为空；下面的卡片只做显示 */}
      <p className="sr-only" role="status" aria-live="polite">
        {pending ? dataLoadMessage(pending.status, pending.what) : null}
      </p>

      {pending ? (
        // 有一家的资料还在载入或没有载入成功：不显示半张表，也不用旧值顶替。载入中卡片撑到表格原来的高度，下面的内容不跳动；
        // 失败时按卡片自身高度显示（key 按状态换，失败时外框重新挂上、不带最小高度）
        <div className="mt-4 grid" key={pending.status} ref={pending.status === "loading" ? hold : undefined}>
          <DataLoadState
            status={pending.status}
            what={pending.what}
            announce={false}
            onRetry={() => {
              if (viewA === "error") retry(a);
              if (viewB === "error") retry(b);
            }}
          />
        </div>
      ) : null}

      {brandA && brandB ? (
        <div className="mt-4 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface" key={`${a}-${b}`} ref={measure}>
          <div className="table-wrap rounded-none border-0">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">
                {brandA.name} 与 {brandB.name} 的并排比较
              </caption>
              <thead>
                <tr className="bg-surface-hover/80">
                  <th scope="col" className="w-40 px-4 py-3 text-left text-xs font-semibold tracking-wide text-muted">
                    比较项
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-text">
                    {brandA.name}
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-text">
                    {brandB.name}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-t border-border/70 fade-up">
                    <th scope="row" className="px-4 py-3 text-left align-top text-xs font-semibold tracking-wide text-muted">
                      {row.label}
                    </th>
                    <Cell>{row.render(brandA)}</Cell>
                    <Cell>{row.render(brandB)}</Cell>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-border bg-bg/40 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted">
              缺失字段显示“暂无可核实数据”。即时比较结果不单独生成可索引页面；深入分析请看编辑撰写的对比文章。
            </p>
            {article && article.status === "published" ? (
              // 对比文章的正式地址在 /articles/ 下（审计 LK-04）：直接链接过去，不经过 /compare/<slug>/ 的 301
              <Link href={`/articles/${article.slug}/`} prefetch={false} className="btn-primary btn-sm shrink-0">
                阅读完整对比文章 →
              </Link>
            ) : article ? (
              <span className="badge-warning shrink-0">对比文章撰写中（待核实资料）</span>
            ) : (
              <span className="text-xs text-muted">暂无该组合的编辑对比文章</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
