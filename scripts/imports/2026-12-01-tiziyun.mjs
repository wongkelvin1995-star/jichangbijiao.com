/**
 * 2026-12-01 梯子云（tiziyun）品牌资料导入并上线。
 *
 * 背景：梯子云 2026-11-16 起只有一条占位记录（draft、只有名称与推广链接，见 2026-11-16-brand-lineup.mjs）。
 * 站长 2026-12-01 确认资料已核实，要求上线，并给出新的购买链接。
 *
 * 录入口径（逐项对照品牌资料文档，文档里没有的不写，文档里互相矛盾的不选边）：
 *  - 资料写得确定的价格与流量录为已核实套餐：
 *      四档常规订阅 × 六个周期（月付、季付、半年付、年付、两年付、三年付，金额照资料的价格表）；
 *      天梯随行年付小包 ¥89/年、每月 60 GB（资料注明另有「全年共 60 GB」的说法，写进套餐说明）；
 *      三档不限时流量包（资料写明流量不过期，validityDays 为 "never"）；
 *      独享定制 ¥680/月、每月 500 GB（tier custom；资料注明另有 ¥650/月 的说法，写进套餐说明）。
 *  - 资料标为待核实或说法不一的字段留空（页面显示「暂无可核实数据」），说法本身写进说明或品牌自述：
 *      成立时间（2021 / 2023 / 2025 几种说法）→ founded 为 null；
 *      协议（Shadowsocks 与 VLESS 说法不一）→ protocols 为 null，说法写进 protocolNote；
 *      节点数量（50+ / 60 / 60+）→ nodeCount 为 null，说法写进品牌自述的说明；
 *      订阅链接政策（未确认是否向所有套餐发放）→ subscriptionPolicy 与 subscriptionFormats 都为 null
 *        （不能写成空数组：lib/format.ts 会把空数组读成「不提供订阅链接」）；
 *      设备上限：资料只写了初阶、高阶两档不限同时在线设备数，这两档录 unlimited，其余套餐与品牌级字段为 null；
 *      限速：资料里只有宣传表述，套餐的 speedLimitMbps 一律为 null，说法写进品牌自述；
 *      iOS：资料写入口指向 Nextin，发行者与版本未确认 → platforms.ios 为 null（页面显示「待核实」）。
 *  - 流媒体与 AI 工具只写进 officialClaims（品牌自述）。
 *  - 优惠码：资料里没有一个确认有效的，不录（promo 为 null）。
 *  - 测速：资料附带的那张图不采用（见 scripts/imports/raw/not-used-2026-11-13.json），不写任何实测记录。
 *  - 购买链接：换成站长 2026-12-01 给出的推广链接；官网入口与其他只有推广链接的品牌一样，直接用同一条推广链接
 *    （页面标注「官网入口（推广链接）」）。链接只写进数据，脚本不访问它。
 *  - displayOrder 不动（仍是 5）；createdAt 不动；没有图标，页面用站内已有的名称首字占位。
 *
 * 写入 data/brands.json（原位更新）、data/plans.json、data/sources.json、data/brand-cards.json。
 * 可重复运行：内容没有变化时不写文件，第二次运行与第一次的结果逐字节相同。
 *
 * 运行：node scripts/imports/2026-12-01-tiziyun.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-12-01";
const ID = "tiziyun";
const DATA_STATUS = "verified";
const MATERIAL_SOURCE_ID = `src-${ID}-material-${DATE}`;
const LINK_SOURCE_ID = `src-affiliate-links-${DATE}`;
/** 站长 2026-12-01 确认的推广链接 */
const PURCHASE_URL = "https://tizi2.lingdongaff.com/#/?code=NSTRhs22";
const CYCLES = ["monthly", "quarterly", "semiannual", "annual", "biennial", "triennial"];

const root = process.cwd();
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
/** 内容没有变化就不写文件，返回是否写了 */
function writeIfChanged(rel, value) {
  const full = path.join(root, rel);
  const next = `${JSON.stringify(value, null, 2)}\n`;
  if (fs.readFileSync(full, "utf8") === next) return false;
  fs.writeFileSync(full, next, "utf8");
  return true;
}

