"use client";

import { useId, useState } from "react";

import { CHART_AXIS_TEXT, CHART_GRID, CHART_SINGLE } from "@/lib/chart-palette";

export interface BarDatum {
  label: string;
  value: number | null;
  /** 可选：序列颜色（分类）；省略则用单序列色 */
  color?: string;
  /** 悬浮提示的补充行 */
  detail?: string;
}

/**
 * 轻量 SVG 柱状图（无第三方库）：
 * - 细柱、4px 圆角数据端、柱间 2px 表面间隙、递减的网格线
 * - 直接标注数值（≤ 12 根柱）；悬浮/聚焦显示提示；null 值显示“暂无数据”占位
 * - 柱体生长动画（prefers-reduced-motion 下关闭）；高度同步输出在 HTML 中，无需 JS 即可读取数值
 */
export function BarChart({
  data,
  unit,
  title,
  height = 220,
  maxValue,
}: {
  data: BarDatum[];
  unit: string;
  title: string;
  height?: number;
  maxValue?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const uid = useId();
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  const max = maxValue ?? (values.length ? Math.max(...values) : 1);
  const niceMax = niceCeil(max);

  const pad = { top: 28, right: 12, bottom: 44, left: 44 };
  const width = Math.max(320, data.length * 72 + pad.left + pad.right);
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.min(36, slot * 0.55);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * niceMax);

  return (
    <figure className="w-full" aria-labelledby={`${uid}-title`}>
      <figcaption id={`${uid}-title`} className="mb-2 text-sm font-semibold text-slate-200">
        {title}
      </figcaption>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          height={height}
          role="img"
          aria-label={`${title}，共 ${data.length} 项`}
          style={{ minWidth: width, maxWidth: "100%" }}
          onMouseLeave={() => setActive(null)}
        >
          {ticks.map((t) => {
            const y = pad.top + plotH - (t / niceMax) * plotH;
            return (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke={CHART_GRID} strokeWidth="1" />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill={CHART_AXIS_TEXT} className="tnum">
                  {formatTick(t)}
                </text>
              </g>
            );
          })}
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="rgba(148,163,184,0.4)" />

          {data.map((d, i) => {
            const cx = pad.left + slot * i + slot / 2;
            const x = cx - barW / 2;
            const baseY = pad.top + plotH;
            const h = d.value === null ? 0 : Math.max(2, (d.value / niceMax) * plotH);
            const y = baseY - h;
            const isActive = active === i;
            const color = d.color ?? CHART_SINGLE;
            return (
              <g
                key={d.label + i}
                tabIndex={0}
                role="group"
                aria-label={`${d.label}：${d.value === null ? "暂无数据" : `${d.value} ${unit}`}${d.detail ? `，${d.detail}` : ""}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                style={{ outline: "none" }}
              >
                {/* 命中区域大于柱体 */}
                <rect x={pad.left + slot * i} y={pad.top} width={slot} height={plotH} fill="transparent" />
                {d.value === null ? (
                  <g>
                    <rect x={x} y={baseY - 24} width={barW} height={24} rx="4" fill="none" stroke="rgba(148,163,184,0.4)" strokeDasharray="4 3" />
                    <text x={cx} y={baseY - 30} textAnchor="middle" fontSize="10" fill={CHART_AXIS_TEXT}>
                      暂无数据
                    </text>
                  </g>
                ) : (
                  <>
                    <rect x={x} y={y} width={barW} height={h} fill={color} opacity={active === null || isActive ? 1 : 0.55} className="bar-grow" style={{ transformOrigin: `${cx}px ${baseY}px` }}>
                      <title>{`${d.label}：${d.value} ${unit}`}</title>
                    </rect>
                    {/* 4px 圆角数据端：用顶部小矩形覆盖 */}
                    <rect x={x} y={y} width={barW} height={Math.min(4, h)} rx="2" fill={color} />
                    {data.length <= 12 ? (
                      <text x={cx} y={y - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#F8FAFC" className="tnum">
                        {formatTick(d.value)}
                      </text>
                    ) : null}
                  </>
                )}
                <text x={cx} y={height - pad.bottom + 18} textAnchor="middle" fontSize="11" fill={isActive ? "#F8FAFC" : CHART_AXIS_TEXT}>
                  {truncate(d.label, 7)}
                </text>
              </g>
            );
          })}
          <text x={width - pad.right} y={pad.top - 12} textAnchor="end" fontSize="11" fill={CHART_AXIS_TEXT}>
            单位：{unit}
          </text>
        </svg>
      </div>
      {active !== null && data[active] ? (
        <div className="mt-2 rounded-lg border border-border bg-surface-hover px-3 py-2 text-xs text-slate-200" role="status">
          <span className="font-semibold text-text">{data[active].label}</span> · {data[active].value === null ? "暂无数据" : `${data[active].value} ${unit}`}
          {data[active].detail ? <span className="text-muted"> · {data[active].detail}</span> : null}
        </div>
      ) : (
        <div className="mt-2 h-[34px] text-xs text-muted/70">悬浮或聚焦柱体查看详情</div>
      )}
    </figure>
  );
}

function niceCeil(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * exp;
}

function formatTick(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(v < 10 ? 1 : 0);
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
