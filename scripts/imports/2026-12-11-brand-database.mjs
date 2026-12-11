/**
 * 2026-12-11 按站长的「机场资料库（34 家）」MD（2026-12-09 核对，「34 家全部已核实」）更新现有 20 家品牌。
 *
 * 原文：scripts/imports/raw/_pasted-2026-12-11/brand-database-2026-12-09.md（不进版本库）；
 * 解析：scripts/imports/lib/parse-brand-md-2026-12-09.mjs；配对：scripts/imports/lib/match-brand-md-2026-12-09.mjs。
 *
 * 站长 2026-12-11 的决定：
 *  - 只更新站内已有的 19 家与星岛梦，资料以 MD 为准，核实日期改为 2026-12-09；MD 里另外 14 家新品牌这次不加；
 *  - 星岛梦恢复上线（2026-11-16 因不在当时的品牌清单里被下线，资料、套餐、品牌卡与图标都还在）；
 *  - 购买链接全部换成 MD 目录表里的链接；
 *  - 订阅链接政策保留站内现有资料（MD 对 20 家都写同一句「可导入 Clash，联系客服开通」，与之前核实的「不提供 / 不推荐」相反），不改；
 *  - 梯子云节点按 MD 改为 60 个（香港 20、台湾 10、日本 10、新加坡 10、美国 10）。
 *
 * 只改与 MD 实质不同的地方（写法不同、意思相同的不改，例如「2026 年 6 月」与「2026-06」）：
 *  - 套餐：价格与流量按 MD；配上的套餐 verifiedAt 改为 2026-12-09；
 *  - 品牌：购买链接、试用说明（原来空着的）、节点数与各地区节点数（MD 写了的）、优惠折扣、
 *    以及 MD 与站内意思不同的客服渠道、退款说明、付款方式；verifiedAt 改为 2026-12-09。
 * MD 没写的项目保留站内原值；MD 与站内配不上的套餐只列出来，不猜。
 *
 * 可重复运行：内容没有变化时不写文件。
 * 运行：node scripts/imports/2026-12-11-brand-database.mjs
 */
import fs from "node:fs";
import path from "node:path";

import { brandIdFor, findPlan } from "./lib/match-brand-md-2026-12-09.mjs";
import { parseIndex, parseSection, splitSections } from "./lib/parse-brand-md-2026-12-09.mjs";

const VERIFIED = "2026-12-09";
const TODAY = "2026-12-11";
const SOURCE_ID = "src-brand-database-2026-12-09";
const root = process.cwd();
const MD = path.join(root, "scripts/imports/raw/_pasted-2026-12-11/brand-database-2026-12-09.md");
const readJson = (rel) => {
  const raw = fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, "");
  return { raw, data: JSON.parse(raw) };
};
const writeIfChanged = (rel, raw, data) => {
  const next = `${JSON.stringify(data, null, 2)}\n`;
  if (next === raw) return false;
  fs.writeFileSync(path.join(root, rel), next, "utf8");
  return true;
};

const text = fs.readFileSync(MD, "utf8");
const index = parseIndex(text).slice(0, 20);
const sections = splitSections(text).slice(0, 20).map(parseSection);

const B = readJson("data/brands.json");
const P = readJson("data/plans.json");
const S = readJson("data/sources.json");
const brands = B.data;
const plans = P.data;
const log = [];
const unmatched = [];

if (!S.data.some((s) => s.id === SOURCE_ID)) {
  S.data.push({
    id: SOURCE_ID,
    type: "editorial",
    title: `站长机场资料库（${VERIFIED} 核对）`,
    url: null,
    capturedAt: VERIFIED,
    note: "站长整理并核实的品牌资料与套餐价格（34 家），本次用于更新站内 20 家品牌；购买链接取自其中的目录表。",
    evidencePath: null,
  });
}

/** 「50+ 个节点」「共 60 个节点」 → { count, plus } */
function nodeTotal(regionsText) {
  const m = /(\d+)\s*(\+?)\s*个节点/.exec(regionsText ?? "");
  return m ? { count: Number(m[1]), plus: m[2] === "+" } : null;
}
const sameObj = (a, b) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

