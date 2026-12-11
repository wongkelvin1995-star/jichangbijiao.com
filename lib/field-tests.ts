/**
 * 实测记录（FieldTest）的纯计算与展示辅助：按地区汇总、单位换算、记录的名称与标题。
 * 不读文件、不依赖服务端，客户端与测试都可以直接使用。
 */
import { joinCjk } from "./cjk-spacing";
import { FIELD_TEST_KIND_LABEL, UNLOCK_SCOPE_LABEL } from "./format";
import { REGIONS } from "./regions";
import type { FieldTestKind, NodeBatchTest, NodeLatencyTest, NodeUnlockTest, RegionCode, TestConductor } from "./types";

export interface Stat {
  /** 有读数的数量 */
  count: number;
  median: number;
  min: number;
  max: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 中位数保留 4 位小数：既能表示两个读数的平均（如 135.5），也不会把 KB 级的速度读数抹成 0.01 */
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * 按十进制写法四舍五入到 digits 位：11.135 → 11.14；toFixed 按二进制近似值舍入会得到 11.13（审计 CE-05）。
 * 先把小数点按字符串移位再取整，不经过 n * 100 这样的浮点乘法；只用于非负读数。
 */
export function roundHalfUp(value: number, digits: number): number {
  const [m, e = "0"] = String(value).split("e");
  const shifted = Math.round(Number(`${m}e${Number(e) + digits}`));
  const [m2, e2 = "0"] = String(shifted).split("e");
  return Number(`${m2}e${Number(e2) - digits}`);
}

/** 对一组读数求中位数与范围；没有任何读数时返回 null */
export function stat(values: (number | null | undefined)[]): Stat | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = nums.length / 2;
  const median = nums.length % 2 ? nums[(nums.length - 1) / 2] : (nums[mid - 1] + nums[mid]) / 2;
  return { count: nums.length, median: round4(median), min: nums[0], max: nums[nums.length - 1] };
}

const REGION_ORDER = REGIONS.map((r) => r.code);

/** 数据里出现过的地区，按站内统一的地区顺序排列 */
export function regionsPresent(nodes: { region: RegionCode }[]): RegionCode[] {
  const set = new Set(nodes.map((n) => n.region));
  return REGION_ORDER.filter((c) => set.has(c));
}

export interface LatencyRegionRow {
  region: RegionCode;
  nodes: number;
  /** 超时或没有读数的节点数 */
  noReading: number;
  latency: Stat | null;
}

export function summarizeLatencyByRegion(test: Pick<NodeLatencyTest, "nodes">): LatencyRegionRow[] {
  return regionsPresent(test.nodes).map((region) => {
    const rows = test.nodes.filter((n) => n.region === region);
    return {
      region,
      nodes: rows.length,
      noReading: rows.filter((n) => n.latencyMs === null).length,
      latency: stat(rows.map((n) => n.latencyMs)),
    };
  });
}

export interface BatchRegionRow {
  region: RegionCode;
  nodes: number;
  tlsRtt: Stat | null;
  /** 只统计测出速度的节点；速度为 0 或没有读数的节点见 noSpeed，不混进中位数与范围 */
  avgSpeed: Stat | null;
  /** 平均速度为 0 或没有读数的节点数 */
  noSpeed: number;
}

export function summarizeBatchByRegion(test: Pick<NodeBatchTest, "nodes">): BatchRegionRow[] {
  return regionsPresent(test.nodes).map((region) => {
    const rows = test.nodes.filter((n) => n.region === region);
    const measured = rows.filter((n) => typeof n.avgSpeed === "number" && n.avgSpeed > 0);
    return {
      region,
      nodes: rows.length,
      tlsRtt: stat(rows.map((n) => n.tlsRttMs)),
      avgSpeed: stat(measured.map((n) => n.avgSpeed)),
      noSpeed: rows.length - measured.length,
    };
  });
}

