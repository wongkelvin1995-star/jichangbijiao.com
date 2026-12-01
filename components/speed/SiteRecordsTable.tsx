"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { CHART_AXIS_TEXT, CHART_GRID, CHART_TIME_OF_DAY } from "@/lib/chart-palette";
import { formatDateTime, formatNumber, NO_DATA_LABEL, TIME_OF_DAY_LABEL } from "@/lib/format";
import { brandsWithSiteTests, buildTrend, type TrendPoint } from "@/lib/speed-center";
import type { SpeedTestView } from "@/lib/view-models";

import { BarChart, type BarDatum } from "../charts/BarChart";
import { NoData } from "../ui/DataValue";
import { ExampleBadge } from "../ui/StatusBadge";

/**
 * 本站实测记录的表格与图表。只有存在本站实测记录时才会用到，
 * 所以节点性能实验室用 next/dynamic 按需加载这个文件：没有记录的页面不会下载这里的任何代码。
 *
 * 规则：
 *  - 只展示传入的本站实测记录；没有读数的项目显示“暂无可核实数据”，不画成 0，也不参与图表。
 *  - 图表全部由传入的记录计算，不含示例曲线；记录不够时不画图，只给出说明。
 */

type TimeOfDay = SpeedTestView["timeOfDay"];

/**
 * 测试时间的毫秒时间戳。与 lib/speed-center.ts 的口径一致：没写时区的按北京时间理解，
 * 不交给运行环境的本地时区去猜，服务端与浏览器算出来的结果相同。无法识别时为 NaN。
 */
function timeMs(iso: string): number {
  const s = iso.trim();
  if (/(?:Z|[+-]\d{2}:\d{2})$/.test(s)) return Date.parse(s);
  return Date.parse(/T\d{2}:\d{2}/.test(s) ? `${s}+08:00` : `${s}T00:00+08:00`);
}

/** 从新到旧；时间无法识别的排在最后 */
function byNewest(a: SpeedTestView, b: SpeedTestView): number {
  const x = timeMs(a.testedAt);
  const y = timeMs(b.testedAt);
  return (Number.isNaN(y) ? -Infinity : y) - (Number.isNaN(x) ? -Infinity : x);
}

/** 读数：整数不带小数，其余保留一位小数 */
function readingText(value: number): string {
  return formatNumber(value, Number.isInteger(value) ? 0 : 1);
}

function Reading({ value }: { value: number | null }) {
  if (value === null) return <NoData className="text-xs" />;
  return <>{readingText(value)}</>;
}

/**
 * 本站实测记录表。列：品牌与节点、时段、延迟、抖动、丢包率、下载、上传、测试时间、测试网络、详情。
 * 传入的记录不要求有序，表内统一按测试时间从新到旧排列；limit 只截取最新的若干条。
 */
