/**
 * AI 与流媒体兼容性矩阵的纯计算：每个品牌一行，每个使用场景一格。
 *
 * 三类信息分开带出，互不替代：
 *  - state：只由本站实测决定，而且实测要在最近 COMPAT_MAX_AGE_DAYS 天内；没有本站实测就是“未测试”。
 *  - external：品牌方或第三方提供的检测数据，本站未复测，只作为单独的参考依据，不改变 state。
 *  - claimed：品牌自述里是否提到这项服务，同样不改变 state。
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 */
import { isUnlocked } from "./field-tests";
import type { FieldTest, FieldTestKind, SpeedTest, TestConductor } from "./types";

export type CompatScenarioId = "chatgpt" | "claude" | "gemini" | "youtube4k" | "netflix" | "disney" | "tiktok";

export interface CompatScenario {
  id: CompatScenarioId;
  label: string;
  category: "ai" | "streaming";
  /** 归一化后的服务名（见 normalizeServiceName）；检测记录或品牌自述里的名称归一化后与其中一项完全相同，才算这个场景 */
  services: string[];
  /** 除了能打开，还要求本站实测下载速度不低于这个值（Mbps） */
  minDownloadMbps?: number;
  /** 场景说明，显示在矩阵的表头或图例里 */
  note?: string;
  /**
   * 外部检测只能说明服务能否访问、说明不了这个场景时外部数据那一行的写法（审计 CD-06）：
   * service 接在提供方后面说明检测的到底是什么，caveat 放在日期后面的括号里说明还差什么。
   */
  externalLabel?: { service: string; caveat: string };
}

/** 场景的固定顺序：buildCompatRow 返回的 cells 与页面展示都按这个顺序 */
export const COMPAT_SCENARIOS: CompatScenario[] = [
  { id: "chatgpt", label: "ChatGPT", category: "ai", services: ["chatgpt", "openai"] },
  { id: "claude", label: "Claude", category: "ai", services: ["claude"] },
  { id: "gemini", label: "Gemini", category: "ai", services: ["gemini", "googlegemini"] },
  {
    id: "youtube4k",
    label: "YouTube 4K",
    category: "streaming",
    services: ["youtube"],
    minDownloadMbps: 25,
    note: "4K 除了能打开，还需要本站实测下载速度不低于 25 Mbps",
    // 品牌方的解锁检测只说明 YouTube 能否访问，4K 要看本站测速（审计 CD-06）
    externalLabel: { service: "YouTube 可访问", caveat: "4K 需本站测速" },
  },
  { id: "netflix", label: "Netflix", category: "streaming", services: ["netflix"] },
  { id: "disney", label: "Disney+", category: "streaming", services: ["disney+", "disneyplus"] },
  { id: "tiktok", label: "TikTok", category: "streaming", services: ["tiktok"] },
];

export type CompatState = "verified_ok" | "verified_fail" | "untested";

export const COMPAT_STATE_LABEL: Record<CompatState, string> = {
  verified_ok: "已验证可用",
  verified_fail: "已验证不可用",
  untested: "未测试",
};

/** 本站检测结果的有效期（天）：超过之后状态回到“未测试”，需要重新检测 */
export const COMPAT_MAX_AGE_DAYS = 90;

export interface CompatEvidence {
  testId: string;
  kind: FieldTestKind;
  /**
   * 整条记录检测的全部服务名，按记录原样、按记录里的顺序。
   * 列出检测记录时用它给记录起名（lib/field-tests.ts 的 fieldTestLabel，与记录页、品牌页卡片同一个函数）：
   * 只测了流媒体的叫「节点流媒体解锁检测」，只测了 AI 的叫「节点 AI 服务解锁检测」。
   */
  services: string[];
  conductedBy: TestConductor;
  testedAt: string;
  testNetwork: string;
  testTool: string;
  /** 这一格对应的那一项服务名，按记录原样 */
  serviceName: string;
  /** 解锁检测：结果为解锁的节点数；连通性检测：能打开为 1，打不开为 0 */
  ok: number;
  /** 解锁检测：检测的节点总数；连通性检测：固定为 1 */
  total: number;
}

export interface CompatCell {
  scenario: CompatScenarioId;
  state: CompatState;
  /** 最近一次本站检测；没有为 null */
  site: CompatEvidence | null;
  /** 最近一次品牌方或第三方提供的检测（本站未复测）；没有为 null。不影响 state */
  external: CompatEvidence | null;
  /** 品牌自述里是否提到这项服务；不影响 state */
  claimed: boolean;
  /** 对 state 的补充说明（检测已过期、速度尚未实测）；没有为 null */
  note: string | null;
}

