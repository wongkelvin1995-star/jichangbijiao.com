import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildCompatRow,
  collectCompatEvidence,
  COMPAT_MAX_AGE_DAYS,
  COMPAT_SCENARIOS,
  COMPAT_STATE_LABEL,
  normalizeServiceName,
  summarizeCompat,
  type CompatBrandInput,
  type CompatCell,
  type CompatRow,
  type CompatScenarioId,
} from "../lib/compat";
import { fieldTestLabel } from "../lib/field-tests";
import type { ConnectivityItem, ConnectivityTest, FieldTest, NodeUnlockReading, NodeUnlockTest, RegionCode, SpeedTest } from "../lib/types";

const NOW = new Date("2026-11-14T12:00:00+08:00");
const DAY_MS = 86_400_000;
/** 默认的测试时间：NOW 之前不到 4 天，在有效期内 */
const RECENT = "2026-11-10T21:00:00+08:00";
/** 超过 90 天的测试时间 */
const STALE = "2026-08-01T21:00:00+08:00";

const ALPHA: CompatBrandInput = { id: "alpha", name: "测试品牌甲", slug: "alpha", claimedStreaming: null, claimedAi: null };
const BETA: CompatBrandInput = { id: "beta", name: "测试品牌乙", slug: "beta-slug", claimedStreaming: null, claimedAi: null };

/** 各类实测记录共同的字段：默认是品牌 alpha 的一条已公开、信息齐全的本站记录 */
const BASE = {
  brandId: "alpha",
  conductedBy: "site" as const,
  testedAt: RECENT,
  testTool: "测试工具",
  testNetwork: "测试网络",
  evidence: [{ type: "screenshot" as const }],
  status: "published" as const,
};

function unlock(over: Partial<NodeUnlockTest> & Pick<NodeUnlockTest, "id" | "services" | "nodes">): NodeUnlockTest {
  return { ...BASE, kind: "node_unlock", ...over };
}

function node(name: string, results: string[], region: RegionCode = "HK"): NodeUnlockReading {
  return { region, name, results };
}

function connectivity(over: Partial<ConnectivityTest> & Pick<ConnectivityTest, "id" | "services">): ConnectivityTest {
  return { ...BASE, kind: "connectivity", ...over };
}

function svc(name: string, reachable: boolean, category: ConnectivityItem["category"] = "ai"): ConnectivityItem {
  return { name, category, reachable, latencyMs: reachable ? 80 : null };
}

/** 默认是品牌 alpha 的一条已公开本站测速，各项读数都为空 */
function speedTest(over: Partial<SpeedTest> & Pick<SpeedTest, "id">): SpeedTest {
  return {
    slug: over.id,
    brandId: "alpha",
    region: "HK",
    testedAt: RECENT,
    timeOfDay: "peak",
    latencyMs: null,
    jitterMs: null,
    downloadMbps: null,
    uploadMbps: null,
    packetLossPct: null,
    testNetwork: "测试网络",
    testTool: "测试工具",
    evidence: [{ type: "screenshot" }],
    methodologyVersion: "v1",
    status: "published",
    ...over,
  };
}

function row(fieldTests: FieldTest[] = [], speedTests: SpeedTest[] = [], brand: CompatBrandInput = ALPHA): CompatRow {
  return buildCompatRow(brand, fieldTests, speedTests, NOW);
}

function cellOf(r: CompatRow, id: CompatScenarioId): CompatCell {
  const found = r.cells.find((c) => c.scenario === id);
  if (!found) throw new Error(`缺少场景 ${id}`);
  return found;
}

/** 只有一项服务、一个节点的本站解锁记录 */
function single(id: string, service: string, result: string, over: Partial<NodeUnlockTest> = {}): NodeUnlockTest {
  return unlock({ id, services: [service], nodes: [node("香港 01", [result])], ...over });
}

const FOUR_K_NOTE = "YouTube 可以打开，4K 需要的速度（下载不低于 25 Mbps）尚未实测";

describe("COMPAT_SCENARIOS", () => {
  it("七个场景的顺序、名称、分类与服务名固定", () => {
    assert.deepEqual(
      COMPAT_SCENARIOS.map((s) => [s.id, s.label, s.category, s.services]),
      [
        ["chatgpt", "ChatGPT", "ai", ["chatgpt", "openai"]],
        ["claude", "Claude", "ai", ["claude"]],
        ["gemini", "Gemini", "ai", ["gemini", "googlegemini"]],
        ["youtube4k", "YouTube 4K", "streaming", ["youtube"]],
        ["netflix", "Netflix", "streaming", ["netflix"]],
        ["disney", "Disney+", "streaming", ["disney+", "disneyplus"]],
        ["tiktok", "TikTok", "streaming", ["tiktok"]],
      ],
    );
  });

  it("只有 YouTube 4K 带速度门槛与说明", () => {
    const withThreshold = COMPAT_SCENARIOS.filter((s) => s.minDownloadMbps !== undefined);
    assert.deepEqual(
      withThreshold.map((s) => [s.id, s.minDownloadMbps, s.note]),
      [["youtube4k", 25, "4K 除了能打开，还需要本站实测下载速度不低于 25 Mbps"]],
    );
    assert.ok(COMPAT_SCENARIOS.filter((s) => s.id !== "youtube4k").every((s) => s.note === undefined));
  });

  it("场景里登记的服务名本身就是归一化后的写法", () => {
    for (const s of COMPAT_SCENARIOS) {
      assert.deepEqual(s.services.map(normalizeServiceName), s.services);
    }
  });

  it("三种状态的名称与有效期", () => {
    assert.deepEqual(COMPAT_STATE_LABEL, { verified_ok: "已验证可用", verified_fail: "已验证不可用", untested: "未测试" });
    assert.equal(COMPAT_MAX_AGE_DAYS, 90);
  });
});