export function SiteRecordsTable({ tests, caption, limit }: { tests: SpeedTestView[]; caption: string; limit?: number }) {
  const sorted = [...tests].sort(byNewest);
  const rows = limit === undefined ? sorted : sorted.slice(0, limit);

  return (
    <div className="min-w-0">
      <div className="table-wrap">
        <table className="data-table min-w-[1120px]">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">品牌 / 节点</th>
              <th scope="col">时段</th>
              <th scope="col" className="num">
                延迟 ms
              </th>
              <th scope="col" className="num">
                抖动 ms
              </th>
              <th scope="col" className="num">
                丢包率 %
              </th>
              <th scope="col" className="num">
                下载 Mbps
              </th>
              <th scope="col" className="num">
                上传 Mbps
              </th>
              <th scope="col">测试时间</th>
              <th scope="col">测试网络</th>
              <th scope="col">详情</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const where = [t.testLocation, t.isp].filter((v): v is string => !!v);
              return (
                <tr key={t.id}>
                  <td>
                    <Link href={`/brands/${t.brandSlug}/`} className="font-semibold text-text hover:text-primary">
                      {t.brandName}
                    </Link>
                    <div className="mt-0.5 text-xs text-muted">
                      节点：{t.nodeName ?? <NoData />}
                      {t.isExample ? (
                        <>
                          {" "}
                          <ExampleBadge />
                        </>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <span className={t.timeOfDay === "peak" ? "badge-warning" : "badge-neutral"}>{TIME_OF_DAY_LABEL[t.timeOfDay]}</span>
                  </td>
                  <td className="num whitespace-nowrap">
                    <Reading value={t.latencyMs} />
                  </td>
                  <td className="num whitespace-nowrap">
                    <Reading value={t.jitterMs} />
                  </td>
                  <td className="num whitespace-nowrap">
                    <Reading value={t.packetLossPct} />
                  </td>
                  <td className="num font-semibold whitespace-nowrap">
                    <Reading value={t.downloadMbps} />
                  </td>
                  <td className="num whitespace-nowrap">
                    <Reading value={t.uploadMbps} />
                  </td>
                  <td className="tnum text-xs whitespace-nowrap">{formatDateTime(t.testedAt)}</td>
                  <td className="text-xs leading-5">
                    {t.testNetwork}
                    {where.length ? <span className="block text-muted">{where.join(" · ")}</span> : null}
                  </td>
                  <td className="whitespace-nowrap">
                    <Link
                      href={`/speedtests/${t.slug}/`}
                      className="link-inline text-sm"
                      aria-label={`查看${t.brandName}在 ${t.testedAt.slice(0, 10)} 的测速记录详情`}
                    >
                      查看记录
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        <span className="xl:hidden">可左右滑动查看全部列。</span>
        测试时间为北京时间；没有读数的项目显示“{NO_DATA_LABEL}”。
      </p>
    </div>
  );
}

/* ---------- 图表 ---------- */

/** 每个品牌在这组记录里最近一次晚高峰记录；没有晚高峰记录的品牌不在结果里 */
function latestPeakByBrand(tests: SpeedTestView[]): Map<string, SpeedTestView> {
  const out = new Map<string, SpeedTestView>();
  for (const t of tests) {
    if (t.timeOfDay !== "peak") continue;
    const time = timeMs(t.testedAt);
    if (Number.isNaN(time)) continue;
    const current = out.get(t.brandId);
    if (!current || time > timeMs(current.testedAt)) out.set(t.brandId, t);
  }
  return out;
}

function niceCeil(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * exp;
}

const TREND_W = 340;
const TREND_H = 204;
const TREND_PAD = { top: 22, right: 48, bottom: 30, left: 40 };
const TREND_SERIES: TimeOfDay[] = ["off_peak", "peak", "other"];

interface TrendMark {
  point: TrendPoint;
  value: number;
  x: number;
  y: number;
}

/**
 * 一个品牌在一个地区的下载速度记录，按时间排列。晚高峰、非高峰、其他时段各是一条线，
 * 条件不同的记录不连在一起；没有下载读数的记录不画点，线在那里断开。
 */
function DownloadTrend({ title, points }: { title: string; points: TrendPoint[] }) {
  const [active, setActive] = useState<string | null>(null);
  const uid = useId();

  const plotW = TREND_W - TREND_PAD.left - TREND_PAD.right;
  const plotH = TREND_H - TREND_PAD.top - TREND_PAD.bottom;
  const times = points.map((p) => timeMs(p.testedAt));
  const first = Math.min(...times);
  const span = Math.max(...times) - first;
  const values = points.map((p) => p.downloadMbps).filter((v): v is number => v !== null);
  const niceMax = niceCeil(Math.max(...values));

  const xOf = (i: number): number =>
    span > 0
      ? TREND_PAD.left + ((times[i] - first) / span) * plotW
      : TREND_PAD.left + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW / 2);
  const yOf = (v: number): number => TREND_PAD.top + plotH - (v / niceMax) * plotH;

  // 每个时段一条线：遇到没有读数的记录就断开
  const series = TREND_SERIES.map((kind) => {
    const marks: TrendMark[] = [];
    let path = "";
    let penDown = false;
    points.forEach((point, i) => {
      if (point.timeOfDay !== kind) return;
      if (point.downloadMbps === null) {
        penDown = false;
        return;
      }
      const mark = { point, value: point.downloadMbps, x: xOf(i), y: yOf(point.downloadMbps) };
      path += `${penDown ? "L" : "M"}${mark.x.toFixed(1)} ${mark.y.toFixed(1)}`;
      penDown = true;
      marks.push(mark);
    });
    return { kind, marks, path };
  }).filter((s) => s.marks.length > 0);

  const allMarks = series.flatMap((s) => s.marks);
  const latest = allMarks.reduce<TrendMark | null>((best, m) => (best === null || m.x >= best.x ? m : best), null);
  const activeMark = allMarks.find((m) => m.point.id === active) ?? null;
  const missing = points.length - allMarks.length;
  const sameDay = points[0].testedAt.slice(0, 10) === points[points.length - 1].testedAt.slice(0, 10);
  const axisLabel = (p: TrendPoint): string => (sameDay ? p.testedAt.slice(11, 16) : p.testedAt.slice(5, 10));
  const ticks = [0, 0.5, 1].map((t) => t * niceMax);

  return (
    <figure className="min-w-0" aria-labelledby={`${uid}-title`}>
      <figcaption id={`${uid}-title`} className="text-sm font-semibold text-slate-200">
        {title}
      </figcaption>
      {series.length > 1 ? (
        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label="图例">
          {series.map((s) => (
            <li key={s.kind} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: CHART_TIME_OF_DAY[s.kind] }} aria-hidden="true" />
              {TIME_OF_DAY_LABEL[s.kind]}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted">图中的记录全部是{TIME_OF_DAY_LABEL[series[0].kind]}时段。</p>
      )}
      <svg
        viewBox={`0 0 ${TREND_W} ${TREND_H}`}
        role="img"
        aria-label={`${title}，共 ${allMarks.length} 个数据点`}
        className="mt-2 block h-auto w-full max-w-[440px]"
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={TREND_PAD.left} x2={TREND_W - TREND_PAD.right} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? "rgba(148,163,184,0.4)" : CHART_GRID} strokeWidth="1" />
            <text x={TREND_PAD.left - 8} y={yOf(t) + 4} textAnchor="end" fontSize="11" fill={CHART_AXIS_TEXT} className="tnum">
              {readingText(t)}
            </text>
          </g>
        ))}
        <text x={TREND_W - TREND_PAD.right} y={12} textAnchor="end" fontSize="11" fill={CHART_AXIS_TEXT}>
          单位：Mbps
        </text>
        <text x={TREND_PAD.left} y={TREND_H - 8} textAnchor="start" fontSize="11" fill={CHART_AXIS_TEXT} className="tnum">
          {axisLabel(points[0])}
        </text>
        {points.length > 1 ? (
          <text x={TREND_W - TREND_PAD.right} y={TREND_H - 8} textAnchor="end" fontSize="11" fill={CHART_AXIS_TEXT} className="tnum">
            {axisLabel(points[points.length - 1])}
          </text>
        ) : null}

        {activeMark ? (
          <line x1={activeMark.x} x2={activeMark.x} y1={TREND_PAD.top} y2={TREND_PAD.top + plotH} stroke="rgba(148,163,184,0.5)" strokeWidth="1" />
        ) : null}

        {series.map((s) => (
          <path key={s.kind} d={s.path} fill="none" stroke={CHART_TIME_OF_DAY[s.kind]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ))}

        {series.map((s) =>
          s.marks.map((m) => (
            <g
              key={m.point.id}
              tabIndex={0}
              role="group"
              aria-label={`${formatDateTime(m.point.testedAt)}，${TIME_OF_DAY_LABEL[s.kind]}，下载 ${readingText(m.value)} Mbps`}
              onMouseEnter={() => setActive(m.point.id)}
              onFocus={() => setActive(m.point.id)}
              onBlur={() => setActive(null)}
              style={{ outline: "none" }}
            >
              {/* 命中区域大于数据点 */}
              <rect x={m.x - 14} y={TREND_PAD.top} width={28} height={plotH} fill="transparent" />
              <circle
                cx={m.x}
                cy={m.y}
                r={active === m.point.id ? 6 : 4.5}
                fill={CHART_TIME_OF_DAY[s.kind]}
                className="stroke-surface"
                strokeWidth="2"
              >
                <title>{`${readingText(m.value)} Mbps`}</title>
              </circle>
            </g>
          )),
        )}

        {latest ? (
          <text x={latest.x + 9} y={latest.y + 4} fontSize="11" fontWeight="600" fill="#F8FAFC" className="tnum">
            {readingText(latest.value)}
          </text>
        ) : null}
      </svg>
      {activeMark ? (
        <div className="mt-2 rounded-lg border border-border bg-surface-hover px-3 py-2 text-xs text-slate-200" role="status">
          <span className="tnum font-semibold text-text">{readingText(activeMark.value)} Mbps</span>
          <span className="text-muted">
            {" "}
            · {TIME_OF_DAY_LABEL[activeMark.point.timeOfDay]} · {formatDateTime(activeMark.point.testedAt)}
          </span>
        </div>
      ) : (
        <div className="mt-2 min-h-[34px] text-xs text-muted/70">悬浮或聚焦数据点查看详情</div>
      )}
      {missing > 0 ? (
        <p className="mt-1 text-xs text-muted">
          另有 <span className="tnum">{missing}</span> 条记录的下载读数为“{NO_DATA_LABEL}”，没有画入图中。
        </p>
      ) : null}
    </figure>
  );
}

