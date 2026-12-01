import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bandOf,
  closeness,
  computeProfileRanking,
  isLimitedTimePlan,
  median,
  PROFILE_DIMENSIONS,
  PROFILE_RANK_CONFIG,
  priceScore,
  profileExcludedPlansText,
  profileRankDisclaimers,
  profileRankDriversText,
  profileRankMethod,
  profileScopeNote,
  spearman,
  weightsWithoutSubscription,
} from "../lib/profile-ranking";
import type { Brand, Plan } from "../lib/types";

type Policy = "provided" | "on_request" | "not_recommended" | "not_provided";

function brand(id: string, policy: Policy | null = "not_recommended", over: Partial<Brand> = {}): Brand {
  return {
    id,
    slug: id,
    name: `品牌 ${id}`,
    status: "published",
    dataStatus: "verified",
    summary: "s",
    sourceIds: ["s"],
    verifiedAt: "2026-11-01",
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
    clients: policy === null ? null : { platforms: { windows: true }, subscriptionPolicy: policy },
    ...over,
  };
}

function plan(brandId: string, price: number, trafficGB: number, over: Partial<Plan> = {}): Plan {
  return {
    id: `${brandId}-${price}-${trafficGB}-${over.billingCycle ?? "monthly"}`,
    brandId,
    name: `${trafficGB} GB`,
    billingCycle: "monthly",
    price,
    currency: "CNY",
    trafficGB,
    trafficPeriod: "monthly",
    tier: "period",
    dataStatus: "verified",
    sourceIds: ["s"],
    updatedAt: "2026-11-01",
    ...over,
  };
}

const row = (r: ReturnType<typeof computeProfileRanking>, id: string) => r.rows.find((x) => x.brandId === id)!;

describe("资料面排名：常量表", () => {
  it("三项权重是整数百分比，合计 100", () => {
    const w = PROFILE_RANK_CONFIG.weights;
    assert.ok(PROFILE_DIMENSIONS.every((d) => Number.isInteger(w[d]) && w[d] >= 0));
    assert.equal(
      PROFILE_DIMENSIONS.reduce((a, d) => a + w[d], 0),
      100,
    );
  });

  it("订阅链接政策的四个枚举值都有对应分数，且在 0–100 之间", () => {
    const p = PROFILE_RANK_CONFIG.subscriptionPoints;
    assert.deepEqual(Object.keys(p).sort(), ["not_provided", "not_recommended", "on_request", "provided"]);
    assert.ok(Object.values(p).every((v) => v >= 0 && v <= 100));
    assert.deepEqual(Object.keys(PROFILE_RANK_CONFIG.subscriptionLabels).sort(), Object.keys(p).sort());
  });

  it("榜单名称不叫「综合」，并固定带「不含实测」标记", () => {
    assert.doesNotMatch(PROFILE_RANK_CONFIG.boardTitle, /综合/);
    assert.doesNotMatch(PROFILE_RANK_CONFIG.scoreName, /综合/);
    assert.equal(PROFILE_RANK_CONFIG.boardTag, "不含实测");
  });
});

describe("priceScore / median", () => {
  it("等于中位数 60 分，一半 100 分，两倍 20 分", () => {
    assert.equal(priceScore(24, 24), 60);
    assert.equal(priceScore(12, 24), 100);
    assert.equal(priceScore(48, 24), 20);
  });

  it("限制在 0–100 之间", () => {
    assert.equal(priceScore(1, 24), 100);
    assert.equal(priceScore(1000, 24), 0);
  });

  it("越便宜分数越高（单调）", () => {
    assert.ok(priceScore(20, 24) > priceScore(24, 24));
    assert.ok(priceScore(30, 24) < priceScore(24, 24));
  });

  it("中位数：奇数个取正中间，偶数个取中间两个的平均", () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 3, 2]), 2.5);
  });
});

