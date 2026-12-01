/**
 * 2026-12-01 灵动云品牌资料的核实日期更新（站长 2026-12-01 确认）。
 *
 * 站长 2026-12-01 确认灵动云的品牌资料、套餐价格与优惠码已核实，并交来两份品牌方检测记录
 * （见 2026-12-01-lingdongyun-records.mjs）。这里只把品牌与其套餐的 verifiedAt 改为 2026-12-01，
 * 其他字段不动；updatedAt 不动（资料内容没有变）。
 * 品牌方的检测记录仍然是「品牌方提供 · 本站未复测」，不因为这次更新变成本站实测。
 *
 * 可重复运行：日期已经是新值时不写文件。
 * 运行：node scripts/imports/2026-12-01-lingdongyun-verified.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-12-01";
const ID = "lingdongyun";
const root = process.cwd();
let wrote = 0;

for (const rel of ["data/brands.json", "data/plans.json"]) {
  const full = path.join(root, rel);
  const raw = fs.readFileSync(full, "utf8");
  const rows = JSON.parse(raw.replace(/^﻿/, ""));
  for (const r of rows) {
    const mine = rel.endsWith("brands.json") ? r.id === ID : r.brandId === ID;
    if (mine && r.dataStatus === "verified") r.verifiedAt = DATE;
  }
  const next = `${JSON.stringify(rows, null, 2)}\n`;
  if (next !== raw) {
    fs.writeFileSync(full, next, "utf8");
    wrote += 1;
  }
}
console.log(`完成：写入 ${wrote} 个文件。`);