/** MD 与站内意思不同、需要按 MD 改写的客服、退款与付款（逐条核对过，写法不同但意思相同的不在这里） */
const SUPPORT_OVERRIDES = {
  breezenet: { channels: ["用户中心工单"], responseNoteAppend: "在线客服是否开放以官网为准" },
  dalaoyun: { channels: ["用户中心工单", "Crisp 在线客服"] },
  wavenet: { channels: ["Telegram 真人客服", "工单"] },
  u1s1: { channels: ["工单", "在线客服"] },
  quanqiuyun: { refundNote: "以客服答复为准" },
};
const PAYMENT_OVERRIDES = {
  lingdongyun: ["支付宝", "USDT", "微信（需联系客服咨询）"],
  "muguang-jiasu": ["支付宝", "微信（需联系客服）", "USDT（需联系客服）"],
};

for (let i = 0; i < 20; i++) {
  const md = sections[i];
  const id = brandIdFor(index[i].name, brands);
  const b = brands.find((x) => x.id === id);
  if (!b) throw new Error(`MD 第 ${i + 1} 家「${index[i].name}」在站内找不到对应品牌`);
  const changes = [];

  // 购买链接（官网入口原本就是旧推广链接时一起换）
  const url = index[i].url;
  if (b.purchaseUrl !== url) {
    if (b.officialUrl === b.purchaseUrl) b.officialUrl = url;
    b.purchaseUrl = url;
    b.purchaseLinkType = "affiliate";
    changes.push("购买链接");
  }

  // 试用说明：站内空着、MD 写了的补上
  if (!b.support?.trialNote && md.trial) {
    b.support = { ...(b.support ?? { channels: [] }), trialNote: md.trial };
    changes.push(`试用说明「${md.trial}」`);
  }

  // 节点：MD 写了总数或各地区节点数才改
  const total = nodeTotal(md.regionsText);
  if (total && (b.nodeCount !== total.count || !!b.nodeCountPlus !== total.plus)) {
    changes.push(`节点数 ${b.nodeCount}${b.nodeCountPlus ? "+" : ""} → ${total.count}${total.plus ? "+" : ""}`);
    b.nodeCount = total.count;
    b.nodeCountPlus = total.plus;
  }
  if (md.nodesByRegion && !sameObj(b.nodesByRegion, md.nodesByRegion)) {
    changes.push(`各地区节点数 ${JSON.stringify(md.nodesByRegion)}`);
    b.nodesByRegion = md.nodesByRegion;
  }
  // 各地区节点数里出现、地区清单里没有的地区补进清单
  for (const code of Object.keys(b.nodesByRegion ?? {})) {
    if (!(b.regions ?? []).includes(code)) {
      b.regions = [...(b.regions ?? []), code];
      changes.push(`节点地区补 ${code}`);
    }
  }

  // 优惠：同一个优惠码，折扣不同时按 MD
  if (b.promo && md.promoCode && b.promo.code === md.promoCode && md.promoDiscount && b.promo.discount !== md.promoDiscount && !/例如/.test(md.promoDiscount)) {
    changes.push(`优惠折扣 ${b.promo.discount} → ${md.promoDiscount}`);
    b.promo = { ...b.promo, discount: md.promoDiscount };
  }

  const so = SUPPORT_OVERRIDES[id];
  if (so) {
    const before = JSON.stringify(b.support);
    b.support = { ...(b.support ?? { channels: [] }) };
    if (so.channels) b.support.channels = so.channels;
    if (so.refundNote) b.support.refundNote = so.refundNote;
    if (so.responseNoteAppend && !(b.support.responseNote ?? "").includes(so.responseNoteAppend)) {
      b.support.responseNote = [b.support.responseNote, so.responseNoteAppend].filter(Boolean).join("；");
    }
    if (JSON.stringify(b.support) !== before) changes.push("客服 / 退款说明");
  }
  if (PAYMENT_OVERRIDES[id] && JSON.stringify(b.paymentMethods) !== JSON.stringify(PAYMENT_OVERRIDES[id])) {
    b.paymentMethods = PAYMENT_OVERRIDES[id];
    changes.push("付款方式");
  }

  // 套餐
  const site = plans.filter((p) => p.brandId === id);
  const used = new Set();
  for (const mp of md.plans) {
    for (const c of mp.cycles) {
      const r = findPlan(site, mp, c.cycle);
      if (!r.plan) {
        unmatched.push(`${b.name}：MD 的「${mp.name}」${c.cycle} ¥${c.price}（${r.how}）`);
        continue;
      }
      const p = r.plan;
      used.add(p.id);
      const before = JSON.stringify(p);
      if (p.price !== c.price) {
        changes.push(`${p.id} ¥${p.price} → ¥${c.price}`);
        p.price = c.price;
      }
      if (mp.trafficGB !== null && p.trafficGB !== mp.trafficGB) {
        changes.push(`${p.id} ${p.trafficGB} → ${mp.trafficGB} GB`);
        p.trafficGB = mp.trafficGB;
      }
      p.dataStatus = "verified";
      p.verifiedAt = VERIFIED;
      if (!p.sourceIds.includes(SOURCE_ID)) p.sourceIds.push(SOURCE_ID);
      if (JSON.stringify(p) !== before) p.updatedAt = TODAY;
    }
  }
  for (const p of site) if (!used.has(p.id)) unmatched.push(`${b.name}：站内的 ${p.id}（${p.name} ${p.billingCycle} ¥${p.price}）在 MD 里没有`);

  // 品牌：核实日期与来源
  const brandBefore = b.verifiedAt;
  b.dataStatus = "verified";
  b.verifiedAt = VERIFIED;
  if (!b.sourceIds.includes(SOURCE_ID)) b.sourceIds.push(SOURCE_ID);
  if (changes.length || brandBefore !== VERIFIED) b.updatedAt = TODAY;
  log.push(`${String(index[i].rank).padStart(2)} ${b.name}：${changes.length ? changes.join("；") : "只更新核实日期"}`);
}

