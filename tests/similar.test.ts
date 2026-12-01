import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BRAND_TAG_LABEL } from "../lib/brand-tags";
import { findSimilarBrands } from "../lib/similar";
import type { BrandTagId, Currency, RegionCode } from "../lib/types";
import type { BrandSummary } from "../lib/view-models";

import { makeBrandSummary, makePlanView } from "./helpers";

const ids = (list: { brand: BrandSummary }[]): string[] => list.map((s) => s.brand.id);

/** 月付起步价（月付周期里价格最低的套餐） */
const startAt = (price: number, planId = "start") => ({ price, planId, planName: "入门", trafficGB: 100 });

const FIVE: RegionCode[] = ["HK", "JP", "SG", "TW", "US"];

/** 只设置与相似度有关的字段，其余保持“暂无数据” */
function brand(
  id: string,
  over: { tags?: BrandTagId[]; price?: number | null; regions?: RegionCode[] | null; displayOrder?: number | null; isExample?: boolean; name?: string } = {},
): BrandSummary {
  return makeBrandSummary({
    id,
    name: over.name ?? id,
    tags: over.tags ?? [],
    lowestMonthlyPlan: over.price === null || over.price === undefined ? null : startAt(over.price),
    regions: over.regions ?? null,
    displayOrder: over.displayOrder ?? null,
    isExample: over.isExample ?? false,
  });
}

describe("findSimilarBrands：共同标签", () => {
  const target = brand("target", { tags: ["dedicated_line", "non_expiring_pack", "multi_protocol"] });

  it("每个共同标签 2 分，共同标签按 BRAND_TAGS 的顺序列出", () => {
    const other = brand("other", { tags: ["multi_protocol", "linux", "dedicated_line"] });
    const [found] = findSimilarBrands(target, [target, other]);
    assert.equal(found.brand, other);
    assert.deepEqual(found.sharedTags, ["dedicated_line", "multi_protocol"]);
    assert.equal(found.score, 4);
    assert.deepEqual(found.reasons, ["同为 IEPL / IPLC 专线", "同为多协议"]);
  });

  it("共同标签的顺序与两边标签的录入顺序无关，重复的标签只算一次", () => {
    const unordered = brand("unordered", { tags: ["multi_protocol", "bgp", "dedicated_line", "bgp"] });
    const other = brand("other", { tags: ["bgp", "multi_protocol", "dedicated_line"] });
    const [found] = findSimilarBrands(unordered, [other]);
    assert.deepEqual(found.sharedTags, ["dedicated_line", "bgp", "multi_protocol"]);
    assert.equal(found.score, 6);
  });

  it("理由里最多列两个共同标签，得分仍按全部共同标签计算", () => {
    const twin = brand("twin", { tags: ["dedicated_line", "non_expiring_pack", "multi_protocol"] });
    const [found] = findSimilarBrands(target, [twin]);
    assert.deepEqual(found.sharedTags, ["dedicated_line", "non_expiring_pack", "multi_protocol"]);
    assert.equal(found.score, 6);
    assert.deepEqual(found.reasons, ["同为 IEPL / IPLC 专线", "同为有不限时流量包"]);
  });

  it("理由用标签名称拼成：英文或数字开头的标签前留一个空格", () => {
    const bgp = brand("bgp-a", { tags: ["bgp"] });
    assert.deepEqual(findSimilarBrands(bgp, [brand("bgp-b", { tags: ["bgp"] })])[0].reasons, [`同为 ${BRAND_TAG_LABEL.bgp}`]);
    const router = brand("router-a", { tags: ["router"] });
    assert.deepEqual(findSimilarBrands(router, [brand("router-b", { tags: ["router"] })])[0].reasons, [`同为${BRAND_TAG_LABEL.router}`]);
  });

  it("共同标签超过两个时，理由先列参与比较的品牌里较少见的标签", () => {
    // 4 个品牌里：专线 4 家都有，BGP 3 家，Linux 2 家
    const me = brand("me", { tags: ["dedicated_line", "bgp", "linux"] });
    const three = brand("three", { tags: ["linux", "bgp", "dedicated_line"], displayOrder: 1 });
    const two = brand("two", { tags: ["dedicated_line", "bgp"], displayOrder: 2 });
    const one = brand("one", { tags: ["dedicated_line"], displayOrder: 3 });
    const found = findSimilarBrands(me, [one, two, three, me]);
    assert.deepEqual(ids(found), ["three", "two", "one"]);
    // 得分与 sharedTags 不受影响：仍按全部共同标签计算、按 BRAND_TAGS 的顺序列出
    assert.deepEqual(found[0].sharedTags, ["dedicated_line", "bgp", "linux"]);
    assert.equal(found[0].score, 6);
    assert.deepEqual(found[0].reasons, ["同为支持 Linux", "同为 BGP 线路"]);
    assert.deepEqual(found[1].reasons, ["同为 BGP 线路", "同为 IEPL / IPLC 专线"]);
    assert.deepEqual(found[2].reasons, ["同为 IEPL / IPLC 专线"]);
  });

  it("常见程度只在参与比较的品牌里统计，演示数据不影响正式品牌的理由", () => {
    const me = brand("me", { tags: ["dedicated_line", "bgp", "linux"] });
    const peer = brand("peer", { tags: ["dedicated_line", "bgp", "linux"], displayOrder: 1 });
    const plain = brand("plain", { tags: ["dedicated_line"], displayOrder: 2 });
    // 正式品牌里：专线 3 家，BGP 与 Linux 各 2 家。演示品牌里 BGP、Linux 很常见，但它们不参与比较
    const demos = [1, 2, 3].map((n) => brand(`demo-${n}`, { tags: ["bgp", "linux"], isExample: true }));
    const [found] = findSimilarBrands(me, [peer, plain, ...demos]);
    assert.equal(found.brand, peer);
    assert.deepEqual(found.reasons, ["同为 BGP 线路", "同为支持 Linux"]);
  });

  it("没有共同标签不得分", () => {
    assert.deepEqual(findSimilarBrands(target, [brand("other", { tags: ["bgp", "linux"] })]), []);
  });
});