describe("normalizeServiceName", () => {
  it("全角转半角、转小写、去掉全部空白，符号原样保留", () => {
    assert.equal(normalizeServiceName("YouTube"), "youtube");
    assert.equal(normalizeServiceName("  Chat GPT\t"), "chatgpt");
    assert.equal(normalizeServiceName("Ｄｉｓｎｅｙ＋"), "disney+");
    // 中间是一个全角空格（U+3000）
    assert.equal(normalizeServiceName(`Disney${String.fromCharCode(0x3000)}Plus`), "disneyplus");
    assert.equal(normalizeServiceName("YouTube Premium"), "youtubepremium");
  });
});

describe("buildCompatRow：没有本站检测就是未测试", () => {
  it("没有任何记录时，七个场景按固定顺序各占一格，全部未测试、不带依据", () => {
    assert.deepEqual(row(), {
      brandId: "alpha",
      brandName: "测试品牌甲",
      brandSlug: "alpha",
      cells: COMPAT_SCENARIOS.map((s) => ({ scenario: s.id, state: "untested", site: null, external: null, claimed: false, note: null })),
    });
    assert.deepEqual(
      row().cells.map((c) => c.scenario),
      ["chatgpt", "claude", "gemini", "youtube4k", "netflix", "disney", "tiktok"],
    );
  });

  it("品牌名称与 slug 按传入的资料带出", () => {
    const r = row([], [], BETA);
    assert.deepEqual([r.brandId, r.brandName, r.brandSlug], ["beta", "测试品牌乙", "beta-slug"]);
  });
});

describe("buildCompatRow：本站解锁检测决定状态", () => {
  const siteUnlock = unlock({
    id: "ft-alpha-unlock-site",
    services: ["Netflix", "Disney+", "TikTok"],
    nodes: [
      node("香港 01", ["解锁(HK)", "失败", "解锁"]),
      node("香港 02", ["解锁(HK)", "N/A", "失败"]),
      node("日本 01", ["仅自制剧", "失败", "失败"], "JP"),
    ],
  });

  it("有节点解锁为已验证可用，并带出解锁节点数与节点总数", () => {
    const netflix = cellOf(row([siteUnlock]), "netflix");
    assert.equal(netflix.state, "verified_ok");
    assert.equal(netflix.note, null);
    assert.equal(netflix.external, null);
    assert.deepEqual(netflix.site, {
      testId: "ft-alpha-unlock-site",
      kind: "node_unlock",
      services: ["Netflix", "Disney+", "TikTok"],
      conductedBy: "site",
      testedAt: RECENT,
      testNetwork: "测试网络",
      testTool: "测试工具",
      serviceName: "Netflix",
      ok: 2,
      total: 3,
    });
    const tiktok = cellOf(row([siteUnlock]), "tiktok");
    assert.equal(tiktok.state, "verified_ok");
    assert.deepEqual([tiktok.site?.ok, tiktok.site?.total], [1, 3]);
  });

  it("一个节点都没解锁为已验证不可用", () => {
    const disney = cellOf(row([siteUnlock]), "disney");
    assert.equal(disney.state, "verified_fail");
    assert.equal(disney.note, null);
    assert.deepEqual([disney.site?.serviceName, disney.site?.ok, disney.site?.total], ["Disney+", 0, 3]);
  });

  it("记录里没有检测的场景保持未测试", () => {
    const r = row([siteUnlock]);
    for (const id of ["chatgpt", "claude", "gemini", "youtube4k"] as const) {
      assert.deepEqual(cellOf(r, id), { scenario: id, state: "untested", site: null, external: null, claimed: false, note: null });
    }
  });

  it("OpenAI 算 ChatGPT，Google Gemini 算 Gemini，Disney Plus 算 Disney+；大小写、全角与空格不影响，依据里保留原名", () => {
    const t = unlock({
      id: "ft-names",
      services: ["OpenAI", "Google Gemini", "ＤＩＳＮＥＹ Plus", " tik tok ", "CLAUDE"],
      nodes: [node("香港 01", ["解锁", "解锁", "解锁(HK)", "解锁", "失败"])],
    });
    const r = row([t]);
    assert.deepEqual(
      r.cells.map((c) => [c.scenario, c.state, c.site?.serviceName ?? null]),
      [
        ["chatgpt", "verified_ok", "OpenAI"],
        ["claude", "verified_fail", "CLAUDE"],
        ["gemini", "verified_ok", "Google Gemini"],
        ["youtube4k", "untested", null],
        ["netflix", "untested", null],
        ["disney", "verified_ok", "ＤＩＳＮＥＹ Plus"],
        ["tiktok", "verified_ok", " tik tok "],
      ],
    );
  });

  it("有多条本站检测时只看最近一条，与传入顺序无关", () => {
    const older = single("ft-older", "Netflix", "解锁(HK)", { testedAt: "2026-10-01T21:00:00+08:00" });
    const newer = single("ft-newer", "Netflix", "失败", { testedAt: RECENT });
    for (const tests of [
      [older, newer],
      [newer, older],
    ]) {
      const c = cellOf(row(tests), "netflix");
      assert.equal(c.state, "verified_fail");
      assert.equal(c.site?.testId, "ft-newer");
    }
  });

  it("先后按实际时刻比较，不按字符串比较", () => {
    // 14:00 UTC 是北京时间 22:00，比北京时间 21:00 那条晚；按字符串比较会选错
    const beijing = single("ft-beijing", "Netflix", "解锁(HK)", { testedAt: "2026-11-10T21:00:00+08:00" });
    const utc = single("ft-utc", "Netflix", "失败", { testedAt: "2026-11-10T14:00:00Z" });
    const c = cellOf(row([beijing, utc]), "netflix");
    assert.equal(c.site?.testId, "ft-utc");
    assert.equal(c.state, "verified_fail");
  });

  it("别的品牌的记录，以及解锁与连通性以外的记录都不看", () => {
    const otherBrand = single("ft-beta", "Netflix", "解锁(HK)", { brandId: "beta" });
    const latency: FieldTest = { ...BASE, id: "ft-latency", kind: "node_latency", nodes: [{ region: "HK", name: "香港 01", latencyMs: 50 }] };
    const batch: FieldTest = {
      ...BASE,
      id: "ft-batch",
      kind: "node_batch",
      speedUnit: "MB/s",
      nodes: [{ region: "HK", name: "香港 01", tlsRttMs: 100, httpsMs: 400, avgSpeed: 50, maxSpeed: 60 }],
    };
    const exitIp: FieldTest = { ...BASE, id: "ft-exit", kind: "exit_ip", region: "TW", asn: null, org: null, location: null };
    assert.deepEqual(row([otherBrand, latency, batch, exitIp]), row());
    // 同一批记录对品牌 beta 来说，只有它自己的那条算数
    assert.equal(cellOf(row([otherBrand, latency, batch, exitIp], [], BETA), "netflix").state, "verified_ok");
  });
});