// 梯子云：品牌概述与说明里的节点数跟着改为 60（站长决定按 MD）
const tz = brands.find((x) => x.id === "tiziyun");
tz.summary = tz.summary.replace(/共 50 个/, "共 60 个");
if (tz.officialClaims?.note) {
  tz.officialClaims.note = tz.officialClaims.note.replace(
    /品牌宣传节点规模 60 个以上，本站录入的是 2026 年 11 月客户端记录里的 50 个；/,
    "节点数量按站长 2026-12-09 核实的资料录入 60 个；",
  );
}

// 星岛梦恢复上线（与 2026-11-17-restore-dalaoyun.mjs 同样的做法：只改状态，资料原样保留）
const xdm = brands.find((x) => x.id === "xingdaomeng");
if (xdm.status !== "published") {
  xdm.status = "published";
  xdm.updatedAt = TODAY;
  log.push("星岛梦：status archived → published");
}
const xdmMdx = path.join(root, "content/brands/xingdaomeng.mdx");
const xdmRaw = fs.readFileSync(xdmMdx, "utf8");
const xdmNext = xdmRaw.replace(/^status:\s*archived\s*$/m, "status: published");
if (xdmNext !== xdmRaw) {
  fs.writeFileSync(xdmMdx, xdmNext, "utf8");
  log.push("星岛梦：品牌档案文章 status → published");
}

const wrote = [writeIfChanged("data/sources.json", S.raw, S.data) && "sources", writeIfChanged("data/brands.json", B.raw, brands) && "brands", writeIfChanged("data/plans.json", P.raw, plans) && "plans"].filter(Boolean);
console.log(log.join("\n"));
console.log(unmatched.length ? `\n⚠ 没有配上的套餐（未改动，需人工看）：\n  ${unmatched.join("\n  ")}` : "\n套餐全部配上。");
console.log(`\n写入：${wrote.length ? wrote.join("、") : "无（内容没有变化）"}`);
