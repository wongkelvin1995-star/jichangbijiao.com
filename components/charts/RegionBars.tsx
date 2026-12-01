import { formatSpeed } from "@/lib/field-tests";

export interface RegionBarDatum {
  /** 行标签，例如地区名 */
  label: string;
  /** 读数；null 表示没有读数，画成虚线占位 */
  value: number | null;
  /** 数值下方的补充说明，例如单位换算 */
  detail?: string;
}

const NO_READING = "无读数";

/** 坐标系宽度固定，SVG 按容器等比缩放；行高与留白都在这个坐标系内 */
const W = 320;
const ROW = 30;
const PAD_TOP = 6;
const PAD_BOTTOM = 4;
const LABEL_RIGHT = 74;
const TRACK_X = 80;
const TRACK_W = 148;
const VALUE_X = 234;

/** 速度单位交给 formatSpeed（KB 级读数不会被抹成 0.01）；其余单位最多保留两位小数 */
function valueText(value: number, unit: string): string {
  if (unit === "MB/s" || unit === "Mbps") return formatSpeed(value, unit);
  const n = Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  return unit ? `${n} ${unit}` : n;
}

/**
 * 地区读数横向条形图：服务端渲染的手写内联 SVG，不含客户端脚本与图表库。
 * 数值以文字写在条形右侧，没有读数的行画虚线占位并标注“无读数”，条长按最大读数等比缩放。
 * 颜色取自主题 CSS 变量；整张图是 role="img"，aria-label 里按行列出全部读数。
 */
export function RegionBars({
  title,
  unit,
  data,
  caption,
}: {
  title: string;
  unit: string;
  data: RegionBarDatum[];
  /** 图下方可见的说明行，用来重复标注数据来源 */
  caption: string;
}) {
  if (!data.length) return null;
  const values = data.map((d) => d.value).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const max = values.length ? Math.max(...values) : 0;
  const height = PAD_TOP + data.length * ROW + PAD_BOTTOM;
  const summary = data
    .map((d) => `${d.label} ${d.value === null ? NO_READING : valueText(d.value, unit)}`)
    .join("；");

  return (
    <figure className="min-w-0">
      <p className="text-sm font-semibold text-slate-200">{title}</p>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        width="100%"
        className="mt-2 block h-auto w-full max-w-[30rem]"
        role="img"
        aria-label={`${title}。${summary}。`}
      >
        {data.map((d, i) => {
          const top = PAD_TOP + i * ROW;
          const barY = top + 8;
          const len = d.value !== null && max > 0 ? Math.max(2, (d.value / max) * TRACK_W) : 0;
          return (
            <g key={`${d.label}-${i}`}>
              <text x={LABEL_RIGHT} y={top + 16} textAnchor="end" fontSize="11" fill="var(--color-text)">
                {d.label}
              </text>
              {d.value === null ? (
                <>
                  <rect
                    x={TRACK_X}
                    y={barY}
                    width="44"
                    height="9"
                    rx="2"
                    fill="none"
                    stroke="var(--color-border)"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <text x={VALUE_X} y={top + 16} fontSize="10" fill="var(--color-muted)">
                    {NO_READING}
                  </text>
                </>
              ) : (
                <>
                  <rect x={TRACK_X} y={barY} width={len} height="9" rx="2" fill="var(--color-primary)" />
                  <text x={VALUE_X} y={top + 13} fontSize="11" fontWeight="600" fill="var(--color-text)" className="tnum">
                    {valueText(d.value, unit)}
                  </text>
                  {d.detail ? (
                    <text x={VALUE_X} y={top + 24} fontSize="9" fill="var(--color-muted)">
                      {d.detail}
                    </text>
                  ) : null}
                </>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-xs leading-5 text-muted">{caption}</figcaption>
    </figure>
  );
}