describe("取数范围：只算已核实、按月付款、人民币标价的常规套餐", () => {
  const brands = [brand("a"), brand("b")];
  const base = [plan("a", 20, 100), plan("a", 40, 400), plan("b", 30, 100)];

  it("入门价取最便宜的月付档；每 GB 单价取各档算术平均（保留 4 位）", () => {
    const r = computeProfileRanking(brands, base);
    assert.equal(row(r, "a").entry.price, 20);
    assert.deepEqual(
      row(r, "a").tiers.map((t) => t.perGB),
      [0.2, 0.1],
    );
    assert.equal(row(r, "a").unitPrice, 0.15);
    assert.equal(row(r, "b").unitPrice, 0.3);
  });

  it("年付、多年付、季付、一次性流量包、定制、年付小包都不算，哪怕单价低得多", () => {
    const noise: Plan[] = [
      plan("b", 12, 1200, { billingCycle: "annual" }),
      plan("b", 6, 3600, { billingCycle: "triennial" }),
      plan("b", 9, 300, { billingCycle: "quarterly" }),
      plan("b", 1, 1000, { billingCycle: "one_time", trafficPeriod: "total", tier: "one_time" }),
      plan("b", 1, 1000, { tier: "custom" }),
      plan("b", 1, 1000, { billingCycle: "annual", tier: "annual_lite" }),
    ];
    const withNoise = computeProfileRanking(brands, [...base, ...noise]);
    const clean = computeProfileRanking(brands, base);
    assert.deepEqual(withNoise.rows, clean.rows);
  });

  it("未核实的套餐、非人民币标价、没有流量数字的套餐不算", () => {
    const noise: Plan[] = [
      plan("b", 1, 1000, { dataStatus: "pending" }),
      plan("b", 1, 1000, { currency: "USD" }),
      plan("b", 1, 0),
      { ...plan("b", 1, 1), trafficGB: null },
    ];
    assert.deepEqual(computeProfileRanking(brands, [...base, ...noise]).rows, computeProfileRanking(brands, base).rows);
  });

  it("备注写明「限时开放」的套餐不计入，并列在排除清单里", () => {
    const limited = plan("b", 5, 100, { notes: "限时开放；流量每月重置" });
    assert.equal(isLimitedTimePlan(limited), true);
    assert.equal(isLimitedTimePlan(plan("b", 5, 100, { notes: "流量每月重置" })), false);
    assert.equal(isLimitedTimePlan(plan("b", 5, 100)), false);
    const r = computeProfileRanking(brands, [...base, limited]);
    assert.equal(row(r, "b").entry.price, 30);
    assert.deepEqual(
      r.excludedPlans.map((p) => [p.brandId, p.price]),
      [["b", 5]],
    );
    // 也不进每 GB 平均：结果和没有这一档时逐项相同
    assert.deepEqual(r.rows, computeProfileRanking(brands, base).rows);
  });
});

describe("被排除的限时套餐：逐家写明实际影响，不写固定结论", () => {
  const nameOf = (id: string) => `品牌${id}`;
  const base = [plan("a", 20, 100), plan("a", 40, 400), plan("b", 30, 100)];

  it("限时档原本最便宜 → 入门价改按最便宜的常规月付档", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [...base, plan("b", 5, 100, { notes: "限时开放" })]);
    const [p] = r.excludedPlans;
    assert.equal(p.effect.kind, "entry_changed");
    assert.equal(p.effect.kind === "entry_changed" ? p.effect.entry.price : null, 30);
    const text = profileExcludedPlansText(r.excludedPlans, nameOf)!;
    assert.match(text, /^按规则不计入资料分的套餐：品牌b「100 GB」¥5\.00 \/ 100 GB。/);
    assert.match(text, /既不算入门价，也不算进每 GB 单价的平均/);
    assert.match(text, /品牌b的入门价因此按最便宜的常规月付档「100 GB」¥30\.00 计。$/);
  });

  it("限时档比常规月付档贵 → 写明入门价不受影响，不说「改用」", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [...base, plan("b", 60, 600, { notes: "限时开放" })]);
    assert.equal(r.excludedPlans[0].effect.kind, "entry_unchanged");
    assert.equal(row(r, "b").entry.price, 30);
    const text = profileExcludedPlansText(r.excludedPlans, nameOf)!;
    assert.match(text, /品牌b的常规月付档不比限时档贵，入门价不受影响。/);
    assert.doesNotMatch(text, /入门价因此/);
  });

  it("限时档和常规入门档同价 → 也算入门价不受影响（入门价没有因为排除而改变）", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [...base, plan("b", 30, 300, { notes: "限时开放" })]);
    assert.equal(r.excludedPlans[0].effect.kind, "entry_unchanged");
    assert.equal(row(r, "b").entry.price, 30);
  });

  it("同一家的限时档一条比常规档便宜、一条更贵 → 按品牌只下一个结论，不自相矛盾", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [...base, plan("b", 5, 100, { notes: "限时开放" }), plan("b", 60, 600, { notes: "限时开放" })]);
    assert.deepEqual(
      r.excludedPlans.map((p) => p.effect.kind),
      ["entry_changed", "entry_changed"],
    );
    const text = profileExcludedPlansText(r.excludedPlans, nameOf)!;
    assert.equal(text.split("入门价因此").length - 1, 1);
    assert.doesNotMatch(text, /不受影响/);
  });

  it("品牌资料未核实、唯一的月付档又是限时档 → 写「没有可计分的月付档」，两个原因都留在不参与名单里", () => {
    const r = computeProfileRanking([brand("a"), brand("b", "not_recommended", { dataStatus: "pending" })], [plan("a", 20, 100), plan("b", 5, 100, { notes: "限时开放" })]);
    assert.equal(r.excludedPlans[0].effect.kind, "no_regular_tier");
    assert.deepEqual(r.unranked, [{ brandId: "b", missing: ["品牌资料未核实", "没有已核实的月付常规套餐"] }]);
  });

  it("去掉限时档就没有月付档 → 写明因此不参与排名", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [plan("a", 20, 100), plan("b", 5, 100, { notes: "限时开放" })]);
    assert.equal(r.excludedPlans[0].effect.kind, "no_regular_tier");
    assert.match(profileExcludedPlansText(r.excludedPlans, nameOf)!, /品牌b去掉这类套餐后没有可计分的月付档，因此不参与排名。/);
  });

  it("品牌因为别的原因不参与排名 → 不说入门价改用了哪一档", () => {
    const r = computeProfileRanking([brand("a"), brand("b", null)], [...base, plan("b", 5, 100, { notes: "限时开放" })]);
    assert.equal(r.excludedPlans[0].effect.kind, "brand_unranked");
    const text = profileExcludedPlansText(r.excludedPlans, nameOf)!;
    assert.match(text, /品牌b因为其他原因不参与排名/);
    assert.doesNotMatch(text, /入门价因此/);
  });

  it("同一家有两条限时档时，影响只写一次；没有排除套餐时不输出", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [...base, plan("b", 5, 100, { notes: "限时开放" }), plan("b", 8, 150, { notes: "限时开放" })]);
    const text = profileExcludedPlansText(r.excludedPlans, nameOf)!;
    assert.equal(text.split("入门价因此").length - 1, 1);
    assert.equal(profileExcludedPlansText([], nameOf), null);
  });
});

