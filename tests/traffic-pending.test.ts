/**
 * 流量换算待确认的套餐（审计 CD-13；站长 2026-11-26 默认决定：数值不改，显示这个流量的地方都要看得到「待确认」）。
 * lib/traffic-pending.ts 只认导入脚本写进套餐说明的固定写法；这里用 data/plans.json 的真实说明核对认得出、也不会认错。
 * 运行：npx tsx --test tests/traffic-pending.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import plansJson from "../data/plans.json";
import { lowestCostPerGBNote } from "../lib/pricing";
import { trafficLabel } from "../lib/pricing-table";
import { buildBrandFacts, type BrandFactInput } from "../lib/ranking-facts";
import {
  TRAFFIC_PENDING_LABEL,
  TRAFFIC_PENDING_TAG,
  trafficPendingGroups,
  trafficPendingOf,
  trafficPendingSentence,
} from "../lib/traffic-pending";
import type { Plan } from "../lib/types";

const PLANS = plansJson as unknown as Plan[];
const planOf = (id: string): Plan => {
  const found = PLANS.find((p) => p.id === id);
  assert.ok(found, `data/plans.json 里找不到套餐 ${id}`);
  return found;
};

describe("trafficPendingOf：认出「官方标注 X TB，按 N GB 录入，…待确认」", () => {
  it("FLYV 商业方案：1.8 TB 按 1800 GB 录入", () => {
    assert.deepEqual(trafficPendingOf(planOf("flyv-shangye-monthly").notes), { stated: "1.8", recordedGB: 1800 });
  });

  it("浪网商业：2 TB 按 2000 GB 录入（说明写的是「是否为 2048 GB 待确认」）", () => {
    assert.deepEqual(trafficPendingOf(planOf("wavenet-shangye-monthly").notes), { stated: "2", recordedGB: 2000 });
  });

  it("本来就按 GB 标注的大流量套餐不算：跨界 1800 GB 没有换算问题", () => {
    const kuajie1800 = PLANS.filter((p) => p.brandId === "kuajie" && p.trafficGB === 1800);
    assert.ok(kuajie1800.length > 0, "data/plans.json 里找不到跨界的 1800 GB 套餐");
    for (const p of kuajie1800) assert.equal(trafficPendingOf(p.notes), null, p.id);
  });

  it("空说明、确认之后删掉「待确认」的说明都不算", () => {
    assert.equal(trafficPendingOf(null), null);
    assert.equal(trafficPendingOf(undefined), null);
    assert.equal(trafficPendingOf(""), null);
    assert.equal(trafficPendingOf("官方标注 1.8 TB，按 1800 GB 录入；流量每月重置"), null);
  });

  it("真实数据里认出来的只有 FLYV 与浪网两档商业套餐，录入值等于 trafficGB", () => {
    const hits = PLANS.filter((p) => trafficPendingOf(p.notes));
    assert.deepEqual([...new Set(hits.map((p) => p.brandId))].sort(), ["flyv", "wavenet"]);
    for (const p of hits) assert.equal(p.trafficGB, trafficPendingOf(p.notes)?.recordedGB, p.id);
  });
});

describe("trafficPendingGroups 与 trafficPendingSentence：品牌页的一句说明", () => {
  it("FLYV 的四个付款周期合成一组", () => {
    const groups = trafficPendingGroups(PLANS.filter((p) => p.brandId === "flyv"));
    assert.equal(groups.length, 1);
    assert.equal(groups[0].count, 4);
    assert.equal(groups[0].stated, "1.8");
    assert.equal(groups[0].recordedGB, 1800);
  });

  it("说明句写出套餐名、套餐个数、官方标注与录入值", () => {
    const sentence = trafficPendingSentence(trafficPendingGroups(PLANS.filter((p) => p.brandId === "flyv")));
    const name = planOf("flyv-shangye-monthly").name;
    assert.equal(
      sentence,
      `${TRAFFIC_PENDING_LABEL}：${name}（4 个套餐）官方标注 1.8 TB，本站按 1800 GB 录入。表中的流量与每 GB 成本都按录入值计算，确认换算后更新。`,
    );
  });

  it("没有待确认套餐的品牌没有说明句", () => {
    assert.deepEqual(trafficPendingGroups(PLANS.filter((p) => p.brandId === "kuajie")), []);
    assert.equal(trafficPendingSentence([]), null);
  });

  it("同名但换算值不同的套餐分成两组", () => {
    const groups = trafficPendingGroups([
      { name: "商业", notes: "官方标注 2 TB，按 2000 GB 录入，待确认" },
      { name: "商业", notes: "官方标注 2 TB，按 2048 GB 录入，待确认" },
      { name: "商业", notes: "官方标注 2 TB，按 2000 GB 录入，待确认" },
    ]);
    assert.deepEqual(
      groups.map((g) => [g.recordedGB, g.count]),
      [
        [2000, 2],
        [2048, 1],
      ],
    );
  });

  it("表格里的短标注与说明句的写法", () => {
    assert.equal(TRAFFIC_PENDING_TAG, "换算待确认");
    assert.ok(TRAFFIC_PENDING_LABEL.endsWith(TRAFFIC_PENDING_TAG));
  });
});

describe("显示这个流量的地方都看得到「待确认」（站长 2026-11-26 默认决定）", () => {
  const flyv = planOf("flyv-shangye-monthly");
  const wavenet = planOf("wavenet-shangye-monthly");

  it("价格表的流量一栏：「1.8 TB/月（换算待确认）」；没有换算问题的套餐照旧", () => {
    assert.equal(trafficLabel({ trafficGB: 1800, trafficPeriod: "monthly", note: flyv.notes }), `1.8 TB/月（${TRAFFIC_PENDING_TAG}）`);
    assert.equal(trafficLabel({ trafficGB: 2000, trafficPeriod: "monthly", note: wavenet.notes }), `2.0 TB/月（${TRAFFIC_PENDING_TAG}）`);
    assert.equal(trafficLabel({ trafficGB: 1800, trafficPeriod: "monthly", note: null }), "1.8 TB/月");
    assert.equal(trafficLabel({ trafficGB: 1800, trafficPeriod: "monthly" }), "1.8 TB/月");
  });

  it("最低每 GB 成本的付款说明：那一档换算待确认时以「；流量换算待确认」结尾", () => {
    const view = (p: Plan, billingLabel: string, months: number) => ({ id: p.id, billingLabel, months, price: p.price, currency: p.currency, notes: p.notes ?? null });
    const pending = lowestCostPerGBNote({ lowestCostPerGB: { planId: flyv.id, planName: flyv.name }, plans: [view(flyv, "月付", 1)] });
    assert.ok(pending?.endsWith(`；${TRAFFIC_PENDING_LABEL}`), String(pending));
    const plain = PLANS.find((p) => p.brandId === "kuajie" && p.billingCycle === "annual");
    assert.ok(plain);
    const note = lowestCostPerGBNote({ lowestCostPerGB: { planId: plain.id, planName: plain.name }, plans: [view(plain, "年付", 12)] });
    assert.ok(note && !note.includes(TRAFFIC_PENDING_LABEL), String(note));
  });

  it("排行榜资料卡的每 GB 最低：括号里加「流量换算待确认」", () => {
    const input = (notes: string | null): BrandFactInput => ({
      planCount: 1,
      verifiedPlanCount: 1,
      lowestMonthlyPlan: null,
      lowestCostPerGB: { value: 0.0905, planId: "p", planName: "商业方案" },
      lineTypes: null,
      protocols: null,
      regions: null,
      nodeCount: null,
      nodeCountPlus: false,
      deviceLimit: null,
      clientPlatforms: null,
      subscriptionLabel: null,
      supportChannels: null,
      refundNote: null,
      card: null,
      plans: [{ id: "p", billingLabel: "年付", name: "商业方案", price: 1955, kind: "annual", tier: "period", notes, trafficGB: 1800 }],
    });
    const plansText = (notes: string | null | undefined) => buildBrandFacts(input(notes ?? null)).find((f) => f.key === "plans")?.text ?? "";
    assert.ok(plansText(flyv.notes).includes(`（商业方案，年付，${TRAFFIC_PENDING_LABEL}）`), plansText(flyv.notes));
    assert.ok(!plansText("流量每月重置").includes(TRAFFIC_PENDING_LABEL));
  });
});
