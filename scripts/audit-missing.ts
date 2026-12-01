/**
 * 列出每个品牌在页面上仍会显示“暂无可核实数据”（或资料未列明）的字段。
 * 逻辑与品牌页 / 比较工具的空值判断保持一致，便于对照补充资料。
 *
 *   npm run audit:missing            # 全部真实品牌
 *   npm run audit:missing -- flyv    # 只看某个品牌
 */
import fs from "node:fs";
import path from "node:path";

import { subscriptionLabel } from "../lib/format";
import type { Brand, Plan, SpeedTest } from "../lib/types";

const root = process.cwd();
const read = <T,>(rel: string): T[] => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")) as T[];

const brands = read<Brand>("data/brands.json").filter((b) => b.status === "published");
const plans = read<Plan>("data/plans.json");
const tests = read<SpeedTest>("data/speedtests.json");
const only = process.argv[2];

interface Gap {
  field: string;
  where: string;
  detail?: string;
}

function auditBrand(b: Brand): Gap[] {
  const gaps: Gap[] = [];
  const bp = plans.filter((p) => p.brandId === b.id);
  const published = tests.filter((t) => t.brandId === b.id && t.status === "published");
  const drafts = tests.filter((t) => t.brandId === b.id && t.status === "draft");

  if (!b.officialUrl) gaps.push({ field: "官网", where: "品牌页 · 基本资料" });
  if (!b.founded) gaps.push({ field: "成立时间", where: "品牌页 · 基本资料" });
  if (!b.protocols?.length) gaps.push({ field: "协议", where: "品牌页 · 基本资料" });
  if (!b.lineTypes?.length) gaps.push({ field: "线路类型", where: "品牌页 · 基本资料 / 比较工具" });
  if (!b.regions?.length) gaps.push({ field: "节点地区", where: "品牌页 / 筛选 / 比较工具" });
  if (b.nodeCount === null || b.nodeCount === undefined) gaps.push({ field: "节点数量", where: "品牌页 · 基本资料 / 比较工具" });
  if (!b.nodesByRegion) gaps.push({ field: "各地区节点数", where: "品牌页 · 节点地区（不显示“暂无”，仅缺少明细）" });
  if (b.deviceLimit === null || b.deviceLimit === undefined) gaps.push({ field: "设备限制", where: "品牌页 / 筛选 / 比较工具" });

  const platforms = b.clients?.platforms ?? null;
  const known = platforms ? Object.entries(platforms).filter(([, v]) => v === true || v === false) : [];
  const pendingPlatforms = platforms ? Object.entries(platforms).filter(([, v]) => v === null).map(([k]) => k) : [];
  if (!platforms || known.length === 0) gaps.push({ field: "客户端兼容性（支持的操作系统）", where: "品牌页 / 筛选 / 比较工具" });
  else {
    const missing = ["windows", "macos", "ios", "android"].filter((k) => !(k in platforms));
    if (missing.length) gaps.push({ field: "客户端兼容性", where: "品牌页", detail: `未说明：${missing.join("、")}` });
  }
  if (pendingPlatforms.length) gaps.push({ field: "客户端兼容性", where: "品牌页", detail: `标注待核实：${pendingPlatforms.join("、")}` });
  if (subscriptionLabel(b.clients) === null) gaps.push({ field: "订阅链接政策 / 第三方客户端", where: "品牌页 / 比较工具" });

  if (!b.support) gaps.push({ field: "客户支持（渠道、时间、退款、试用）", where: "品牌页 / 比较工具" });
  else {
    if (!b.support.channels.length) gaps.push({ field: "客服渠道", where: "品牌页 · 客户支持", detail: "显示“客服渠道资料未列明”" });
    if (!b.support.responseNote) gaps.push({ field: "客服时间 / 响应", where: "品牌页 · 客户支持（不显示“暂无”，仅缺少）" });
    if (!b.support.refundNote) gaps.push({ field: "退款政策", where: "品牌页 · 客户支持（不显示“暂无”，仅缺少）" });
    if (!b.support.trialNote) gaps.push({ field: "试用说明", where: "品牌页 · 客户支持（不显示“暂无”，仅缺少）" });
  }
  if (!b.paymentMethods?.length) gaps.push({ field: "支付方式", where: "品牌页 · 基本资料" });

  if (!b.promo) gaps.push({ field: "优惠码", where: "品牌页 · 推广信息" });
  else {
    if (!b.promo.discount) gaps.push({ field: "优惠码折扣幅度", where: "品牌页 · 推广信息", detail: `优惠码 ${b.promo.code}` });
    if (!b.promo.appliesTo) gaps.push({ field: "优惠码适用套餐", where: "品牌页 · 推广信息", detail: `优惠码 ${b.promo.code}` });
  }

  // 套餐层面
  if (!bp.length) gaps.push({ field: "套餐与价格", where: "价格表 / 比较工具" });
  const noDevice = bp.filter((p) => p.deviceLimit === null || p.deviceLimit === undefined);
  if (noDevice.length) gaps.push({ field: "套餐设备限制", where: "价格表 · 设备列", detail: noDevice.map((p) => p.name).join("、") });
  const noSpeed = bp.filter((p) => p.speedLimitMbps === null || p.speedLimitMbps === undefined);
  if (noSpeed.length === bp.length && bp.length) gaps.push({ field: "限速说明（所有套餐）", where: "套餐 notes / 品牌自述" });
  const cycles = new Set(bp.filter((p) => (p.tier ?? "period") === "period").map((p) => p.billingCycle));
  const expected = ["quarterly", "semiannual", "annual"] as const;
  const missingCycles = expected.filter((c) => !cycles.has(c));
  if (missingCycles.length) gaps.push({ field: "周期套餐价格", where: "价格表", detail: `缺少精确价格的周期：${missingCycles.join("、")}` });

  // 测速与评估
  if (!published.length) gaps.push({ field: "测速数据 / 晚高峰表现", where: "品牌页 · 测速 / 比较工具 / 首页测速专区", detail: drafts.length ? `${drafts.length} 条草稿待补字段（工具、客户端、丢包率、凭证）` : "没有任何测速记录" });
  if (!b.assessments?.clients) gaps.push({ field: "客户端易用性编辑评估", where: "评分 · 客户端维度" });
  if (!b.assessments?.support) gaps.push({ field: "服务与支持编辑评估", where: "评分 · 支持维度" });

  return gaps;
}

for (const b of brands) {
  if (b.isExample) continue;
  if (only && b.id !== only && b.slug !== only) continue;
  const gaps = auditBrand(b);
  console.log(`\n### ${b.name}（${b.id}）— ${gaps.length} 项`);
  for (const g of gaps) console.log(`- ${g.field} — ${g.where}${g.detail ? `｜${g.detail}` : ""}`);
}