describe("资料分与名次", () => {
  it("资料分 = 显示的三项分数 × 权重，整数四舍五入，可以用页面上的数字复算", () => {
    const r = computeProfileRanking(
      [brand("a", "provided"), brand("b", "not_provided"), brand("c", "on_request")],
      [plan("a", 19, 100), plan("b", 25, 200), plan("b", 55, 500), plan("c", 31, 150)],
    );
    const w = PROFILE_RANK_CONFIG.weights;
    for (const x of r.rows) {
      const sum = w.entryPrice * x.scores.entryPrice + w.unitPrice * x.scores.unitPrice + w.subscription * x.scores.subscription;
      assert.equal(x.total, Math.floor((sum + 50) / 100));
      assert.ok(Number.isInteger(x.total) && x.total >= 0 && x.total <= 100);
    }
  });

  it("订阅链接政策按枚举给分", () => {
    const brands = [brand("a", "provided"), brand("b", "on_request"), brand("c", "not_recommended"), brand("d", "not_provided")];
    const plans = brands.map((b) => plan(b.id, 20, 100));
    const r = computeProfileRanking(brands, plans);
    const p = PROFILE_RANK_CONFIG.subscriptionPoints;
    assert.deepEqual(
      ["a", "b", "c", "d"].map((id) => row(r, id).scores.subscription),
      [p.provided, p.on_request, p.not_recommended, p.not_provided],
    );
  });

  it("资料分相同就并列同一名次，下一个名次跳过并列占掉的位置；并列按品牌 ID 字母顺序显示", () => {
    const brands = [brand("zeta"), brand("alpha"), brand("mid"), brand("cheap")];
    const plans = [plan("zeta", 20, 100), plan("alpha", 20, 100), plan("mid", 20, 100), plan("cheap", 10, 100)];
    const r = computeProfileRanking(brands, plans);
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.rank, x.tied]),
      [
        ["cheap", 1, false],
        ["alpha", 2, true],
        ["mid", 2, true],
        ["zeta", 2, true],
      ],
    );
    const more = computeProfileRanking([...brands, brand("pricey")], [...plans, plan("pricey", 40, 100)]);
    assert.equal(row(more, "pricey").rank, 5);
  });

  it("价格更低的品牌资料分不会更低（其余条件相同）", () => {
    const r = computeProfileRanking([brand("a"), brand("b"), brand("c")], [plan("a", 15, 100), plan("b", 20, 100), plan("c", 30, 100)]);
    assert.ok(row(r, "a").total >= row(r, "b").total);
    assert.ok(row(r, "b").total >= row(r, "c").total);
    assert.equal(row(r, "a").rank, 1);
  });
});

