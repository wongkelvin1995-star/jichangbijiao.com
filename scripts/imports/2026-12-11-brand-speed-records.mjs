/**
 * 2026-12-11 品牌方测速汇总图的检测记录（站长 2026-12-11 提供，品牌方提供 · 本站未复测）。
 *
 * 来源：站长转交的 7 张汇总图（品牌方按原套餐测试截图重新整理，不是原始截图）。展示用的图片由
 * 2026-12-11-brand-speed-images.mjs 加工后放在 public/evidence/field-tests/，这里只录数字与说明。
 *
 * 新增 6 条：
 *  - 暮光加速、隐形人、飞猫云、梯子云、FLYV 各一条「节点延迟汇总」（region_latency）：图上只有各地区的节点数、平均 / 最低 / 最高延迟、
 *    超时节点和少数举例节点，没有逐节点读数，照录，不推算。
 *    测试日期：站长说明「都在 11 月 29 日到 12 月 5 日之间」，没有具体哪一天，testedAt 写范围的第一天、testedDateTo 写最后一天，
 *    页面写成「2026-11-29 至 12-05 之间」；时段按图上写的一小时（testedAt 的时刻到 testedTimeTo）。
 *  - 灵动云一条「测速网站测试」（speed_test，Cloudflare Speed Test 四个服务器）：站长 12-01 说明灵动云的测试都在 11-30，
 *    测试网络按当时填报的广东广州电信家庭宽带；图上每个服务器的测试时刻照录。
 * 更新 1 条：ft-lingdongyun-node-latency-2026-11-29。站长 2026-12-11 确认测试时段是 2026-11-29 20:00–21:00（原来只有日期），
 *   补上时刻与时段，并挂上汇总图。逐节点读数不变。
 *
 * 不收录：图上的「时段使用匹配 & 适合购买人群建议」、星级评分和「综合最优」这类标签（品牌方的评价）；
 *   「自动选择」「故障转移」「DIRECT」三项读数（不是节点）；隐形人、飞猫云图上的「协议：VLESS」只记在记录里，不改品牌档案。
 * 梯子云图上的节点分布（香港 20、台湾 10、美国 10、新加坡 8、日本 1）与品牌档案不同，记录里注明。品牌档案 2026-12-11 起按站长
 *   2026-12-09 的资料（共 60 个，见 2026-12-11-brand-database.mjs），此前是 2026-12-01 的 50 个。
 *
 * 可重复运行：按 id 写入，内容相同时不改文件。
 * 运行：node scripts/imports/2026-12-11-brand-speed-records.mjs（先运行 2026-12-11-brand-speed-images.mjs 生成图片）
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const sharp = createRequire(path.join(root, "package.json"))("sharp");
const file = path.join(root, "data", "field-tests.json");
const raw = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
const tests = JSON.parse(raw);

const PUBLISHED = "2026-12-11";
const RANGE = { from: "2026-11-29", to: "2026-12-05" };
const NETWORK_CN = "中国大陆家庭宽带（具体地区、运营商与带宽未提供），品牌方填报";
const TOOL = "客户端节点延迟测试（图上未写明工具名称）";
const IMAGE_NOTE =
  "品牌方提供的汇总图，按原套餐的测试截图重新整理，不是原始截图。本站裁去了图上的「时段使用匹配与适合购买人群建议」（品牌方的评价），并去掉了图上的外站标识；测量数字与图上的说明未改动。";
const COMMON_NOTE = "延迟为客户端测试读数，不等于下载速度、长期在线率或真实跨境往返延迟；平均延迟只统计有读数的节点。图上另有自动选择、故障转移与 DIRECT 三项读数，不是节点，没有收录。";

async function evidence(file, note = IMAGE_NOTE) {
  const p = `/evidence/field-tests/${file}`;
  const meta = await sharp(path.join(root, "public", p)).metadata();
  return [{ type: "screenshot", path: p, note, width: meta.width, height: meta.height }];
}

const row = (region, nodes, responded, avgMs, minMs, maxMs) => ({ region, nodes, responded, avgMs, minMs, maxMs });
const node = (region, name, latencyMs) => ({ region, name, latencyMs });

/** 五家品牌的地区延迟汇总：日期只知道范围，时段照图 */
function regionLatency({ brandId, hour, hourTo, regions, timeoutNodes, sampleNodes, protocol = null, extraNote = "" }) {
  return {
    id: `ft-${brandId}-region-latency-2026-11-29-12-05`,
    brandId,
    kind: "region_latency",
    conductedBy: "brand",
    testedAt: `${RANGE.from}T${hour}:00+08:00`,
    testedDateTo: RANGE.to,
    testedTimeTo: hourTo,
    publishedAt: PUBLISHED,
    testTool: TOOL,
    testNetwork: NETWORK_CN,
    clientApp: null,
    protocol,
    regions,
    timeoutNodes,
    ...(sampleNodes ? { sampleNodes } : {}),
    notes: `图上写明测试时段为北京时间 ${hour}–${hourTo}；测试日期品牌方只说明在 ${RANGE.from} 至 ${RANGE.to} 之间。${COMMON_NOTE}${extraNote}`,
    status: "published",
  };
}