/** 画下载速度记录图所需的最少数据点数 */
const TREND_MIN_POINTS = 3;
/** 横向对比至少需要的品牌数：只有一个品牌时柱状图没有比较意义 */
const COMPARE_MIN_BRANDS = 2;

/**
 * 某个地区的本站实测图表：
 *  - 各品牌最近一次晚高峰记录的下载速度与延迟（至少两个品牌有读数时才画）；
 *  - 某个品牌在该地区有三条以上带下载读数的记录时，加一张下载速度随时间变化的图。
 * tests 是该地区的本站实测记录；一条都没有时什么也不渲染。
 */
export function SiteRecordCharts({ tests, regionLabel }: { tests: SpeedTestView[]; regionLabel: string }) {
  if (!tests.length) return null;

  const brands = brandsWithSiteTests(tests);
  const peak = latestPeakByBrand(tests);
  const peakRows = brands.flatMap((b) => {
    const test = peak.get(b.brandId);
    return test ? [{ name: b.brandName, test }] : [];
  });
  const withoutPeak = brands.filter((b) => !peak.has(b.brandId)).map((b) => b.brandName);

  const detailOf = (t: SpeedTestView): string => `${formatDateTime(t.testedAt)} · ${t.testNetwork}`;
  const downloadData: BarDatum[] = peakRows.flatMap((r) =>
    r.test.downloadMbps === null ? [] : [{ label: r.name, value: r.test.downloadMbps, detail: detailOf(r.test) }],
  );
  const latencyData: BarDatum[] = peakRows.flatMap((r) =>
    r.test.latencyMs === null ? [] : [{ label: r.name, value: r.test.latencyMs, detail: detailOf(r.test) }],
  );
  const noDownload = peakRows.filter((r) => r.test.downloadMbps === null).map((r) => r.name);
  const noLatency = peakRows.filter((r) => r.test.latencyMs === null).map((r) => r.name);

  const trends = brands.flatMap((b) => {
    const points = buildTrend(tests, b.brandId);
    const readings = points.filter((p) => p.downloadMbps !== null).length;
    return readings >= TREND_MIN_POINTS ? [{ brandId: b.brandId, name: b.brandName, points }] : [];
  });

  const canCompareDownload = downloadData.length >= COMPARE_MIN_BRANDS;
  const canCompareLatency = latencyData.length >= COMPARE_MIN_BRANDS;

  return (
    <div className="min-w-0 space-y-5">
      {canCompareDownload || canCompareLatency ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {canCompareDownload ? (
            <div className="min-w-0 rounded-xl border border-border bg-bg/40 p-4">
              <BarChart data={downloadData} unit="Mbps" title={`${regionLabel}节点 · 各品牌最近一次晚高峰下载速度`} />
              {noDownload.length ? (
                <p className="mt-1 text-xs text-muted">
                  {noDownload.join("、")}的下载读数为“{NO_DATA_LABEL}”，没有画入图中。
                </p>
              ) : null}
            </div>
          ) : null}
          {canCompareLatency ? (
            <div className="min-w-0 rounded-xl border border-border bg-bg/40 p-4">
              <BarChart data={latencyData} unit="ms" title={`${regionLabel}节点 · 各品牌最近一次晚高峰延迟`} />
              {noLatency.length ? (
                <p className="mt-1 text-xs text-muted">
                  {noLatency.join("、")}的延迟读数为“{NO_DATA_LABEL}”，没有画入图中。
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm leading-6 text-muted">
          {peakRows.length === 0
            ? "这个地区还没有晚高峰时段的本站记录，暂时不画品牌之间的对比图，读数见下表。"
            : "这个地区有晚高峰读数的品牌不足两个，暂时不画品牌之间的对比图，读数见下表。"}
        </p>
      )}

      {canCompareDownload || canCompareLatency ? (
        <p className="text-xs leading-5 text-muted">
          每个品牌取该地区最近一次晚高峰记录。各条记录的测试网络和日期可能不同，悬浮或聚焦柱体可以看到，完整条件见下表；条件不同的读数不能直接比较。
          {withoutPeak.length ? `没有晚高峰记录、未纳入对比的品牌：${withoutPeak.join("、")}。` : ""}
        </p>
      ) : null}

      {trends.length ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {trends.map((t) => (
            <div key={t.brandId} className="min-w-0 rounded-xl border border-border bg-bg/40 p-4">
              <DownloadTrend title={`${t.name} · ${regionLabel}节点下载速度记录`} points={t.points} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