describe("商业字段与品牌自述不影响名次", () => {
  const brands = [brand("a", "provided"), brand("b", "not_provided"), brand("c", "not_recommended"), brand("d", "on_request")];
  const plans = [plan("a", 22, 120), plan("a", 45, 300), plan("b", 19, 100), plan("c", 25, 150), plan("c", 85, 600), plan("d", 30, 150)];

  it("把赞助、推广链接、优惠码、收录顺序、品牌自述全部改掉，并把输入顺序倒过来，结果逐项相同", () => {
    const base = computeProfileRanking(brands, plans);
    const tampered = brands
      .map(
        (b, i): Brand => ({
          ...b,
          name: `改名 ${i}`,
          sponsored: true,
          displayOrder: 999 - i,
          purchaseUrl: "https://example.com/aff",
          officialUrl: "https://example.com/",
          purchaseLinkType: "affiliate",
          promo: { code: "X", discount: "1 折" },
          founded: "1999",
          nodeCount: 9999,
          regions: ["HK"],
          lineTypes: ["全球专线"],
          protocols: ["X"],
          deviceLimit: 1,
          paymentMethods: [],
          support: { channels: [], refundNote: "无条件退款", trialNote: "免费试用 30 天" },
          assessments: {
            clients: { score: 100, summary: "x", sourceIds: ["s"], assessedAt: "2026-11-01" },
            support: { score: 100, summary: "x", sourceIds: ["s"], assessedAt: "2026-11-01" },
          },
        }),
      )
      .reverse();
    const again = computeProfileRanking(
      tampered,
      [...plans].reverse().map((p) => ({ ...p, notes: p.notes ?? null, speedLimitMbps: 1, deviceLimit: 1 })),
    );
    assert.deepEqual(again, base);
  });

  it("平台列表、客服渠道、退款与试用说明都不计分", () => {
    const base = computeProfileRanking(brands, plans);
    const changed = brands.map(
      (b): Brand => ({
        ...b,
        clients: { ...(b.clients as NonNullable<Brand["clients"]>), platforms: { windows: true, macos: true, ios: true, android: true, linux: true, router: true }, note: "x" },
        support: { channels: ["工单", "在线客服", "Telegram"], refundNote: "不支持退款", trialNote: "无免费试用" },
      }),
    );
    assert.deepEqual(computeProfileRanking(changed, plans), base);
  });
});

describe("缺资料的品牌不参与排名，不补分", () => {
  const plans = [plan("a", 20, 100), plan("b", 30, 100), plan("c", 12, 1200, { billingCycle: "annual" })];

  it("没有已核实的月付常规套餐 → 不参与，并写明原因", () => {
    const r = computeProfileRanking([brand("a"), brand("b"), brand("c")], plans);
    assert.deepEqual(
      r.rows.map((x) => x.brandId),
      ["a", "b"],
    );
    assert.deepEqual(r.unranked, [{ brandId: "c", missing: ["没有已核实的月付常规套餐"] }]);
  });

  it("订阅链接政策未写明 → 不参与；不会被当成 0 分排在最后", () => {
    const r = computeProfileRanking([brand("a"), brand("b", null)], plans);
    assert.deepEqual(
      r.rows.map((x) => x.brandId),
      ["a"],
    );
    assert.deepEqual(r.unranked, [{ brandId: "b", missing: ["订阅链接政策未写明"] }]);
  });

  it("唯一的月付档是限时套餐 → 不参与", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [plan("a", 20, 100), plan("b", 5, 100, { notes: "限时开放" })]);
    assert.deepEqual(r.unranked, [{ brandId: "b", missing: ["没有已核实的月付常规套餐"] }]);
    assert.equal(r.excludedPlans[0].effect.kind, "no_regular_tier");
  });

  it("不参与的品牌不进入中位数，也不改变其他品牌的分数", () => {
    const withC = computeProfileRanking([brand("a"), brand("b"), brand("c")], plans);
    const withoutC = computeProfileRanking([brand("a"), brand("b")], plans);
    assert.deepEqual(withC.rows, withoutC.rows);
    assert.deepEqual(withC.medians, withoutC.medians);
  });

  it("没有任何品牌可算时返回空榜，不抛错", () => {
    const r = computeProfileRanking([], []);
    assert.deepEqual(r.rows, []);
    assert.equal(r.neighborhoodCombos, 0);
  });
});

