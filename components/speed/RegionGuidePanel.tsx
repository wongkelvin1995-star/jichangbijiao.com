import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { formatDateTime, NO_DATA_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { SITE_RECORD_REQUIREMENTS } from "@/lib/metric-guides";
import type { RegionGuide } from "@/lib/region-guides";
import type { ExternalBatchSummary } from "@/lib/speed-center";
import type { SpeedTestView } from "@/lib/view-models";

import { ExampleBadge } from "../ui/StatusBadge";

/**
 * 一个地区的说明面板。三种模式：
 *  - full    八个区块：地区介绍、线路特点、运营商与路由、延迟因素、速度因素、测速方法、实测记录状态、相关教程；
 *  - compact 精简：地区介绍、实测记录状态、三条要点；
 *  - records 只有实测记录状态，给已经有自己正文的页面用（例如品牌页），不重复输出说明文字。
 *
 * 规则：
 *  - 说明文字全部来自 lib/region-guides.ts；这里不写任何地区的结论。
 *  - “当前真实测速记录状态”只由传入的本站实测记录算出：有记录就列出数量、最近时间和记录表；
 *    没有记录就是“待测”，并写明一条记录公开之前必须具备什么，不显示 0，也不画占位图表。
 *    完整模式（只在 /speedtests/ 使用）不在每个地区重复这份条件，只链接到页面上的“测速记录的公开条件”（#record-requirements，审计 CC-16）；
 *    精简模式与 records 模式仍写成一句话。
 *  - 品牌方或第三方提供的批量测速只用一行小字带出数量与入口，不显示其中的读数，也不计入上面的数量。
 * 不含状态与事件，服务端与客户端组件都可以直接使用。
 */

export type RegionPanelMode = "full" | "compact" | "records";

/** 记录表与图表只在有本站实测记录时才需要，按需加载：没有记录的页面不会下载这部分代码 */
const SiteRecordsTable = dynamic(() => import("./SiteRecordsTable").then((m) => m.SiteRecordsTable), {
  loading: () => <p className="text-sm text-muted">正在载入记录表</p>,
});
const SiteRecordCharts = dynamic(() => import("./SiteRecordsTable").then((m) => m.SiteRecordCharts), {
  loading: () => <p className="text-sm text-muted">正在载入图表</p>,
});

const LAB_PATH = "/speedtests/";
const GUIDES_PATH = "/guides/";

const HEADING_TAGS = { 2: "h2", 3: "h3", 4: "h4", 5: "h5" } as const;
type BlockTag = (typeof HEADING_TAGS)[3 | 4 | 5];

/** 说明文字里“小标题：说明”的写法拆成两段；没有小标题的整句原样返回 */
function splitLead(text: string): { lead: string | null; rest: string } {
  const at = text.indexOf("：");
  if (at <= 0 || at > 16) return { lead: null, rest: text };
  return { lead: text.slice(0, at), rest: text.slice(at + 1) };
}

function ArrowIcon() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Block({
  index,
  title,
  Tag,
  className = "",
  children,
}: {
  /** 区块在面板里的序号，只是版式上的编号 */
  index: number;
  title: string;
  Tag: BlockTag;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`card min-w-0 p-4 sm:p-5 ${className}`}>
      <div className="flex items-baseline gap-2.5">
        <span className="tnum text-[11px] font-semibold tracking-[0.18em] text-accent" aria-hidden="true">
          {String(index).padStart(2, "0")}
        </span>
        <Tag className="text-base leading-snug font-semibold">{title}</Tag>
      </div>
      <div className="mt-3 text-[15px] leading-7 text-slate-300">{children}</div>
    </div>
  );
}

