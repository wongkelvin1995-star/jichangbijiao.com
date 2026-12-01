/**
 * 节点性能实验室（首页测速专区与 /speedtests/）用到的纯计算：
 *  - buildRegionOverview：七个主要地区各一行的本站实测概览；
 *  - buildExternalBatchSummaries：品牌方或第三方提供的节点批量测速摘要（本站未复测，页面上单独展示）；
 *  - buildTrend、brandsWithSiteTests：有了本站实测记录之后，画趋势、按品牌筛选用。
 *
 * 没有记录就是没有：数量为 0，读数为 null，页面据此显示“待测”，不用 0 ms、0 Mbps 代替缺失的数据。
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 */
import { fieldTestSlug, regionsPresent, stat, summarizeBatchByRegion, toMbps } from "./field-tests";
import { MAJOR_REGIONS, regionLabel } from "./regions";
import type { FieldTest, NodeBatchTest, RegionCode, TestConductor } from "./types";
import type { SpeedTestView } from "./view-models";

const HOUR_MS = 3_600_000;

/** 北京时间是 UTC+8：小时数与 ISO 字符串里的写法 */
const BEIJING_UTC_OFFSET_HOURS = 8;
const BEIJING_ZONE = "+08:00";

/** 晚高峰：北京时间 20:00 到 23:00 之前 */
const PEAK_HOURS_BEIJING: readonly number[] = [20, 21, 22];

/** 写了具体时间（不只是日期） */
const HAS_TIME = /T\d{2}:\d{2}/;

/** 末尾写了时区（Z 或 ±HH:MM） */
const HAS_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * 测试时间的毫秒时间戳；无法识别时为 NaN。
 * 记录按约定都带时区；万一没写，按北京时间理解（站内的时间都是北京时间），不交给运行环境的本地时区去猜，
 * 所以同一条记录在任何机器上算出来的先后顺序与时段都一样。只有日期的按北京时间当天 0 点排序。
 */
function parseTime(iso: string): number {
  const s = iso.trim();
  if (HAS_ZONE.test(s)) return Date.parse(s);
  return Date.parse(HAS_TIME.test(s) ? `${s}${BEIJING_ZONE}` : `${s}T00:00${BEIJING_ZONE}`);
}

function hasText(v: string | null | undefined): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/** 中位数；一个读数都没有时为 null，不是 0。实测到的 0（例如丢包率 0%）是读数，照常参与计算 */
function median(values: (number | null | undefined)[]): number | null {
  const s = stat(values);
  return s ? s.median : null;
}

export interface RegionOverview {
  region: RegionCode;
  label: string;
  /** 这个地区已公开的本站测速记录数 */
  tests: number;
  /** 这些记录涉及的品牌数 */
  brands: number;
  /** 其中标为晚高峰（timeOfDay 为 peak）的记录数 */
  peakTests: number;
  /** 最近一次测试的时间（按记录原样的 ISO 字符串）；没有记录为 null */
  latestAt: string | null;
  /** 以下各项是该地区记录的中位数；没有读数为 null */
  medianLatencyMs: number | null;
  medianJitterMs: number | null;
  medianPacketLossPct: number | null;
  medianDownloadMbps: number | null;
  medianUploadMbps: number | null;
}

/** 时间最新的那条记录的测试时间；时间无法识别的记录不参与比较 */
function latestTestedAt(rows: { testedAt: string }[]): string | null {
  let best: { at: string; time: number } | null = null;
  for (const row of rows) {
    const time = parseTime(row.testedAt);
    if (Number.isNaN(time)) continue;
    if (best === null || time > best.time) best = { at: row.testedAt, time };
  }
  return best ? best.at : null;
}

/**
 * 七个主要地区的本站实测概览：固定按 MAJOR_REGIONS 的顺序，每个地区一行，没有记录的地区也有一行。
 * 没有记录时数量为 0，latestAt 与各项中位数为 null；中位数只统计有读数的记录。
 * 主要地区以外的记录（例如马来西亚）不计入任何一行。
 */
