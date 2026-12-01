import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BRAND_TAG_LABEL, BRAND_TAGS, deriveBrandTags, type BrandTagInput } from "../lib/brand-tags";
import type { BrandTagId, SubscriptionPolicy } from "../lib/types";

/** 所有资料都暂无数据、也没有任何套餐 */
const EMPTY: BrandTagInput = {
  lineTypes: null,
  protocols: null,
  regions: null,
  clientPlatforms: null,
  subscriptionFormats: null,
  subscriptionPolicy: null,
  planKinds: [],
};

const tagsOf = (over: Partial<BrandTagInput>): BrandTagId[] => deriveBrandTags({ ...EMPTY, ...over });

describe("BRAND_TAGS", () => {
  it("标签的顺序与名称固定", () => {
    assert.deepEqual(
      BRAND_TAGS.map((t) => [t.id, t.label]),
      [
        ["dedicated_line", "IEPL / IPLC 专线"],
        ["bgp", "BGP 线路"],
        ["non_expiring_pack", "有不限时流量包"],
        ["third_party_client", "可导入第三方客户端"],
        ["official_client_only", "仅官方客户端"],
        ["wide_regions", "覆盖 10 个以上地区"],
        ["router", "支持路由器"],
        ["linux", "支持 Linux"],
        ["multi_protocol", "多协议"],
      ],
    );
  });

  it("BRAND_TAG_LABEL 与 BRAND_TAGS 一一对应", () => {
    assert.equal(Object.keys(BRAND_TAG_LABEL).length, BRAND_TAGS.length);
    for (const t of BRAND_TAGS) assert.equal(BRAND_TAG_LABEL[t.id], t.label);
  });

  it("每个标签都有一句说明推导依据的话，不含破折号", () => {
    assert.equal(BRAND_TAGS.find((t) => t.id === "dedicated_line")?.description, "线路资料里写明 IEPL 或 IPLC 专线");
    for (const t of BRAND_TAGS) {
      assert.ok(t.description.trim().length > 0, `${t.id} 缺少说明`);
      assert.ok(!/[—–]/.test(t.label + t.description), `${t.id} 的文案里有破折号`);
    }
  });
});

