/**
 * 2026-11-16 推广链接更新：站长在对话中给出一份新的推广链接清单（18 个机场）。
 *
 * 改动范围只限链接本身：
 *  - brands.json：purchaseUrl 换成站长给出的新链接。
 *  - officialUrl 如果原本就等于旧的推广链接（录资料时没有单独的官网地址，官网入口直接用了推广链接），
 *    一并换成新链接，否则页面上会继续挂着旧的推广码。officialUrl 指向真正官网的品牌
 *    （FLYV 飞V 的 https://flyv.site）保持不变。
 *  - 登记一条来源 src-affiliate-links-2026-11-16，并把 updatedAt 改为 2026-11-16。
 *
 * 不改动的部分：品牌名称、资料、套餐、价格、verifiedAt。
 *  换推广链接不等于重新核实了品牌资料，所以核实日期不动。
 *
 * 清单里的「梯子云」站内还没有这个品牌，由 2026-11-16-brand-lineup.mjs 处理。
 *
 * 运行：node scripts/imports/2026-11-16-affiliate-links.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-16";
const SOURCE_ID = "src-affiliate-links-2026-11-16";
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 站长给出的清单：品牌 ID → 新的推广链接。注释里是站长写的名字，便于核对。 */
const LINKS = {
  lingdongyun: "https://varnexa.lingdongaff.com/#/?code=bY9BaPRB", // 灵动云
  "muguang-jiasu": "https://varnexa.twilightaff.com/#/?code=sA7SmB7h", // 暮光加速
  flyv: "https://varnexa.flyvaff.com/#/?code=Z81EaZSQ", // 飞V
  yinxingren: "https://varnexa.invisibleaff.com/#/?code=uLZI4fIU", // 隐形人
  wavenet: "https://varnexa.wavenetaff.com/#/?code=Ba50rgh4", // 浪网
  breezenet: "https://downloadshare.breezenetttt.sbs/#/?code=gdD1g6hb", // 微风网络
  wuyou: "https://wep01.worryfreeaff.com/#/?code=SRkvGxoy", // 无忧连接
  firefly: "https://fly.fireflyxx.cfd/#/?code=t7WMwCla", // Firefly
  lingmao: "https://vip02.civetaff.com/#/?code=Oe00Q3Wp", // 灵猫网络
  shanyue: "https://vip02.flashleapaff.com/#/?code=zdQfEAqf", // 闪跃 FlashLeap
  kuajie: "https://vip02.kuajieaff.com/#/?code=ymfpQyui", // 跨界云
  feimaoyun: "https://flycat1.flycatvipaff.cc/#/?code=Sy0560Tc", // 飞猫云
  sogoyun: "https://wzjc.sogoyunaff.cc/#/?code=NVvbkIIM", // Sogo云
  quanqiuyun: "https://sswdh.gcvipaff.com/#/?code=dNDKX0yU", // 全球云
  u1s1: "https://pkdj7.vipaff.cc/#/?code=YChFoeTg", // U1S1（有一说一）
  weituyun: "https://fast.v2yunvipaff.com/#/?code=5K47xDoS", // 唯兔云（V2云）
  guangsuyun: "https://eszqd.guangzssytt.cyou/#/?code=nnRRD56A", // 光速云 LightSpeed
};

// ---------- 来源 ----------
const sources = read("data/sources.json");
if (!sources.some((s) => s.id === SOURCE_ID)) {
  sources.push({
    id: SOURCE_ID,
    type: "editorial",
    title: `推广链接清单（${DATE} 站长提供）`,
    url: null,
    capturedAt: DATE,
    note: "站长在对话中提供的新推广链接，逐个品牌替换 purchaseUrl。",
    evidencePath: null,
  });
  write("data/sources.json", sources);
}

// ---------- 品牌 ----------
const brands = read("data/brands.json");
const changed = [];
const missing = [];

for (const [id, url] of Object.entries(LINKS)) {
  const brand = brands.find((b) => b.id === id);
  if (!brand) {
    missing.push(id);
    continue;
  }
  const oldPurchase = brand.purchaseUrl ?? null;
  if (oldPurchase === url) continue;

  // 官网入口原本就是旧的推广链接时一起换掉，不然旧推广码还会留在页面上
  const officialFollowed = brand.officialUrl === oldPurchase;
  brand.purchaseUrl = url;
  brand.purchaseLinkType = "affiliate";
  if (officialFollowed) brand.officialUrl = url;
  if (!brand.sourceIds.includes(SOURCE_ID)) brand.sourceIds.push(SOURCE_ID);
  brand.updatedAt = DATE;

  changed.push({ id, name: brand.name, oldPurchase, url, officialFollowed });
}

write("data/brands.json", brands);

console.log(`✔ 推广链接已更新：${changed.length} 个品牌`);
for (const c of changed) {
  console.log(`  ${c.name}（${c.id}）`);
  console.log(`    旧：${c.oldPurchase}`);
  console.log(`    新：${c.url}${c.officialFollowed ? "（官网入口同步更新）" : "（官网入口另有地址，未改）"}`);
}
if (missing.length) console.log(`\n⚠ 清单里站内没有的品牌：${missing.join("、")}`);
