/**
 * 2026-11-26 大佬云推广链接（站长 2026-11-26 确认，审计 CD-14）。
 *
 * 背景：2026-11-17 恢复大佬云上线时，它的推广链接不在 2026-11-16 那批新链接里，是否仍然有效待站长确认
 * （见 2026-11-17-restore-dalaoyun.mjs 与更新记录 2026-11-17-restore-dalaoyun）。站长 2026-11-26 给出了确认后的链接。
 *
 * 改动范围与 2026-11-16-affiliate-links.mjs 相同，只限链接本身：
 *  - brands.json：purchaseUrl 换成新链接；officialUrl 原本就等于旧的推广链接（录资料时官网入口直接用了推广链接），一并换掉，
 *    否则页面上的「官网入口（推广链接）」还会挂着旧推广码；purchaseLinkType 保持 affiliate。
 *  - 登记一条来源 src-affiliate-links-2026-11-26（公开文字只写「购买链接更新」，不写内部流程，审计 CD-08 的写法），
 *    加进大佬云的 sourceIds，并把 updatedAt 改为 2026-11-26。
 * 不改动：品牌资料、套餐、价格、verifiedAt（换推广链接不等于重新核实了品牌资料）。
 * 链接只写进数据，脚本不访问它。
 *
 * 可重复运行：链接已经是新值、来源已经登记时什么都不改。
 *
 * 运行：node scripts/imports/2026-11-26-dalaoyun-link.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-26";
const SOURCE_ID = "src-affiliate-links-2026-11-26";
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 站长确认的推广链接：品牌 ID → 链接 */
const LINKS = {
  dalaoyun: "https://a01vipaff.dalaoyunaff.com/#/?code=1NKFDD5G", // 大佬云
};

// ---------- 来源 ----------
const sources = read("data/sources.json");
if (!sources.some((s) => s.id === SOURCE_ID)) {
  sources.push({
    id: SOURCE_ID,
    type: "editorial",
    title: `购买链接更新（${DATE}）`,
    url: null,
    capturedAt: DATE,
    note: "站长确认的推广链接，用作页面上的购买入口。",
    evidencePath: null,
  });
  write("data/sources.json", sources);
  console.log(`✔ 登记来源 ${SOURCE_ID}`);
}

// ---------- 品牌 ----------
const brands = read("data/brands.json");
let changed = 0;
for (const [id, url] of Object.entries(LINKS)) {
  const brand = brands.find((b) => b.id === id);
  if (!brand) {
    console.error(`✘ data/brands.json 里没有品牌 ${id}`);
    process.exit(1);
  }
  const oldPurchase = brand.purchaseUrl ?? null;
  const sourceListed = brand.sourceIds.includes(SOURCE_ID);
  if (oldPurchase === url && sourceListed) {
    console.log(`· ${brand.name}（${id}）的链接已是新值，跳过`);
    continue;
  }
  if (oldPurchase !== url) {
    // 官网入口原本就是旧的推广链接时一起换掉，不然旧推广码还会留在页面上
    const officialFollowed = brand.officialUrl === oldPurchase;
    brand.purchaseUrl = url;
    brand.purchaseLinkType = "affiliate";
    if (officialFollowed) brand.officialUrl = url;
    console.log(`✔ ${brand.name}（${id}）`);
    console.log(`    旧：${oldPurchase}`);
    console.log(`    新：${url}${officialFollowed ? "（官网入口同步更新）" : "（官网入口另有地址，未改）"}`);
  }
  if (!sourceListed) brand.sourceIds.push(SOURCE_ID);
  brand.updatedAt = DATE;
  changed += 1;
}
if (changed) write("data/brands.json", brands);
console.log(`完成：本次更新 ${changed} 个品牌。接着跑 npm run validate。`);