// ---------- 品牌 ----------
const BRAND = {
  id: ID,
  slug: ID,
  name: "梯子云",
  nameEn: "LadderCloud",
  aliases: ["LadderCloud", "TiZiYun"],
  status: "published",
  dataStatus: DATA_STATUS,
  summary:
    "按用量分档的机场：四档常规订阅月付 ¥25 起（125 GB），最高每月 1600 GB，另有 ¥89/年的年付小包（每月 60 GB）、三档不限时流量包与 ¥680/月的独享定制方案；各档分别标注基础中转、BGP 优化与 IEPL 专线，节点地区为香港、台湾、日本、新加坡、美国。",
  // 站长提供的入口是推广链接，页面标注“官网入口（推广链接）”
  officialUrl: PURCHASE_URL,
  purchaseUrl: PURCHASE_URL,
  purchaseLinkType: "affiliate",
  sponsored: false,
  displayOrder: 5,
  founded: null,
  protocols: null,
  protocolNote: "资料说法不一：部分套餐说明提到 Shadowsocks，另有资料记为 VLESS，不能确定全部节点用同一种协议；购买前向客服确认所购套餐的协议。",
  lineTypes: ["基础中转（初阶）", "BGP 三网入口优化 + 中转出口（中阶）", "IEPL 专线（高阶）", "企业级专线集群（顶阶）"],
  regions: ["HK", "TW", "JP", "SG", "US"],
  nodeCount: null,
  nodeCountPlus: false,
  nodesByRegion: null,
  deviceLimit: null,
  clients: {
    platforms: { windows: true, macos: true, android: true, ios: null },
    subscriptionFormats: null,
    subscriptionPolicy: null,
    note: "资料记载有 Windows、macOS、Android 自有客户端；iOS 入口指向 Nextin，发行者与版本未确认。是否向所有套餐发放可导入第三方客户端的订阅链接，资料未能确认，需向客服询问。",
  },
  support: {
    channels: ["在线客服", "工单"],
    responseNote: null,
    refundNote: "资料未见正式退款政策，以面板条款或客服的书面答复为准",
    trialNote: "资料未见免费试用说明",
  },
  paymentMethods: ["支付宝", "微信", "USDT"],
  paymentNote: "据渠道资料，以结算页显示为准",
  officialClaims: {
    positioning: "按价格和用量分档：四档常规订阅、年付小包、不限时流量包与独享定制方案",
    highlights: ["初阶套餐说明写全节点 1x 计费", "初阶、高阶套餐说明写不限同时在线设备数", "初阶、中阶套餐宣传全程不限速", "顶阶套餐宣称有 SLA 连通性保障", "宣传 2 Gbps 以上独立带宽"],
    audiences: ["新手与轻度上网的人", "需要备用连接的人", "日常看流媒体、用 AI 工具的人", "流量用得多的人", "需要独享 IP、预算较高的跨境业务用户"],
    streaming: ["Netflix", "YouTube", "Disney+", "TikTok", "Spotify"],
    ai: ["ChatGPT", "Claude", "Gemini"],
    speedPolicy: "初阶、中阶套餐宣传全程不限速；常规订阅每月刷新流量，未用完不结转；初阶套餐说明写全节点 1x 计费，其他套餐没有逐档的倍率表",
    note: "以上为品牌与渠道资料中的说法，本站暂未实测。节点数量有 50+、60、60+ 几种说法，本站未录入；SLA 条款与独立带宽未见可核对的依据。",
  },
  promo: null,
  assessments: null,
  sourceIds: [MATERIAL_SOURCE_ID, LINK_SOURCE_ID],
  verifiedAt: DATE,
  updatedAt: DATE,
};

