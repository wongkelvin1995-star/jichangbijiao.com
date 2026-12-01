import { useId } from "react";

/**
 * 连接路径示意图：你的设备、本地运营商、国际出口或专线入口、落地节点、目标网站。
 * 这是一张原理图：图里没有任何数值，也不代表任何一次测量，只说明延迟、抖动和丢包分别可能出现在哪一段。
 * 不含交互，服务端与客户端组件都可以直接使用；图旁的文字说明完整输出在 HTML 中。
 */

type StopId = "device" | "isp" | "exit" | "node" | "site";

const STOPS: { id: StopId; label: string }[] = [
  { id: "device", label: "你的设备" },
  { id: "isp", label: "本地运营商" },
  { id: "exit", label: "国际出口 / 专线入口" },
  { id: "node", label: "落地节点" },
  { id: "site", label: "目标网站" },
];

/** 相邻两个环节之间的一段；metrics 是这一段主要影响的指标 */
const SEGMENTS: { id: string; name: string; metrics: string[]; text: string }[] = [
  {
    id: "local",
    name: "本地网络",
    metrics: ["抖动", "丢包"],
    text: "Wi-Fi 干扰、路由器负载和家庭宽带的上行带宽都在这一段。信号不好时，抖动和丢包从第一跳就会出现，容易被误认为是节点的问题。",
  },
  {
    id: "domestic",
    name: "国内段",
    metrics: ["延迟"],
    text: "数据先在国内骨干网上走到运营商的国际出口，或者走到服务方设在国内的专线入口。所在城市离出口越远，这一段的固定延迟越高。",
  },
  {
    id: "international",
    name: "国际段",
    metrics: ["延迟", "抖动", "丢包"],
    text: "海缆或陆缆的长度决定延迟的下限。公网出口在晚高峰需要排队，延迟升高、抖动变大、丢包增加主要发生在这一段；不经公网出口的专线受影响小。",
  },
  {
    id: "landing",
    name: "落地段",
    metrics: ["速度", "延迟"],
    text: "节点的带宽和负载影响下载与上传速度。节点所在机房到目标服务器还有一段距离，这一段的延迟同样要算进去。",
  },
];

/* 图形尺寸（viewBox 单位）：竖向排列，窄屏不需要横向滚动 */
const VIEW_W = 300;
const STOP_X = 26;
const STOP_R = 13;
const STOP_GAP = 84;
const FIRST_Y = 24;
const LABEL_X = 52;
const VIEW_H = FIRST_Y * 2 + STOP_GAP * (STOPS.length - 1);

function stopY(index: number): number {
  return FIRST_Y + STOP_GAP * index;
}

/** 各环节的小图标，画在以 (0,0) 为中心、约 12×12 的范围内 */
function StopGlyph({ id }: { id: StopId }) {
  switch (id) {
    case "device":
      return (
        <>
          <rect x="-3.6" y="-5.6" width="7.2" height="11.2" rx="1.6" />
          <path d="M-1 3.2h2" />
        </>
      );
    case "isp":
      return (
        <>
          <circle r="1.1" />
          <path d="M-3 -3a4.3 4.3 0 0 0 0 6M3 -3a4.3 4.3 0 0 1 0 6" />
          <path d="M-5.2 -5a7.2 7.2 0 0 0 0 10M5.2 -5a7.2 7.2 0 0 1 0 10" />
        </>
      );
    case "exit":
      return (
        <>
          <path d="M-0.8 -5.2h-4v10.4h4" />
          <path d="M-1.6 0h7M3 -2.6 5.6 0 3 2.6" />
        </>
      );
    case "node":
      return (
        <>
          <rect x="-5.2" y="-5" width="10.4" height="4" rx="1" />
          <rect x="-5.2" y="1" width="10.4" height="4" rx="1" />
          <path d="M-3 -3h0.1M-3 3h0.1" />
        </>
      );
    case "site":
      return (
        <>
          <circle r="5.4" />
          <path d="M-5.4 0h10.8M0 -5.4c2.4 2.2 2.4 8.6 0 10.8M0 -5.4c-2.4 2.2-2.4 8.6 0 10.8" />
        </>
      );
  }
}