describe("deriveBrandTags", () => {
  it("资料全部缺失时不产生任何标签", () => {
    assert.deepEqual(deriveBrandTags(EMPTY), []);
  });

  it("空列表同样不产生标签", () => {
    assert.deepEqual(tagsOf({ lineTypes: [], protocols: [], regions: [], clientPlatforms: [], subscriptionFormats: [] }), []);
  });

  it("IEPL / IPLC 专线：线路资料里出现 IEPL 或 IPLC，不区分大小写", () => {
    assert.deepEqual(tagsOf({ lineTypes: ["IEPL 专线"] }), ["dedicated_line"]);
    assert.deepEqual(tagsOf({ lineTypes: ["三网优化", "iplc 专线出口"] }), ["dedicated_line"]);
    assert.deepEqual(tagsOf({ lineTypes: ["三网优化", "智能负载均衡"] }), []);
  });

  it("BGP 线路：线路资料里出现 BGP，不区分大小写", () => {
    assert.deepEqual(tagsOf({ lineTypes: ["BGP 智能调度"] }), ["bgp"]);
    assert.deepEqual(tagsOf({ lineTypes: ["bgp 中转"] }), ["bgp"]);
    assert.deepEqual(tagsOf({ lineTypes: ["直连"] }), []);
  });

  it("专线与 BGP 可以同时成立，哪怕写在同一条线路说明里", () => {
    assert.deepEqual(tagsOf({ lineTypes: ["BGP 智能路由", "IPLC 专线出口"] }), ["dedicated_line", "bgp"]);
    assert.deepEqual(tagsOf({ lineTypes: ["BGP 入口 + IEPL 专线"] }), ["dedicated_line", "bgp"]);
  });

  it("有不限时流量包：只认 non_expiring，有有效期的一次性套餐不算", () => {
    assert.deepEqual(tagsOf({ planKinds: ["monthly", "annual", "non_expiring"] }), ["non_expiring_pack"]);
    assert.deepEqual(tagsOf({ planKinds: ["monthly", "one_time"] }), []);
  });

  it("可导入第三方客户端：订阅格式是非空列表", () => {
    assert.deepEqual(tagsOf({ subscriptionFormats: ["Clash", "Shadowrocket"] }), ["third_party_client"]);
    assert.deepEqual(tagsOf({ subscriptionFormats: [] }), []);
    assert.deepEqual(tagsOf({ subscriptionFormats: null }), []);
    // 只有空白内容的条目不算列出了格式
    assert.deepEqual(tagsOf({ subscriptionFormats: ["  "] }), []);
  });

  it("仅官方客户端：只在订阅链接政策写明不提供时成立", () => {
    assert.deepEqual(tagsOf({ subscriptionPolicy: "not_provided" }), ["official_client_only"]);
    const others: SubscriptionPolicy[] = ["provided", "on_request", "not_recommended"];
    for (const policy of others) assert.deepEqual(tagsOf({ subscriptionPolicy: policy }), [], policy);
    // 政策没写明时不从“订阅格式为空”反推
    assert.deepEqual(tagsOf({ subscriptionFormats: [], subscriptionPolicy: null }), []);
  });

  it("官方不推荐但仍可导入的品牌：有“可导入第三方客户端”，没有“仅官方客户端”", () => {
    assert.deepEqual(tagsOf({ subscriptionFormats: ["Clash"], subscriptionPolicy: "not_recommended" }), ["third_party_client"]);
  });

  it("覆盖 10 个以上地区：含 10 个，9 个不算", () => {
    const ten = ["HK", "JP", "SG", "TW", "US", "KR", "EU", "MY", "VN", "PH"];
    assert.deepEqual(tagsOf({ regions: ten }), ["wide_regions"]);
    assert.deepEqual(tagsOf({ regions: [...ten, "TH", "IN"] }), ["wide_regions"]);
    assert.deepEqual(tagsOf({ regions: ten.slice(0, 9) }), []);
  });

  it("重复录入的地区不重复计数", () => {
    const nine = ["HK", "JP", "SG", "TW", "US", "KR", "EU", "MY", "VN"];
    assert.deepEqual(tagsOf({ regions: [...nine, "HK"] }), []);
  });

  it("支持路由器、支持 Linux：客户端平台里明确列出", () => {
    assert.deepEqual(tagsOf({ clientPlatforms: ["windows", "macos", "router"] }), ["router"]);
    assert.deepEqual(tagsOf({ clientPlatforms: ["windows", "linux"] }), ["linux"]);
    assert.deepEqual(tagsOf({ clientPlatforms: ["linux", "router"] }), ["router", "linux"]);
    assert.deepEqual(tagsOf({ clientPlatforms: ["windows", "macos", "ios", "android", "tv"] }), []);
  });

  it("多协议：至少两种不同的协议", () => {
    assert.deepEqual(tagsOf({ protocols: ["Shadowsocks", "Trojan"] }), ["multi_protocol"]);
    assert.deepEqual(tagsOf({ protocols: ["Shadowsocks", "Trojan", "VLESS"] }), ["multi_protocol"]);
    assert.deepEqual(tagsOf({ protocols: ["Trojan"] }), []);
    // 同一种协议写了两遍（大小写或空格不同）仍然只算一种
    assert.deepEqual(tagsOf({ protocols: ["Trojan", " trojan "] }), []);
    // 只有空白内容的条目不算一种协议
    assert.deepEqual(tagsOf({ protocols: ["Trojan", "  "] }), []);
  });

  it("结果按 BRAND_TAGS 的顺序返回，与录入顺序无关", () => {
    const everything = tagsOf({
      protocols: ["VLESS", "Trojan"],
      clientPlatforms: ["linux", "router", "windows"],
      regions: ["PH", "VN", "MY", "EU", "KR", "US", "TW", "SG", "JP", "HK"],
      subscriptionPolicy: "not_provided",
      subscriptionFormats: ["Clash"],
      planKinds: ["non_expiring", "monthly"],
      lineTypes: ["BGP 中转", "IEPL 专线"],
    });
    assert.deepEqual(
      everything,
      BRAND_TAGS.map((t) => t.id),
    );
  });

  it("一份常见的档案：专线 + BGP、可申请订阅链接、有不限时流量包", () => {
    assert.deepEqual(
      tagsOf({
        lineTypes: ["IEPL 专线", "BGP 智能调度"],
        protocols: ["Shadowsocks"],
        regions: ["HK", "JP", "SG", "TW", "US"],
        clientPlatforms: ["windows", "macos", "android", "ios"],
        subscriptionFormats: ["Clash", "Mihomo"],
        subscriptionPolicy: "on_request",
        planKinds: ["monthly", "quarterly", "annual", "non_expiring"],
      }),
      ["dedicated_line", "bgp", "non_expiring_pack", "third_party_client"],
    );
  });

  it("不改动传入的对象", () => {
    const input: BrandTagInput = {
      lineTypes: ["IEPL 专线"],
      protocols: ["Trojan", "VLESS"],
      regions: ["HK", "JP"],
      clientPlatforms: ["linux"],
      subscriptionFormats: ["Clash"],
      subscriptionPolicy: "provided",
      planKinds: ["monthly", "non_expiring"],
    };
    const before = structuredClone(input);
    deriveBrandTags(input);
    assert.deepEqual(input, before);
  });
});
