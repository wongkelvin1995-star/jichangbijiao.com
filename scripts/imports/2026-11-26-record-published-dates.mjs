/**
 * 2026-11-26：给已公开的测速与检测记录写上「本站收录日期」publishedAt（审计 TS-05 / BG-06 / CC-09）。
 * 原来记录页的 WebPage datePublished 与 sitemap lastmod 用测试日期（2026-04-04 至 2026-09-23），早于本站上线（2026-11-12）。
 * 日期来源（不编造）：data/changelog.json 的 2026-11-13-external-speed-data 写明 2026-11-13 收录「9 个品牌 16 份记录」
 * （9 份节点批量测速 + 6 个品牌的 7 份解锁检测），正是 RECORDS 这 16 条。大佬云那条 2026-11-16 随品牌下线、
 * 2026-11-17 恢复（2026-11-17-restore-dalaoyun），首次公开仍是 2026-11-13。
 * 规则：只处理 status 为 published 且不是演示数据的记录；清单之外的公开记录直接报错（新记录要在收录它的导入脚本里写 publishedAt）；
 * 已有相同的值跳过；已有不同的值报错、不覆盖；收录日期不能早于测试日期。
 * 只改 publishedAt 这一个键（插在 testedAt 后面），测试时间、读数与草稿记录都不动；没有改动时不写文件，第二次运行文件逐字节不变。
 * 注意：scripts/imports/2026-11-13-field-tests.mjs 会整份重写 data/field-tests.json，重新运行它之后要接着运行本脚本。
 * 用法：node scripts/imports/2026-11-26-record-published-dates.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SOURCE_ENTRY = "2026-11-13-external-speed-data";
const SOURCE_DATE = "2026-11-13";
const RECORDS = [
  "ft-breezenet-node-batch-2026-07-19",
  "ft-breezenet-node-unlock-2026-07-19",
  "ft-dalaoyun-node-batch-2026-09-23",
  "ft-firefly-node-batch-2026-07-16",
  "ft-firefly-node-unlock-2026-07-17",
  "ft-firefly-ai-unlock-2026-07-17",
  "ft-kuajie-node-batch-2026-07-19",
  "ft-kuajie-node-unlock-2026-07-19",
  "ft-lingmao-node-batch-2026-07-19",
  "ft-lingmao-node-unlock-2026-07-19",
  "ft-shanyue-node-batch-2026-07-18",
  "ft-shanyue-node-unlock-2026-07-18",
  "ft-u1s1-node-batch-2026-04-04",
  "ft-weituyun-node-batch-2026-05-02",
  "ft-wuyou-node-batch-2026-07-18",
  "ft-wuyou-node-unlock-2026-07-18",
];

const root = process.cwd();
const FILE = "data/field-tests.json";
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));

// 日期必须来自已有的更新记录，找不到或日期不符就停下，不写任何东西
const entry = read("data/changelog.json").find((e) => e.id === SOURCE_ENTRY);
if (!entry || entry.date !== SOURCE_DATE) throw new Error(`更新记录 ${SOURCE_ENTRY} 不存在或日期不是 ${SOURCE_DATE}，停止`);

const rows = read(FILE);
const missing = RECORDS.filter((id) => !rows.some((t) => t.id === id && t.status === "published"));
if (missing.length) throw new Error(`清单里的记录没有找到或不是公开状态：${missing.join("、")}`);

let changed = 0;
let kept = 0;
const out = rows.map((t) => {
  if (t.status !== "published" || t.isExample) return t;
  if (!RECORDS.includes(t.id)) throw new Error(`公开记录 ${t.id} 不在 ${SOURCE_ENTRY} 这一批里：请在收录它的导入脚本里写明 publishedAt`);
  if (t.publishedAt === SOURCE_DATE) {
    kept += 1;
    return t;
  }
  if (t.publishedAt) throw new Error(`${t.id} 已有 publishedAt=${t.publishedAt}，与 ${SOURCE_DATE} 不同，不覆盖`);
  if (!t.testedAt) throw new Error(`${t.id} 没有测试时间，无法核对收录日期`);
  if (t.testedAt.slice(0, 10) > SOURCE_DATE) throw new Error(`${t.id} 的测试日期晚于收录日期 ${SOURCE_DATE}`);
  changed += 1;
  // 保持原有键的顺序，只在 testedAt 后面插入 publishedAt
  const next = {};
  for (const [k, v] of Object.entries(t)) {
    next[k] = v;
    if (k === "testedAt") next.publishedAt = SOURCE_DATE;
  }
  return next;
});

if (changed > 0) {
  fs.writeFileSync(path.join(root, FILE), `${JSON.stringify(out, null, 2)}\n`, "utf8");
}
console.log(`✔ 写入 publishedAt=${SOURCE_DATE}：${changed} 条，已有相同值 ${kept} 条（来源：更新记录 ${SOURCE_ENTRY}）`);