// ---------- 套餐 ----------
const PERIOD_NOTE = "流量每月刷新，未用完不结转；季付及更长周期一次付清整个周期，流量仍按月刷新";
const TIERS = [
  { slug: "chujie", name: "初阶网络 · 基础视界", gb: 125, device: "unlimited", line: "基础中转", prices: { monthly: 25, quarterly: 71.25, semiannual: 135, annual: 255, biennial: 480, triennial: 675 } },
  { slug: "zhongjie", name: "中阶加速 · 极清多线", gb: 350, device: null, line: "BGP 优化 + 中转", prices: { monthly: 60, quarterly: 171, semiannual: 324, annual: 612, biennial: 1152, triennial: 1620 } },
  { slug: "gaojie", name: "高阶专线 · 全球智联", gb: 750, device: "unlimited", line: "IEPL 专线", prices: { monthly: 110, quarterly: 313.5, semiannual: 594, annual: 1122, biennial: 2112, triennial: 2970 } },
  { slug: "dingjie", name: "顶阶商业 · 全球骨干", gb: 1600, device: null, line: "企业级专线集群", prices: { monthly: 190, quarterly: 541.5, semiannual: 1026, annual: 1938, biennial: 3648, triennial: 5130 } },
];
const ANNUAL_LITE = {
  slug: "tianti",
  name: "天梯随行 · 年度保活方案",
  gb: 60,
  price: 89,
  note: "一次付清全年；面板套餐介绍记为每月 60 GB 自动刷新，另有资料写成全年共 60 GB，购买前在结算页确认；重置日期与是否限购资料未写明",
};
const ONE_TIME = [
  { slug: "pack-120", name: "云端买断 · 永不限时轻量包", gb: 120, price: 169 },
  { slug: "pack-350", name: "云端买断 · 永不限时标准包", gb: 350, price: 449 },
  { slug: "pack-700", name: "云端买断 · 永不限时精英包", gb: 700, price: 849 },
];
const CUSTOM = {
  slug: "dingzhi",
  name: "云端独享 · 私人定制专线",
  gb: 500,
  price: 680,
  note: "独享带宽、独享公网 IP（品牌描述），交付约 2–3 个工作日；另有资料列为 ¥650/月，购买前确认",
};

function planRecords() {
  const base = (slug, extra) => ({
    id: `${ID}-${slug}`,
    brandId: ID,
    currency: "CNY",
    dataStatus: DATA_STATUS,
    sourceIds: [MATERIAL_SOURCE_ID],
    verifiedAt: DATE,
    updatedAt: DATE,
    ...extra,
  });
  const out = [];
  for (const t of TIERS) {
    for (const cycle of CYCLES) {
      out.push(
        base(`${t.slug}-${cycle}`, {
          name: t.name,
          billingCycle: cycle,
          price: t.prices[cycle],
          trafficGB: t.gb,
          trafficPeriod: "monthly",
          deviceLimit: t.device,
          speedLimitMbps: null,
          validityDays: null,
          tier: "period",
          notes: `套餐标注线路：${t.line}；${PERIOD_NOTE}`,
        }),
      );
    }
  }
  out.push(
    base(`${ANNUAL_LITE.slug}-annual`, {
      name: ANNUAL_LITE.name,
      billingCycle: "annual",
      price: ANNUAL_LITE.price,
      trafficGB: ANNUAL_LITE.gb,
      trafficPeriod: "monthly",
      deviceLimit: null,
      speedLimitMbps: null,
      validityDays: null,
      tier: "annual_lite",
      notes: ANNUAL_LITE.note,
    }),
  );
  for (const o of ONE_TIME) {
    out.push(
      base(`${o.slug}-one-time`, {
        name: o.name,
        billingCycle: "one_time",
        price: o.price,
        trafficGB: o.gb,
        trafficPeriod: "total",
        deviceLimit: null,
        speedLimitMbps: null,
        validityDays: "never",
        tier: "one_time",
        notes: "流量不过期，用完为止；不按月刷新",
      }),
    );
  }
  out.push(
    base(`${CUSTOM.slug}-monthly`, {
      name: CUSTOM.name,
      billingCycle: "monthly",
      price: CUSTOM.price,
      trafficGB: CUSTOM.gb,
      trafficPeriod: "monthly",
      deviceLimit: null,
      speedLimitMbps: null,
      validityDays: null,
      tier: "custom",
      notes: CUSTOM.note,
    }),
  );
  return out;
}