const records = [
  {
    ...regionLatency({
      brandId: "muguang-jiasu",
      hour: "01:00",
      hourTo: "02:00",
      regions: [row("JP", 10, 10, 44.5, 42, 50), row("TW", 10, 10, 61.2, 59, 63), row("HK", 20, 20, 70.8, 68, 87), row("SG", 10, 10, 80.4, 77, 85), row("US", 10, 10, 103.1, 97, 110)],
      timeoutNodes: [],
      sampleNodes: [
        node("JP", "日本01", 42), node("JP", "日本06", 42), node("JP", "日本08", 42), node("JP", "日本09", 42),
        node("JP", "日本04", 45), node("JP", "日本05", 45), node("JP", "日本07", 45), node("JP", "日本02", 46),
        node("US", "美国03", 110), node("US", "美国07", 107), node("US", "美国10", 105), node("US", "美国04", 104), node("US", "美国08", 104),
      ],
    }),
    evidence: await evidence("muguang-jiasu-region-latency-2026-11-29-12-05.webp"),
  },
  {
    ...regionLatency({
      brandId: "yinxingren",
      hour: "07:00",
      hourTo: "08:00",
      regions: [row("JP", 10, 8, 54.1, 53, 55), row("HK", 20, 20, 66.0, 65, 68), row("TW", 10, 10, 70.1, 67, 78), row("SG", 10, 9, 73.4, 72, 75), row("US", 10, 10, 110.6, 109, 114)],
      timeoutNodes: ["日本04", "日本05", "新加坡08"],
      protocol: "VLESS（图上标注）",
      extraNote: "图上注明：节点名称带 IEPL 字样不代表线路经过独立核验。",
    }),
    evidence: await evidence("yinxingren-region-latency-2026-11-29-12-05.webp"),
  },
  {
    ...regionLatency({
      brandId: "feimaoyun",
      hour: "11:00",
      hourTo: "12:00",
      regions: [row("JP", 5, 4, 44.0, 43, 46), row("TW", 3, 3, 57.3, 57, 58), row("HK", 1, 1, 70.0, 70, 70), row("SG", 5, 5, 79.6, 77, 81), row("US", 5, 5, 99.8, 98, 102)],
      timeoutNodes: ["日本高级-IEPL03"],
      protocol: "VLESS（图上标注）",
      extraNote: "图上注明：节点名称带 IEPL 字样不代表线路经过独立核验。",
    }),
    evidence: await evidence("feimaoyun-region-latency-2026-11-29-12-05.webp"),
  },
  {
    ...regionLatency({
      brandId: "tiziyun",
      hour: "14:00",
      hourTo: "15:00",
      regions: [row("TW", 10, 10, 60.1, 57, 66), row("SG", 8, 8, 78.9, 75, 82), row("HK", 20, 20, 84.8, 68, 207), row("US", 10, 10, 100.0, 97, 105), row("JP", 1, 0, null, null, null)],
      timeoutNodes: ["日本01"],
      sampleNodes: [
        node("TW", "台湾09", 57), node("TW", "台湾01", 58), node("TW", "台湾08", 58), node("TW", "台湾04", 59), node("TW", "台湾05", 59), node("TW", "台湾07", 59),
        node("HK", "香港04", 203), node("HK", "香港20", 207),
      ],
      extraNote:
        "图上只统计截图里名称与结果都能识别的 49 个节点（未展示的新加坡01、06 不计入）。这个分布与品牌档案的节点资料（2026-12-09，共 60 个：香港 20，台湾、日本、新加坡、美国各 10）不同，以客户端实际显示为准。",
    }),
    evidence: await evidence("tiziyun-region-latency-2026-11-29-12-05.webp"),
  },
  {
    ...regionLatency({
      brandId: "flyv",
      hour: "17:00",
      hourTo: "18:00",
      regions: [row("SG", 10, 10, 11.3, 9, 15), row("HK", 20, 20, 25.4, 23, 34), row("TW", 10, 10, 35.3, 31, 38), row("JP", 10, 10, 46.8, 45, 52), row("US", 10, 9, 99.7, 97, 104)],
      timeoutNodes: ["美国04"],
      sampleNodes: [
        node("SG", "新加坡07", 9), node("SG", "新加坡08", 9), node("SG", "新加坡04", 10), node("SG", "新加坡09", 10), node("SG", "新加坡03", 11), node("SG", "新加坡05", 11),
        node("US", "美国05", 104), node("US", "美国08", 103), node("US", "美国09", 101), node("US", "美国06", 100), node("US", "美国07", 99),
      ],
    }),
    evidence: await evidence("flyv-region-latency-2026-11-29-12-05.webp"),
  },
  {
    id: "ft-lingdongyun-speed-test-2026-11-30",
    brandId: "lingdongyun",
    kind: "speed_test",
    conductedBy: "brand",
    testedAt: "2026-11-30T01:08:44+08:00",
    testedTimeTo: "01:15",
    publishedAt: PUBLISHED,
    testTool: "Cloudflare Speed Test",
    testNetwork: "广东广州，中国电信家庭宽带（光纤），品牌方填报",
    clientApp: null,
    protocol: null,
    servers: [
      { region: "SG", location: "Singapore", testedAt: "2026-11-30T01:08:44+08:00", downloadMbps: 104, uploadMbps: 50.9, latencyMs: 23.2, jitterMs: 3.84, lossPct: 0 },
      { region: "JP", location: "Tokyo", testedAt: "2026-11-30T01:10:56+08:00", downloadMbps: 81.4, uploadMbps: 43.4, latencyMs: 96, jitterMs: 11.8, lossPct: 0 },
      { region: "US", location: "Salt Lake City", testedAt: "2026-11-30T01:13:24+08:00", downloadMbps: 57.5, uploadMbps: 47.5, latencyMs: 203, jitterMs: 8.94, lossPct: 0 },
      { region: "HK", location: "Hong Kong", testedAt: "2026-11-30T01:15:25+08:00", downloadMbps: 94.7, uploadMbps: 50.4, latencyMs: 54.8, jitterMs: 6.58, lossPct: null },
    ],
    evidence: await evidence(
      "lingdongyun-speed-test-2026-11-30.webp",
      "品牌方提供的 Cloudflare Speed Test 汇总图（重新排版，不是原始截图）。本站遮去了图上的星级评分与「综合最优」「亚太稳定」「高速近节点」「极速响应」等评价标签；测量数字未改动。",
    ),
    notes:
      "下载与上传是测速网站给出的第 90 百分位读数，连接方式 IPv4；香港节点的丢包率没有测出。读数受测试者宽带上限与测试时刻影响，只代表这一次。测试日期与测试网络按灵动云 2026-12-01 的填报；同一天的另一张宽带测速图测试条件不同，没有收录。",
    status: "published",
  },
];