export interface UnlockRegionRow {
  region: RegionCode;
  nodes: number;
  /** 与 services 顺序一致：结果以“解锁”开头的节点数 */
  unlocked: number[];
}

/** “解锁(HK)”“解锁”计为解锁；“失败”“N/A”“仅应用(GB)”等都不计 */
export function isUnlocked(result: string): boolean {
  return result.trim().startsWith("解锁");
}

export function summarizeUnlockByRegion(test: Pick<NodeUnlockTest, "nodes" | "services">): UnlockRegionRow[] {
  return regionsPresent(test.nodes).map((region) => {
    const rows = test.nodes.filter((n) => n.region === region);
    return {
      region,
      nodes: rows.length,
      unlocked: test.services.map((_, i) => rows.filter((n) => isUnlocked(n.results[i] ?? "")).length),
    };
  });
}

/**
 * 实测记录的 URL 片段：/speedtests/[slug]/。记录 ID 以 ft- 开头，URL 里去掉这个前缀。
 * 例：ft-wuyou-node-batch-2026-07-18 → wuyou-node-batch-2026-07-18
 */
export function fieldTestSlug(id: string): string {
  return id.replace(/^ft-/, "");
}

// ---------- 记录的名称：Title、H1、面包屑、相关记录列表与品牌页卡片共用 ----------

/** 解锁检测里服务的类别：起名时只区分流媒体与 AI */
export type UnlockServiceCategory = "streaming" | "ai";

/** 一条解锁检测实际覆盖的范围：只有流媒体、只有 AI，或两类都有（mixed） */
export type UnlockScope = keyof typeof UNLOCK_SCOPE_LABEL;

/**
 * 认得出类别的服务名，写归一化之后的名字（见 serviceKey）。
 * 包含 lib/compat.ts 兼容性矩阵用到的全部服务（测试里逐项核对类别一致），另加品牌资料与检测脚本里常见的服务。
 * 名单之外的服务不猜类别：记录里只要有一项认不出，名称就退回不说类别的「节点解锁检测」。
 * 以后的记录检测了新的服务、又要用具体名称，先在这里登记。
 */
const UNLOCK_SERVICE_NAMES: Record<UnlockServiceCategory, readonly string[]> = {
  streaming: [
    "youtube", "youtubepremium", "youtubemusic", "netflix", "disney+", "disneyplus", "hulu", "hbo", "hbomax", "primevideo",
    "dazn", "abema", "tver", "bbc", "spotify", "tiktok", "twitch", "appletv+", "applemusic", "tidal",
  ],
  ai: ["openai", "chatgpt", "claude", "gemini", "googlegemini", "copilot", "githubcopilot", "metaai", "perplexity", "midjourney", "huggingface"],
};

const UNLOCK_SERVICE_CATEGORY = new Map<string, UnlockServiceCategory>(
  (Object.keys(UNLOCK_SERVICE_NAMES) as UnlockServiceCategory[]).flatMap((c) => UNLOCK_SERVICE_NAMES[c].map((name) => [name, c] as const)),
);