export interface CompatRow {
  brandId: string;
  brandName: string;
  brandSlug: string;
  /** 与 COMPAT_SCENARIOS 顺序一致，每个场景一格 */
  cells: CompatCell[];
}

/** 取值与 BrandSummary 的同名字段一致；claimed 两项为 null 表示没有品牌自述资料 */
export interface CompatBrandInput {
  id: string;
  name: string;
  slug: string;
  claimedStreaming: string[] | null;
  claimedAi: string[] | null;
}

const DAY_MS = 86_400_000;

/**
 * 服务名归一化：NFKC（全角转半角等）、转小写、去掉全部空白。
 * 规则与搜索词的归一化相同，但这里单独实现：服务名里的符号要原样保留（例如 Disney+ 的加号），不随搜索规则调整。
 */
export function normalizeServiceName(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** 一条检测记录里的一项服务，连同比较先后用的时间戳 */
interface Candidate {
  /** 归一化后的服务名 */
  key: string;
  /** 测试时间的毫秒时间戳 */
  time: number;
  evidence: CompatEvidence;
}

function hasText(v: string | null | undefined): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/**
 * 把该品牌可以引用的检测记录拆成逐项服务的证据，保持传入顺序。
 * 只收已公开、写明测试时间与测试网络的解锁检测和连通性检测；其他类型的记录、别的品牌的记录都不看。
 * 测试时间无法识别的记录按没有测试时间处理；一个节点都没有的解锁检测不构成证据，不能据此说“不可用”。
 */
function collectCandidates(brandId: string, fieldTests: FieldTest[]): Candidate[] {
  const out: Candidate[] = [];
  for (const t of fieldTests) {
    if (t.brandId !== brandId || t.status !== "published") continue;
    const { testedAt, testNetwork } = t;
    if (!hasText(testedAt) || !hasText(testNetwork)) continue;
    const time = Date.parse(testedAt);
    if (Number.isNaN(time)) continue;
    const base = { testId: t.id, kind: t.kind, conductedBy: t.conductedBy, testedAt, testNetwork, testTool: t.testTool };

    if (t.kind === "node_unlock") {
      const total = t.nodes.length;
      if (total === 0) continue;
      const services = [...t.services];
      t.services.forEach((serviceName, i) => {
        const ok = t.nodes.filter((n) => isUnlocked(n.results[i] ?? "")).length;
        out.push({ key: normalizeServiceName(serviceName), time, evidence: { ...base, services, serviceName, ok, total } });
      });
    } else if (t.kind === "connectivity") {
      const services = t.services.map((s) => s.name);
      for (const s of t.services) {
        out.push({ key: normalizeServiceName(s.name), time, evidence: { ...base, services, serviceName: s.name, ok: s.reachable ? 1 : 0, total: 1 } });
      }
    }
  }
  return out;
}

/** 时间最新的一项；时间相同的保留排在前面的（先传入的记录、记录里先列出的服务） */
function newest(candidates: Candidate[]): Candidate | null {
  let best: Candidate | null = null;
  for (const c of candidates) {
    if (best === null || c.time > best.time) best = c;
  }
  return best;
}

/** 距离 now 不超过 COMPAT_MAX_AGE_DAYS 天（正好满 90 天仍算有效）；时间无法识别的不算 */
function isRecent(time: number, now: Date): boolean {
  return (now.getTime() - time) / DAY_MS <= COMPAT_MAX_AGE_DAYS;
}

/**
 * 该品牌有效期内已公开的本站测速里，最高的下载速度（Mbps）；没有任何读数时为 null，不是 0。
 * 用于带速度门槛的场景：有一条达到门槛的记录即可。
 */
function fastestRecentDownload(brandId: string, speedTests: SpeedTest[], now: Date): number | null {
  const readings = speedTests
    .filter((t) => t.brandId === brandId && t.status === "published" && isRecent(Date.parse(t.testedAt), now))
    .map((t) => t.downloadMbps)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return readings.length ? Math.max(...readings) : null;
}

/**
 * 状态只看本站检测：
 *  - 没有本站检测，或最近一次本站检测已超过有效期：未测试；
 *  - 有效期内：有节点解锁（或能打开）为可用，一个都没有为不可用；
 *  - 带速度门槛的场景（目前只有 YouTube 4K）：能打开之外，还要有达到门槛的本站测速，否则仍是未测试。
 * 以后给别的场景加 minDownloadMbps 时，下面那句“YouTube 可以打开”的说明要一起改。
 */
function resolveState(
  scenario: CompatScenario,
  site: Candidate | null,
  fastestDownloadMbps: number | null,
  now: Date,
): Pick<CompatCell, "state" | "note"> {
  if (site === null) return { state: "untested", note: null };
  if (!isRecent(site.time, now)) {
    return {
      state: "untested",
      note: `上次本站检测于 ${site.evidence.testedAt.slice(0, 10)}，已超过 ${COMPAT_MAX_AGE_DAYS} 天，需要重新检测`,
    };
  }
  if (!(site.evidence.ok > 0)) return { state: "verified_fail", note: null };

  const minMbps = scenario.minDownloadMbps;
  if (minMbps !== undefined && !(fastestDownloadMbps !== null && fastestDownloadMbps >= minMbps)) {
    return { state: "untested", note: `YouTube 可以打开，4K 需要的速度（下载不低于 ${minMbps} Mbps）尚未实测` };
  }
  return { state: "verified_ok", note: null };
}

/**
 * 生成一个品牌的兼容性行。
 * @param fieldTests 实测记录；这里会自行筛出该品牌已公开、信息齐全的解锁检测与连通性检测
 * @param speedTests 本站测速记录；只用于带速度门槛的场景
 * @param now 判断有效期用的当前时间，默认取运行时的时间
 */
export function buildCompatRow(brand: CompatBrandInput, fieldTests: FieldTest[], speedTests: SpeedTest[], now: Date = new Date()): CompatRow {
  const candidates = collectCandidates(brand.id, fieldTests);
  const claims = new Set([...(brand.claimedStreaming ?? []), ...(brand.claimedAi ?? [])].map(normalizeServiceName));
  const fastestDownloadMbps = fastestRecentDownload(brand.id, speedTests, now);

  const cells = COMPAT_SCENARIOS.map((scenario): CompatCell => {
    const matching = candidates.filter((c) => scenario.services.includes(c.key));
    const site = newest(matching.filter((c) => c.evidence.conductedBy === "site"));
    const external = newest(matching.filter((c) => c.evidence.conductedBy !== "site"));
    const { state, note } = resolveState(scenario, site, fastestDownloadMbps, now);
    return {
      scenario: scenario.id,
      state,
      site: site ? site.evidence : null,
      external: external ? external.evidence : null,
      claimed: scenario.services.some((s) => claims.has(s)),
      note,
    };
  });

  return { brandId: brand.id, brandName: brand.name, brandSlug: brand.slug, cells };
}

/**
 * 按格子计数：total 是全部格子数（品牌数 × 场景数），三种状态的数量加起来等于 total。
 * withExternal、withClaim 分别是带有外部检测数据、带有品牌自述的格子数，与状态无关。
 */
export function summarizeCompat(rows: CompatRow[]): {
  total: number;
  verifiedOk: number;
  verifiedFail: number;
  untested: number;
  withExternal: number;
  withClaim: number;
} {
  const summary = { total: 0, verifiedOk: 0, verifiedFail: 0, untested: 0, withExternal: 0, withClaim: 0 };
  for (const row of rows) {
    for (const cell of row.cells) {
      summary.total += 1;
      if (cell.state === "verified_ok") summary.verifiedOk += 1;
      else if (cell.state === "verified_fail") summary.verifiedFail += 1;
      else summary.untested += 1;
      if (cell.external !== null) summary.withExternal += 1;
      if (cell.claimed) summary.withClaim += 1;
    }
  }
  return summary;
}

/**
 * 矩阵引用到的全部检测记录，用于在矩阵下方列出数据来源：每条记录只出现一次，按测试时间从新到旧。
 * 同一条记录可能为多个场景提供证据，这里保留最先遇到的那一项（按行、按场景顺序，本站检测先于外部数据），
 * 所以返回值里的 serviceName、ok、total 只代表那一项；services（记录检测的全部服务）、工具、网络、时间、测试方对整条记录都成立。
 */
export function collectCompatEvidence(rows: CompatRow[]): CompatEvidence[] {
  const byTest = new Map<string, CompatEvidence>();
  for (const row of rows) {
    for (const cell of row.cells) {
      for (const evidence of [cell.site, cell.external]) {
        if (evidence !== null && !byTest.has(evidence.testId)) byTest.set(evidence.testId, evidence);
      }
    }
  }
  // 时间无法识别的排在最后；时间相同的保持最先遇到的顺序
  const timeOf = (e: CompatEvidence): number => {
    const time = Date.parse(e.testedAt);
    return Number.isNaN(time) ? -Infinity : time;
  };
  return [...byTest.values()].sort((a, b) => {
    const x = timeOf(a);
    const y = timeOf(b);
    return x === y ? 0 : x > y ? -1 : 1;
  });
}