describe("稳健性检验与分档", () => {
  it("bandOf：位置始终在前三分之一以内才算靠前，始终在后三分之一以内才算靠后，其余是中段（18 家）", () => {
    assert.equal(bandOf(1, 6, 18), "top");
    assert.equal(bandOf(1, 7, 18), "middle");
    assert.equal(bandOf(13, 18, 18), "bottom");
    assert.equal(bandOf(12, 18, 18), "middle");
    assert.equal(bandOf(5, 8, 18), "middle");
  });

  it("bandOf：品牌数不能被 3 整除时按比例算，前后对称，不向上取整放宽", () => {
    // 4 家：三分之一是 1.33 位；只有始终第 1 才算靠前，只有始终倒数第 1（第 4 位）才算靠后
    assert.equal(bandOf(1, 1, 4), "top");
    assert.equal(bandOf(1, 2, 4), "middle");
    assert.equal(bandOf(4, 4, 4), "bottom");
    assert.equal(bandOf(3, 4, 4), "middle");
    assert.equal(bandOf(2, 4, 4), "middle");
    // 19 家：前 6 位、倒数 6 位（第 14–19 位）；第 13 位离末尾 7 位，和第 7 位一样只算中段
    assert.equal(bandOf(1, 6, 19), "top");
    assert.equal(bandOf(1, 7, 19), "middle");
    assert.equal(bandOf(14, 19, 19), "bottom");
    assert.equal(bandOf(13, 19, 19), "middle");
    assert.equal(bandOf(7, 7, 19), "middle");
    assert.equal(bandOf(13, 13, 19), "middle");
  });

  it("bandOf：任何品牌数下，靠前与靠后的名额一样多，而且互为镜像", () => {
    for (let n = 1; n <= 40; n++) {
      let top = 0;
      let bottom = 0;
      for (let p = 1; p <= n; p++) {
        const b = bandOf(p, p, n);
        if (b === "top") top++;
        if (b === "bottom") bottom++;
        // 第 p 位是靠前 ⇔ 倒数第 p 位（第 n + 1 − p 位）是靠后
        assert.equal(b === "top", bandOf(n + 1 - p, n + 1 - p, n) === "bottom", `n=${n} p=${p}`);
      }
      assert.equal(top, bottom, `n=${n}`);
      assert.ok(top <= n / 3, `n=${n}：靠前 ${top} 个名额超过三分之一`);
    }
    // 只有一两家时谁都不算靠前或靠后
    assert.equal(bandOf(1, 1, 1), "middle");
    assert.equal(bandOf(2, 2, 2), "middle");
  });

  it("基准权重 45 / 45 / 10、上下 10 个百分点，一共试 331 组", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [plan("a", 20, 100), plan("b", 30, 100)]);
    assert.equal(r.neighborhoodCombos, 331);
  });

  /*
   * 手算的夹具：订阅政策三家相同，只比价格。
   *  a 入门价是中位数的一半（100 分）、单价是中位数的两倍（20 分）
   *  b 正好反过来（20 分、100 分）
   *  c 两项都等于中位数（60、60）
   * 基准权重 45 / 45 时三家资料分都是 59，并列第 1。
   * 入门价权重高于单价时：a 第 1、c 第 2、b 第 3；单价权重更高时：b 第 1、c 第 2、a 第 3。
   * 所以 a、b 的名次区间是 1–3，c 是 1–2；三家并列时占第 1–3 位，谁都不是「靠前」或「靠后」。
   * 如果稳健性检验没有真的逐组试算，a 的最差名次会停在 1，这条用例就会失败。
   */
  it("名次会随权重互换的夹具：名次区间与分档都是手算的值", () => {
    const brands = [brand("a"), brand("b"), brand("c")];
    const plans = [plan("a", 10, 25), plan("b", 40, 400), plan("c", 20, 100)];
    const r = computeProfileRanking(brands, plans);
    assert.deepEqual(r.medians, { entryPrice: 20, unitPrice: 0.2 });
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.scores.entryPrice, x.scores.unitPrice, x.total, x.rank, x.tied]),
      [
        ["a", 100, 20, 59, 1, true],
        ["b", 20, 100, 59, 1, true],
        ["c", 60, 60, 59, 1, true],
      ],
    );
    const range = Object.fromEntries(r.rows.map((x) => [x.brandId, [x.rankBest, x.rankWorst, x.band]]));
    assert.deepEqual(range, { a: [1, 3, "middle"], b: [1, 3, "middle"], c: [1, 2, "middle"] });
  });

  it("全部并列时不会人人都算「靠前」：并列组占满了所有位置", () => {
    const brands = ["a", "b", "c", "d"].map((id) => brand(id));
    const plans = brands.map((b) => plan(b.id, 20, 100));
    const r = computeProfileRanking(brands, plans);
    assert.ok(r.rows.every((x) => x.rank === 1 && x.tied));
    assert.ok(r.rows.every((x) => x.band === "middle"));
  });

  it("每家的名次区间包含基准名次；靠前与靠后的品牌，名次区间也确实落在前、后三分之一", () => {
    const brands = ["a", "b", "c", "d", "e", "f"].map((id, i) => brand(id, i % 2 ? "not_provided" : "not_recommended"));
    const plans = brands.flatMap((b, i) => [plan(b.id, 18 + i * 3, 100 + i * 20), plan(b.id, 40 + i * 5, 400)]);
    const r = computeProfileRanking(brands, plans);
    const n = r.rows.length;
    for (const x of r.rows) {
      assert.ok(x.rankBest <= x.rank && x.rank <= x.rankWorst, `${x.brandId}: ${x.rankBest}–${x.rankWorst} 应包含 ${x.rank}`);
      if (x.band === "top") assert.ok(x.rankWorst <= n / 3, `${x.brandId} 标了靠前，最差名次却是 ${x.rankWorst}`);
      if (x.band === "bottom") assert.ok(n + 1 - x.rankBest <= n / 3, `${x.brandId} 标了靠后，最好名次却是 ${x.rankBest}`);
    }
  });
});

