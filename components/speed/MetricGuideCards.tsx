import { METRIC_GUIDES, type MetricGuide } from "@/lib/metric-guides";

/**
 * 六张可展开的指标卡：指标解释、常见影响因素、基本判断方法。
 * 使用原生 <details>：文字完整输出在 HTML 中，可被抓取，键盘可操作，不需要脚本。
 * 卡片标题默认是 H4，外层由使用方提供 H3；外层标题是 H2 时传 headingLevel={3}。
 */

/** 指标图标：线条小图，颜色跟随文字颜色 */
function MetricGlyph({ id }: { id: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (id) {
    case "latency":
      // 秒表
      return (
        <svg {...common}>
          <circle cx="12" cy="13.5" r="7" />
          <path d="M12 13.5V9.8M9.5 3h5M12 3v3.5" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <path d="M12 4v11M7.5 10.8 12 15.3l4.5-4.5M5 19.5h14" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M12 15.5v-11M7.5 9 12 4.5 16.5 9M5 19.5h14" />
        </svg>
      );
    case "jitter":
      // 起伏不定的波形
      return (
        <svg {...common}>
          <path d="M3 12h3l2-6 3.5 12 3-9 2 3H21" />
        </svg>
      );
    case "packet-loss":
      // 一排数据包，其中一个缺失
      return (
        <svg {...common}>
          <rect x="3" y="9" width="4.5" height="6" rx="1" />
          <rect x="9.75" y="9" width="4.5" height="6" rx="1" strokeDasharray="1.6 2.2" />
          <rect x="16.5" y="9" width="4.5" height="6" rx="1" />
        </svg>
      );
    default:
      // 晚高峰：月亮
      return (
        <svg {...common}>
          <path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z" />
        </svg>
      );
  }
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span className="dot mt-[0.65rem] bg-primary/70" aria-hidden="true" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function MetricCard({ metric, open, level }: { metric: MetricGuide; open: boolean; level: 3 | 4 }) {
  const Title = level === 3 ? "h3" : "h4";
  return (
    <details className="faq-item min-w-0" open={open ? true : undefined}>
      <summary className="items-center">
        <span className="icon-tile h-10 w-10 text-primary" aria-hidden="true">
          <MetricGlyph id={metric.id} />
        </span>
        <Title className="min-w-0 flex-1 text-base leading-snug font-semibold">
          {metric.nameZh}
          <span className="mt-0.5 block text-[11px] font-medium tracking-[0.14em] text-muted uppercase">{metric.nameEn}</span>
        </Title>
        <span className="badge-neutral tnum" title="常用单位">
          {metric.unit}
        </span>
        <svg className="chev mt-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="faq-body">
        <dl className="space-y-4">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-accent">指标解释</dt>
            <dd className="mt-1.5">
              <p>{metric.explain}</p>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-accent">常见影响因素</dt>
            <dd className="mt-1.5">
              <BulletList items={metric.factors} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-accent">基本判断方法</dt>
            <dd className="mt-1.5">
              <BulletList items={metric.judge} />
            </dd>
          </div>
        </dl>
      </div>
    </details>
  );
}

export function MetricGuideCards({
  openFirst = false,
  headingLevel = 4,
  className = "",
}: {
  /** 默认全部收起；为 true 时第一张卡片展开 */
  openFirst?: boolean;
  /** 卡片标题的级别：外层标题是 H2 时用 3，是 H3 时用 4 */
  headingLevel?: 3 | 4;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3 ${className}`}>
      {METRIC_GUIDES.map((metric, i) => (
        <MetricCard key={metric.id} metric={metric} open={openFirst && i === 0} level={headingLevel} />
      ))}
    </div>
  );
}
