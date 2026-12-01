/**
 * 2026-12-01 灵动云提供的两份检测记录（品牌方提供，本站未复测）。
 *
 * 来源：站长 2026-12-01 转交的灵动云汇总图（重新排版过的汇总图，不是原始截图）。
 *  1. 全节点延迟报告：图上写「灵动云官方客户端截图 · 2026-11-29 截图记录」，60 个节点、5 个地区的客户端延迟。
 *     逐节点数字照图转录；各地区平均值与图上一致（新加坡 11.7、香港 27.1、台湾 36.6、日本 48.8、美国 99.5 ms）。
 *  2. 宽带测速报告（2026-11-30 10:40，UTC+8）里的「网络连通性测试」：17 个服务均标为可用，图上没有逐项延迟。
 *     同一张图的宽带速度（下载 897.49 Mb/s 等）与另一张 Cloudflare 测速图的测试条件不同，按站长决定不录；
 *     图上的「测试结论」属于品牌方的评价，不录。
 * 测试网络按品牌方填报：广东广州，中国电信家庭宽带（光纤）。
 * 另一张 Cloudflare 四节点测速图（下载 / 上传 / 抖动 / 丢包）现有记录格式放不下，这次没有录。
 *
 * 只追加这两条记录，不改其他记录；可重复运行（已存在时跳过）。
 * 运行：node scripts/imports/2026-12-01-lingdongyun-records.mjs
 */
import fs from "node:fs";
import path from "node:path";

const file = path.join(process.cwd(), "data", "field-tests.json");
const tests = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
const NETWORK = "广东广州，中国电信家庭宽带（光纤），品牌方填报";
const PUBLISHED = "2026-12-01";

const region = (code, prefix, values, pad) =>
  values.map((latencyMs, i) => ({ region: code, name: `${prefix}${pad ? String(i + 1).padStart(2, "0") : i + 1}`, latencyMs }));

const records = [
  {
    id: "ft-lingdongyun-node-latency-2026-11-29",
    brandId: "lingdongyun",
    kind: "node_latency",
    conductedBy: "brand",
    testedAt: "2026-11-29",
    publishedAt: PUBLISHED,
    testTool: "灵动云官方客户端内置延迟测试",
    testNetwork: NETWORK,
    clientApp: "灵动云官方客户端",
    protocol: null,
    nodes: [
      ...region("SG", "新加坡", [11, 11, 11, 10, 11, 11, 11, 12, 11, 18], false),
      ...region("HK", "香港", [26, 26, 27, 26, 27, 29, 27, 28, 26, 27, 26, 29, 27, 27, 27, 27, 28, 28, 28, 26], true),
      ...region("TW", "台湾", [34, 38, 35, 34, 39, 35, 37, 38, 37, 39], false),
      ...region("JP", "日本", [51, 46, 48, 47, 51, 52, 49, 47, 46, 51], false),
      ...region("US", "美国", [100, 98, 100, 101, 98, 100, 103, 100, 96, 99], false),
    ],
    evidence: [{ type: "screenshot", path: null, note: "灵动云提供的汇总图（按客户端截图重新排版），原始截图未提供" }],
    notes:
      "图上注明：已去除重复截图、自动选择、故障转移和 DIRECT，只统计可读延迟的实际节点。客户端延迟不等于下载速度、长期可用率或真实跨境往返延迟；测试方法与环境本站没有独立核实。图上只有日期，没有具体时间。",
    status: "published",
  },
  {
    id: "ft-lingdongyun-connectivity-2026-11-30",
    brandId: "lingdongyun",
    kind: "connectivity",
    conductedBy: "brand",
    testedAt: "2026-11-30T10:40:00+08:00",
    publishedAt: PUBLISHED,
    testTool: "图上未写明检测工具（报告标注：Cloudflare 测速，灵动云节点）",
    testNetwork: NETWORK,
    clientApp: null,
    protocol: null,
    via: "新加坡出口",
    services: [
      ["Google", "tools"], ["YouTube", "streaming"], ["GitHub", "tools"], ["Cloudflare", "tools"],
      ["Claude", "ai"], ["ChatGPT", "ai"], ["WeChat", "social"], ["Spotify", "streaming"],
      ["TikTok", "social"], ["Twitch", "streaming"], ["Apple TV+", "streaming"], ["Apple Music", "streaming"],
      ["YouTube Music", "streaming"], ["Gemini", "ai"], ["Hugging Face", "ai"], ["Meta AI", "ai"], ["Perplexity", "ai"],
    ].map(([name, category]) => ({ name, category, reachable: true, latencyMs: null })),
    evidence: [{ type: "screenshot", path: null, note: "灵动云提供的汇总图（重新排版），原始截图未提供" }],
    notes:
      "只代表这一次、经新加坡出口能否连通，不代表每个节点、每个时段、每个账号都可用，也不等于能使用付费功能。图上没有逐项延迟。同一张图里的宽带速度读数与品牌方评价没有收录。",
    status: "published",
  },
];

let added = 0;
for (const r of records) {
  if (tests.some((t) => t.id === r.id)) {
    console.log(`· ${r.id} 已存在，跳过`);
    continue;
  }
  tests.push(r);
  added += 1;
  console.log(`✔ 新增 ${r.id}`);
}
if (added) fs.writeFileSync(file, `${JSON.stringify(tests, null, 2)}\n`, "utf8");
console.log(`完成：新增 ${added} 条。`);