describe("findSimilarBrands：月付起步价", () => {
  const target = brand("target", { price: 20 });
  const scoreWith = (price: number | null): number => findSimilarBrands(target, [brand("other", { price })])[0]?.score ?? 0;
  const reasonsWith = (price: number): string[] => findSimilarBrands(target, [brand("other", { price })])[0]?.reasons ?? [];

  it("相差不超过 20% 记 2 分，并写出两边的价格", () => {
    assert.equal(scoreWith(19.99), 2);
    assert.deepEqual(reasonsWith(19.99), ["月付起步价接近（¥20 与 ¥19.99）"]);
    assert.equal(scoreWith(20), 2);
  });

  it("20% 的临界值算在内：¥20 与 ¥24", () => {
    assert.equal(scoreWith(24), 2);
    assert.equal(scoreWith(24.01), 1);
  });

  it("相差不超过 40% 记 1 分，理由只陈述这个范围", () => {
    assert.equal(scoreWith(26), 1);
    assert.deepEqual(reasonsWith(26), ["月付起步价相差 40% 以内（¥20 与 ¥26）"]);
    assert.equal(scoreWith(28), 1);
  });

  it("超过 40% 不得分", () => {
    assert.equal(scoreWith(28.01), 0);
    assert.equal(scoreWith(40), 0);
  });

  it("以较低的价格为基数，对方更便宜时同样适用", () => {
    // ¥20 比 ¥16.67 贵 19.98%，比 ¥16.66 贵 20.05%
    assert.equal(scoreWith(16.67), 2);
    assert.equal(scoreWith(16.66), 1);
    // ¥20 比 ¥14.29 贵 39.96%，比 ¥14.28 贵 40.06%
    assert.equal(scoreWith(14.29), 1);
    assert.equal(scoreWith(14.28), 0);
  });

  it("小数价格的临界值不受浮点误差影响：¥9.9 与 ¥11.88 正好相差 20%", () => {
    const [found] = findSimilarBrands(brand("target", { price: 9.9 }), [brand("other", { price: 11.88 })]);
    assert.equal(found.score, 2);
    assert.deepEqual(found.reasons, ["月付起步价接近（¥9.9 与 ¥11.88）"]);
  });

  it("价格不带多余的尾零", () => {
    const [found] = findSimilarBrands(brand("target", { price: 20.0 }), [brand("other", { price: 19.9 })]);
    assert.deepEqual(found.reasons, ["月付起步价接近（¥20 与 ¥19.9）"]);
  });

  it("任何一方没有月付套餐时不比较价格，缺失不当成 0", () => {
    assert.equal(scoreWith(null), 0);
    assert.deepEqual(findSimilarBrands(brand("target", { price: null }), [brand("other", { price: 20 })]), []);
    // 两边都没有月付套餐，也不算“价格一样”
    assert.deepEqual(findSimilarBrands(brand("target", { price: null }), [brand("other", { price: null })]), []);
    // 一边是 ¥0、一边没有数据，同样不比较
    assert.deepEqual(findSimilarBrands(brand("target", { price: 0 }), [brand("other", { price: null })]), []);
  });

  it("¥0 是数据：两边都是 ¥0 算接近，¥0 与其他价格不算", () => {
    const free = brand("free", { price: 0 });
    const [found] = findSimilarBrands(free, [brand("also-free", { price: 0 })]);
    assert.equal(found.score, 2);
    assert.deepEqual(found.reasons, ["月付起步价接近（¥0 与 ¥0）"]);
    assert.deepEqual(findSimilarBrands(free, [brand("paid", { price: 5 })]), []);
  });

  it("最便宜的月付档是限时开放档时，改用常规月付档比较（与资料面排名同一规则，审计 CE-07）", () => {
    const limited = makePlanView({ id: "holiday-month", name: "节假日限时", price: 14.9, monthlyEquivalent: 14.9, notes: "限时开放；流量每月重置" });
    const regular = makePlanView({ id: "basic-month", name: "普通版", price: 19.9, monthlyEquivalent: 19.9, notes: "流量每月重置" });
    const withLimited = makeBrandSummary({
      id: "with-limited",
      name: "with-limited",
      plans: [limited, regular],
      lowestMonthlyPlan: startAt(14.9, "holiday-month"),
    });
    const [found] = findSimilarBrands(brand("target", { price: 20 }), [withLimited]);
    assert.ok(found);
    const reason = found.reasons.find((r) => r.startsWith("月付起步价"));
    assert.ok(reason, found.reasons.join("、"));
    assert.ok(reason.includes("¥19.9"), reason);
    assert.ok(!reason.includes("¥14.9"), reason);
    // 反过来比较时同样用常规档
    const [back] = findSimilarBrands(withLimited, [brand("target", { price: 20 })]);
    assert.deepEqual(back.reasons, ["月付起步价接近（¥19.9 与 ¥20）"]);
  });

  it("只有限时开放的月付档、没有常规月付档时不比较价格", () => {
    const onlyLimited = makeBrandSummary({
      id: "only-limited",
      name: "only-limited",
      plans: [makePlanView({ id: "holiday-month", price: 14.9, monthlyEquivalent: 14.9, notes: "限时开放" })],
      lowestMonthlyPlan: startAt(14.9, "holiday-month"),
    });
    assert.deepEqual(findSimilarBrands(brand("target", { price: 15 }), [onlyLimited]), []);
  });

  it("币种不同时不比较价格；相同的外币按该币种标注", () => {
    const withCurrency = (id: string, price: number, currency: Currency): BrandSummary =>
      makeBrandSummary({
        id,
        name: id,
        plans: [makePlanView({ id: `${id}-month`, price, currency, monthlyEquivalent: price })],
        lowestMonthlyPlan: startAt(price, `${id}-month`),
      });
    assert.deepEqual(findSimilarBrands(withCurrency("cny", 5, "CNY"), [withCurrency("usd", 5, "USD")]), []);
    const [found] = findSimilarBrands(withCurrency("usd-a", 5, "USD"), [withCurrency("usd-b", 5.5, "USD")]);
    assert.equal(found.score, 2);
    assert.deepEqual(found.reasons, ["月付起步价接近（US$5 与 US$5.5）"]);
  });
});

