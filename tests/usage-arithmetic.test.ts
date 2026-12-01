/**
 * 指南与对比文章里按码率换算的流量数字（审计 CB-14、CB-15、CB-16、CC-06）。
 * 文章写的是“码率（Mbps）× 0.45 = 每小时 GB”（1 Mbps 持续一小时 = 3600 Mb ÷ 8 = 450 MB），
 * 这里从同一组码率独立算一遍，确认文中的区间、月用量与“× 1.3 × 倍率”的档位都对得上；
 * 旧版的 1.5–3 GB、7–10 GB、0.8–2 GB、420–600 GB 这类不按码率换算的数字不能再出现在任何文章里。
 * 运行：npx tsx --test tests/usage-arithmetic.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = process.cwd();

/** 常见码率的参考范围（Mbps）；会议是单向的码率，上传与接收各算一路 */
const BITRATES = {
  "1080p": [5, 8],
  "4K": [15, 25],
  "4K HDR": [25, 40],
  meeting720pEachWay: [1.5, 3],
  meeting1080pEachWay: [3, 5],
} as const satisfies Record<string, readonly [number, number]>;

/** 每小时流量（GB）= 码率 × 0.45；码率是 0.5 的倍数，乘 4.5 再取整除以 10 正好是保留 1 位小数，没有浮点误差 */
function gbPerHour1dp(mbps: number): number {
  return Math.round(mbps * 4.5) / 10;
}

/** 每小时流量的精确值（GB），用来接着乘月份 */
function gbPerHour(mbps: number): number {
  return (mbps * 45) / 100;
}

/** 1 位小数，去掉末尾的 .0：18.0 → 18 */
function d1(v: number): string {
  return String(Number(v.toFixed(1)));
}

function range(a: number | string, b: number | string, unit = " GB"): string {
  return `${a}–${b}${unit}`;
}

/** 每小时流量区间的写法：2.3–3.6 GB */
function perHour(p: readonly number[]): string {
  return range(d1(p[0]), d1(p[1]));
}

/** 取整到十位：526.5 → 530，1755 → 1760 */
function round10(v: number): number {
  return Math.round(v / 10) * 10;
}

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function assertHas(rel: string, ...needles: string[]) {
  const text = read(rel);
  for (const n of needles) assert.ok(text.includes(n), `${rel} 里找不到「${n}」`);
}

// 换算出来的各个数
const p1080 = BITRATES["1080p"].map(gbPerHour1dp);
const p4k = BITRATES["4K"].map(gbPerHour1dp);
const p4kHdr = BITRATES["4K HDR"].map(gbPerHour1dp);
/** 每天 2 小时、一个月 30 天 */
const month2h = (mbps: readonly [number, number]) => mbps.map((m) => Math.round(gbPerHour(m) * 2 * 30));
const m1080 = month2h(BITRATES["1080p"]);
const m4k = month2h(BITRATES["4K"]);
/** 会议：上传与接收一路同等画面，码率按两路相加；720p 的下限到 1080p 的上限 */
const meetingMbps = [BITRATES.meeting720pEachWay[0] * 2, BITRATES.meeting1080pEachWay[1] * 2] as const;
const pMeeting = meetingMbps.map(gbPerHour1dp);
const mMeeting = month2h(meetingMbps);
/** 4K 选档：估算用量 × 1.3（全节点 1x）与 × 1.3 × 2（2 倍率） */
const tier4k1x = m4k.map((v) => round10(v * 1.3));
const tier4k2x = m4k.map((v) => round10(v * 1.3 * 2));

describe("换算本身（码率 × 0.45）", () => {
  it("每小时流量：1080p 2.3–3.6 GB、4K 6.8–11.3 GB、4K HDR 11.3–18 GB、会议 1.4–4.5 GB", () => {
    assert.equal(perHour(p1080), "2.3–3.6 GB");
    assert.equal(perHour(p4k), "6.8–11.3 GB");
    assert.equal(perHour(p4kHdr), "11.3–18 GB");
    assert.equal(perHour(pMeeting), "1.4–4.5 GB");
  });

  it("每天 2 小时一个月：1080p 135–216 GB、4K 405–675 GB、会议 81–270 GB；4K 选档 530–880 GB（1x）与 1050–1760 GB（2 倍率）", () => {
    assert.deepEqual(m1080, [135, 216]);
    assert.deepEqual(m4k, [405, 675]);
    assert.deepEqual(mMeeting, [81, 270]);
    assert.deepEqual(tier4k1x, [530, 880]);
    assert.deepEqual(tier4k2x, [1050, 1760]);
  });
});