describe("buildCompatRow：品牌方与第三方的数据只作参考", () => {
  const brandUnlock = unlock({
    id: "ft-alpha-unlock-brand",
    conductedBy: "brand",
    services: ["YouTube", "Netflix", "Disney+"],
    nodes: [node("香港 01", ["解锁(HK)", "解锁(HK)", "解锁(HK)"]), node("香港 02", ["送中(CN)", "解锁(HK)", "失败"])],
  });

  it("品牌方提供的解锁数据填进 external，状态仍是未测试", () => {
    const r = row([brandUnlock]);
    for (const id of ["youtube4k", "netflix", "disney"] as const) {
      const c = cellOf(r, id);
      assert.equal(c.state, "untested");
      assert.equal(c.site, null);
      assert.equal(c.note, null);
      assert.equal(c.external?.testId, "ft-alpha-unlock-brand");
      assert.equal(c.external?.conductedBy, "brand");
    }
    assert.deepEqual(cellOf(r, "disney").external, {
      testId: "ft-alpha-unlock-brand",
      kind: "node_unlock",
      services: ["YouTube", "Netflix", "Disney+"],
      conductedBy: "brand",
      testedAt: RECENT,
      testNetwork: "测试网络",
      testTool: "测试工具",
      serviceName: "Disney+",
      ok: 1,
      total: 2,
    });
    assert.deepEqual(summarizeCompat([r]), { total: 7, verifiedOk: 0, verifiedFail: 0, untested: 7, withExternal: 3, withClaim: 0 });
  });

  it("品牌方数据里全部失败，也不会变成已验证不可用", () => {
    const c = cellOf(row([single("ft-brand-fail", "Netflix", "失败", { conductedBy: "brand" })]), "netflix");
    assert.equal(c.state, "untested");
    assert.deepEqual([c.external?.ok, c.external?.total], [0, 1]);
  });

  it("第三方数据同样只作参考；多条外部数据取最近一条", () => {
    const brandOld = single("ft-brand-old", "Netflix", "解锁(HK)", { conductedBy: "brand", testedAt: "2026-07-19T16:07:45+08:00" });
    const thirdNew = single("ft-third-new", "Netflix", "失败", { conductedBy: "third_party", testedAt: "2026-09-23T15:13:41+08:00" });
    const c = cellOf(row([brandOld, thirdNew]), "netflix");
    assert.equal(c.state, "untested");
    assert.equal(c.site, null);
    assert.equal(c.external?.testId, "ft-third-new");
    assert.equal(c.external?.conductedBy, "third_party");
  });

  it("外部数据不受 90 天有效期限制：它本来就不决定状态", () => {
    const c = cellOf(row([single("ft-brand-stale", "Netflix", "解锁(HK)", { conductedBy: "brand", testedAt: STALE })]), "netflix");
    assert.equal(c.state, "untested");
    assert.equal(c.note, null);
    assert.equal(c.external?.testId, "ft-brand-stale");
  });

  it("本站检测与外部数据并存时，状态只跟本站检测走", () => {
    const tests = [
      single("ft-site-netflix", "Netflix", "失败"),
      single("ft-brand-netflix", "Netflix", "解锁(HK)", { conductedBy: "brand" }),
      single("ft-site-tiktok", "TikTok", "解锁"),
      single("ft-brand-tiktok", "TikTok", "失败", { conductedBy: "brand" }),
    ];
    const netflix = cellOf(row(tests), "netflix");
    assert.equal(netflix.state, "verified_fail");
    assert.equal(netflix.site?.testId, "ft-site-netflix");
    assert.equal(netflix.external?.testId, "ft-brand-netflix");
    const tiktok = cellOf(row(tests), "tiktok");
    assert.equal(tiktok.state, "verified_ok");
    assert.equal(tiktok.site?.testId, "ft-site-tiktok");
    assert.equal(tiktok.external?.testId, "ft-brand-tiktok");
  });
});

