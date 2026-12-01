import type { CSSProperties } from "react";

import { CHART_SINGLE } from "@/lib/chart-palette";

import styles from "./hero.module.css";

/** Hero 右侧数据面板用到的全部数据。每个数字都由首页从数据层算出后传入，这里不保存任何数值 */
export interface HeroOverview {
  /** 已核验套餐按计费周期的数量；按传入顺序展示 */
  planKinds: { label: string; count: number }[];
  /** 各地区有多少个品牌提供节点；按传入顺序展示 */
  regionCoverage: { label: string; brands: number }[];
  /** 已收录的品牌总数，用作地区覆盖比例的分母 */
  totalBrands: number;
}

/*
 * 装饰用的节点网络。坐标是外框宽高的百分比，只决定圆点与连线画在哪里，和任何数据无关。
 * wide 为 true 的节点位于面板左右两侧，只在桌面端显示。
 * 上下两排节点落在面板外侧留出的窄条里（见 hero.module.css 的 .network）：面板高度随数据量变化，
 * y 取得小一些，面板高到 800px 左右时圆点仍在面板外面，不会被面板盖住。
 */
const NODES = [
  { id: "a", x: 8, y: 1.6, teal: false, wide: false, delay: 0 },
  { id: "b", x: 44, y: 0.7, teal: true, wide: false, delay: 1.2 },
  { id: "c", x: 90, y: 1.8, teal: false, wide: false, delay: 2.1 },
  { id: "d", x: 98.6, y: 44, teal: true, wide: true, delay: 0.6 },
  { id: "e", x: 76, y: 99.1, teal: false, wide: false, delay: 3 },
  { id: "f", x: 22, y: 98.3, teal: true, wide: false, delay: 1.8 },
  { id: "g", x: 1.4, y: 60, teal: false, wide: true, delay: 2.6 },
] as const;

type HeroNode = (typeof NODES)[number];
type NodeId = HeroNode["id"];

const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, HeroNode>;

const LINKS: readonly (readonly [NodeId, NodeId])[] = [
  ["a", "b"],
  ["b", "c"],
  ["c", "d"],
  ["d", "e"],
  ["e", "f"],
  ["f", "g"],
  ["g", "a"],
  ["a", "e"],
  ["c", "f"],
  ["b", "g"],
  ["b", "d"],
];

/** 连线颜色：强调蓝与辅助青，透明度不超过 0.35 */
const LINK_STROKES = ["rgba(56, 199, 245, 0.32)", "rgba(38, 217, 189, 0.28)"] as const;