/** 服务名归一化：NFKC（全角转半角等）、转小写、去掉全部空白；与 lib/compat.ts 的 normalizeServiceName 规则相同，Disney+ 的加号这类符号原样保留 */
function serviceKey(name: string): string {
  return name.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/**
 * 一条解锁检测实际覆盖的范围，只看记录里检测了哪些服务。
 * 没有服务、或者有一项认不出类别时返回 null：名称宁可不说类别，也不能说出没有检测的类别。
 */
export function unlockScope(services: readonly string[]): UnlockScope | null {
  const categories = services.map((s) => UNLOCK_SERVICE_CATEGORY.get(serviceKey(s)) ?? null);
  if (!categories.length || categories.includes(null)) return null;
  const streaming = categories.includes("streaming");
  const ai = categories.includes("ai");
  return streaming && ai ? "mixed" : ai ? "ai" : "streaming";
}

/** 起名用到的字段：记录类型；解锁检测另外要服务名单 */
export type FieldTestNameInput = { kind: Exclude<FieldTestKind, "node_unlock"> } | { kind: "node_unlock"; services: readonly string[] };

/** 判断同品牌同名记录时用到的字段 */
export type FieldTestNamed = FieldTestNameInput & { id: string; brandId: string; testedAt: string | null; testedDateTo?: string | null };

/**
 * 记录的名称，不带品牌与日期。Title、H1、面包屑、描述、相关记录列表与品牌页卡片都从这里取，保证说法一致。
 * 解锁检测按实际检测的服务命名，两类都测了才叫「流媒体与 AI」；其余类型用类型名。
 */
export function fieldTestLabel(test: FieldTestNameInput): string {
  if (test.kind !== "node_unlock") return FIELD_TEST_KIND_LABEL[test.kind];
  const scope = unlockScope(test.services);
  return scope ? UNLOCK_SCOPE_LABEL[scope] : FIELD_TEST_KIND_LABEL.node_unlock;
}

/**
 * 品牌名加记录名称，例如「Firefly 节点流媒体解锁检测」「微风网络节点批量测速」；品牌名与名称之间的写法只在这里改。
 * 品牌名以拉丁字母或数字结尾时留一个空格（Firefly 节点…），中文结尾不留（微风网络节点…）（复核 R1-04）。
 */
export function fieldTestName(test: FieldTestNameInput, brandName: string): string {
  return joinCjk(brandName, fieldTestLabel(test));
}

/** testedAt 按北京时间书写：日期与时刻直接取字符串，不经过 Date，避免受服务器时区影响 */
function datePart(testedAt: string | null): string | null {
  return testedAt ? testedAt.slice(0, 10) : null;
}

function timePart(testedAt: string | null): string | null {
  return testedAt?.match(/T(\d{2}:\d{2})/)?.[1] ?? null;
}

/** 日期范围的结束日写法：同一年只写月日（2026-11-29 至 12-05），跨年写完整日期 */
function rangeEnd(from: string, to: string): string {
  return from.slice(0, 4) === to.slice(0, 4) ? to.slice(5) : to;
}

/** 测试时间的时间与日期范围字段（lib/types.ts 的 FieldTestBase） */
export interface TestedTimeFields {
  testedAt: string | null;
  testedDateTo?: string | null;
  testedTimeTo?: string | null;
}

/**
 * 测试日期的文字：只有一天时写那一天；品牌方只给了范围时写「2026-11-29 至 12-05 之间」，不替它挑某一天。
 * 没有测试时间时返回 null。
 */
export function testedDateText(t: TestedTimeFields): string | null {
  const from = datePart(t.testedAt);
  if (!from) return null;
  return t.testedDateTo && t.testedDateTo !== from ? `${from} 至 ${rangeEnd(from, t.testedDateTo)} 之间` : from;
}

/** 测试时刻的文字：「20:00–21:00」或「20:00」；没有时刻时返回 null */
export function testedTimeText(t: TestedTimeFields): string | null {
  const time = timePart(t.testedAt);
  if (!time) return null;
  return t.testedTimeTo ? `${time}–${t.testedTimeTo}` : time;
}

/**
 * 记录页与品牌页「测试时间」一栏的写法（北京时间）。只有一个时间点时返回 null，由调用方按原来的写法显示；
 * 有日期范围或时间段时写成「2026-11-29 至 12-05 之间（具体日期未提供），北京时间 01:00–02:00」。
 */
export function testedPeriodText(t: TestedTimeFields): string | null {
  if (!t.testedAt || (!t.testedDateTo && !t.testedTimeTo)) return null;
  const date = testedDateText(t);
  const time = testedTimeText(t);
  const range = t.testedDateTo && t.testedDateTo !== datePart(t.testedAt);
  return `${date}${range ? "（具体日期未提供）" : ""}${time ? `，北京时间 ${time}` : ""}`;
}

/** 同一品牌、名称相同的其他记录；siblings 里可以包含 test 自己，按 id 排除 */
function sameNameSiblings(test: FieldTestNamed, siblings: readonly FieldTestNamed[]): FieldTestNamed[] {
  const label = fieldTestLabel(test);
  return siblings.filter((s) => s.id !== test.id && s.brandId === test.brandId && fieldTestLabel(s) === label);
}

/**
 * 记录在标题里的时间：平时只写测试日期；同一品牌同一天还有同名记录时加上时刻（HH:mm），两页标题才不会相同。
 * 没有测试时间时返回 null。siblings 传同品牌的已公开记录。
 */
export function fieldTestWhen(test: FieldTestNamed, siblings: readonly FieldTestNamed[] = []): string | null {
  const date = datePart(test.testedAt);
  if (!date) return null;
  // 只知道日期范围时，标题写范围（「2026-11-29 至 12-05」），不加时刻
  if (test.testedDateTo && test.testedDateTo !== date) return `${date} 至 ${rangeEnd(date, test.testedDateTo)}`;
  const time = timePart(test.testedAt);
  const sameDay = sameNameSiblings(test, siblings).some((s) => datePart(s.testedAt) === date);
  return sameDay && time ? `${date} ${time}` : date;
}

/** 记录页的 H1：品牌名加记录名称。同一品牌另有同名记录时（例如以后又收到一份批量测速）带上时间，避免两页 H1 相同 */
export function fieldTestHeading(test: FieldTestNamed, brandName: string, siblings: readonly FieldTestNamed[] = []): string {
  const name = fieldTestName(test, brandName);
  const when = sameNameSiblings(test, siblings).length ? fieldTestWhen(test, siblings) : null;
  return when ? `${name}（${when}）` : name;
}

/** 面包屑与反馈表单里的记录名：品牌名、记录名称加时间，例如「Firefly 节点流媒体解锁检测 2026-07-17」 */
export function fieldTestCrumb(test: FieldTestNamed, brandName: string, siblings: readonly FieldTestNamed[] = []): string {
  const name = fieldTestName(test, brandName);
  const when = fieldTestWhen(test, siblings);
  return when ? `${name} ${when}` : name;
}

/** 标题里的短测试方写法；完整标签见 lib/format.ts 的 TEST_CONDUCTOR_LABEL */
export const FIELD_TEST_CONDUCTOR_SHORT: Record<TestConductor, string> = {
  site: "本站实测",
  brand: "品牌方提供",
  third_party: "第三方提供",
};

/** 记录页的 Title（不含站名后缀），例如「Firefly 节点 AI 服务解锁检测（2026-07-17，品牌方提供）」 */
export function fieldTestPageTitle(
  test: FieldTestNamed & { conductedBy: TestConductor },
  brandName: string,
  siblings: readonly FieldTestNamed[] = [],
): string {
  const when = fieldTestWhen(test, siblings);
  const who = FIELD_TEST_CONDUCTOR_SHORT[test.conductedBy];
  return `${fieldTestName(test, brandName)}（${when ? `${when}，` : ""}${who}）`;
}

/** 换算为 Mbps：1 MB/s = 8 Mbps；已是 Mbps 的原样返回 */
export function toMbps(value: number, unit: "MB/s" | "Mbps"): number {
  return unit === "MB/s" ? round2(value * 8) : value;
}

/**
 * 速度读数的展示：按工具输出的单位显示两位小数，十进制四舍五入（审计 CE-05：11.135 显示 11.14，不是 toFixed 给出的 11.13）；
 * MB/s 下小于 0.1 的读数改用 KB/s，避免显示成 0.01。
 */
export function formatSpeed(value: number | null | undefined, unit: "MB/s" | "Mbps"): string {
  if (value === null || value === undefined) return "无读数";
  if (unit === "MB/s" && value > 0 && value < 0.1) return `${roundHalfUp(value * 1000, 2).toFixed(2)} KB/s`;
  return `${roundHalfUp(value, 2).toFixed(2)} ${unit}`;
}
