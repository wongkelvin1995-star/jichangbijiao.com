/**
 * 2026-11-16 灵动云线路更新：站长在对话中告知“灵动云现在的线路更改为 IEPL”。
 *
 * 改动范围只限线路口径：
 *  - brands.json：lineTypes 改为单一的 IEPL 专线；平台介绍与品牌自述里“IEPL / IPLC”的写法改为 IEPL；
 *    核实日期与更新日期改为 2026-11-16，并登记一条来源。
 *  - brand-cards.json：品牌卡的“线路”一行改为 IEPL 专线。
 *  - plans.json：年付小包“穿云（IPLC 专线）”改名为“穿云（IEPL 专线）”，备注里的线路写法同步更新。
 *    站长 2026-11-16 确认这一档也改为 IEPL。同一处改动已写回 2026-11-12-brand-materials.mjs，
 *    将来整批重新生成套餐时结果一致。
 *
 * 不改动的部分：价格、流量、周期、设备与限速等字段。
 *
 * 运行：node scripts/imports/2026-11-16-lingdongyun-line.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-16";
const BRAND_ID = "lingdongyun";
const SOURCE_ID = "src-lingdongyun-line-2026-11-16";
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

// ---------- 来源 ----------
const sources = read("data/sources.json");
if (!sources.some((s) => s.id === SOURCE_ID)) {
  sources.push({
    id: SOURCE_ID,
    type: "editorial",
    title: "灵动云线路更新（2026-11-16 站长告知）",
    url: null,
    capturedAt: DATE,
    note: "站长告知灵动云现在的线路改为 IEPL。",
    evidencePath: null,
  });
  write("data/sources.json", sources);
}

// ---------- 品牌 ----------
const brands = read("data/brands.json");
const brand = brands.find((b) => b.id === BRAND_ID);
if (!brand) throw new Error(`data/brands.json 里没有品牌 ${BRAND_ID}`);

brand.lineTypes = ["IEPL 专线"];
brand.summary = brand.summary.replace("主打 IEPL/IPLC 专线的机场", "主打 IEPL 专线的机场");
if (brand.officialClaims) {
  if (brand.officialClaims.positioning) {
    brand.officialClaims.positioning = brand.officialClaims.positioning.replace("主打 IEPL / IPLC 专线", "主打 IEPL 专线");
  }
  if (Array.isArray(brand.officialClaims.highlights)) {
    brand.officialClaims.highlights = brand.officialClaims.highlights.map((h) => h.replace("IEPL / IPLC 优化线路", "IEPL 专线"));
  }
}
if (!brand.sourceIds.includes(SOURCE_ID)) brand.sourceIds.push(SOURCE_ID);
brand.verifiedAt = DATE;
brand.updatedAt = DATE;
write("data/brands.json", brands);

// ---------- 品牌卡 ----------
const cards = read("data/brand-cards.json");
const card = cards.find((c) => c.brandId === BRAND_ID);
if (card) {
  card.line = "全线 IEPL 专线";
  write("data/brand-cards.json", cards);
}

// ---------- 套餐：穿云年付小包的线路写法 ----------
const plans = read("data/plans.json");
const chuanyun = plans.filter((p) => p.brandId === BRAND_ID && p.name.startsWith("穿云"));
for (const p of chuanyun) {
  p.name = p.name.replace("IPLC 专线", "IEPL 专线");
  if (p.notes) p.notes = p.notes.replace("IPLC 专线", "IEPL 专线");
  if (!p.sourceIds.includes(SOURCE_ID)) p.sourceIds.push(SOURCE_ID);
  p.verifiedAt = DATE;
  p.updatedAt = DATE;
}
if (chuanyun.length) write("data/plans.json", plans);

console.log(`✔ 灵动云线路已更新为 ${brand.lineTypes.join("、")}`);
console.log(`  平台介绍：${brand.summary}`);
console.log(`  品牌卡线路：${card ? card.line : "（没有品牌卡记录）"}`);
for (const p of chuanyun) console.log(`  套餐 ${p.id}：${p.name}｜${p.notes ?? ""}`);