// ---------- 来源 ----------
const SOURCES = [
  {
    id: MATERIAL_SOURCE_ID,
    type: "editorial",
    title: `梯子云品牌资料（${DATE} 核对）`,
    url: null,
    capturedAt: DATE,
    note: "品牌套餐、节点、客户端与客服资料。",
    evidencePath: null,
  },
  {
    id: LINK_SOURCE_ID,
    type: "editorial",
    title: `购买链接更新（${DATE}）`,
    url: null,
    capturedAt: DATE,
    note: "站长确认的推广链接，用作页面上的购买入口。",
    evidencePath: null,
  },
];

// ---------- 品牌卡四行说明（只写资料里有的事实） ----------
const CARD = {
  brandId: ID,
  line: "按档位标注：基础中转、BGP 优化、IEPL 专线",
  advantage: "套餐形态多：四档常规订阅月付 ¥25 起，另有年付小包与不限时流量包",
  usage: "有 Windows、macOS、Android 客户端；能否导入第三方客户端需问客服",
  caution: "协议、节点数量与多数档位的设备上限资料未写明；未见退款政策",
};
/** 品牌卡按收录顺序排列，梯子云（第 5 位）放在这个品牌后面 */
const CARD_AFTER = "feimaoyun";

// ---------- 写入 ----------
const sources = read("data/sources.json");
for (const s of SOURCES) {
  const i = sources.findIndex((x) => x.id === s.id);
  if (i === -1) sources.push(s);
  else sources[i] = s;
}
const sourcesWritten = writeIfChanged("data/sources.json", sources);

const brands = read("data/brands.json");
const brandIndex = brands.findIndex((b) => b.id === ID);
if (brandIndex === -1) {
  console.error(`✘ data/brands.json 里没有品牌 ${ID}（占位记录由 2026-11-16-brand-lineup.mjs 建立）`);
  process.exit(1);
}
const previous = brands[brandIndex];
// createdAt 沿用占位记录的日期；字段顺序与第二批品牌一致
const { verifiedAt, updatedAt, ...rest } = BRAND;
brands[brandIndex] = { ...rest, verifiedAt, createdAt: previous.createdAt, updatedAt };
const brandsWritten = writeIfChanged("data/brands.json", brands);

const newPlans = planRecords();
const plans = read("data/plans.json").filter((p) => p.brandId !== ID);
plans.push(...newPlans);
const plansWritten = writeIfChanged("data/plans.json", plans);

const cards = read("data/brand-cards.json");
const cardIndex = cards.findIndex((c) => c.brandId === ID);
if (cardIndex !== -1) cards[cardIndex] = CARD;
else {
  const after = cards.findIndex((c) => c.brandId === CARD_AFTER);
  cards.splice(after === -1 ? cards.length : after + 1, 0, CARD);
}
const cardsWritten = writeIfChanged("data/brand-cards.json", cards);

const mark = (written) => (written ? "✔ 已写入" : "· 无变化");
console.log(`${mark(brandsWritten)} data/brands.json：梯子云 ${previous.status} → published（${DATA_STATUS}，displayOrder ${BRAND.displayOrder}）`);
console.log(`${mark(plansWritten)} data/plans.json：梯子云套餐 ${newPlans.length} 条（总 ${plans.length} 条）`);
console.log(`${mark(sourcesWritten)} data/sources.json：${SOURCES.map((s) => s.id).join("、")}`);
console.log(`${mark(cardsWritten)} data/brand-cards.json：品牌卡说明`);
console.log("接着跑 node scripts/brand-factsheet.mjs tiziyun 与 npm run validate。");
