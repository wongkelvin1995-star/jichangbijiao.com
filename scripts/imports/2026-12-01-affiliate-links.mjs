/**
 * 2026-12-01 微风网络、Firefly 推广链接更新（站长 2026-12-01 提供）。
 *
 * 做法与 2026-11-26-dalaoyun-link.mjs 相同，只限链接本身：
 *  - brands.json：purchaseUrl 换成新链接；officialUrl 原本等于旧推广链接时一并换掉；purchaseLinkType 保持 affiliate。
 *  - 登记一条来源 src-affiliate-links-2026-12-01，加进这两个品牌的 sourceIds，并把 updatedAt 改为 2026-12-01。
 * 不改动：品牌资料、套餐、价格、verifiedAt（换推广链接不等于重新核实了品牌资料）。
 * 链接只写进数据，脚本不访问它。可重复运行：链接已经是新值、来源已经登记时什么都不改。
 *
 * 运行：node scripts/imports/2026-12-01-affiliate-links.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-12-01";
const SOURCE_ID = "src-affiliate-links-2026-12-01";
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 站长提供的推广链接：品牌 ID → 链接 */
const LINKS = {
  breezenet: "https://edp01.breezenetaff.com/#/?code=x2GbcDWz", // 微风网络
  firefly: "https://vip02.fireflyaff.com/#/?code=H6wrDgui", // Firefly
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
    note: "更新后的推广链接，用作页面上的购买入口。",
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
    console.log(`✔ ${brand.name}（${id}）已换成新链接${officialFollowed ? "（官网入口同步更新）" : "（官网入口另有地址，未改）"}`);
  }
  if (!sourceListed) brand.sourceIds.push(SOURCE_ID);
  brand.updatedAt = DATE;
  changed += 1;
}
if (changed) write("data/brands.json", brands);
console.log(`完成：本次更新 ${changed} 个品牌。`);