describe("buildCompatRow：不能引用的记录", () => {
  const ok = { services: ["Netflix"], nodes: [node("香港 01", ["解锁(HK)"])] };

  it("草稿、已归档、缺测试时间或缺测试网络的记录都不引用", () => {
    const unusable: FieldTest[] = [
      unlock({ id: "ft-draft", status: "draft", ...ok }),
      unlock({ id: "ft-archived", status: "archived", ...ok }),
      unlock({ id: "ft-no-time", testedAt: null, ...ok }),
      unlock({ id: "ft-no-network", testNetwork: null, ...ok }),
      unlock({ id: "ft-brand-draft", conductedBy: "brand", status: "draft", ...ok }),
      unlock({ id: "ft-brand-no-time", conductedBy: "brand", testedAt: null, ...ok }),
      connectivity({ id: "ft-conn-draft", status: "draft", services: [svc("ChatGPT", true)] }),
      connectivity({ id: "ft-conn-no-time", testedAt: null, testNetwork: null, services: [svc("Claude", true)] }),
    ];
    assert.deepEqual(row(unusable), row());
    for (const t of unusable) assert.deepEqual(row([t]), row(), t.id);
  });

  it("测试时间或测试网络只有空白、测试时间无法识别的，按没有处理", () => {
    const unusable: FieldTest[] = [
      unlock({ id: "ft-blank-time", testedAt: "  ", ...ok }),
      unlock({ id: "ft-blank-network", testNetwork: "", ...ok }),
      unlock({ id: "ft-bad-time", testedAt: "时间待补充", ...ok }),
    ];
    for (const t of unusable) assert.deepEqual(row([t]), row(), t.id);
  });

  it("一个节点都没有的解锁记录不构成依据，不能据此说不可用", () => {
    const empty = unlock({ id: "ft-empty", services: ["Netflix"], nodes: [] });
    assert.deepEqual(row([empty]), row());
    assert.deepEqual(row([{ ...empty, id: "ft-empty-brand", conductedBy: "brand" }]), row());
  });

  it("不能引用的记录不会盖过更早的有效记录", () => {
    const valid = single("ft-valid", "Netflix", "解锁(HK)", { testedAt: "2026-10-20T21:00:00+08:00" });
    const draft = single("ft-newer-draft", "Netflix", "失败", { testedAt: RECENT, status: "draft" });
    const c = cellOf(row([draft, valid]), "netflix");
    assert.equal(c.state, "verified_ok");
    assert.equal(c.site?.testId, "ft-valid");
  });
});

describe("buildCompatRow：服务名必须完全一致", () => {
  const fast = speedTest({ id: "st-fast", downloadMbps: 80 });

  it("YouTube Premium 不是 YouTube：检测记录与品牌自述都不算", () => {
    const site = unlock({
      id: "ft-site-variants",
      services: ["YouTube Premium", "Netflix Basic", "ChatGPT iOS", "Disney+ Hotstar"],
      nodes: [node("香港 01", ["解锁(HK)", "解锁(HK)", "解锁", "解锁(IN)"])],
    });
    const brand = single("ft-brand-variants", "YouTube Premium", "解锁(HK)", { conductedBy: "brand" });
    const claims: CompatBrandInput = {
      ...ALPHA,
      claimedStreaming: ["YouTube Premium", "HBO Max", "Prime Video", "Disney+ Hotstar"],
      claimedAi: ["GitHub Copilot", "Claude Code", "Meta AI"],
    };
    assert.deepEqual(buildCompatRow(claims, [site, brand], [fast], NOW).cells, row().cells);
  });

  it("写的就是 YouTube 时才算", () => {
    const site = single("ft-site-youtube", "YouTube", "解锁(HK)");
    const brand = single("ft-brand-youtube", "youtube", "解锁(HK)", { conductedBy: "brand" });
    const c = cellOf(buildCompatRow({ ...ALPHA, claimedStreaming: ["YouTube"] }, [site, brand], [fast], NOW), "youtube4k");
    assert.equal(c.state, "verified_ok");
    assert.equal(c.site?.testId, "ft-site-youtube");
    assert.equal(c.external?.testId, "ft-brand-youtube");
    assert.equal(c.claimed, true);
  });
});