describe("文章里的数字与换算一致", () => {
  it("scenario-4k-streaming：带宽表、FAQ 与正文", () => {
    assertHas(
      "content/guides/scenario-4k-streaming.mdx",
      `约 ${perHour(p1080)}`,
      `约 ${perHour(p4k)}`,
      `约 ${perHour(p4kHdr)}`,
      range(m4k[0], m4k[1]),
      range(tier4k1x[0], tier4k1x[1]),
      range(tier4k2x[0], tier4k2x[1]),
    );
  });

  it("traffic-and-device-limits：用量表、FAQ 与示例计算（合计约 116 GB，乘 1.3 约 151 GB）", () => {
    // 示例：网页约 20 GB + 1080p 每天 1 小时按 6 Mbps（每月 81 GB）+ 每周两次 1 小时 720p 会议（上下行 4 Mbps，每月约 15 GB）
    const video = Math.round(gbPerHour(6) * 30);
    assert.equal(video, 81);
    assert.equal(d1(gbPerHour(2 * 2)), "1.8");
    const total = 20 + video + 15;
    assert.equal(total, 116);
    assertHas(
      "content/guides/traffic-and-device-limits.mdx",
      perHour(p1080),
      range(m1080[0], m1080[1]),
      perHour(p4k),
      range(m4k[0], m4k[1]),
      perHour(pMeeting),
      range(mMeeting[0], mMeeting[1]),
      range(tier4k1x[0], tier4k1x[1]),
      `约 ${Math.round(total * 1.3)} GB`,
    );
  });

  it("scenario-multi-device：1080p 每天 2 小时按 6 Mbps 约 162 GB，合计 322 GB，× 1.3 ≈ 419 GB，2 倍率 ≈ 837 GB", () => {
    const video = Math.round(gbPerHour(6) * 2 * 30);
    const total = 60 + video + 100;
    assertHas("content/guides/scenario-multi-device.mdx", `约 ${video} GB`, `${total} GB`, `${Math.round(total * 1.3)} GB`, `${Math.round(total * 1.3 * 2)} GB`);
  });

  it("scenario-remote-work：1080p 会议上下行 2.7–4.5 GB/小时，22 个工作日合计 152–231 GB，× 1.3 约 197–300 GB", () => {
    const meeting = [BITRATES.meeting1080pEachWay[0] * 2, BITRATES.meeting1080pEachWay[1] * 2].map(gbPerHour);
    // 每天 2 小时会议 + 3 小时远程桌面（每小时约 0.5 GB）
    const monthly = meeting.map((g) => (g * 2 + 3 * 0.5) * 22);
    assertHas(
      "content/guides/scenario-remote-work.mdx",
      perHour(meeting),
      range(Math.round(monthly[0]), Math.round(monthly[1])),
      range(Math.round(monthly[0] * 1.3), Math.round(monthly[1] * 1.3)),
    );
  });

  it("cost-per-gb-analysis 与 lingdongyun-vs-feimaoyun：1080p 与 4K 每小时流量；100 GB 看 4K 约够 9–15 小时", () => {
    for (const rel of ["content/guides/cost-per-gb-analysis.mdx", "content/comparisons/lingdongyun-vs-feimaoyun.mdx"]) {
      assertHas(rel, perHour(p1080), perHour(p4k));
    }
    const hours = [100 / gbPerHour(BITRATES["4K"][1]), 100 / gbPerHour(BITRATES["4K"][0])].map(Math.round);
    // 正文写的是「100 GB/月约够 9–15 小时」
    assertHas("content/comparisons/lingdongyun-vs-feimaoyun.mdx", `约够 ${hours[0]}–${hours[1]} 小时`);
  });
});

describe("旧版不按码率换算的数字不再出现", () => {
  /** content/ 下全部 MDX（指南、对比文章与品牌档案） */
  function allMdx(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.mdx?$/.test(e.name)) out.push(p);
      }
    };
    walk(path.join(ROOT, "content"));
    return out;
  }

  it("没有 7–10 GB、1.5–3 GB、0.8–2 GB、420–600、400–600 GB", () => {
    const files = allMdx();
    assert.ok(files.length > 20, "content/ 下应有指南、对比文章与品牌档案");
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      for (const old of ["7–10 GB", "1.5–3 GB", "0.8–2 GB", "420–600", "400–600 GB"]) {
        assert.ok(!text.includes(old), `${path.relative(ROOT, file)} 仍有旧的估算「${old}」`);
      }
    }
  });
});