export function buildRegionOverview(tests: SpeedTestView[]): RegionOverview[] {
  return MAJOR_REGIONS.map((r) => {
    const rows = tests.filter((t) => t.region === r.code);
    return {
      region: r.code,
      label: r.label,
      tests: rows.length,
      brands: new Set(rows.map((t) => t.brandId)).size,
      peakTests: rows.filter((t) => t.timeOfDay === "peak").length,
      latestAt: latestTestedAt(rows),
      medianLatencyMs: median(rows.map((t) => t.latencyMs)),
      medianJitterMs: median(rows.map((t) => t.jitterMs)),
      medianPacketLossPct: median(rows.map((t) => t.packetLossPct)),
      medianDownloadMbps: median(rows.map((t) => t.downloadMbps)),
      medianUploadMbps: median(rows.map((t) => t.uploadMbps)),
    };
  });
}

export interface ExternalRegionStat {
  region: RegionCode;
  label: string;
  /** 这个地区的节点数 */
  nodes: number;
  /** 平均速度为 0 或没有读数的节点数；这些节点不进入下面三项速度统计 */
  noSpeed: number;
  /** 平均下载速度的中位数、最低与最高值，已换算为 Mbps；一个测出速度的节点都没有时为 null */
  medianDownMbps: number | null;
  minDownMbps: number | null;
  maxDownMbps: number | null;
  /** TLS RTT 与 HTTPS 延迟的中位数（ms），统计该地区全部有读数的节点；没有读数为 null */
  medianTlsRttMs: number | null;
  medianHttpsMs: number | null;
}

export interface ExternalBatchSummary {
  testId: string;
  /** 记录页的 URL 片段：/speedtests/[slug]/ */
  slug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  /** 只会是 brand 或 third_party：本站实测的记录不进入这份摘要 */
  conductedBy: TestConductor;
  testedAt: string;
  testNetwork: string;
  testTool: string;
  protocol: string | null;
  nodeCount: number;
  /** 凭证上速度列的原始单位；regions 里的速度统计已统一换算为 Mbps */
  speedUnit: "MB/s" | "Mbps";
  threads: number | null;
  /** 测试时间是否落在北京时间的晚高峰（见 isPeakHourBeijing） */
  isPeakHour: boolean;
  /** 按站内统一的地区顺序，只含这次测试里出现的地区 */
  regions: ExternalRegionStat[];
}

/**
 * 测试时间换成北京时间（UTC+8）后是否在 20、21、22 点，即晚高峰 20:00 到 23:00 之前。
 * 先取 UTC 时刻再加 8 小时，不依赖运行环境的时区；没写时区的按北京时间理解（见 parseTime）。
 * 只写了日期、没有具体时间的不知道是几点，时间无法识别的同理，都不算晚高峰。
 */
export function isPeakHourBeijing(iso: string): boolean {
  if (!HAS_TIME.test(iso)) return false;
  const time = parseTime(iso);
  if (Number.isNaN(time)) return false;
  const hour = new Date(time + BEIJING_UTC_OFFSET_HOURS * HOUR_MS).getUTCHours();
  return PEAK_HOURS_BEIJING.includes(hour);
}

/** 已公开、写明测试时间与测试网络、不是本站实测的节点批量测速 */
type ExternalBatch = NodeBatchTest & { testedAt: string; testNetwork: string };

function isExternalBatch(t: FieldTest): t is ExternalBatch {
  return t.kind === "node_batch" && t.status === "published" && t.conductedBy !== "site" && hasText(t.testedAt) && hasText(t.testNetwork);
}

/**
 * 一次批量测速的分地区统计。速度先按凭证上的单位取中位数与范围，再换算成 Mbps，
 * 与品牌页（FieldTestCard）上同一条记录的“约 N Mbps”是同一个数。
 */
function summarizeRegions(test: NodeBatchTest): ExternalRegionStat[] {
  const mbps = (v: number): number => toMbps(v, test.speedUnit);
  return summarizeBatchByRegion(test).map((row) => {
    const https = stat(test.nodes.filter((n) => n.region === row.region).map((n) => n.httpsMs));
    return {
      region: row.region,
      label: regionLabel(row.region),
      nodes: row.nodes,
      noSpeed: row.noSpeed,
      medianDownMbps: row.avgSpeed ? mbps(row.avgSpeed.median) : null,
      minDownMbps: row.avgSpeed ? mbps(row.avgSpeed.min) : null,
      maxDownMbps: row.avgSpeed ? mbps(row.avgSpeed.max) : null,
      medianTlsRttMs: row.tlsRtt ? row.tlsRtt.median : null,
      medianHttpsMs: https ? https.median : null,
    };
  });
}