function Network() {
  return (
    <div className={styles.network} aria-hidden="true">
      <svg className={styles.links} focusable="false">
        {LINKS.map(([from, to], i) => {
          const a = NODE_BY_ID[from];
          const b = NODE_BY_ID[to];
          return (
            <line
              key={`${from}-${to}`}
              className={a.wide || b.wide ? `hero-link ${styles.wideOnly}` : "hero-link"}
              x1={`${a.x}%`}
              y1={`${a.y}%`}
              x2={`${b.x}%`}
              y2={`${b.y}%`}
              stroke={LINK_STROKES[i % LINK_STROKES.length]}
              strokeWidth="1"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      {NODES.map((n) => (
        <span
          key={n.id}
          className={["hero-node", n.teal ? "is-teal" : "", styles.node, n.wide ? styles.wideOnly : ""].filter(Boolean).join(" ")}
          style={{ left: `${n.x}%`, top: `${n.y}%`, animationDelay: `${n.delay}s` }}
        />
      ))}
    </div>
  );
}

/** 只接受有限的非负数，其余一律按 0 处理（只影响条形长度，文字照常输出传入的数量） */
function share(value: number, whole: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(whole) || value <= 0 || whole <= 0) return 0;
  return Math.min(1, value / whole);
}

/**
 * Hero 右侧的数据面板（服务端组件，不带客户端脚本）。
 * 只展示 overview 里的两组计数：已核验套餐的计费周期分布、各地区有多少个品牌提供节点。
 * 不展示任何速度、延迟或评分；两组数据都为空时只保留装饰用的节点网络和一行说明。
 */
export function HeroVisual({ overview }: { overview: HeroOverview }) {
  const { planKinds, regionCoverage, totalBrands } = overview;
  const hasKinds = planKinds.length > 0;
  const hasRegions = regionCoverage.length > 0;

  if (!hasKinds && !hasRegions) {
    return (
      <div className={`${styles.visual} ${styles.visualEmpty}`}>
        <Network />
        <p className={styles.emptyNote}>数据整理中</p>
      </div>
    );
  }

  const maxCount = planKinds.reduce((max, k) => (Number.isFinite(k.count) && k.count > max ? k.count : max), 0);
  // 给条形末端的数值留出的宽度：最长的数字 + “ 个” + 间距
  const valueSpace = `calc(${maxCount.toLocaleString("zh-CN").length}ch + 1.5em + 0.5rem)`;
  const hasTotal = Number.isFinite(totalBrands) && totalBrands > 0;

  return (
    <div className={`${styles.visual} fade-up delay-1`}>
      <Network />

      <section className={`card-glass ${styles.panel} p-5 sm:p-6`} style={{ "--mark": CHART_SINGLE } as CSSProperties}>
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-text">
          <svg className="shrink-0 text-primary" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M3 12.5V8M7 12.5V3.5M11 12.5V6M1.5 14.5h13" />
          </svg>
          平台数据概览
        </h2>

        <div
          className={`mt-4 grid grid-cols-1 gap-6 border-t border-white/10 pt-4 ${
            hasKinds && hasRegions ? "sm:grid-cols-2 sm:gap-8 lg:grid-cols-1 lg:gap-6" : ""
          }`}
        >
          {hasKinds ? (
            <div className="min-w-0">
              <h3 className="text-[13px] leading-5 font-semibold text-slate-200">已核验套餐的计费周期分布</h3>
              <div className="scroll-x mt-2.5">
                <table className={styles.kindTable} style={{ "--value-space": valueSpace } as CSSProperties}>
                  <caption className="sr-only">各计费周期的已核验套餐数量</caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="sr-only">计费周期</span>
                      </th>
                      <th scope="col">
                        <span className="sr-only">已核验套餐数量</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {planKinds.map((k, i) => {
                      const ratio = share(k.count, maxCount);
                      const count = k.count.toLocaleString("zh-CN");
                      return (
                        <tr key={`${k.label}-${i}`} title={`${k.label}：${count} 个已核验套餐`}>
                          <th scope="row">{k.label}</th>
                          <td>
                            <span className={styles.barRow}>
                              {ratio > 0 ? (
                                <span className={styles.bar} style={{ "--ratio": ratio.toFixed(4), "--i": i } as CSSProperties} aria-hidden="true" />
                              ) : null}
                              <span className={styles.barValue}>
                                {count}
                                <span className={styles.unit}> 个</span>
                              </span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {hasRegions ? (
            <div className="min-w-0">
              <h3 className="text-[13px] leading-5 font-semibold text-slate-200">节点地区覆盖</h3>
              <p className="mt-1 text-xs leading-5 text-muted">
                {hasTotal ? `各地区提供节点的品牌数，共 ${totalBrands.toLocaleString("zh-CN")} 个品牌，底部细线为占比。` : "各地区提供节点的品牌数。"}
              </p>
              <ul role="list" className={`${styles.regionList} mt-2.5`}>
                {regionCoverage.map((r, i) => {
                  const count = r.brands.toLocaleString("zh-CN");
                  return (
                    <li
                      key={`${r.label}-${i}`}
                      className={styles.region}
                      title={hasTotal ? `${r.label}：${totalBrands.toLocaleString("zh-CN")} 个品牌中有 ${count} 个提供该地区节点` : `${r.label}：${count} 个品牌提供该地区节点`}
                    >
                      <span className={styles.regionName}>{r.label}</span>{" "}
                      <span className={styles.regionCount}>
                        <span className={styles.regionNum}>{count}</span> 个品牌
                      </span>
                      {hasTotal ? (
                        <span className={styles.meter} aria-hidden="true">
                          <span className={styles.meterFill} style={{ "--ratio": share(r.brands, totalBrands).toFixed(4), "--i": i } as CSSProperties} />
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>

        <p className="mt-5 border-t border-white/10 pt-3 text-xs leading-5 text-muted">数据来自已核验的品牌档案与套餐</p>
      </section>
    </div>
  );
}