function FactorList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => {
        const { lead, rest } = splitLead(item);
        return (
          <li key={item} className="flex gap-2.5">
            <span className="dot mt-[0.7rem] bg-primary/70" aria-hidden="true" />
            <span className="min-w-0">
              {lead ? <strong className="font-semibold text-text">{lead}：</strong> : null}
              {rest}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StepList({ items }: { items: string[] }) {
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((item, i) => (
        <li key={item} className="flex min-w-0 gap-3 rounded-xl border border-border/70 bg-bg/40 p-3.5">
          <span
            className="tnum flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-xs font-semibold text-primary"
            aria-hidden="true"
          >
            {i + 1}
          </span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ol>
  );
}

/** 按直线距离算出来的物理下限：虚线框、带“理论估算”标记，数字与口径说明放在一起，不做成读数卡的样子 */
function FloorEstimate({ guide }: { guide: RegionGuide }) {
  return (
    <div className="mt-4 rounded-xl border border-dashed border-border bg-bg/40 p-3.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tracking-wide text-muted">
        理论最低往返延迟
        <span className="badge-neutral">理论估算，不是测速结果</span>
      </p>
      <p className="tnum mt-1.5 text-lg font-semibold text-text">约 {guide.floorRttMs} ms</p>
      <p className="mt-1 text-xs leading-5 text-muted">{guide.floorNote}</p>
    </div>
  );
}

/**
 * 品牌方或第三方提供的批量测速：只给数量与入口，不显示读数。
 * linkEach 为 true（精简模式、品牌页）时逐条链接到记录页；为 false（完整模式，只在 /speedtests/ 使用）时只列品牌名，
 * 记录统一从本页“外部测速数据”一节（#external-field-tests，与 app/speedtests/page.tsx 一致）进入，同一条记录不在各地区里重复链接（审计 CC-16）。
 */
function ExternalNote({ external, linkEach }: { external: ExternalBatchSummary[]; linkEach: boolean }) {
  const groups = (["brand", "third_party"] as const)
    .map((kind) => {
      const rows = external.filter((s) => s.conductedBy === kind);
      return { kind, rows, brands: new Set(rows.map((s) => s.brandId)).size };
    })
    .filter((g) => g.rows.length > 0);
  if (!groups.length) return null;

  return (
    <div className="mt-4 space-y-2 border-t border-border/60 pt-3">
      {groups.map((g) => (
        <p key={g.kind} className="text-xs leading-6 text-muted">
          另有 <span className="tnum">{g.brands}</span> 个品牌
          {g.kind === "brand" ? "提供了该地区节点的批量测速数据" : "有第三方提供的该地区节点批量测速数据"}（{TEST_CONDUCTOR_LABEL[g.kind]}），不计入上面的记录：
          {linkEach ? (
            g.rows.map((s, i) => (
              <Fragment key={s.testId}>
                {i > 0 ? "、" : null}
                <Link href={`${LAB_PATH}${s.slug}/`} className="link-inline whitespace-nowrap">
                  {s.brandName} <span className="tnum">{s.testedAt.slice(0, 10)}</span>
                </Link>
              </Fragment>
            ))
          ) : (
            <>
              {[...new Set(g.rows.map((s) => s.brandName))].join("、")}。逐条记录见本页
              <a href="#external-field-tests" className="link-inline mx-1">
                外部测速数据
              </a>
              一节。
            </>
          )}
        </p>
      ))}
    </div>
  );
}

/**
 * “当前真实测速记录状态”的内容。neutral 为 true 时不说“本站还没有”，改说“这里还没有”：
 * 传入的记录可能只是站内记录的一部分（例如某一个品牌的），不能替全站下结论。
 */
function RecordStatus({
  label,
  records,
  latestAt,
  external,
  showCharts,
  rowLimit,
  neutral,
  brief,
}: {
  label: string;
  records: SpeedTestView[];
  latestAt: string | null;
  external: ExternalBatchSummary[];
  showCharts: boolean;
  rowLimit?: number;
  neutral: boolean;
  /**
   * 精简写法（精简模式与 records 模式）：公开条件写成一句话，外部测速逐条链接到记录页。
   * 为 false 时是完整模式（只在 /speedtests/ 使用）：公开条件与外部测速记录都只链接到本页对应的一节，不在各地区重复。
   */
  brief: boolean;
}) {
  if (records.length === 0) {
    return (
      <>
        <div className="rounded-xl border border-dashed border-border bg-bg/40 p-4">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm font-semibold text-text">
            <span className="badge-neutral">待测</span>
            {neutral ? `这里还没有${label}节点的本站实测记录。` : "本站还没有公开这个地区的实测记录。"}
          </p>
          {brief ? (
            <p className="mt-2.5 text-sm leading-6 text-muted">
              一条记录在公开之前必须写明{SITE_RECORD_REQUIREMENTS.map((r) => r.label).join("、")}。没有读数的项目照实留空，页面显示“{NO_DATA_LABEL}”。
            </p>
          ) : (
            // 完整模式只在 /speedtests/ 使用：公开条件在页面“测速记录的公开条件”一节完整写一次，这里只链接过去（审计 CC-16）
            <p className="mt-2.5 text-sm leading-6 text-muted">
              一条记录公开前必须写明的 <span className="tnum">{SITE_RECORD_REQUIREMENTS.length}</span> 项条件，见本页
              {/* 链接后面紧跟句号，只留左边距（ml-1），句号贴着链接（审计 E-R6） */}
              <a href="#record-requirements" className="link-inline ml-1">
                测速记录的公开条件
              </a>
              。
            </p>
          )}
        </div>
        <ExternalNote external={external} linkEach={brief} />
      </>
    );
  }

  const brands = new Set(records.map((t) => t.brandId)).size;
  const peak = records.filter((t) => t.timeOfDay === "peak").length;
  const examples = records.filter((t) => t.isExample).length;
  const limited = rowLimit !== undefined && records.length > rowLimit;

  return (
    <>
      <p>
        {neutral ? "这里有 " : "本站已公开 "}
        <strong className="tnum font-semibold text-text">{records.length}</strong> 条{label}节点的{neutral ? "本站实测记录" : "实测记录"}，来自{" "}
        <span className="tnum">{brands}</span> 个品牌
        {peak > 0 ? (
          <>
            ，其中晚高峰记录 <span className="tnum">{peak}</span> 条
          </>
        ) : (
          "，其中还没有晚高峰记录"
        )}
        。
        {latestAt ? (
          <>
            最近一次测试在北京时间{" "}
            <time dateTime={latestAt} className="tnum">
              {formatDateTime(latestAt)}
            </time>
            。
          </>
        ) : null}
      </p>
      {examples > 0 ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-muted">
          <ExampleBadge />
          其中 <span className="tnum">{examples}</span> 条是演示数据，只在本地检查界面时加载，正式环境不会出现。
        </p>
      ) : null}

      {showCharts ? (
        <div className="mt-5">
          <SiteRecordCharts tests={records} regionLabel={label} />
        </div>
      ) : null}

      <div className="mt-5">
        <SiteRecordsTable tests={records} caption={`${label}节点的本站实测记录`} limit={rowLimit} />
      </div>
      {limited ? (
        <p className="mt-2 text-xs leading-5 text-muted">
          这里列出最近 <span className="tnum">{rowLimit}</span> 条，全部记录见
          <Link href={LAB_PATH} className="link-inline ml-1">
            节点性能实验室
          </Link>
          。
        </p>
      ) : null}
      <ExternalNote external={external} linkEach={brief} />
    </>
  );
}

export interface RegionGuidePanelProps {
  guide: RegionGuide;
  /** 地区名称，来自 lib/regions.ts */
  label: string;
  /** 地区的一句话说明，来自 lib/regions.ts */
  summary?: string | null;
  /** 该地区的本站实测记录；没有就传空数组 */
  records: SpeedTestView[];
  /** 这些记录里最近一次测试的时间（ISO 字符串）；没有记录为 null */
  latestAt: string | null;
  /** 在该地区有节点的外部批量测速摘要（品牌方或第三方提供，本站未复测） */
  external: ExternalBatchSummary[];
  mode?: RegionPanelMode;
  /** 是否渲染图表；只在有本站记录时才有图，没有记录时这个参数不起作用 */
  showCharts?: boolean;
  /** 记录表最多列出多少条；不传则全部列出 */
  rowLimit?: number;
  /** 面板标题的级别；区块标题低一级 */
  headingLevel?: 2 | 3 | 4;
  /** 已发布的教程地址；传入后只链接到其中存在的教程，不传则不过滤 */
  availableGuides?: string[];
}

export function RegionGuidePanel({
  guide,
  label,
  summary = null,
  records,
  latestAt,
  external,
  mode = "full",
  showCharts = false,
  rowLimit,
  headingLevel = 3,
  availableGuides,
}: RegionGuidePanelProps) {
  const Title = HEADING_TAGS[headingLevel];
  const BlockTitle = HEADING_TAGS[(headingLevel + 1) as 3 | 4 | 5];
  const hasRecords = records.length > 0;

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <Title className="text-xl font-bold tracking-tight sm:text-2xl">{label}节点</Title>
        {summary && mode !== "records" ? <p className="mt-1 text-sm leading-6 text-muted">{summary}</p> : null}
      </div>
      {hasRecords ? (
        <span className="badge-accent tnum mt-1">本站实测 {records.length} 条</span>
      ) : (
        <span className="badge-neutral mt-1">
          <span className="sr-only">本站实测记录：</span>待测
        </span>
      )}
    </div>
  );

  const status = (
    <RecordStatus
      label={label}
      records={records}
      latestAt={latestAt}
      external={external}
      showCharts={showCharts}
      rowLimit={rowLimit}
      neutral={mode === "records"}
      brief={mode !== "full"}
    />
  );

  if (mode === "records") {
    return (
      <div className="min-w-0">
        {header}
        <div className="card mt-4 min-w-0 p-4 text-[15px] leading-7 text-slate-300 sm:p-5">{status}</div>
      </div>
    );
  }

  if (mode === "compact") {
    const points = [
      { tag: "延迟", text: guide.latencyFactors[0] },
      { tag: "速度与稳定性", text: guide.speedFactors[0] },
      { tag: "测速方法", text: guide.testMethod[0] },
    ].filter((p): p is { tag: string; text: string } => typeof p.text === "string" && p.text !== "");

    return (
      <div className="min-w-0">
        {header}
        <div className={`mt-4 grid grid-cols-1 gap-4 ${hasRecords ? "" : "lg:grid-cols-2"}`}>
          <Block index={1} title="节点地区介绍" Tag={BlockTitle}>
            <p>{guide.intro}</p>
          </Block>
          <Block index={2} title="当前真实测速记录状态" Tag={BlockTitle}>
            {status}
          </Block>
          {points.length ? (
            <Block index={3} title={`${label}节点的要点`} Tag={BlockTitle} className={hasRecords ? "" : "lg:col-span-2"}>
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {points.map((p) => {
                  const { lead, rest } = splitLead(p.text);
                  return (
                    <li key={p.tag} className="min-w-0 rounded-xl border border-border/70 bg-bg/40 p-3.5">
                      <p className="text-xs font-semibold tracking-wide text-accent">{p.tag}</p>
                      <p className="mt-1.5 text-sm leading-6">
                        {lead ? <strong className="font-semibold text-text">{lead}：</strong> : null}
                        {rest}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Block>
          ) : null}
        </div>
      </div>
    );
  }

  const guideLinks = availableGuides ? guide.guides.filter((g) => availableGuides.includes(g.href)) : guide.guides;

  return (
    <div className="min-w-0">
      {header}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Block index={1} title="节点地区介绍" Tag={BlockTitle} className="lg:col-span-2">
          <p className="text-base leading-8 text-slate-200">{guide.intro}</p>
        </Block>
        <Block index={2} title="网络连接和线路特点" Tag={BlockTitle}>
          <p>{guide.network}</p>
        </Block>
        <Block index={3} title="运营商与路由差异" Tag={BlockTitle}>
          <p>{guide.carriers}</p>
        </Block>
        <Block index={4} title="影响延迟的因素" Tag={BlockTitle}>
          <FactorList items={guide.latencyFactors} />
          <FloorEstimate guide={guide} />
        </Block>
        <Block index={5} title="影响速度和稳定性的因素" Tag={BlockTitle}>
          <FactorList items={guide.speedFactors} />
        </Block>
        <Block index={6} title="推荐采用的测速方法" Tag={BlockTitle} className="lg:col-span-2">
          <StepList items={guide.testMethod} />
        </Block>
        <Block index={7} title="当前真实测速记录状态" Tag={BlockTitle} className="lg:col-span-2">
          {status}
        </Block>
        <Block index={8} title="相关教程文章入口" Tag={BlockTitle} className="lg:col-span-2">
          {/* 列表里的链接不随视口预取（审计 PF-02、X-06） */}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {guideLinks.map((g) => (
              <li key={g.href} className="min-w-0">
                <Link
                  href={g.href}
                  prefetch={false}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg/40 px-4 py-2.5 text-sm leading-6 font-medium text-slate-200 hover:border-primary/40 hover:text-primary"
                >
                  <span className="min-w-0">{g.title}</span>
                  <ArrowIcon />
                </Link>
              </li>
            ))}
            <li className="min-w-0">
              <Link
                href={GUIDES_PATH}
                prefetch={false}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg/40 px-4 py-2.5 text-sm leading-6 font-medium text-muted hover:border-primary/40 hover:text-primary"
              >
                <span className="min-w-0">全部选购指南与教程</span>
                <ArrowIcon />
              </Link>
            </li>
          </ul>
        </Block>
      </div>
    </div>
  );
}