/**
 * 品牌方或第三方提供的节点批量测速摘要（本站未复测）。
 * 只收已公开、写明测试时间与测试网络、测试方不是本站、品牌在 brands 里的 node_batch 记录；
 * 先按 brands 的顺序，同一品牌内从新到旧（时间无法识别的排在最后）。
 */
export function buildExternalBatchSummaries(fieldTests: FieldTest[], brands: { id: string; name: string; slug: string }[]): ExternalBatchSummary[] {
  const batches = fieldTests.filter(isExternalBatch);
  const seen = new Set<string>();
  const out: ExternalBatchSummary[] = [];

  for (const brand of brands) {
    // brands 里重复出现的品牌只处理一次，避免同一条记录列出两遍
    if (seen.has(brand.id)) continue;
    seen.add(brand.id);

    const own = batches
      .filter((t) => t.brandId === brand.id)
      .map((test) => {
        const time = parseTime(test.testedAt);
        return { test, time: Number.isNaN(time) ? -Infinity : time };
      })
      .sort((a, b) => (a.time === b.time ? 0 : a.time > b.time ? -1 : 1));

    for (const { test } of own) {
      out.push({
        testId: test.id,
        slug: fieldTestSlug(test.id),
        brandId: brand.id,
        brandName: brand.name,
        brandSlug: brand.slug,
        conductedBy: test.conductedBy,
        testedAt: test.testedAt,
        testNetwork: test.testNetwork,
        testTool: test.testTool,
        protocol: test.protocol ?? null,
        nodeCount: test.nodes.length,
        speedUnit: test.speedUnit,
        threads: test.threads ?? null,
        isPeakHour: isPeakHourBeijing(test.testedAt),
        regions: summarizeRegions(test),
      });
    }
  }
  return out;
}

export interface TrendPoint {
  id: string;
  slug: string;
  testedAt: string;
  region: RegionCode;
  timeOfDay: SpeedTestView["timeOfDay"];
  /** 各项读数按记录原样；没有读数为 null，画图时要断开，不能当 0 画 */
  latencyMs: number | null;
  jitterMs: number | null;
  packetLossPct: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
}

/**
 * 某个品牌的本站测速记录按时间从旧到新排成的序列，可以只看一个地区。
 * 测试时间无法识别的记录排不上时间轴，不进入序列；时间相同的保持传入顺序。
 */
export function buildTrend(tests: SpeedTestView[], brandId: string, region?: RegionCode): TrendPoint[] {
  return tests
    .filter((t) => t.brandId === brandId && (region === undefined || t.region === region))
    .map((t): { time: number; point: TrendPoint } => ({
      time: parseTime(t.testedAt),
      point: {
        id: t.id,
        slug: t.slug,
        testedAt: t.testedAt,
        region: t.region,
        timeOfDay: t.timeOfDay,
        latencyMs: t.latencyMs,
        jitterMs: t.jitterMs,
        packetLossPct: t.packetLossPct,
        downloadMbps: t.downloadMbps,
        uploadMbps: t.uploadMbps,
      },
    }))
    .filter((x) => !Number.isNaN(x.time))
    .sort((a, b) => a.time - b.time)
    .map((x) => x.point);
}

/**
 * 有本站测速记录的品牌，按在 tests 里第一次出现的顺序；用于“按品牌筛选记录”。
 * count 是该品牌的记录数；regions 是这些记录涉及的地区，按站内统一的地区顺序。
 */
export function brandsWithSiteTests(
  tests: SpeedTestView[],
): { brandId: string; brandName: string; brandSlug: string; count: number; regions: RegionCode[] }[] {
  const byBrand = new Map<string, { brandName: string; brandSlug: string; rows: SpeedTestView[] }>();
  for (const t of tests) {
    const entry = byBrand.get(t.brandId);
    if (entry) entry.rows.push(t);
    else byBrand.set(t.brandId, { brandName: t.brandName, brandSlug: t.brandSlug, rows: [t] });
  }
  return [...byBrand.entries()].map(([brandId, entry]) => ({
    brandId,
    brandName: entry.brandName,
    brandSlug: entry.brandSlug,
    count: entry.rows.length,
    regions: regionsPresent(entry.rows),
  }));
}
