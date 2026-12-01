/**
 * 2026-11-16 品牌名单调整：站长给出 18 个机场的推广链接，并说明「只放以上的机场名字和资讯，其他一并删除」。
 *
 * 清单与站内 19 个品牌逐一核对后的差异：
 *  - 清单里没有、站内有：大佬云（dalaoyun）、星岛梦（xingdaomeng）→ 下线
 *  - 清单里有、站内没有：梯子云（tiziyun）→ 新建占位记录
 *
 * 一、下线大佬云与星岛梦（status 改为 archived，不删文件）
 *   站内的品牌一旦 status 不是 published，getBrands() 就不再返回它：
 *   品牌百科、排行榜、对比工具、价格表、测速专区、sitemap 全部不再出现，品牌页返回 404。
 *   效果等于从网站上删掉，但 data/ 里的原始资料、套餐、图标、来源都留着，
 *   随时可以改回 published 恢复；真要彻底清掉文件，另外再做一次。
 *   连带处理：
 *     - 大佬云的外部实测记录 ft-dalaoyun-node-batch-2026-09-23 一并下线，
 *       否则 /speedtests/<slug>/ 还会留下一个指向 404 品牌页的记录页。
 *     - 两篇品牌档案文章的 frontmatter status 改为 archived。
 *     - content-import/manifest.json 去掉 dalaoyun-vs-wavenet 这篇待导入的对比文章。
 *
 * 二、新建梯子云（tiziyun）
 *   站长只给了推广链接，没有给品牌资料，所以这里只登记名称与链接，
 *   其余字段一律留空（页面上显示「暂无可核实数据」），
 *   status 定为 draft：记录先存下来，但不会出现在网站上。
 *   拿到品牌资料（线路、节点、套餐、客户端、支付方式等）后再补齐并改为 published。
 *   占用保留的第 5 位（displayOrder 5）。
 *
 * ⚠ 不要再运行这个脚本。
 *   2026-11-17 站长要求把大佬云恢复上线，已由 scripts/imports/2026-11-17-restore-dalaoyun.mjs 反向执行，
 *   之后大佬云的节点数据又改以实测记录为准（2026-11-17-dalaoyun-nodes.mjs：60 节点、5 个地区、分地区数量），
 *   并且已经发布了《大佬云 VS 浪网》对比文章。
 *   本脚本的 ARCHIVE 里仍留着 dalaoyun，重跑会把上述改动全部推翻：
 *   品牌改回 archived、实测记录下线、品牌档案 frontmatter 改回 archived、
 *   从 content-import/manifest.json 删掉那篇对比文章，连 updatedAt 也会被回滚到 2026-11-16。
 *   本项目不是 git 仓库，误跑无法还原。
 *   如果以后真要再下线某个品牌，新写一个带当天日期的脚本，不要改这个文件重跑。
 *   （星岛梦 xingdaomeng 目前仍是 archived，对它而言重跑是空操作。）
 *
 * 运行：已完成，勿重复执行。
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-16";
const SOURCE_ID = "src-affiliate-links-2026-11-16";
const ARCHIVE = ["dalaoyun", "xingdaomeng"];
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

// ---------- 一、下线不在清单里的品牌 ----------
const brands = read("data/brands.json");
const archived = [];
for (const id of ARCHIVE) {
  const brand = brands.find((b) => b.id === id);
  if (!brand) {
    console.log(`⚠ data/brands.json 里没有品牌 ${id}`);
    continue;
  }
  if (brand.status !== "archived") {
    brand.status = "archived";
    brand.updatedAt = DATE;
    archived.push(brand);
  }
}

// ---------- 二、新建梯子云 ----------
const TIZIYUN = {
  id: "tiziyun",
  slug: "tiziyun",
  name: "梯子云",
  nameEn: null,
  aliases: [],
  status: "draft",
  dataStatus: "pending",
  summary: "站长 2026-11-16 提供了推广链接，品牌资料尚未提交，暂无可核实数据。",
  officialUrl: null,
  purchaseUrl: "https://varnexa.ladderaff.com/#/?code=LGBPYVFE",
  purchaseLinkType: "affiliate",
  sponsored: false,
  displayOrder: 5,
  founded: null,
  protocols: null,
  lineTypes: null,
  regions: null,
  nodeCount: null,
  nodesByRegion: null,
  clients: null,
  support: null,
  paymentMethods: null,
  officialClaims: null,
  promo: null,
  assessments: null,
  sourceIds: [SOURCE_ID],
  verifiedAt: null,
  createdAt: DATE,
  updatedAt: DATE,
};

let added = false;
if (!brands.some((b) => b.id === TIZIYUN.id)) {
  brands.push(TIZIYUN);
  added = true;
}
write("data/brands.json", brands);

// ---------- 连带：下线大佬云的实测记录 ----------
const fieldTests = read("data/field-tests.json");
const archivedTests = [];
for (const t of fieldTests) {
  if (ARCHIVE.includes(t.brandId) && t.status !== "archived") {
    t.status = "archived";
    archivedTests.push(t.id);
  }
}
if (archivedTests.length) write("data/field-tests.json", fieldTests);

// ---------- 连带：品牌档案文章改为 archived ----------
const archivedArticles = [];
for (const id of ARCHIVE) {
  const rel = `content/brands/${id}.mdx`;
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  const end = text.indexOf("\n---", 4);
  if (!text.startsWith("---\n") || end === -1) continue;
  const fm = text.slice(0, end);
  if (/^status: archived$/m.test(fm)) continue;
  const next = fm.replace(/^status: .*$/m, "status: archived") + text.slice(end);
  fs.writeFileSync(file, next, "utf8");
  archivedArticles.push(rel);
}

// ---------- 连带：待导入的对比文章清单 ----------
const manifestRel = "content-import/manifest.json";
const manifest = read(manifestRel);
const keep = manifest.filter((m) => !m.brandIds.some((b) => ARCHIVE.includes(b)));
const dropped = manifest.filter((m) => m.brandIds.some((b) => ARCHIVE.includes(b)));
if (dropped.length) write(manifestRel, keep);

// ---------- 结果 ----------
console.log(`✔ 下线品牌：${archived.length ? archived.map((b) => `${b.name}（${b.id}）`).join("、") : "无（已是下线状态）"}`);
console.log("  下线后不再出现在品牌百科、排行榜、对比工具、价格表、测速专区与 sitemap，品牌页返回 404。");
console.log("  data/ 里的资料、套餐、图标、来源全部保留，把 status 改回 published 即可恢复。");
if (archivedTests.length) console.log(`  连带下线的实测记录：${archivedTests.join("、")}`);
if (archivedArticles.length) console.log(`  连带下线的品牌档案：${archivedArticles.join("、")}`);
if (dropped.length) console.log(`  从待导入清单移除：${dropped.map((m) => m.file).join("、")}`);
console.log(added ? `✔ 新建品牌：${TIZIYUN.name}（${TIZIYUN.id}），draft 状态，占第 ${TIZIYUN.displayOrder} 位` : "· 梯子云已存在，未改动");
if (added) console.log("  只登记了名称与推广链接，没有品牌资料，暂不公开；资料补齐后改为 published。");

const live = brands.filter((b) => b.status === "published");
console.log(`\n当前公开品牌：${live.length} 个｜未公开：${brands.length - live.length} 个（${brands.filter((b) => b.status !== "published").map((b) => b.name).join("、")}）`);
