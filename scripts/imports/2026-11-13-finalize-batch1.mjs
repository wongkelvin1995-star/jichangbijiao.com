/**
 * 2026-11-13：第一批 8 个品牌的收尾整理（站长要求不必把“核对人与日期”写得太夸张）。
 *  - 品牌简介去掉“资料来自…站长已于…核对确认”的尾句（页面已有核实状态与核实时间）
 *  - 来源记录的标题与说明改为简短表述
 *  - 订阅链接政策按资料原文标注（不推荐 / 不提供 / 需向客服申请），纠正“不推荐”被显示成“不提供”的问题
 *  - 浪网节点数按官方口径显示为 60+
 *
 * 可重复运行。运行：node scripts/imports/2026-11-13-finalize-batch1.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SUBSCRIPTION = {
  // 灵动云：符合条件的高流量套餐可向客服领取订阅链接
  lingdongyun: { policy: "on_request", formats: ["Clash", "Mihomo"] },
  // 暮光加速：不推荐使用订阅链接，不推荐导入第三方客户端
  "muguang-jiasu": { policy: "not_recommended", formats: [] },
  // 微风网络：2026 年 10 月起新订单只能使用官方客户端
  breezenet: { policy: "not_provided", formats: [] },
  // 飞猫云：不推荐使用订阅链接，但支持导入 Clash、小火箭
  feimaoyun: { policy: "not_recommended", formats: ["Clash", "Shadowrocket"] },
  // 大佬云：不推荐使用订阅链接，可导入 Clash
  dalaoyun: { policy: "not_recommended", formats: ["Clash"] },
  // 浪网：暂不支持订阅
  wavenet: { policy: "not_provided", formats: [] },
  // FLYV：不对外发放订阅链接
  flyv: { policy: "not_provided", formats: [] },
  // 隐形人：不推荐使用订阅链接；品牌特色中列有“支持主流第三方客户端”
  yinxingren: { policy: "not_recommended", formats: ["Clash", "Shadowrocket"] },
};

// 飞猫云客户支持：站长 2026-11-13 提交，并确认为实际情况
const SUPPORT = {
  feimaoyun: { channels: ["在线客服", "工单"], responseNote: "7×24 小时", refundNote: "需联系客服", trialNote: "无免费试用" },
};

// 展示顺序（平台收录顺序）：站长 2026-11-13 指定。第 5 位留空；第二批品牌为 10–20（见 2026-11-13-brand-batch2.mjs）。
const ORDER = {
  lingdongyun: 1,
  "muguang-jiasu": 2,
  breezenet: 3,
  feimaoyun: 4,
  dalaoyun: 6,
  wavenet: 7,
  flyv: 8,
  yinxingren: 9,
};

// 2026-11-13 曾把暮光加速“流媒体与 AI 服务可用性”卡片上的服务名称并入品牌自述；
// 同日核对发现同一组图里的测速图并非暮光的数据，这组卡片不再作为依据，这里把并入的内容撤回。
// 品牌自述只保留品牌资料文档里的内容。
const CLAIMS_WITHDRAWN = {
  "muguang-jiasu": { streaming: ["YouTube Premium", "TikTok", "Spotify"], ai: ["Gemini（部分节点）"], updatedAt: "2026-11-12" },
};

const root = process.cwd();

const brandsPath = path.join(root, "data", "brands.json");
const brands = JSON.parse(fs.readFileSync(brandsPath, "utf8"));
let touched = 0;
for (const b of brands) {
  const sub = SUBSCRIPTION[b.id];
  if (!sub) continue;
  b.summary = b.summary.replace(/资料来自[^。]*。\s*$/, "").trim();
  if (b.clients) {
    b.clients.subscriptionPolicy = sub.policy;
    b.clients.subscriptionFormats = sub.formats;
  }
  if (SUPPORT[b.id]) b.support = SUPPORT[b.id];
  if (ORDER[b.id]) b.displayOrder = ORDER[b.id];
  const withdrawn = CLAIMS_WITHDRAWN[b.id];
  if (withdrawn && b.officialClaims) {
    b.officialClaims.streaming = (b.officialClaims.streaming ?? []).filter((s) => !withdrawn.streaming.includes(s));
    b.officialClaims.ai = (b.officialClaims.ai ?? []).filter((s) => !withdrawn.ai.includes(s));
    b.updatedAt = withdrawn.updatedAt;
  }
  if (b.id === "wavenet") {
    b.nodeCountPlus = true;
    if (b.officialClaims) b.officialClaims.note = "以上为品牌提供资料中的自述，可用性以实测为准";
  }
  touched++;
}
fs.writeFileSync(brandsPath, `${JSON.stringify(brands, null, 2)}\n`, "utf8");
console.log(`已整理 ${touched} 个第一批品牌`);

const nameById = Object.fromEntries(brands.map((b) => [b.id, b.name]));
const sourcesPath = path.join(root, "data", "sources.json");
const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
let touchedSources = 0;
for (const s of sources) {
  const m = /^src-(.+)-material-2026-11-12$/.exec(s.id);
  if (m) {
    s.title = `${nameById[m[1]] ?? m[1]}品牌资料（2026-11-12 核对）`;
    s.note = "品牌套餐、节点、客户端与客服资料。";
    touchedSources++;
  } else if (s.id === "src-flyv-pricing-screenshots-2026-11-12") {
    s.title = "FLYV 官网套餐页价格（2026-11-12）";
    s.note = "四档套餐的月付、季付、半年付、年付价格。";
    touchedSources++;
  }
}
fs.writeFileSync(sourcesPath, `${JSON.stringify(sources, null, 2)}\n`, "utf8");
console.log(`已简化 ${touchedSources} 条来源记录`);
