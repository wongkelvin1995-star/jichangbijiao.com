/**
 * 2026-11-26 地区数的说法与节点数对齐（审计 CD-12）。
 *
 * 背景：几个品牌的一句话介绍（data/brands.json 的 summary，显示在品牌页页头、品牌卡与对比工具）
 * 和品牌卡「优势」一行（data/brand-cards.json）把「资料列出的地区」写成了「覆盖的地区」，比资料本身说得更多：
 *  - 飞猫云：资料列 13 个地区，63 个节点只分布在其中 6 个地区（港 20、台 10、日 10、新 10、美 10、韩 3）；
 *  - 光速云：资料列 10 个地区，只有 5 个给出节点数；
 *  - 有一说一：地区登记 6 项（欧洲一项含英国、德国、法国），介绍里写成「8 个地区」；
 *  - 隐形人：资料列 6 个地区，60 个节点全部在其余 5 个地区，马来西亚节点数未录入。
 * 这里只改措辞，地区、节点数、价格等事实一个不改，所以 updatedAt、verifiedAt 都不动。
 *
 * 每处改动写明原文：当前值等于原文才替换；已经等于新值就跳过（可重复运行）；两者都不是就报错退出，不写任何文件。
 *
 * 运行：node scripts/imports/2026-11-26-region-wording.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 品牌一句话介绍：[品牌 ID, 原文, 新值] */
const SUMMARIES = [
  [
    "feimaoyun",
    "主打 IPLC 专线、地区覆盖较广的机场，资料列出香港、台湾、日本、新加坡、美国、韩国及东南亚、欧洲、南美等地区共 63 个节点，全节点 1x 倍率、不限设备，周期套餐月付 ¥25 起（150 GB），另有 ¥84/年学生版。",
    "主打 IPLC 专线的机场，资料列出 13 个地区，其中香港、台湾、日本、新加坡、美国、韩国 6 个地区给出节点数，合计 63 个；全节点 1x 倍率、不限设备，周期套餐月付 ¥25 起（150 GB），另有 ¥84/年学生版。",
  ],
  [
    "guangsuyun",
    "专线机场（月付套餐 IEPL 专线，轻量版 IPLC 专线），覆盖 10 个地区共 50+ 节点，不限设备，周期套餐月付 ¥25 起（168 GB），另有 ¥99/年小包、一次性流量包与美国原生家宽 IP 定制套餐。",
    "专线机场（月付套餐 IEPL 专线，轻量版 IPLC 专线），资料列出 10 个地区、50+ 节点，其中 5 个地区给出节点数；不限设备，周期套餐月付 ¥25 起（168 GB），另有 ¥99/年小包、一次性流量包与美国原生家宽 IP 定制套餐。",
  ],
  [
    "u1s1",
    "大流量档位的专线机场，BGP 三网智能优化 + IEPL 专线出口，不限设备，覆盖香港、台湾、日本、新加坡、美国、英国、德国、法国 8 个地区共 50+ 节点，周期套餐月付 ¥20 起（120 GB），最高每月 1500 GB，另有 ¥96/年小包与按需定制包。",
    "大流量档位的专线机场，BGP 三网智能优化 + IEPL 专线出口，不限设备，节点在香港、台湾、日本、新加坡、美国和欧洲（英国、德国、法国），共 50+ 个，周期套餐月付 ¥20 起（120 GB），最高每月 1500 GB，另有 ¥96/年小包与按需定制包。",
  ],
  [
    "yinxingren",
    "主打 IEPL 专线（全节点）与大流量套餐的机场，覆盖香港、台湾、日本、新加坡、马来西亚、美国 6 个地区共 60 个节点，全节点 1x 倍率，周期套餐不限设备、不限速，月付 ¥24 起（144 GB），顶档每月 1600 GB。",
    "主打 IEPL 专线（全节点）与大流量套餐的机场，资料列出香港、台湾、日本、新加坡、马来西亚、美国 6 个地区，马来西亚以外的 5 个地区合计 60 个节点；全节点 1x 倍率，周期套餐不限设备、不限速，月付 ¥24 起（144 GB），顶档每月 1600 GB。",
  ],
];

/** 品牌卡「优势」一行：[品牌 ID, 原文, 新值] */
const ADVANTAGES = [
  ["feimaoyun", "全节点 1x 倍率、不限设备，覆盖 13 个地区，有 ¥84/年学生版", "全节点 1x 倍率、不限设备，资料列 13 个地区（6 个有节点数），有 ¥84/年学生版"],
  ["guangsuyun", "不限设备、不限速，月付 ¥25 含 168 GB，覆盖 10 个地区", "不限设备、不限速，月付 ¥25 含 168 GB，资料列 10 个地区（5 个有节点数）"],
];

const problems = [];
for (const [id, , to] of [...SUMMARIES, ...ADVANTAGES]) if (/覆盖 \d+ 个地区|\d+ 个地区共/.test(to)) problems.push(`脚本清单有误：${id} 的新值仍把地区数写成覆盖范围`);

function only(list, key, id, file) {
  const found = list.filter((x) => x[key] === id);
  if (found.length !== 1) {
    problems.push(`${file} 里 ${key} 为 ${id} 的记录有 ${found.length} 条，应为 1 条`);
    return null;
  }
  return found[0];
}

function apply(record, field, from, to, label) {
  if (!record) return null;
  if (record[field] === to) return "already";
  if (record[field] !== from) {
    problems.push(`${label} 的 ${field} 当前是「${record[field]}」，不是预期的原文「${from}」`);
    return null;
  }
  record[field] = to;
  return "changed";
}

const brands = read("data/brands.json");
const summaryResults = SUMMARIES.map(([id, from, to]) => ({ id, status: apply(only(brands, "id", id, "data/brands.json"), "summary", from, to, `品牌 ${id}`) }));
const cards = read("data/brand-cards.json");
const cardResults = ADVANTAGES.map(([id, from, to]) => ({ id, status: apply(only(cards, "brandId", id, "data/brand-cards.json"), "advantage", from, to, `品牌卡 ${id}`) }));

if (problems.length) {
  for (const p of problems) console.error(`✘ ${p}`);
  console.error(`\n没有写入任何文件：${problems.length} 处与预期对不上，请先核对数据。`);
  process.exit(1);
}

if (summaryResults.some((r) => r.status === "changed")) write("data/brands.json", brands);
if (cardResults.some((r) => r.status === "changed")) write("data/brand-cards.json", cards);

const LABEL = { changed: "已改", already: "此前已改" };
for (const r of summaryResults) console.log(`  介绍 ${r.id}（${LABEL[r.status]}）`);
for (const r of cardResults) console.log(`  品牌卡优势 ${r.id}（${LABEL[r.status]}）`);
console.log("✔ 地区说法已与节点数对齐");
