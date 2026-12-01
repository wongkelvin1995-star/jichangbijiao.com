/**
 * 2026-12-01 梯子云优惠码与品牌展示顺序（站长 2026-12-01 指定）。
 *
 * 1. 梯子云优惠码 tzy888，8 折。适用范围站长没有说明，appliesTo / excludes 留空，不替它填。
 * 2. 品牌展示顺序（displayOrder）：前 12 位按站长指定，其余品牌保持原来的先后接在后面。
 *    这是编辑指定的展示顺序，只影响列表的默认排列，不是评分，也不影响「资料面排名」与任何分数。
 *
 * 在 2026-12-01-tiziyun-details.mjs 之后运行。可重复运行：内容没有变化时不写文件。
 * 运行：node scripts/imports/2026-12-01-promo-and-order.mjs
 * 运行后再跑一次 2026-11-14-brand-icons.mjs（data/brand-icons.json 按 displayOrder 排列）。
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-12-01";
const file = path.join(process.cwd(), "data", "brands.json");
const raw = fs.readFileSync(file, "utf8");
const brands = JSON.parse(raw.replace(/^﻿/, ""));

/** 站长指定的前 12 位 */
const TOP = [
  "lingdongyun", // 灵动云
  "muguang-jiasu", // 暮光加速
  "breezenet", // 微风网络
  "feimaoyun", // 飞猫云
  "dalaoyun", // 大佬云
  "flyv", // FLYV 飞V
  "wavenet", // 浪网
  "yinxingren", // 隐形人
  "tiziyun", // 梯子云
  "wuyou", // 无忧连接
  "firefly", // Firefly
  "quanqiuyun", // 全球云
];
for (const id of TOP) if (!brands.some((b) => b.id === id)) throw new Error(`data/brands.json 里没有品牌 ${id}`);

// 其余品牌按原来的 displayOrder 先后接在后面
const rest = brands
  .filter((b) => !TOP.includes(b.id))
  .sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity))
  .map((b) => b.id);
const order = [...TOP, ...rest];
let moved = 0;
for (const b of brands) {
  const next = order.indexOf(b.id) + 1;
  if (b.displayOrder !== next) {
    b.displayOrder = next;
    moved += 1;
  }
}

const tzy = brands.find((b) => b.id === "tiziyun");
const promo = {
  code: "tzy888",
  discount: "8 折",
  appliesTo: null,
  excludes: null,
  limits: null,
  note: "在结算页优惠码栏填写；适用的套餐范围资料未写明，实付金额以结算页显示为准",
};
if (JSON.stringify(tzy.promo) !== JSON.stringify(promo)) {
  tzy.promo = promo;
  tzy.updatedAt = DATE;
}

const next = `${JSON.stringify(brands, null, 2)}\n`;
if (next !== raw) fs.writeFileSync(file, next, "utf8");
console.log(`完成：调整 ${moved} 个品牌的展示顺序；${next !== raw ? "已写入 brands.json" : "内容没有变化"}。`);
