/**
 * 2026-11-12 第二批补充资料：站长针对缺口逐项补充的官网、成立时间、协议、支付方式、客户端平台、
 * 退款/试用说明、优惠码适用范围等。来源：站长在对话中提供（2026-11-12）。
 *
 * 官网字段：站长提供的“官网”均为带推广码的入口链接，原样录入并在页面标注“推广链接”。
 *
 * 运行：node scripts/imports/2026-11-12-supplement.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-12";
const brandsPath = path.join(process.cwd(), "data", "brands.json");
const brands = JSON.parse(fs.readFileSync(brandsPath, "utf8"));
const byId = Object.fromEntries(brands.map((b) => [b.id, b]));

const ALL_FOUR = { windows: true, macos: true, android: true, ios: true };

const patches = {
  lingdongyun: (b) => {
    b.officialUrl = b.purchaseUrl;
    b.founded = "2026-07";
    b.protocols = ["Shadowsocks"];
    b.paymentMethods = ["支付宝", "微信（付款 ¥500 及以上需联系客服开通）", "加密货币（付款 ¥500 及以上需联系客服开通）"];
    b.clients.platforms = { ...ALL_FOUR };
    b.clients.note = "官方客户端支持 Windows、macOS、Android、iOS，账号登录即可连接；符合条件的高流量套餐可向客服领取订阅链接，用于兼容的第三方客户端（Clash、Mihomo 等）。";
  },
  "muguang-jiasu": (b) => {
    b.officialUrl = b.purchaseUrl;
    b.founded = "2026-06";
    b.protocols = ["VLESS"];
    b.paymentMethods = ["支付宝", "微信", "加密货币（USDT）"];
  },
  breezenet: (b) => {
    b.officialUrl = b.purchaseUrl;
    b.founded = "2023";
    b.protocols = ["VLESS"];
    b.paymentMethods = ["支付宝", "微信", "加密货币（USDT）"];
    b.support.refundNote = "不支持退款";
  },
  feimaoyun: (b) => {
    b.officialUrl = b.purchaseUrl;
    b.founded = "2023";
    b.protocols = ["Shadowsocks", "VLESS"];
    b.paymentMethods = ["支付宝", "微信", "USDT"];
    b.clients.platforms = { ...ALL_FOUR };
    b.clients.note = "官方客户端支持 Windows、macOS、Android、iOS；支持导入 Clash、小火箭等第三方客户端，但官方不推荐使用订阅链接。";
  },
  dalaoyun: (b) => {
    b.officialUrl = b.purchaseUrl;
    b.nodeCount = 59;
    b.summary = b.summary.replace("共 60 个节点", "共 59 个节点");
    b.support.refundNote = "需联系客服申请退款";
    b.promo.appliesTo = "所有套餐";
    b.promo.note = "在结算页优惠码栏填写，实付金额以结算页显示为准";
  },
  wavenet: (b) => {
    b.purchaseUrl = "https://varnexa.wavenetaff.com/#/?code=Thua5OyI";
    b.officialUrl = b.purchaseUrl;
    b.founded = "2026-07";
    b.nodeCount = 60;
    b.clients.platforms = { ...ALL_FOUR };
    b.clients.note = "官方客户端支持 Windows、macOS、Android、iOS，按页面指引一键登录；暂不支持订阅链接。";
    b.paymentMethods = ["支付宝", "微信", "USDT"];
    b.support.refundNote = "需联系客服";
    b.support.trialNote = "需联系客服";
    b.officialClaims.speedPolicy = "全节点 1x 倍率（是否限速资料未说明）";
    b.officialClaims.note = "以上为品牌提供资料中的自述，可用性以实测为准；节点数品牌标注为 60+，按 60 录入";
  },
  flyv: (b) => {
    b.founded = "2026";
    b.protocols = ["Shadowsocks"];
    b.paymentMethods = ["支付宝", "微信", "USDT"];
    b.support.refundNote = "需联系客服";
    b.support.trialNote = "需联系客服";
    b.officialClaims.speedPolicy = "所有套餐不限速（官网套餐页标注）；常规会员套餐全节点 1x 倍率；流量每月重置不结转，月内用完可购买同档重置包（价格等于月付价）";
  },
  yinxingren: (b) => {
    b.officialUrl = b.purchaseUrl;
    b.founded = "2026";
    b.protocols = ["VLESS（常配合 TLS / REALITY）"];
    b.paymentMethods = ["支付宝", "微信", "USDT"];
    b.support.channels = ["24 小时客服专线"];
    b.support.responseNote = "24 小时服务";
    b.promo.discount = "8 折";
    b.promo.appliesTo = "除一次性小流量包外的所有套餐";
    b.promo.excludes = "小流量包（一次性）";
    b.promo.note = "在结算页优惠码栏填写，实付金额以结算页显示为准";
    b.officialClaims.note = "以上为品牌提供资料中的自述；品牌自身声明速度、稳定性与流媒体/AI 可用性不作持续保证；马来西亚节点数量需通过工单向官方询问，暂未录入";
  },
};

let n = 0;
for (const [id, patch] of Object.entries(patches)) {
  const b = byId[id];
  if (!b) throw new Error(`品牌不存在：${id}`);
  patch(b);
  b.updatedAt = DATE;
  n++;
}
fs.writeFileSync(brandsPath, `${JSON.stringify(brands, null, 2)}\n`, "utf8");
console.log(`已应用 ${n} 个品牌的补充资料`);

// 来源记录：在各品牌资料来源上追加第二批说明
const sourcesPath = path.join(process.cwd(), "data", "sources.json");
const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
for (const s of sources) {
  if (/-material-2026-11-12$/.test(s.id) && !/第二批补充/.test(s.note)) {
    s.note += ` ${DATE} 第二批补充：站长补充了官网入口、成立时间、协议、支付方式、客户端平台、退款/试用说明等。`;
  }
}
if (!sources.some((s) => s.id === "src-flyv-pricing-screenshots-2026-11-12")) {
  sources.push({
    id: "src-flyv-pricing-screenshots-2026-11-12",
    type: "screenshot",
    title: "FLYV 官网套餐页截图（11 张，站长提供，2026-11-12）",
    url: null,
    capturedAt: DATE,
    note: "截图显示入门/进阶/高端/商业四档的月付、季付、半年付、年付价格，年付标准轻量版、三款一次性流量包与独享黄金专线；所有套餐标注“不限速”“设备限制 不限”。截图文件未存入仓库。",
    evidencePath: null,
  });
}
fs.writeFileSync(sourcesPath, `${JSON.stringify(sources, null, 2)}\n`, "utf8");
console.log("来源记录已更新");