describe("品牌资料未核实的品牌不参与排名", () => {
  it("dataStatus 不是 verified → 列入不参与名单，写明原因，不给订阅分", () => {
    const r = computeProfileRanking([brand("a"), brand("b", "provided", { dataStatus: "pending" })], [plan("a", 20, 100), plan("b", 10, 1000)]);
    assert.deepEqual(
      r.rows.map((x) => x.brandId),
      ["a"],
    );
    assert.deepEqual(r.unranked, [{ brandId: "b", missing: ["品牌资料未核实"] }]);
  });
});

describe("等级相关与「名次跟着什么走」", () => {
  it("spearman：先后完全一致为 1，完全相反为 −1；并列取平均名次", () => {
    assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
    assert.equal(spearman([1, 2, 3, 4], [40, 30, 20, 10]), -1);
    assert.ok(Math.abs(spearman([1, 2, 3], [1, 1, 2]) - Math.sqrt(3) / 2) < 1e-12);
    assert.ok(Number.isNaN(spearman([1, 1, 1], [1, 2, 3])));
    assert.ok(Number.isNaN(spearman([1], [1])));
  });

  /*
   * 手算：x 价格最低但不提供订阅链接，y 稍贵但正常提供，z 最贵也正常提供。
   * 基准（45/45/10）：y 64、x 59、z 43 → y 第 1、x 第 2。
   * 去掉订阅链接政策（50/50/0）：x 66、y 60、z 37 → x 第 1、y 第 2。
   * x 与 y 都动了 1 位：两家都要写出来，不按品牌 id 替读者挑一家。资料分与入门价分的等级相关是 0.5。
   */
  it("drivers：给出等级相关；变动一样大的品牌全部列出，并写明升降", () => {
    const r = computeProfileRanking(
      [brand("x", "not_provided"), brand("y", "provided"), brand("z", "provided")],
      [plan("x", 18, 100), plan("y", 20, 100), plan("z", 30, 100)],
    );
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.total, x.rank]),
      [
        ["y", 64, 1],
        ["x", 59, 2],
        ["z", 43, 3],
      ],
    );
    assert.ok(r.drivers);
    assert.equal(r.drivers.rho.entryPrice, 0.5);
    assert.deepEqual(r.drivers.withoutSubscription, {
      places: 1,
      movers: [
        { brandId: "y", from: 1, fromTied: false, to: 2, toTied: false },
        { brandId: "x", from: 2, fromTied: false, to: 1, toTied: false },
      ],
    });
    const text = profileRankDriversText(r.drivers, (id) => `品牌${id}`)!;
    assert.match(text, /部分一致（等级相关系数 0\.50/);
    assert.match(text, /名次变动最大的有 2 家，各变动 1 名：品牌y从第 1 名降到第 2 名；品牌x从第 2 名升到第 1 名。$/);
  });

  /*
   * 手算：四家价格完全相同（两项价格分都是 60），a、b、c 正常提供订阅链接，d 不提供。
   * 基准：a、b、c 都是 (45×60 + 45×60 + 10×100) / 100 = 64，并列第 1；d (45×60 + 45×60) / 100 = 54，第 4。
   * 去掉订阅链接政策（50 / 50 / 0）：四家都是 60，全部并列第 1。只有 d 动了（3 名），而且落点是并列名次。
   */
  it("drivers：只有一家变动最大时只写这一家，并列名次照实写「并列」", () => {
    const r = computeProfileRanking(
      [brand("a", "provided"), brand("b", "provided"), brand("c", "provided"), brand("d", "not_provided")],
      ["a", "b", "c", "d"].map((id) => plan(id, 16, 100)),
    );
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.total, x.rank, x.tied]),
      [
        ["a", 64, 1, true],
        ["b", 64, 1, true],
        ["c", 64, 1, true],
        ["d", 54, 4, false],
      ],
    );
    assert.deepEqual(r.drivers?.withoutSubscription, { places: 3, movers: [{ brandId: "d", from: 4, fromTied: false, to: 1, toTied: true }] });
    assert.match(profileRankDriversText(r.drivers, (id) => `品牌${id}`)!, /名次变动最大的是品牌d（3 名）：从第 4 名升到并列第 1 名。$/);
  });

  /*
   * 7 家订阅政策完全相同，价格 ¥20–26、流量 100–142 GB。基准与 50/50/0 两套权重下，s2 会因为取整从第 2 名掉到第 3 名
   * （fixture 已用真实代码核对过）。这个变动和订阅链接政策无关，不能写成「去掉这一项后名次变动最大的是 s2」。
   */
  it("各家订阅政策得分都一样时，不把取整造成的名次变动算到这一项头上", () => {
    const brands = Array.from({ length: 7 }, (_, i) => brand(`s${i}`, "not_recommended"));
    const plans = Array.from({ length: 7 }, (_, i) => plan(`s${i}`, 20 + i, 100 + 7 * i));
    const alt = computeProfileRanking(brands, plans, { ...PROFILE_RANK_CONFIG, weights: { entryPrice: 50, unitPrice: 50, subscription: 0 } } as unknown as typeof PROFILE_RANK_CONFIG);
    const base = computeProfileRanking(brands, plans);
    // 先确认这个夹具在两套权重下确实有名次变动，否则下面的断言没有意义
    assert.notDeepEqual(
      alt.rows.map((x) => [x.brandId, x.rank]),
      base.rows.map((x) => [x.brandId, x.rank]),
    );
    assert.equal(base.drivers?.withoutSubscription, null);
    assert.doesNotMatch(profileRankDriversText(base.drivers, (id) => id) ?? "", /变动最大/);
  });

  it("closeness：按绝对值分强弱，负的相关写「大多相反」，不写成「关系不大」", () => {
    assert.equal(closeness(1), "很接近");
    assert.equal(closeness(0.7), "很接近");
    assert.equal(closeness(0.5), "部分一致");
    assert.equal(closeness(0.1), "关系不大");
    assert.equal(closeness(-0.3), "关系不大");
    assert.equal(closeness(-0.4), "大多相反");
    assert.equal(closeness(-0.97), "大多相反");
    assert.equal(closeness(Number.NaN), "无法比较");
  });

  /*
   * 手算：入门价都是 100 GB，¥16 / ¥18 / ¥20 / ¥22，中位数 ¥19；a、d 正常提供订阅链接，b、c 不提供。
   * 价格分 a 70、b 63、c 57、d 52。基准：a 73 第 1；b、d 都是 57，并列第 2；c 51 第 4。
   * 去掉订阅链接政策（50 / 50 / 0）：a 70、b 63、c 57、d 52 → d 从并列第 2 名降到第 4 名（2 名），c 升 1 名。
   */
  it("drivers：变动最大的品牌原本在并列名次时，起点也写「并列」", () => {
    const r = computeProfileRanking(
      [brand("a", "provided"), brand("b", "not_provided"), brand("c", "not_provided"), brand("d", "provided")],
      [plan("a", 16, 100), plan("b", 18, 100), plan("c", 20, 100), plan("d", 22, 100)],
    );
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.total, x.rank, x.tied]),
      [
        ["a", 73, 1, false],
        ["b", 57, 2, true],
        ["d", 57, 2, true],
        ["c", 51, 4, false],
      ],
    );
    assert.deepEqual(r.drivers?.withoutSubscription, { places: 2, movers: [{ brandId: "d", from: 2, fromTied: true, to: 4, toTied: false }] });
    assert.match(profileRankDriversText(r.drivers, (id) => `品牌${id}`)!, /名次变动最大的是品牌d（2 名）：从并列第 2 名降到第 4 名。$/);
  });

  it("去掉订阅链接政策时，价格两项按原比例分摊它的权重：45 / 45 / 10 → 50 / 50 / 0", () => {
    assert.deepEqual(weightsWithoutSubscription(), { entryPrice: 50, unitPrice: 50, subscription: 0 });
    const cfg = { ...PROFILE_RANK_CONFIG, weights: { entryPrice: 60, unitPrice: 30, subscription: 10 } } as unknown as typeof PROFILE_RANK_CONFIG;
    assert.deepEqual(weightsWithoutSubscription(cfg), { entryPrice: 67, unitPrice: 33, subscription: 0 });
  });

  /*
   * 三家订阅政策得分各不相同（100 / 50 / 0），价格差得够大：基准 a 79、b 59、c 33，去掉订阅项后 a 77、b 60、c 37，
   * 先后不变。这里返回 null 靠的是「没有任何名次变动」那一步，而不是「各家订阅分相同」的判断。
   */
  it("去掉订阅链接政策后名次都不变时，不写「变动最大」那一句", () => {
    const r = computeProfileRanking([brand("a", "provided"), brand("b", "not_recommended"), brand("c", "not_provided")], [plan("a", 15, 100), plan("b", 20, 100), plan("c", 30, 100)]);
    assert.ok(new Set(r.rows.map((x) => x.scores.subscription)).size > 1, "夹具的订阅分必须各不相同，否则测不到这一步");
    assert.deepEqual(
      r.rows.map((x) => [x.brandId, x.total, x.rank]),
      [
        ["a", 79, 1],
        ["b", 59, 2],
        ["c", 33, 3],
      ],
    );
    assert.equal(r.drivers?.withoutSubscription, null);
    assert.doesNotMatch(profileRankDriversText(r.drivers, (id) => id) ?? "", /变动最大/);
  });

  it("少于 3 家时不算等级相关", () => {
    const r = computeProfileRanking([brand("a"), brand("b")], [plan("a", 15, 100), plan("b", 20, 100)]);
    assert.equal(r.drivers, null);
    assert.equal(profileRankDriversText(r.drivers, (id) => id), null);
  });
});

