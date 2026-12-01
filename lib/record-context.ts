/**
 * 测速与检测记录页的背景说明（审计 CC-11、CC-20），记录页的「记录摘要」（lib/record-summary.ts）与
 * components/speed/RecordContextNotes.tsx 共用这里的判断：
 *  - 测试时段：与 /methodology/#timing 同一套三类划分——晚高峰为北京时间 20:00–23:00，非高峰为 09:00–17:00，其余为其他时段；
 *    时段只在记录摘要里写一次，页面别处不再重复；
 *  - 时效：记录满 N 天（N 与评分窗口、兼容性状态的有效期相同，都是 90 天）的日期。
 *    只和页面自己的更新日期比较，不读构建当天的日期：同一份数据每次构建得到同一段文字，页面文字变了一定有更新记录点名（复核：结果必须确定）；
 *  - 地区对照：记录里出现的节点地区与品牌资料列出的地区。
 * 纯函数，服务端组件与测试都可以直接使用。
 */
import { TIME_OF_DAY_LABEL } from "./format";
import { REGIONS } from "./regions";
import { SCORE_REQUIREMENTS } from "./scoring";
import type { RegionCode } from "./types";

const HOUR_MS = 3_600_000;

/** 北京时间（UTC+8）在 ISO 字符串里的写法 */
const BEIJING_ZONE = "+08:00";

const DATE_TIME = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/;
const ZONE = /(Z|[+-]\d{2}:\d{2})$/;

/**
 * 测试时间换成北京时间的日期与时刻（HH:mm）。记录按约定写北京时间（+08:00），这时直接取字符串，不经过 Date，
 * 不受服务器时区影响；没写时区的同样按北京时间理解（与 lib/speed-center.ts 一致）；写了别的时区的先换算成北京时间。
 * 只有日期的 time 为 null；没有测试时间或无法识别时返回 null。
 */
export function recordBeijingTime(testedAt: string | null | undefined): { date: string; time: string | null } | null {
  const s = testedAt?.trim();
  const m = s ? DATE_TIME.exec(s) : null;
  if (!s || !m) return null;
  if (!m[2]) return { date: m[1], time: null };
  const zone = ZONE.exec(s)?.[1];
  if (!zone || zone === BEIJING_ZONE) return { date: m[1], time: `${m[2]}:${m[3]}` };
  const ms = Date.parse(s);
  if (Number.isNaN(ms)) return null;
  const iso = new Date(ms + 8 * HOUR_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** 测试时段的三类，名称与 lib/types.ts 的 SpeedTest.timeOfDay 相同 */
export type RecordTimeSlot = "peak" | "off_peak" | "other";

/**
 * 测试时段（北京时间）：20、21、22 点为晚高峰（与 lib/speed-center.ts 的 isPeakHourBeijing 相同），
 * 9 点到 16 点为非高峰，其余为其他时段（/methodology/#timing）。没有具体时刻时返回 null，不猜。
 */
export function recordTimeSlot(testedAt: string | null | undefined): RecordTimeSlot | null {
  const time = recordBeijingTime(testedAt)?.time;
  if (!time) return null;
  const hour = Number(time.slice(0, 2));
  if (hour >= 20 && hour < 23) return "peak";
  if (hour >= 9 && hour < 17) return "off_peak";
  return "other";
}

/** 记录摘要里时段的写法；名称取 TIME_OF_DAY_LABEL，与 /methodology/#timing 相同（摘要句子里已经写了「北京时间」，这里不再重复） */
export const RECORD_TIME_SLOT_TEXT: Record<RecordTimeSlot, string> = {
  peak: `${TIME_OF_DAY_LABEL.peak}（20:00–23:00）`,
  off_peak: `${TIME_OF_DAY_LABEL.off_peak}（09:00–17:00）`,
  other: `${TIME_OF_DAY_LABEL.other}（不在${TIME_OF_DAY_LABEL.peak} 20:00–23:00，也不在${TIME_OF_DAY_LABEL.off_peak} 09:00–17:00）`,
};

/** 记录算作较旧数据的天数：与评分窗口相同（lib/scoring.ts；兼容性状态的有效期 lib/compat.ts 也是 90 天，测试核对三者一致） */
export const RECORD_STALE_AFTER_DAYS: number = SCORE_REQUIREMENTS.speed.windowDays;

/** 记录满 days 天的日期（YYYY-MM-DD）：测试日期（北京时间）加 days 天；没有测试时间时为 null */
export function recordStaleFrom(testedAt: string | null | undefined, days: number = RECORD_STALE_AFTER_DAYS): string | null {
  const date = recordBeijingTime(testedAt)?.date;
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * 到 onDate 这一天，记录是否已算较旧数据（onDate 不早于 recordStaleFrom）。
 * onDate 由调用方给出，页面上用页面自己的更新日期，不用构建当天的日期；没有 onDate 或没有测试时间时为 false。
 */
export function isRecordStale(testedAt: string | null | undefined, onDate: string | null | undefined): boolean {
  const from = recordStaleFrom(testedAt);
  return !!from && !!onDate && onDate.slice(0, 10) >= from;
}

export interface RecordRegionDiff {
  /** 记录里有节点、品牌资料的地区列表里没有的地区 */
  onlyInRecord: RegionCode[];
  /** 品牌资料列出、记录里一个节点都没有的地区 */
  onlyInProfile: RegionCode[];
}

/**
 * 记录里的地区与品牌资料列出的地区对照，两边都按站内统一的地区顺序（lib/regions.ts）。
 * 品牌资料没有列出地区（null 或空列表）时返回 null：没有可对照的东西，不写「不一致」。
 */
export function recordRegionDiff(recordRegions: readonly RegionCode[], profileRegions: readonly RegionCode[] | null | undefined): RecordRegionDiff | null {
  if (!profileRegions?.length) return null;
  const inRecord = new Set(recordRegions);
  const inProfile = new Set(profileRegions);
  const order = REGIONS.map((r) => r.code);
  return {
    onlyInRecord: order.filter((c) => inRecord.has(c) && !inProfile.has(c)),
    onlyInProfile: order.filter((c) => inProfile.has(c) && !inRecord.has(c)),
  };
}
