/**
 * 2026-11-12：站长确认 8 份品牌资料无误，把品牌档案标记为已核实，并更新来源记录说明。
 * 套餐记录由 2026-11-12-brand-materials.mjs 以 verified 状态重新生成。
 *
 * 运行：node scripts/imports/2026-11-12-mark-verified.mjs
 */
import fs from "node:fs";
import path from "node:path";

const VERIFIED_AT = "2026-11-12";
const BRAND_IDS = ["lingdongyun", "muguang-jiasu", "breezenet", "feimaoyun", "dalaoyun", "wavenet", "flyv", "yinxingren"];

const brandsPath = path.join(process.cwd(), "data", "brands.json");
const brands = JSON.parse(fs.readFileSync(brandsPath, "utf8"));
let touched = 0;
for (const b of brands) {
  if (!BRAND_IDS.includes(b.id)) continue;
  b.dataStatus = "verified";
  b.verifiedAt = VERIFIED_AT;
  b.updatedAt = VERIFIED_AT;
  b.summary = b.summary.replace(/资料来自品牌提供的介绍文档[^。]*。/, `资料来自品牌提供的介绍文档，站长已于 ${VERIFIED_AT} 核对确认。`);
  touched++;
}
fs.writeFileSync(brandsPath, `${JSON.stringify(brands, null, 2)}\n`, "utf8");
console.log(`已标记 ${touched} 个品牌为已核实（${VERIFIED_AT}）`);

const sourcesPath = path.join(process.cwd(), "data", "sources.json");
const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
let touchedSources = 0;
for (const s of sources) {
  if (!/-material-2026-11-12$/.test(s.id)) continue;
  s.title = s.title.replace("站长提供，2026-11-12", "站长提供并确认，2026-11-12");
  s.note = s.note.replace(/价格与规则待对照官网核实/g, `站长已于 ${VERIFIED_AT} 确认价格与规则无误`);
  touchedSources++;
}
fs.writeFileSync(sourcesPath, `${JSON.stringify(sources, null, 2)}\n`, "utf8");
console.log(`已更新 ${touchedSources} 条来源记录`);