describe("buildCompatRow：品牌自述只标记 claimed", () => {
  it("流媒体与 AI 两份清单都算，状态不变", () => {
    const r = buildCompatRow({ ...ALPHA, claimedStreaming: ["Netflix", "Disney+", "YouTube", "HBO"], claimedAi: ["ChatGPT", "Gemini", "TikTok"] }, [], [], NOW);
    assert.deepEqual(
      r.cells.map((c) => [c.scenario, c.claimed, c.state]),
      [
        ["chatgpt", true, "untested"],
        ["claude", false, "untested"],
        ["gemini", true, "untested"],
        ["youtube4k", true, "untested"],
        ["netflix", true, "untested"],
        ["disney", true, "untested"],
        ["tiktok", true, "untested"],
      ],
    );
    assert.ok(r.cells.every((c) => c.site === null && c.external === null && c.note === null));
  });

  it("只有一份清单，或清单为空时", () => {
    const aiOnly = buildCompatRow({ ...ALPHA, claimedStreaming: null, claimedAi: ["Claude"] }, [], [], NOW);
    assert.deepEqual(
      aiOnly.cells.filter((c) => c.claimed).map((c) => c.scenario),
      ["claude"],
    );
    const empty = buildCompatRow({ ...ALPHA, claimedStreaming: [], claimedAi: [] }, [], [], NOW);
    assert.ok(empty.cells.every((c) => !c.claimed));
  });

  it("自述与本站检测的结论各管各的", () => {
    const tests = [single("ft-site-netflix", "Netflix", "失败"), single("ft-site-tiktok", "TikTok", "解锁")];
    const r = buildCompatRow({ ...ALPHA, claimedStreaming: ["Netflix"] }, tests, [], NOW);
    // 品牌自述支持 Netflix，本站检测不可用：状态照实写
    assert.deepEqual([cellOf(r, "netflix").state, cellOf(r, "netflix").claimed], ["verified_fail", true]);
    // 品牌没提 TikTok，本站检测可用
    assert.deepEqual([cellOf(r, "tiktok").state, cellOf(r, "tiktok").claimed], ["verified_ok", false]);
  });
});

describe("buildCompatRow：本站检测的有效期", () => {
  it("超过 90 天回到未测试，说明上次检测的日期，依据仍然带出", () => {
    const stale = unlock({ id: "ft-stale", testedAt: STALE, services: ["Netflix", "Disney+"], nodes: [node("香港 01", ["解锁(HK)", "失败"])] });
    const r = row([stale]);
    for (const id of ["netflix", "disney"] as const) {
      const c = cellOf(r, id);
      assert.equal(c.state, "untested");
      assert.equal(c.note, "上次本站检测于 2026-08-01，已超过 90 天，需要重新检测");
      assert.equal(c.site?.testId, "ft-stale");
    }
    assert.deepEqual(summarizeCompat([r]), { total: 7, verifiedOk: 0, verifiedFail: 0, untested: 7, withExternal: 0, withClaim: 0 });
  });

  it("正好 90 天仍然有效，再早一秒就过期", () => {
    const before = (ms: number): string => new Date(NOW.getTime() - ms).toISOString();
    const onEdge = single("ft-edge", "Netflix", "解锁(HK)", { testedAt: before(COMPAT_MAX_AGE_DAYS * DAY_MS) });
    const past = single("ft-past", "Netflix", "解锁(HK)", { testedAt: before(COMPAT_MAX_AGE_DAYS * DAY_MS + 1000) });
    assert.equal(cellOf(row([onEdge]), "netflix").state, "verified_ok");
    assert.equal(cellOf(row([past]), "netflix").state, "untested");
    // 同一时刻换成北京时间的写法，结论一样
    assert.equal(cellOf(row([{ ...onEdge, testedAt: "2026-08-16T12:00:00+08:00" }]), "netflix").state, "verified_ok");
    assert.equal(cellOf(row([{ ...past, testedAt: "2026-08-16T11:59:59+08:00" }]), "netflix").state, "untested");
  });

  it("过期记录之后有新的本站检测时，以新的为准", () => {
    const stale = single("ft-stale", "Netflix", "解锁(HK)", { testedAt: STALE });
    const fresh = single("ft-fresh", "Netflix", "失败");
    const c = cellOf(row([stale, fresh]), "netflix");
    assert.equal(c.state, "verified_fail");
    assert.equal(c.note, null);
    assert.equal(c.site?.testId, "ft-fresh");
  });

  it("外部数据再新，也不能让过期的本站检测重新生效", () => {
    const stale = single("ft-stale", "Netflix", "解锁(HK)", { testedAt: STALE });
    const brandFresh = single("ft-brand-fresh", "Netflix", "解锁(HK)", { conductedBy: "brand" });
    const c = cellOf(row([stale, brandFresh]), "netflix");
    assert.equal(c.state, "untested");
    assert.equal(c.note, "上次本站检测于 2026-08-01，已超过 90 天，需要重新检测");
    assert.equal(c.external?.testId, "ft-brand-fresh");
  });

  it("不传 now 时按运行时的当前时间判断", () => {
    const justNow = single("ft-just-now", "Netflix", "解锁(HK)", { testedAt: new Date(Date.now() - DAY_MS).toISOString() });
    const longAgo = single("ft-long-ago", "Netflix", "解锁(HK)", { testedAt: new Date(Date.now() - 200 * DAY_MS).toISOString() });
    assert.equal(cellOf(buildCompatRow(ALPHA, [justNow], []), "netflix").state, "verified_ok");
    assert.equal(cellOf(buildCompatRow(ALPHA, [longAgo], []), "netflix").state, "untested");
  });
});

