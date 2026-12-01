import Link from "next/link";

import { getBrands, getFieldTestsByBrand, getSpeedTestsByBrand } from "@/lib/data";
import { FIELD_TEST_KIND_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { recordBeijingTime } from "@/lib/record-context";
import { REGION_GUIDES } from "@/lib/region-guides";
import { MAJOR_REGIONS, REGIONS, regionLabel } from "@/lib/regions";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import type { FieldTest, FieldTestKind, RegionCode, TestConductor } from "@/lib/types";

/**
 * 节点性能实验室的摘要（站长 2026-11-26 决定；审计 TS-11）：首页与 /ranking/ 不再放完整的地区面板，
 * 只放这段摘要并链接到 /speedtests/，各地区的线路说明、测速方法与逐条记录只在 /speedtests/ 出现一次。
 *
 * 规则：
 *  - 数量、地区、日期全部由数据现算，不写死；读数一个都不显示（读数在各记录页）；
 *  - 品牌方或第三方提供的记录按测试方分开，标「品牌方提供 · 本站未复测」这类标签，不计入本站记录，也不参与评分；
 *  - 本站实测按 FIELD_TEST_POLICY 写口径，没有记录时不写成 0 条；
 *  - 服务端组件，没有客户端脚本、没有隐藏内容，标题由所在的区块给出（这里不出标题）。
 */

/** 实验室地区面板的页内锚点：/speedtests/#region-hk 打开时直接选中香港（与 NodePerformanceLab 的 HASH_PREFIX 相同） */
const LAB_PATH = "/speedtests/";
const HASH_PREFIX = "region-";

/** 实验室里有地区面板的地区：主要地区里有说明文字的那些（与 NodePerformanceLab 的 LAB_REGIONS 同一个条件） */
const LAB_REGION_CODES = new Set<RegionCode>(MAJOR_REGIONS.filter((r) => REGION_GUIDES.some((g) => g.code === r.code)).map((r) => r.code));

/** 记录类型的顺序：与 FIELD_TEST_KIND_LABEL 相同 */
const KIND_ORDER = Object.keys(FIELD_TEST_KIND_LABEL) as FieldTestKind[];

const REGION_ORDER = REGIONS.map((r) => r.code);

export interface NodeLabKindCount {
  kind: FieldTestKind;
  /** 这一类的记录份数 */
  records: number;
  /** 涉及的品牌数 */
  brands: number;
}

export interface NodeLabProviderGroup {
  conductedBy: Exclude<TestConductor, "site">;
  records: number;
  brands: number;
  /** 只含有记录的类型，按 FIELD_TEST_KIND_LABEL 的顺序 */
  kinds: NodeLabKindCount[];
  /** 记录里出现的节点地区，按站内统一的地区顺序 */
  regions: RegionCode[];
  /** 测试日期（北京时间）的最早与最晚一天；没有测试时间时为 null */
  firstDate: string | null;
  lastDate: string | null;
}

export interface NodeLabSummaryData {
  /** 本站实测：已公开的本站测速记录与本站做的其他实测记录合计 */
  siteRecords: number;
  /** 本站实测记录涉及的地区 */
  siteRegions: RegionCode[];
  /** 外部记录（品牌方、第三方），只含有记录的测试方 */
  external: NodeLabProviderGroup[];
}

/** 一条记录涉及的节点地区：逐节点的记录看节点，出口 IP 检测看检测的地区，连通性检测不按地区 */
function regionsOf(t: FieldTest): RegionCode[] {
  if ("nodes" in t) return t.nodes.map((n) => n.region);
  return t.kind === "exit_ip" ? [t.region] : [];
}

function ordered(codes: Iterable<RegionCode>): RegionCode[] {
  const set = new Set(codes);
  return REGION_ORDER.filter((c) => set.has(c));
}

/**
 * 摘要的数字：records 是要统计的实测记录（只算已公开的），siteSpeedTests 是本站已公开的测速记录。
 * 纯函数；组件按 /speedtests/ 同一个范围（已公开品牌的已公开记录）取数后交给它。
 */
export function buildNodeLabSummary(records: readonly FieldTest[], siteSpeedTests: readonly { region: RegionCode }[]): NodeLabSummaryData {
  const published = records.filter((t) => t.status === "published");
  const site = published.filter((t) => t.conductedBy === "site");
  const external = (["brand", "third_party"] as const)
    .map((conductedBy): NodeLabProviderGroup => {
      const rows = published.filter((t) => t.conductedBy === conductedBy);
      const kinds = KIND_ORDER.map((kind) => {
        const ofKind = rows.filter((t) => t.kind === kind);
        return { kind, records: ofKind.length, brands: new Set(ofKind.map((t) => t.brandId)).size };
      }).filter((k) => k.records > 0);
      const dates = rows
        .map((t) => recordBeijingTime(t.testedAt)?.date)
        .filter((d): d is string => !!d)
        .sort();
      return {
        conductedBy,
        records: rows.length,
        brands: new Set(rows.map((t) => t.brandId)).size,
        kinds,
        regions: ordered(rows.flatMap(regionsOf)),
        firstDate: dates[0] ?? null,
        lastDate: dates.at(-1) ?? null,
      };
    })
    .filter((g) => g.records > 0);
  return {
    siteRecords: siteSpeedTests.length + site.length,
    siteRegions: ordered([...siteSpeedTests.map((t) => t.region), ...site.flatMap(regionsOf)]),
    external,
  };
}

/** 本站实测的一句话：有记录写条数，没有记录时按实测口径写，不写成 0 条 */
export function siteRecordsSentence(data: Pick<NodeLabSummaryData, "siteRecords" | "siteRegions">): string {
  if (data.siteRecords > 0) return `本站已公开 ${data.siteRecords} 条自己实测的记录，涉及 ${data.siteRegions.length} 个地区。`;
  return FIELD_TEST_POLICY.paused
    ? `${FIELD_TEST_POLICY.statement}，节点性能实验室里各地区的本站实测记录都标为待测。`
    : "本站还没有公开自己实测的记录，节点性能实验室里各地区都标为待测。";
}

function ArrowIcon() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** 地区名：实验室里有这个地区的面板时链接到 /speedtests/#region-xx，没有面板的地区（例如马来西亚）只写名称 */
function RegionList({ regions }: { regions: readonly RegionCode[] }) {
  return regions.map((code, i) => (
    <span key={code}>
      {i > 0 ? "、" : null}
      {LAB_REGION_CODES.has(code) ? (
        <Link href={`${LAB_PATH}#${HASH_PREFIX}${code.toLowerCase()}`} prefetch={false} className="link-inline">
          {regionLabel(code)}
        </Link>
      ) : (
        regionLabel(code)
      )}
    </span>
  ));
}

function DateRange({ first, last }: { first: string; last: string }) {
  return first === last ? (
    <>
      测试日期{" "}
      <time dateTime={first} className="tnum">
        {first}
      </time>
    </>
  ) : (
    <>
      测试日期{" "}
      <time dateTime={first} className="tnum">
        {first}
      </time>{" "}
      至{" "}
      <time dateTime={last} className="tnum">
        {last}
      </time>
    </>
  );
}

/** 页面上直接用：取数范围与 /speedtests/ 相同（已公开品牌的已公开记录），不需要传参 */
export function NodeLabSummary() {
  const brands = getBrands();
  const data = buildNodeLabSummary(
    brands.flatMap((b) => getFieldTestsByBrand(b.id)),
    brands.flatMap((b) => getSpeedTestsByBrand(b.id)),
  );

  return (
    <div className="min-w-0 space-y-5">
      <p className="max-w-3xl text-sm leading-6 text-slate-200 sm:text-base sm:leading-7">{siteRecordsSentence(data)}</p>

      {data.external.map((g) => (
        <div key={g.conductedBy} className="rounded-2xl border border-warning/30 bg-warning/5 p-4 sm:p-5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="badge-warning">{TEST_CONDUCTOR_LABEL[g.conductedBy]}</span>
            <span className="text-xs leading-5 text-muted">不计入本站记录，也不参与评分</span>
          </p>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {g.kinds.map((k) => (
              <li key={k.kind} className="min-w-0 rounded-xl border border-border/70 bg-surface/70 px-4 py-3">
                <span className="tnum text-2xl font-semibold text-text">{k.records}</span>
                <span className="ml-1.5 text-sm text-slate-200">份{FIELD_TEST_KIND_LABEL[k.kind]}记录</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted">来自 {k.brands} 个品牌</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm leading-6 text-muted">
            {g.firstDate && g.lastDate ? (
              <>
                <DateRange first={g.firstDate} last={g.lastDate} />；
              </>
            ) : null}
            {g.regions.length ? (
              <>
                记录里的节点分布在 <span className="tnum">{g.regions.length}</span> 个地区：<RegionList regions={g.regions} />。
              </>
            ) : (
              "记录没有按地区区分节点。"
            )}
          </p>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border/70 pt-5">
        <p className="max-w-xl text-sm leading-6 text-muted">逐条记录、各地区的线路说明和测速方法都在节点性能实验室。</p>
        <Link href={LAB_PATH} className="btn-secondary">
          查看节点性能实验室
          <ArrowIcon />
        </Link>
      </div>
    </div>
  );
}