// 灵动云延迟记录：补上站长 2026-12-11 确认的时段，挂上汇总图（逐节点读数不变）
const LD_ID = "ft-lingdongyun-node-latency-2026-11-29";
const ld = tests.find((t) => t.id === LD_ID);
if (!ld) throw new Error(`data/field-tests.json 里没有 ${LD_ID}`);
ld.testedAt = "2026-11-29T20:00:00+08:00";
ld.testedTimeTo = "21:00";
ld.notes =
  "图上注明：已去除重复截图、自动选择、故障转移和 DIRECT，只统计可读延迟的实际节点。客户端延迟不等于下载速度、长期可用率或真实跨境往返延迟；测试方法与环境本站没有独立核实。测试时段北京时间 20:00–21:00 由站长 2026-12-11 确认（最初转交的图只写了日期）。";
ld.evidence = await evidence(
  "lingdongyun-node-latency-2026-11-29.webp",
  "灵动云提供的汇总图（按官方客户端截图重新排版，不是原始截图）。本站裁去了图上的「时段使用匹配与适合购买人群建议」（品牌方的评价），并去掉了图上的外站标识；测量数字未改动。",
);

let added = 0;
let replaced = 0;
for (const r of records) {
  const i = tests.findIndex((t) => t.id === r.id);
  if (i >= 0) {
    tests[i] = r;
    replaced += 1;
  } else {
    tests.push(r);
    added += 1;
  }
}
const next = `${JSON.stringify(tests, null, 2)}\n`;
if (next !== raw) fs.writeFileSync(file, next, "utf8");
console.log(`完成：新增 ${added} 条，按 id 覆盖 ${replaced} 条；灵动云延迟记录已补时段与图片；${next !== raw ? "已写入" : "内容没有变化"}。`);
