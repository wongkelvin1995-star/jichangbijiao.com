/**
 * 2026-12-01 梯子云（tiziyun）资料补充与推广链接更换（站长 2026-12-01 提供并确认）。
 *
 * 在 2026-12-01-tiziyun.mjs 之后运行；那个脚本会把品牌记录整条写回当时的值，不要在这之后重跑它。
 *
 * 补充的项目（都来自站长确认的品牌资料）：
 *  - 成立时间 2025；协议 VLESS（此前资料有 Shadowsocks 的说法，protocolNote 相应改写）。
 *  - 节点：录入 2026 年 11 月客户端记录里的 50 个（香港 13、台湾 10、日本 10、新加坡 10、美国 7）。
 *    品牌宣传的「60 个以上」只写进品牌自述的说明，不当作节点数量。
 *  - 设备数：不限设备 → 品牌级与全部套餐的 deviceLimit 记为 unlimited。
 *  - 限速：不限速 → 全部套餐的 speedLimitMbps 记为 unlimited。
 *  - 客户端：官方自研客户端支持 Windows、macOS、Android、iOS；提供通用订阅，
 *    可用于 Clash、Clash Verge、Shadowrocket、sing-box → subscriptionPolicy 记为 provided。
 *  - 购买链接换成新的推广链接（官网入口同样用它）；链接只写进数据，脚本不访问它。
 * 没有录的项目：
 *  - 优惠码 tzy888、2hy80、2hy85：资料标为历史优惠码，折扣与适用范围未确认，promo 仍为 null。
 *  - 资料里的「核心优势」「推荐理由」等宣传文案与关键词表，不写进数据。
 *  - 年付小包 60 GB 是每月刷新还是全年总量，资料仍写两种说法，套餐说明不变。
 * 不改动：套餐价格与流量、displayOrder、verifiedAt 之外的核实字段。
 *
 * 可重复运行：内容没有变化时不写文件。
 * 运行：node scripts/imports/2026-12-01-tiziyun-details.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-12-01";
const ID = "tiziyun";
const SOURCE_ID = "src-tiziyun-details-2026-12-01";
const PURCHASE_URL = "https://tiziy01.ladderaff.com/#/?code=LGBPYVFE";

const root = process.cwd();
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
function writeIfChanged(rel, value) {
  const full = path.join(root, rel);
  const next = `${JSON.stringify(value, null, 2)}\n`;
  if (fs.readFileSync(full, "utf8") === next) return false;
  fs.writeFileSync(full, next, "utf8");
  return true;
}

// ---------- 来源 ----------
const sources = read("data/sources.json");
if (!sources.some((s) => s.id === SOURCE_ID)) {
  sources.push({
    id: SOURCE_ID,
    type: "editorial",
    title: `梯子云品牌资料补充（${DATE}）`,
    url: null,
    capturedAt: DATE,
    note: "成立时间、协议、节点数量与地区分布、设备数、限速、客户端与订阅方式；购买链接更新。",
    evidencePath: null,
  });
}

// ---------- 品牌 ----------
const brands = read("data/brands.json");
const brand = brands.find((b) => b.id === ID);
if (!brand) {
  console.error(`✘ data/brands.json 里没有品牌 ${ID}`);
  process.exit(1);
}
Object.assign(brand, {
  summary:
    "按用量分档的机场：四档常规订阅月付 ¥25 起（125 GB），最高每月 1600 GB，另有 ¥89/年的年付小包（每月 60 GB）、三档不限时流量包与 ¥680/月的独享定制方案；各档分别标注基础中转、BGP 优化与 IEPL 专线，协议为 VLESS，节点在香港、台湾、日本、新加坡、美国共 50 个，不限设备。",
  officialUrl: PURCHASE_URL,
  purchaseUrl: PURCHASE_URL,
  purchaseLinkType: "affiliate",
  founded: "2025",
  protocols: ["VLESS"],
  protocolNote: "此前有套餐说明提到 Shadowsocks；品牌资料确认协议为 VLESS。",
  nodeCount: 50,
  nodeCountPlus: false,
  nodesByRegion: { HK: 13, TW: 10, JP: 10, SG: 10, US: 7 },
  deviceLimit: "unlimited",
  updatedAt: DATE,
});
brand.clients = {
  platforms: { windows: true, macos: true, android: true, ios: true },
  subscriptionFormats: ["Clash", "Clash Verge", "Shadowrocket", "sing-box"],
  subscriptionPolicy: "provided",
  note: "有官方自研客户端，支持 Windows、macOS、Android、iOS；同时提供通用订阅，可用于 Clash、Clash Verge、Shadowrocket、sing-box 等第三方客户端。",
};
brand.officialClaims = {
  ...brand.officialClaims,
  highlights: [
    "初阶套餐说明写全节点 1x 计费",
    "不限同时在线设备数",
    "宣传全程不限速",
    "顶阶套餐宣称有 SLA 连通性保障",
    "宣传 2 Gbps 以上独立带宽",
  ],
  speedPolicy: "品牌资料写不限速；常规订阅每月刷新流量，未用完不结转；初阶套餐说明写全节点 1x 计费，其他套餐没有逐档的倍率表",
  note: "以上为品牌与渠道资料中的说法，本站暂未实测。品牌宣传节点规模 60 个以上，本站录入的是 2026 年 11 月客户端记录里的 50 个；SLA 条款与独立带宽未见可核对的依据。",
};
if (!brand.sourceIds.includes(SOURCE_ID)) brand.sourceIds.push(SOURCE_ID);

// ---------- 套餐 ----------
const plans = read("data/plans.json");
let touched = 0;
for (const p of plans) {
  if (p.brandId !== ID) continue;
  const before = JSON.stringify(p);
  p.deviceLimit = "unlimited";
  p.speedLimitMbps = "unlimited";
  if (!p.sourceIds.includes(SOURCE_ID)) p.sourceIds.push(SOURCE_ID);
  if (JSON.stringify(p) !== before) {
    p.updatedAt = DATE;
    touched += 1;
  }
}

// ---------- 首页卡片 ----------
const cards = read("data/brand-cards.json");
const card = (Array.isArray(cards) ? cards : Object.values(cards)).find((c) => c.brandId === ID);
if (card) {
  card.usage = "有官方客户端（四个平台），也提供通用订阅，可用于 Clash、Shadowrocket 等";
  card.caution = "年付小包的 60 GB 有每月刷新与全年总量两种说法，购买前确认；未见退款政策";
}

const wrote = [
  writeIfChanged("data/sources.json", sources) && "sources",
  writeIfChanged("data/brands.json", brands) && "brands",
  writeIfChanged("data/plans.json", plans) && "plans",
  writeIfChanged("data/brand-cards.json", cards) && "brand-cards",
].filter(Boolean);
console.log(`完成：本次更新 ${touched} 个套餐；写入 ${wrote.length ? wrote.join("、") : "无（内容没有变化）"}。`);