describe("buildCompatRow：YouTube 4K 还要看本站测速", () => {
  const youtubeOk = unlock({ id: "ft-youtube", services: ["YouTube"], nodes: [node("香港 01", ["解锁(HK)"]), node("香港 02", ["送中(CN)"])] });

  it("能打开但没有本站测速：仍是未测试，并说明还缺什么", () => {
    const c = cellOf(row([youtubeOk]), "youtube4k");
    assert.equal(c.state, "untested");
    assert.equal(c.note, FOUR_K_NOTE);
    assert.deepEqual([c.site?.ok, c.site?.total], [1, 2]);
  });

  it("有效期内有一条下载不低于 25 Mbps 的已公开本站测速：已验证可用", () => {
    for (const downloadMbps of [25, 80]) {
      const c = cellOf(row([youtubeOk], [speedTest({ id: "st-ok", downloadMbps })]), "youtube4k");
      assert.equal(c.state, "verified_ok", `${downloadMbps} Mbps`);
      assert.equal(c.note, null);
    }
    // 多条测速里有一条达标即可
    const mixed = [speedTest({ id: "st-slow", downloadMbps: 10.8 }), speedTest({ id: "st-none", downloadMbps: null }), speedTest({ id: "st-fast", downloadMbps: 30, region: "JP" })];
    assert.equal(cellOf(row([youtubeOk], mixed), "youtube4k").state, "verified_ok");
  });

  it("不到 25 Mbps、没有下载读数、草稿、别的品牌或超过 90 天的测速都不算", () => {
    const notEnough: SpeedTest[] = [
      speedTest({ id: "st-slow", downloadMbps: 24.99 }),
      speedTest({ id: "st-no-reading", downloadMbps: null }),
      speedTest({ id: "st-draft", downloadMbps: 80, status: "draft" }),
      speedTest({ id: "st-archived", downloadMbps: 80, status: "archived" }),
      speedTest({ id: "st-other-brand", downloadMbps: 80, brandId: "beta" }),
      speedTest({ id: "st-stale", downloadMbps: 80, testedAt: STALE }),
    ];
    for (const st of notEnough) {
      const c = cellOf(row([youtubeOk], [st]), "youtube4k");
      assert.equal(c.state, "untested", st.id);
      assert.equal(c.note, FOUR_K_NOTE, st.id);
    }
    assert.equal(cellOf(row([youtubeOk], notEnough), "youtube4k").state, "untested");
  });

  it("品牌方提供的批量测速再快，也不算本站测速", () => {
    const brandBatch: FieldTest = {
      ...BASE,
      id: "ft-brand-batch",
      kind: "node_batch",
      conductedBy: "brand",
      speedUnit: "MB/s",
      nodes: [{ region: "HK", name: "香港 01", tlsRttMs: 100, httpsMs: 400, avgSpeed: 500, maxSpeed: 600 }],
    };
    const c = cellOf(row([youtubeOk, brandBatch]), "youtube4k");
    assert.equal(c.state, "untested");
    assert.equal(c.note, FOUR_K_NOTE);
  });

  it("YouTube 打不开时是已验证不可用，与速度无关", () => {
    const youtubeFail = single("ft-youtube-fail", "YouTube", "失败");
    for (const speedTests of [[], [speedTest({ id: "st-fast", downloadMbps: 80 })]]) {
      const c = cellOf(row([youtubeFail], speedTests), "youtube4k");
      assert.equal(c.state, "verified_fail");
      assert.equal(c.note, null);
    }
  });

  it("本站解锁检测过期时先提示重新检测，不提速度", () => {
    const c = cellOf(row([{ ...youtubeOk, testedAt: STALE }], [speedTest({ id: "st-fast", downloadMbps: 80 })]), "youtube4k");
    assert.equal(c.state, "untested");
    assert.equal(c.note, "上次本站检测于 2026-08-01，已超过 90 天，需要重新检测");
  });

  it("只有测速、没有本站解锁检测时仍是未测试", () => {
    const c = cellOf(row([], [speedTest({ id: "st-fast", downloadMbps: 80 })]), "youtube4k");
    assert.deepEqual(c, { scenario: "youtube4k", state: "untested", site: null, external: null, claimed: false, note: null });
  });

  it("其他场景不看速度", () => {
    const tests = [single("ft-netflix", "Netflix", "解锁(HK)"), single("ft-chatgpt", "ChatGPT", "解锁")];
    assert.equal(cellOf(row(tests), "netflix").state, "verified_ok");
    assert.equal(cellOf(row(tests), "chatgpt").state, "verified_ok");
  });
});