describe("findSimilarBrands：节点地区", () => {
  const target = brand("target", { regions: FIVE });
  const scoreWith = (regions: RegionCode[] | null): number => findSimilarBrands(target, [brand("other", { regions })])[0]?.score ?? 0;

  it("地区完全相同记 1 分", () => {
    const [found] = findSimilarBrands(target, [brand("other", { regions: ["US", "TW", "SG", "JP", "HK"] })]);
    assert.equal(found.score, 1);
    assert.deepEqual(found.reasons, ["节点地区基本一致"]);
    assert.deepEqual(found.sharedTags, []);
  });

  it("重合度（交集 ÷ 并集）不低于 0.8 才得分", () => {
    // 5 个里重合 4 个：4 ÷ 5 = 0.8
    assert.equal(scoreWith(["HK", "JP", "SG", "TW"]), 1);
    // 多出 1 个地区：5 ÷ 6
    assert.equal(scoreWith([...FIVE, "KR"]), 1);
    // 少 1 个又多 1 个：4 ÷ 6
    assert.equal(scoreWith(["HK", "JP", "SG", "TW", "KR"]), 0);
    // 只重合 3 个：3 ÷ 5
    assert.equal(scoreWith(["HK", "JP", "SG"]), 0);
    // 差一点不到门槛：4 个里重合 3 个，3 ÷ 4 = 0.75
    assert.deepEqual(findSimilarBrands(brand("target", { regions: ["HK", "JP", "SG", "TW"] }), [brand("other", { regions: ["HK", "JP", "SG"] })]), []);
  });

  it("重复录入的地区不影响重合度", () => {
    const [found] = findSimilarBrands(brand("target", { regions: ["HK", "HK", "JP"] }), [brand("other", { regions: ["JP", "HK"] })]);
    assert.equal(found.score, 1);
  });

  it("任何一方地区资料缺失或都为空时不得分", () => {
    assert.equal(scoreWith(null), 0);
    assert.deepEqual(findSimilarBrands(brand("target", { regions: null }), [brand("other", { regions: FIVE })]), []);
    assert.deepEqual(findSimilarBrands(brand("target", { regions: null }), [brand("other", { regions: null })]), []);
    assert.deepEqual(findSimilarBrands(brand("target", { regions: [] }), [brand("other", { regions: [] })]), []);
  });
});