describe("方法说明由常量表生成", () => {
  it("三项的标签与权重直接取自常量表", () => {
    const m = profileRankMethod();
    assert.deepEqual(
      m.items.map((i) => [i.key, i.label, i.weightPct]),
      PROFILE_DIMENSIONS.map((d) => [d, PROFILE_RANK_CONFIG.labels[d], PROFILE_RANK_CONFIG.weights[d]]),
    );
  });

  it("换一张常量表，说明文字跟着变", () => {
    const cfg = {
      ...PROFILE_RANK_CONFIG,
      priceFormula: { atMedian: 50, perHalving: 30, min: 0, max: 100 },
      subscriptionPoints: { provided: 90, on_request: 40, not_recommended: 40, not_provided: 10 },
    } as unknown as typeof PROFILE_RANK_CONFIG;
    const m = profileRankMethod(cfg);
    assert.match(m.items[0].rule, /中位数得 50 分/);
    assert.match(m.items[0].rule, /一半得 80 分/);
    assert.match(m.items[0].rule, /两倍得 20 分/);
    assert.match(m.items[2].rule, /正常提供订阅链接 90 分/);
    assert.match(m.items[2].rule, /不提供订阅链接（仅官方客户端） 10 分/);
  });

  it("说明里写清楚哪些资料不计分，以及商业字段不参与", () => {
    const m = profileRankMethod();
    for (const word of ["节点数", "线路类型", "退款", "试用", "推广链接", "优惠码", "收录顺序", "测速记录"]) assert.match(m.notScored, new RegExp(word));
    assert.match(m.scope, /限时开放/);
    assert.match(m.scope, /年付/);
    // 分档规则要写清楚：按位置算、后三分之一按倒数算、换权重后的名次区间写的是名次数字
    assert.match(m.bands, /并列按并列组占的全部位置算/);
    assert.match(m.bands, /倒数/);
    assert.match(m.bands, /并列时就是并列的名次/);
  });

  it("品牌页的口径提示由常量表生成，写明资料分只算月付常规套餐", () => {
    assert.match(profileScopeNote(), new RegExp(`^${PROFILE_RANK_CONFIG.scoreName}只算按月付款的常规套餐`));
    assert.match(profileScopeNote(), /口径不同/);
  });

  it("限制说明的第一条必须讲明这不是速度或稳定性的排名", () => {
    const d = profileRankDisclaimers();
    assert.match(d[0], /不是速度或稳定性的排名/);
    assert.match(d[0], /不含任何实测数据/);
    assert.match(d[0], /不等于推荐/);
    assert.ok(d.some((x) => /推广链接/.test(x)));
    assert.ok(d.some((x) => /便宜不等于好/.test(x)));
  });
});