describe("buildCompatRow：连通性检测", () => {
  const siteConnectivity = connectivity({
    id: "ft-alpha-connectivity",
    via: "台湾节点",
    services: [svc("ChatGPT", true), svc("Claude", false), svc("Gemini", true), svc("Netflix", false, "streaming"), svc("YouTube", true, "streaming"), svc("GitHub", true, "tools")],
  });

  it("能打开为已验证可用，打不开为已验证不可用，各按 1 项计", () => {
    const r = row([siteConnectivity]);
    assert.deepEqual(cellOf(r, "chatgpt").site, {
      testId: "ft-alpha-connectivity",
      kind: "connectivity",
      services: ["ChatGPT", "Claude", "Gemini", "Netflix", "YouTube", "GitHub"],
      conductedBy: "site",
      testedAt: RECENT,
      testNetwork: "测试网络",
      testTool: "测试工具",
      serviceName: "ChatGPT",
      ok: 1,
      total: 1,
    });
    assert.deepEqual(
      r.cells.map((c) => [c.scenario, c.state, c.site?.ok ?? null, c.site?.total ?? null]),
      [
        ["chatgpt", "verified_ok", 1, 1],
        ["claude", "verified_fail", 0, 1],
        ["gemini", "verified_ok", 1, 1],
        ["youtube4k", "untested", 1, 1],
        ["netflix", "verified_fail", 0, 1],
        ["disney", "untested", null, null],
        ["tiktok", "untested", null, null],
      ],
    );
    // YouTube 能打开只说明连通，4K 还缺本站测速
    assert.equal(cellOf(r, "youtube4k").note, FOUR_K_NOTE);
    assert.equal(cellOf(row([siteConnectivity], [speedTest({ id: "st-fast", downloadMbps: 80 })]), "youtube4k").state, "verified_ok");
  });

  it("品牌方提供的连通性数据只作参考", () => {
    const r = row([{ ...siteConnectivity, id: "ft-brand-connectivity", conductedBy: "brand" }]);
    assert.ok(r.cells.every((c) => c.state === "untested" && c.site === null && c.note === null));
    assert.deepEqual([cellOf(r, "claude").external?.ok, cellOf(r, "claude").external?.total], [0, 1]);
    assert.equal(cellOf(r, "chatgpt").external?.kind, "connectivity");
  });

  it("解锁检测与连通性检测并存时，取最近的一条本站记录", () => {
    const olderUnlock = single("ft-older-unlock", "ChatGPT", "失败", { testedAt: "2026-10-20T21:00:00+08:00" });
    const c = cellOf(row([olderUnlock, siteConnectivity]), "chatgpt");
    assert.equal(c.site?.testId, "ft-alpha-connectivity");
    assert.equal(c.state, "verified_ok");

    const newerUnlock = single("ft-newer-unlock", "ChatGPT", "失败", { testedAt: "2026-11-12T21:00:00+08:00" });
    const d = cellOf(row([newerUnlock, siteConnectivity]), "chatgpt");
    assert.equal(d.site?.testId, "ft-newer-unlock");
    assert.equal(d.state, "verified_fail");
  });
});

describe("summarizeCompat", () => {
  it("没有任何行时全部为 0", () => {
    assert.deepEqual(summarizeCompat([]), { total: 0, verifiedOk: 0, verifiedFail: 0, untested: 0, withExternal: 0, withClaim: 0 });
  });

  it("按格子计数：三种状态相加等于总数，外部数据与品牌自述另计", () => {
    const tests: FieldTest[] = [
      // 本站：YouTube 能打开（缺测速，仍是未测试）、Netflix 可用、Disney+ 不可用
      unlock({ id: "ft-a-site", services: ["YouTube", "Netflix", "Disney+"], nodes: [node("香港 01", ["解锁(HK)", "解锁(HK)", "失败"])] }),
      // 品牌方：Netflix、TikTok
      unlock({ id: "ft-a-brand", conductedBy: "brand", services: ["Netflix", "TikTok"], nodes: [node("香港 01", ["解锁(HK)", "解锁"])] }),
      // 品牌 beta 只有品牌方数据
      single("ft-b-brand", "ChatGPT", "解锁", { brandId: "beta", conductedBy: "brand" }),
    ];
    const alpha = buildCompatRow({ ...ALPHA, claimedStreaming: ["Netflix", "TikTok", "HBO"], claimedAi: ["ChatGPT"] }, tests, [], NOW);
    const beta = buildCompatRow({ ...BETA, claimedAi: ["Claude"] }, tests, [], NOW);
    const summary = summarizeCompat([alpha, beta]);
    assert.deepEqual(summary, { total: 14, verifiedOk: 1, verifiedFail: 1, untested: 12, withExternal: 3, withClaim: 4 });
    assert.equal(summary.verifiedOk + summary.verifiedFail + summary.untested, summary.total);
  });
});