export function RouteDiagram({
  headingLevel = 4,
  className = "",
}: {
  /** 各段说明的标题级别：外层标题是 H2 时用 3，是 H3 时用 4 */
  headingLevel?: 3 | 4;
  className?: string;
}) {
  // useId 的返回值可能含有不能用于 url(#…) 的字符，只保留字母、数字、下划线与连字符
  const uid = `rd${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const titleId = `${uid}-title`;
  const gradientId = `${uid}-line`;
  const SegmentTitle = headingLevel === 3 ? "h3" : "h4";

  return (
    <div className={`grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start ${className}`}>
      <figure className="card min-w-0 p-5">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-labelledby={titleId}
          className="mx-auto block h-auto w-full max-w-[300px]"
        >
          <title id={titleId}>{`连接路径示意图：${STOPS.map((s) => s.label).join("、")}依次相连`}</title>
          <defs>
            {/*
             * 必须用 userSpaceOnUse，不能用默认的 objectBoundingBox：
             * 主干是一条完全垂直的线（x1 === x2），它的边界框宽度为 0，
             * 而按 SVG 规范，边界框宽或高为 0 时 objectBoundingBox 渐变会被忽略、
             * 元素按「无涂色」处理——线会整条看不见。坐标与主干保持一致。
             */}
            <linearGradient
              id={gradientId}
              gradientUnits="userSpaceOnUse"
              x1={STOP_X}
              y1={stopY(0)}
              x2={STOP_X}
              y2={stopY(STOPS.length - 1)}
            >
              <stop offset="0" style={{ stopColor: "var(--color-primary)" }} />
              <stop offset="1" style={{ stopColor: "var(--color-accent)" }} />
            </linearGradient>
          </defs>

          {/* 主干：从第一个环节连到最后一个环节 */}
          <line
            x1={STOP_X}
            y1={stopY(0)}
            x2={STOP_X}
            y2={stopY(STOPS.length - 1)}
            stroke={`url(#${gradientId})`}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* 相邻环节之间的分段名称与受影响的指标 */}
          {SEGMENTS.map((seg, i) => (
            <g key={seg.id}>
              <text x={LABEL_X} y={stopY(i) + 37} fontSize="11.5" fontWeight="600" className="fill-accent">
                {seg.name}
              </text>
              <text x={LABEL_X} y={stopY(i) + 54} fontSize="11" className="fill-muted">
                {seg.metrics.join(" · ")}
              </text>
            </g>
          ))}

          {/* 五个环节 */}
          {STOPS.map((stop, i) => (
            <g key={stop.id}>
              <circle cx={STOP_X} cy={stopY(i)} r={STOP_R} className="fill-surface stroke-primary/70" strokeWidth="1.5" />
              <g
                transform={`translate(${STOP_X} ${stopY(i)})`}
                fill="none"
                className="stroke-text"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <StopGlyph id={stop.id} />
              </g>
              <text x={LABEL_X} y={stopY(i) + 4.5} fontSize="13" fontWeight="600" className="fill-text">
                {stop.label}
              </text>
            </g>
          ))}
        </svg>
        <figcaption className="mt-4 text-xs leading-5 text-muted">
          示意图：一次连接从你的设备到目标网站依次经过的环节，以及各段主要影响的指标。这是原理说明，图中没有测量数值。
        </figcaption>
      </figure>

      <ol className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        {SEGMENTS.map((seg, i) => (
          <li key={seg.id} className="min-w-0 rounded-2xl border border-border bg-surface/70 p-4">
            <SegmentTitle className="text-sm font-semibold text-text">{seg.name}</SegmentTitle>
            <p className="mt-0.5 text-xs text-muted">
              从{STOPS[i].label}到{STOPS[i + 1].label}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-300">{seg.text}</p>
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <span>主要影响</span>
              {seg.metrics.map((m) => (
                <span key={m} className="badge-neutral">
                  {m}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