describe("findSimilarBrands：筛选、排序与数量", () => {
  const target = brand("target", { tags: ["dedicated_line", "bgp"], price: 20, regions: FIVE, displayOrder: 1 });

  it("三项依据相加，理由按标签、价格、地区的顺序列出", () => {
    const close = brand("close", { tags: ["bgp", "dedicated_line", "linux"], price: 19.99, regions: FIVE });
    const [found] = findSimilarBrands(target, [close]);
    assert.equal(found.score, 2 * 2 + 2 + 1);
    assert.deepEqual(found.reasons, ["同为 IEPL / IPLC 专线", "同为 BGP 线路", "月付起步价接近（¥20 与 ¥19.99）", "节点地区基本一致"]);
  });

  it("不包含目标品牌自己", () => {
    const copy = brand("target", { tags: ["dedicated_line", "bgp"], price: 20, regions: FIVE });
    assert.deepEqual(findSimilarBrands(target, [target, copy]), []);
  });

  it("演示数据与正式数据互不推荐", () => {
    const real = brand("real", { tags: ["bgp"] });
    const demo = brand("demo", { tags: ["bgp"], isExample: true });
    assert.deepEqual(ids(findSimilarBrands(target, [real, demo])), ["real"]);
    const demoTarget = brand("demo-target", { tags: ["bgp"], isExample: true });
    assert.deepEqual(ids(findSimilarBrands(demoTarget, [real, demo])), ["demo"]);
  });

  it("只保留得分大于 0 的品牌", () => {
    const unrelated = brand("unrelated", { tags: ["linux"], price: 60, regions: ["EU"] });
    const noData = brand("no-data");
    assert.deepEqual(findSimilarBrands(target, [unrelated, noData]), []);
  });

  it("按得分从高到低；得分相同的按收录顺序，未设置顺序的排最后并按名称", () => {
    const list = [
      brand("unordered-b", { name: "Beta", tags: ["bgp"] }),
      brand("unordered-a", { name: "Alpha", tags: ["bgp"] }),
      brand("order-9", { tags: ["bgp"], displayOrder: 9 }),
      brand("order-4", { tags: ["bgp"], displayOrder: 4 }),
      brand("top", { tags: ["bgp", "dedicated_line"], displayOrder: 12 }),
    ];
    const found = findSimilarBrands(target, list, 10);
    assert.deepEqual(ids(found), ["top", "order-4", "order-9", "unordered-a", "unordered-b"]);
    assert.deepEqual(
      found.map((s) => s.score),
      [4, 2, 2, 2, 2],
    );
  });

  it("默认最多返回 3 个，可以指定数量", () => {
    const list = [1, 2, 3, 4, 5].map((n) => brand(`b${n}`, { tags: ["bgp"], displayOrder: n }));
    assert.deepEqual(ids(findSimilarBrands(target, list)), ["b1", "b2", "b3"]);
    assert.deepEqual(ids(findSimilarBrands(target, list, 1)), ["b1"]);
    assert.deepEqual(ids(findSimilarBrands(target, list, 5)), ["b1", "b2", "b3", "b4", "b5"]);
    assert.deepEqual(findSimilarBrands(target, list, 0), []);
    assert.deepEqual(findSimilarBrands(target, list, -1), []);
  });

  it("两个品牌互相比较时得分相同", () => {
    const a = brand("a", { tags: ["bgp", "linux"], price: 20, regions: FIVE });
    const b = brand("b", { tags: ["linux", "router"], price: 27, regions: ["HK", "JP", "SG", "TW"] });
    const ab = findSimilarBrands(a, [b])[0];
    const ba = findSimilarBrands(b, [a])[0];
    assert.equal(ab.score, 2 + 1 + 1);
    assert.equal(ba.score, ab.score);
    assert.deepEqual(ba.sharedTags, ab.sharedTags);
    // 价格按“本品牌在前、对方在后”的顺序写
    assert.deepEqual(ab.reasons, ["同为支持 Linux", "月付起步价相差 40% 以内（¥20 与 ¥27）", "节点地区基本一致"]);
    assert.deepEqual(ba.reasons, ["同为支持 Linux", "月付起步价相差 40% 以内（¥27 与 ¥20）", "节点地区基本一致"]);
  });

  it("理由只有三种固定句式，不含主观评价", () => {
    const list = [
      brand("x1", { tags: ["dedicated_line", "bgp"], price: 21, regions: FIVE }),
      brand("x2", { tags: ["bgp"], price: 27 }),
      brand("x3", { regions: FIVE }),
    ];
    const allowed = [/^同为 ?\S/, /^月付起步价接近（.+ 与 .+）$/, /^月付起步价相差 40% 以内（.+ 与 .+）$/, /^节点地区基本一致$/];
    const found = findSimilarBrands(target, list);
    assert.equal(found.length, 3);
    for (const s of found) {
      assert.ok(s.reasons.length > 0);
      for (const reason of s.reasons) {
        assert.ok(
          allowed.some((re) => re.test(reason)),
          reason,
        );
        assert.ok(!/[—–]/.test(reason), reason);
      }
    }
  });

  it("不改动传入的数组与品牌", () => {
    const list = [brand("z", { tags: ["bgp"] }), brand("y", { tags: ["bgp", "dedicated_line"], displayOrder: 2 }), brand("x", { price: 20 })];
    const order = [...list];
    const before = structuredClone(list);
    findSimilarBrands(target, list);
    assert.ok(list.every((b, i) => b === order[i]));
    assert.deepEqual(list, before);
  });
});