describe("collectCompatEvidence", () => {
  it("没有依据时返回空数组", () => {
    assert.deepEqual(collectCompatEvidence([]), []);
    assert.deepEqual(collectCompatEvidence([row(), row([], [], BETA)]), []);
  });

  it("每条被引用的记录只出现一次，按测试时间从新到旧", () => {
    const tests: FieldTest[] = [
      connectivity({ id: "ft-a-connectivity", testedAt: "2026-11-01T10:00:00+08:00", services: [svc("ChatGPT", true), svc("Claude", true)] }),
      unlock({
        id: "ft-a-site",
        testedAt: "2026-11-10T21:00:00+08:00",
        services: ["YouTube", "Netflix", "Disney+"],
        nodes: [node("香港 01", ["解锁(HK)", "解锁(HK)", "失败"])],
      }),
      single("ft-a-brand", "Netflix", "解锁(HK)", { conductedBy: "brand", testedAt: "2026-11-12T09:00:00+08:00" }),
      // 被更新的本站记录盖过，没有任何格子引用它
      single("ft-a-superseded", "Netflix", "失败", { testedAt: "2026-10-01T21:00:00+08:00" }),
      // 14:30 UTC 是北京时间 11 月 13 日 22:30，是最新的一条
      single("ft-b-third", "TikTok", "解锁", { brandId: "beta", conductedBy: "third_party", testedAt: "2026-11-13T14:30:00Z" }),
      // 草稿不进入矩阵，也就不会被列出
      single("ft-b-draft", "Netflix", "解锁(HK)", { brandId: "beta", status: "draft" }),
    ];
    const rows = [row(tests), row(tests, [], BETA)];
    const evidence = collectCompatEvidence(rows);
    assert.deepEqual(
      evidence.map((e) => [e.testId, e.conductedBy]),
      [
        ["ft-b-third", "third_party"],
        ["ft-a-brand", "brand"],
        ["ft-a-site", "site"],
        ["ft-a-connectivity", "site"],
      ],
    );
    // 行的顺序不影响结果的先后
    assert.deepEqual(
      collectCompatEvidence([...rows].reverse()).map((e) => e.testId),
      evidence.map((e) => e.testId),
    );
  });

  it("过期的本站记录仍然被格子引用，所以照样列出", () => {
    const stale = single("ft-stale", "Netflix", "解锁(HK)", { testedAt: STALE });
    assert.deepEqual(
      collectCompatEvidence([row([stale])]).map((e) => e.testId),
      ["ft-stale"],
    );
  });

  it("每条依据带着整条记录检测的全部服务：列表按 fieldTestLabel 起名，同一天的流媒体与 AI 两份检测名称不同（审计复核 R1-01）", () => {
    // 与 Firefly 2026-07-17 的两份品牌方记录同样的结构：流媒体一份、AI 一份，同一天
    const streaming = unlock({
      id: "ft-a-streaming",
      conductedBy: "brand",
      testedAt: "2026-07-17T12:11:59+08:00",
      services: ["YouTube", "Netflix", "Disney+"],
      nodes: [node("香港 01", ["解锁(HK)", "解锁(HK)", "失败"])],
    });
    const ai = unlock({
      id: "ft-a-ai",
      conductedBy: "brand",
      testedAt: "2026-07-17T11:48:25+08:00",
      services: ["OpenAI", "Copilot", "Gemini", "Meta AI"],
      nodes: [node("香港 01", ["解锁", "解锁", "解锁", "失败"])],
    });
    const evidence = collectCompatEvidence([row([streaming, ai])]);
    assert.deepEqual(
      evidence.map((e) => [e.testId, e.services, fieldTestLabel(e)]),
      [
        // 列出的是最先遇到的那一格（YouTube、OpenAI 这类单项），services 仍是整条记录的
        ["ft-a-streaming", ["YouTube", "Netflix", "Disney+"], "节点流媒体解锁检测"],
        ["ft-a-ai", ["OpenAI", "Copilot", "Gemini", "Meta AI"], "节点 AI 服务解锁检测"],
      ],
    );
    // 单项服务名不能代替整条记录的范围：AI 记录里 Copilot、Meta AI 不在矩阵的场景里，名称照样按全部服务起
    assert.equal(evidence[1].serviceName, "OpenAI");
    // 连通性检测用类型名
    const conn = connectivity({ id: "ft-a-conn", services: [svc("ChatGPT", true), svc("YouTube", true, "streaming")] });
    const [connEvidence] = collectCompatEvidence([row([conn])]);
    assert.deepEqual(connEvidence.services, ["ChatGPT", "YouTube"]);
    assert.equal(fieldTestLabel(connEvidence), fieldTestLabel({ kind: "connectivity" }));
  });
});
